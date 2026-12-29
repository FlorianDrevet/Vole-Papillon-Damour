namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed record DvdDetails(
    int? DiscCount = null,
    string? Distributor = null,
    string? Languages = null,
    string? Subtitles = null,
    string? Region = null,
    int? ReleaseYear = null);
