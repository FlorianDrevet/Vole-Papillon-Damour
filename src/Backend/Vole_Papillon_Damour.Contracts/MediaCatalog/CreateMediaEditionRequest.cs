using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record CreateMediaEditionRequest(Guid Id, string Title, DvdDetails? Dvd, DiscDetails? Disc, string[]? Gtins,
    MediaFieldProvenance[]? Provenance = null);
