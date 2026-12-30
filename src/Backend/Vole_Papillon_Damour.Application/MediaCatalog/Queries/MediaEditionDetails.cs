using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record MediaEditionDetails(MediaEditionSummary Summary, DvdDetails? Dvd, DiscDetails? Disc, string[] Gtins,
    IReadOnlyList<MediaFieldProvenance> Provenance);
