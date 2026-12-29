using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class SearchPublicCatalogItemsQueryHandler(IProjectDbContext db)
    : IRequestHandler<SearchPublicCatalogItemsQuery, ErrorOr<PublicCatalogItemsPage>>
{
    private sealed record BookRow(BookCode Id, string Title, string? Authors, string? Publisher, int? Year,
        string? CoverUrl, bool Available, DateTime At);
    private sealed record MediaRow(Guid Id, MediaKind Kind, string Title, string? Artist, string? Label,
        int? Year, DiscSpeed? Speed, bool Available, DateTime At);
    private sealed record Row(PublicCatalogItem Item, DateTime At);

    public async Task<ErrorOr<PublicCatalogItemsPage>> Handle(SearchPublicCatalogItemsQuery query, CancellationToken ct)
    {
        var search = query.Search?.Trim();
        var sort = query.Sort ?? "recent";
        var cursor = (query.Cursor ?? "0:0").Split(':');
        if (search?.Length > 100 || query.PageSize is < 1 or > 60 || sort is not ("recent" or "oldest") ||
            (query.Kind.HasValue && !Enum.IsDefined(query.Kind.Value)) ||
            (query.Speed.HasValue && !Enum.IsDefined(query.Speed.Value)) ||
            cursor.Length != 2 || !int.TryParse(cursor[0], out var bookOffset) || !int.TryParse(cursor[1], out var mediaOffset) ||
            bookOffset is < 0 or > 1_000_000 || mediaOffset is < 0 or > 1_000_000)
            return MediaQueries.Invalid();

        var enabled = await db.MediaPilots.AnyAsync(p => p.PublicEnabled, ct);
        var books = new List<Row>();
        var media = new List<Row>();
        if (query.Kind is null or CatalogItemKind.Book && query.Speed is null)
        {
            var bookQuery = db.Books.AsNoTracking().Where(PublicCatalogBookVisibility.Predicate)
                .Where(b => !db.BookMovements.Any(m => m.Isbn13 == b.Id && m.ScanSessionId != null &&
                    db.ScanSessions.Any(s => s.Id == m.ScanSessionId && s.Status == ScanSessionStatus.InProgress)));
            if (!query.IncludeExhausted) bookQuery = bookQuery.Where(b => b.QuantityAvailable > 0);
            if (BookCode.TryCreate(search, out var code)) bookQuery = bookQuery.Where(b => b.Id == code);
            else if (!string.IsNullOrEmpty(search))
                bookQuery = bookQuery.Where(b => b.Title!.Contains(search) || (b.Authors != null && b.Authors.Contains(search)) ||
                    (b.Publisher != null && b.Publisher.Contains(search)));
            var ordered = sort == "recent" ? bookQuery.OrderByDescending(b => b.FirstSeenAt) : bookQuery.OrderBy(b => b.FirstSeenAt);
            var rows = await ordered.ThenBy(b => b.Id).Skip(bookOffset).Take(query.PageSize + 1)
                .Select(b => new BookRow(b.Id, b.Title!, b.Authors, b.Publisher, b.PublicationYear, b.CoverUrl,
                    b.QuantityAvailable > 0, b.FirstSeenAt)).ToListAsync(ct);
            books.AddRange(rows.Select(b => new Row(new(CatalogItemKind.Book, b.Id.Value, b.Title, b.Authors,
                b.Year, b.Publisher, b.CoverUrl, null, b.Available), b.At)));
        }
        if (enabled && query.Kind != CatalogItemKind.Book)
        {
            var visible = PublicMediaQueries.Visible(db);
            if (query.Kind == CatalogItemKind.Dvd) visible = visible.Where(e => e.Kind == MediaKind.Dvd);
            if (query.Kind == CatalogItemKind.Disc) visible = visible.Where(e => e.Kind == MediaKind.Disc);
            if (query.Speed is { } speed) visible = visible.Where(e => e.Kind == MediaKind.Disc && e.Speed == speed);
            if (!query.IncludeExhausted) visible = visible.Where(e => e.Quantity > 0);
            if (!string.IsNullOrEmpty(search))
                visible = visible.Where(e => e.Title.Contains(search) || (e.Artist != null && e.Artist.Contains(search)) ||
                    (e.CatalogueNumber != null && e.CatalogueNumber.Contains(search)));
            var mediaQuery = from e in db.MediaEditions.AsNoTracking()
                             join v in visible on e.Id equals v.Id
                             select new { Edition = e, Visible = v };
            var ordered = sort == "recent" ? mediaQuery.OrderByDescending(e => e.Edition.CreatedAt) : mediaQuery.OrderBy(e => e.Edition.CreatedAt);
            var rows = await ordered.ThenBy(e => e.Edition.Kind).ThenBy(e => e.Edition.Id).Skip(mediaOffset).Take(query.PageSize + 1)
                .Select(e => new MediaRow(e.Edition.Id, e.Edition.Kind, e.Edition.Title, e.Edition.Artist, e.Edition.Label,
                    e.Edition.ReleaseYear, e.Edition.Speed, e.Visible.Quantity > 0, e.Edition.CreatedAt)).ToListAsync(ct);
            media.AddRange(rows.Select(e => new Row(new(e.Kind == MediaKind.Dvd ? CatalogItemKind.Dvd : CatalogItemKind.Disc,
                e.Id.ToString(), e.Title, e.Artist, e.Year, e.Label, null, e.Speed, e.Available), e.At)));
        }

        // Each stream is bounded in SQL. Its original order breaks ties within the same support.
        var combined = books.Concat(media);
        var orderedItems = sort == "recent" ? combined.OrderByDescending(r => r.At) : combined.OrderBy(r => r.At);
        var page = orderedItems.ThenBy(r => r.Item.Kind).Take(query.PageSize).Select(r => r.Item).ToArray();
        var usedBooks = page.Count(i => i.Kind == CatalogItemKind.Book);
        var usedMedia = page.Length - usedBooks;
        var more = books.Count > usedBooks || media.Count > usedMedia;
        var next = more ? $"{bookOffset + usedBooks}:{mediaOffset + usedMedia}" : null;
        return new PublicCatalogItemsPage(page, next, enabled);
    }
}
