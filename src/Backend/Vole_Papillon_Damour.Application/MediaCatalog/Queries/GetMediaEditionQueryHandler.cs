using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class GetMediaEditionQueryHandler(IProjectDbContext db) : IRequestHandler<GetMediaEditionQuery, ErrorOr<MediaEditionDetails>>
{
    public async Task<ErrorOr<MediaEditionDetails>> Handle(GetMediaEditionQuery query, CancellationToken cancellationToken)
    {
        var summary = await MediaQueries.Summaries(db).SingleOrDefaultAsync(e => e.Id == query.EditionId, cancellationToken);
        if (summary is null) return Error.NotFound("Media.NotFound", "La fiche est introuvable.");
        var edition = await db.MediaEditions.AsNoTracking().SingleAsync(e => e.Id == query.EditionId, cancellationToken);
        var codes = await db.MediaIdentifiers.AsNoTracking().Where(i => i.EditionId == edition.Id)
            .OrderBy(i => i.Gtin).Select(i => i.Gtin).ToArrayAsync(cancellationToken);
        var dvd = edition.Kind == MediaKind.Dvd
            ? new DvdDetails(edition.DiscCount, edition.Distributor, edition.Languages, edition.Subtitles, edition.Region, edition.ReleaseYear) : null;
        var disc = edition.Kind == MediaKind.Disc
            ? new DiscDetails(edition.Speed!.Value, edition.Diameter!.Value, edition.Material!.Value, edition.Artist, edition.Label,
                edition.CatalogueNumber, edition.Country, edition.DiscCount, edition.OtherRpm, edition.OtherDiameterMm,
                edition.OtherMaterial, edition.EditionType, edition.Colour, edition.OtherTitle, edition.ReleaseYear) : null;
        return new MediaEditionDetails(summary, dvd, disc, codes, edition.Provenance);
    }
}
