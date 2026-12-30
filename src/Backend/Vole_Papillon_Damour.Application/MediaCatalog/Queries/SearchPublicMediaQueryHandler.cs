using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

internal static class PublicMediaQueries
{
    internal static IQueryable<MediaEditionSummary> Visible(IProjectDbContext db) =>
        MediaQueries.Summaries(db).Where(e => e.Publication == MediaPublication.Published &&
            !db.MediaMovements.Any(m => m.EditionId == e.Id && m.ScanSessionId != null &&
                db.ScanSessions.Any(s => s.Id == m.ScanSessionId && s.Status == ScanSessionStatus.InProgress)));

    internal static PublicMediaItem Item(MediaEditionSummary e) => new(e.Id, e.Reference, e.Kind, e.Title,
        e.ReleaseYear, e.Artist, e.Label, e.CatalogueNumber, e.Speed, e.Diameter, e.Material, e.DiscCount, e.Quantity > 0);
}

public sealed class SearchPublicMediaQueryHandler(IProjectDbContext db)
    : IRequestHandler<SearchPublicMediaQuery, ErrorOr<MediaPage<PublicMediaItem>>>
{
    public async Task<ErrorOr<MediaPage<PublicMediaItem>>> Handle(SearchPublicMediaQuery query, CancellationToken cancellationToken)
    {
        var search = query.Search?.Trim();
        if (!MediaQueries.ValidPage(query.Page, query.PageSize) || search?.Length > 100 ||
            (query.Kind.HasValue && !Enum.IsDefined(query.Kind.Value)) ||
            (query.Speed.HasValue && !Enum.IsDefined(query.Speed.Value))) return MediaQueries.Invalid();
        var size = Math.Min(query.PageSize, 60);
        if (!await db.MediaPilots.AnyAsync(p => p.PublicEnabled, cancellationToken))
            return new MediaPage<PublicMediaItem>([], query.Page, size, false);

        var items = PublicMediaQueries.Visible(db);
        if (query.Kind is { } kind) items = items.Where(e => e.Kind == kind);
        if (query.Speed is { } speed) items = items.Where(e => e.Kind == MediaKind.Disc && e.Speed == speed);
        if (!query.IncludeExhausted) items = items.Where(e => e.Quantity > 0);
        if (!string.IsNullOrEmpty(search))
            items = items.Where(e => e.Title.Contains(search) || (e.Artist != null && e.Artist.Contains(search)) ||
                (e.CatalogueNumber != null && e.CatalogueNumber.Contains(search)));
        var page = await items.OrderBy(e => e.Title).ThenBy(e => e.Kind).ThenBy(e => e.Id)
            .Skip((query.Page - 1) * size).Take(size + 1).ToListAsync(cancellationToken);
        return new MediaPage<PublicMediaItem>(page.Take(size).Select(PublicMediaQueries.Item).ToArray(),
            query.Page, size, page.Count > size);
    }
}

public sealed class GetPublicMediaQueryHandler(IProjectDbContext db)
    : IRequestHandler<GetPublicMediaQuery, ErrorOr<PublicMediaDetails>>
{
    public async Task<ErrorOr<PublicMediaDetails>> Handle(GetPublicMediaQuery query, CancellationToken cancellationToken)
    {
        if (query.Id == Guid.Empty || !await db.MediaPilots.AnyAsync(p => p.PublicEnabled, cancellationToken))
            return Error.NotFound("Media.NotFound", "La fiche est introuvable.");
        var summary = await PublicMediaQueries.Visible(db).SingleOrDefaultAsync(e => e.Id == query.Id, cancellationToken);
        if (summary is null) return Error.NotFound("Media.NotFound", "La fiche est introuvable.");
        var e = await db.MediaEditions.AsNoTracking().SingleAsync(e => e.Id == query.Id, cancellationToken);
        var dvd = e.Kind == MediaKind.Dvd ? new DvdDetails(e.DiscCount, e.Distributor, e.Languages, e.Subtitles, e.Region, e.ReleaseYear) : null;
        var disc = e.Kind == MediaKind.Disc ? new DiscDetails(e.Speed ?? DiscSpeed.Unknown, e.Diameter ?? DiscDiameter.Unknown,
            e.Material ?? DiscMaterial.Unknown, e.Artist, e.Label, e.CatalogueNumber, e.Country, e.DiscCount,
            e.OtherRpm, e.OtherDiameterMm, e.OtherMaterial, e.EditionType, e.Colour, e.OtherTitle, e.ReleaseYear) : null;
        return new PublicMediaDetails(PublicMediaQueries.Item(summary), dvd, disc);
    }
}
