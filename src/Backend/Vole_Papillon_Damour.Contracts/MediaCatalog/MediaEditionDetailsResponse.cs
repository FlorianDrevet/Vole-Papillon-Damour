using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record MediaEditionDetailsResponse(MediaEditionResponse Edition, DvdDetails? Dvd, DiscDetails? Disc, string[] Gtins,
    IReadOnlyList<MediaFieldProvenance> Provenance);
