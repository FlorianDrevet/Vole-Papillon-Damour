using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Common.Persistence;
using Vole_Papillon_Damour.Application.Favorites.Common;
using Vole_Papillon_Damour.Application.Isbndb;
using Vole_Papillon_Damour.Domain.AssociationSettingsAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate.Entities;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.ManualRequestAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.RareBookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.WatchlistAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;
using AssociationSettingsEntity = Vole_Papillon_Damour.Domain.AssociationSettingsAggregate.AssociationSettings;

namespace Vole_Papillon_Damour.Application.Books.Queries.GetScanCatalogBook;

public sealed class GetScanCatalogBookQueryHandler(
    IProjectDbContext dbContext,
    IDateTimeProvider dateTimeProvider)
    : IRequestHandler<GetScanCatalogBookQuery, ErrorOr<ScanCatalogBookLookupResult>>
{
    private const int MaximumRelatedBooks = 50;
    private static readonly DateTime DefaultSettingsUpdatedAt =
        new(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    public async Task<ErrorOr<ScanCatalogBookLookupResult>> Handle(
        GetScanCatalogBookQuery query,
        CancellationToken cancellationToken)
    {
        if (!BookCode.TryCreate(query.Code, out var code))
        {
            return Error.Validation(
                "Books.InvalidScanBookCode",
                "The scan book code is invalid.");
        }

        var generatedAt = dateTimeProvider.UtcNow;
        if (generatedAt.Kind != DateTimeKind.Utc)
        {
            return Error.Validation(
                "Books.InvalidScanTimestamp",
                "The scan catalog clock must be expressed in UTC.");
        }

        var bookRows = await SelectRows(dbContext.Books.AsNoTracking().Where(book =>
                book.Id == code && !book.IsHiddenFromCatalog))
            .ToListAsync(cancellationToken);
        var book = bookRows.SingleOrDefault();
        var rareBook = await SelectPublishedRareBookAsync(code, cancellationToken);
        var settings = await dbContext.AssociationSettings
            .AsNoTracking()
            .SingleOrDefaultAsync(
                candidate => candidate.Id == AssociationSettingsEntity.SingletonId,
                cancellationToken);
        settings ??= AssociationSettingsEntity.Create(
            UserId.Create(Guid.Empty),
            DefaultSettingsUpdatedAt);

        var relatedRows = query.IncludeRelated
            ? await SelectRelatedRowsAsync(book, cancellationToken)
            : null;
        var rowsToProject = book is null
            ? relatedRows ?? []
            : relatedRows is null
                ? [book]
                : new[] { book }.Concat(relatedRows).ToArray();
        var projections = await ProjectBooksAsync(rowsToProject, cancellationToken);
        var projected = projections.SingleOrDefault(item => item.Isbn13 == code.Value);
        var relatedBooks = !query.IncludeRelated || relatedRows is null
            ? null
            : projections
                .Where(item => item.Isbn13 != code.Value)
                .OrderBy(item => item.Isbn13, StringComparer.Ordinal)
                .ToArray();

        return new ScanCatalogBookLookupResult(
            generatedAt,
            projected,
            rareBook,
            AssociationSettingsResult.From(settings),
            relatedBooks);
    }

    private IQueryable<CatalogBookRow> SelectRows(IQueryable<Book> books)
    {
        return from book in books
               join record in dbContext.BookIsbndbRecords.AsNoTracking()
                   on book.Id equals record.Isbn13 into records
               from record in records.DefaultIfEmpty()
               select new CatalogBookRow(
                   book.Id,
                   book.Title,
                   book.Authors,
                   book.WorkId,
                   book.QuantityAvailable,
                   book.SalesCount,
                   book.IsHiddenFromCatalog,
                   book.UpdatedAt,
                   book.WorkKey,
                   book.Publisher,
                   book.PublicationYear,
                   book.PhysicalFormat,
                   record == null ? null : record.OtherIsbns);
    }

    private async Task<IReadOnlyList<ScanCatalogBookResult>> ProjectBooksAsync(
        IReadOnlyCollection<CatalogBookRow> rows,
        CancellationToken cancellationToken)
    {
        if (rows.Count == 0)
        {
            return [];
        }

        var codes = rows.Select(row => row.Code).Distinct().ToArray();
        var workIds = rows
            .Where(row => !string.IsNullOrWhiteSpace(row.WorkId))
            .Select(row => row.WorkId!)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        var announcedQuantities = await dbContext.BookAnnouncements
            .AsNoTracking()
            .Where(announcement =>
                announcement.Status == BookAnnouncementStatus.Announced &&
                codes.Contains(announcement.Isbn13))
            .GroupBy(announcement => announcement.Isbn13)
            .Select(group => new { Code = group.Key, Quantity = group.Sum(announcement => announcement.Quantity) })
            .ToDictionaryAsync(row => row.Code, row => row.Quantity, cancellationToken);

        var wantedTargets = await (
                from item in dbContext.WatchlistItems.AsNoTracking()
                join watchlist in dbContext.Watchlists.AsNoTracking()
                    .Where(watchlist => watchlist.AlertStatus == WatchlistAlertStatus.Active)
                    on item.UserId equals watchlist.Id
                where (item.Scope == WatchlistItemScope.Edition &&
                       item.Isbn13 != null && codes.Contains(item.Isbn13.Value)) ||
                      (item.Scope == WatchlistItemScope.Work &&
                       item.WorkId != null && workIds.Contains(item.WorkId))
                select new { item.Scope, item.Isbn13, item.WorkId })
            .ToListAsync(cancellationToken);
        var wantedIsbns = wantedTargets
            .Where(item => item.Scope == WatchlistItemScope.Edition && item.Isbn13.HasValue)
            .Select(item => item.Isbn13!.Value.Value)
            .ToHashSet(StringComparer.Ordinal);
        var wantedWorkIds = wantedTargets
            .Where(item => item.Scope == WatchlistItemScope.Work && item.WorkId is not null)
            .Select(item => item.WorkId!)
            .ToHashSet(StringComparer.Ordinal);

        var manualTargets = await dbContext.ManualBookRequests
            .AsNoTracking()
            .Where(request =>
                request.Status == ManualBookRequestStatus.Searching &&
                ((request.Scope == ManualBookRequestScope.Edition &&
                  request.Isbn13 != null && codes.Contains(request.Isbn13.Value)) ||
                 (request.Scope == ManualBookRequestScope.Work &&
                  request.WorkId != null && workIds.Contains(request.WorkId))))
            .Select(request => new { request.Scope, request.Isbn13, request.WorkId })
            .ToListAsync(cancellationToken);
        var manualIsbns = manualTargets
            .Where(item => item.Scope == ManualBookRequestScope.Edition && item.Isbn13.HasValue)
            .Select(item => item.Isbn13!.Value.Value)
            .ToHashSet(StringComparer.Ordinal);
        var manualWorkIds = manualTargets
            .Where(item => item.Scope == ManualBookRequestScope.Work && item.WorkId is not null)
            .Select(item => item.WorkId!)
            .ToHashSet(StringComparer.Ordinal);

        var favoriteCounts = await FavoriteCountReader.GetCountsAsync(
            dbContext,
            rows.Select(row => new FavoriteCountSeed(row.Code, row.WorkId)).ToArray(),
            cancellationToken);
        var publishedAvailableRareCodes = await dbContext.RareBooks
            .AsNoTracking()
            .PublishedAvailable()
            .Where(rareBook => rareBook.Isbn13 != null && codes.Contains(rareBook.Isbn13.Value))
            .Select(rareBook => rareBook.Isbn13!.Value.Value)
            .ToHashSetAsync(cancellationToken);

        return rows
            .Select(row => new ScanCatalogBookResult(
                row.Code.Value,
                row.Title,
                row.Authors,
                row.WorkId,
                row.QuantityAvailable,
                announcedQuantities.GetValueOrDefault(row.Code),
                row.SalesCount,
                wantedIsbns.Contains(row.Code.Value) ||
                (row.WorkId is not null && wantedWorkIds.Contains(row.WorkId)),
                manualIsbns.Contains(row.Code.Value) ||
                (row.WorkId is not null && manualWorkIds.Contains(row.WorkId)),
                publishedAvailableRareCodes.Contains(row.Code.Value),
                row.IsHiddenFromCatalog,
                row.UpdatedAt,
                row.WorkKey,
                row.Publisher,
                row.PublicationYear,
                IsbndbOtherIsbnParser.ParseForScan(row.OtherIsbns),
                favoriteCounts.GetValueOrDefault(row.Code.Value),
                row.PhysicalFormat))
            .ToArray();
    }

    private async Task<ScanCatalogRareBookResult?> SelectPublishedRareBookAsync(
        BookCode code,
        CancellationToken cancellationToken)
    {
        return await dbContext.RareBooks
            .AsNoTracking()
            .Where(book =>
                book.Status == RareBookStatus.Published &&
                (book.Isbn13 == code || book.InternalCode == code))
            .Select(book => new ScanCatalogRareBookResult(
                book.Id.Value,
                book.Isbn13 == null ? null : book.Isbn13.Value.Value,
                book.InternalCode == null ? null : book.InternalCode.Value.Value,
                book.Title,
                book.AuthorMention,
                book.Price,
                book.Condition.Value.ToString(),
                book.PublicDescription,
                book.Photos
                    .OrderBy(photo => photo.Position)
                    .Select(photo => (Uri?)photo.BlobUri)
                    .FirstOrDefault(),
                !book.IsSold,
                book.UpdatedAt))
            .SingleOrDefaultAsync(cancellationToken);
    }

    private async Task<IReadOnlyList<CatalogBookRow>?> SelectRelatedRowsAsync(
        CatalogBookRow? book,
        CancellationToken cancellationToken)
    {
        if (book is null)
        {
            return [];
        }

        var relatedCodes = new HashSet<BookCode>();
        if (!string.IsNullOrWhiteSpace(book.WorkId))
        {
            var sameWorkCodes = await dbContext.Books
                .AsNoTracking()
                .Where(candidate =>
                    candidate.WorkId == book.WorkId &&
                    candidate.Id != book.Code &&
                    !candidate.IsHiddenFromCatalog)
                .Select(candidate => candidate.Id)
                .Take(MaximumRelatedBooks + 1)
                .ToArrayAsync(cancellationToken);
            if (sameWorkCodes.Length > MaximumRelatedBooks)
            {
                return null;
            }

            relatedCodes.UnionWith(sameWorkCodes);
        }

        if (!string.IsNullOrWhiteSpace(book.WorkKey))
        {
            var sameWorkKeyCodes = await dbContext.Books
                .AsNoTracking()
                .Where(candidate =>
                    candidate.WorkKey == book.WorkKey &&
                    candidate.Id != book.Code &&
                    !candidate.IsHiddenFromCatalog)
                .Select(candidate => candidate.Id)
                .Take(MaximumRelatedBooks + 1)
                .ToArrayAsync(cancellationToken);
            if (sameWorkKeyCodes.Length > MaximumRelatedBooks)
            {
                return null;
            }

            relatedCodes.UnionWith(sameWorkKeyCodes);
        }

        var outgoingCodes = await dbContext.BookIsbndbOtherIsbnRelations
            .AsNoTracking()
            .Where(relation => relation.SourceIsbn == book.Code)
            .Select(relation => relation.RelatedIsbn)
            .Take(MaximumRelatedBooks + 1)
            .ToArrayAsync(cancellationToken);
        var incomingCodes = await dbContext.BookIsbndbOtherIsbnRelations
            .AsNoTracking()
            .Where(relation => relation.RelatedIsbn == book.Code)
            .Select(relation => relation.SourceIsbn)
            .Take(MaximumRelatedBooks + 1)
            .ToArrayAsync(cancellationToken);
        if (outgoingCodes.Length > MaximumRelatedBooks || incomingCodes.Length > MaximumRelatedBooks)
        {
            return null;
        }

        relatedCodes.UnionWith(outgoingCodes);
        relatedCodes.UnionWith(incomingCodes);
        relatedCodes.Remove(book.Code);
        if (relatedCodes.Count > MaximumRelatedBooks)
        {
            return null;
        }

        var relatedRows = await SelectRows(dbContext.Books.AsNoTracking()
                .Where(candidate =>
                    relatedCodes.Contains(candidate.Id) &&
                    !candidate.IsHiddenFromCatalog))
            .ToListAsync(cancellationToken);
        return relatedRows
            .OrderBy(candidate => candidate.Code)
            .ToArray();
    }

    private sealed record CatalogBookRow(
        BookCode Code,
        string? Title,
        string? Authors,
        string? WorkId,
        int QuantityAvailable,
        int SalesCount,
        bool IsHiddenFromCatalog,
        DateTime UpdatedAt,
        string? WorkKey,
        string? Publisher,
        int? PublicationYear,
        string? PhysicalFormat,
        string? OtherIsbns);
}
