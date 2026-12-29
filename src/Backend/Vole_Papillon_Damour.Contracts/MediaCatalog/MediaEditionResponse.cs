using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record MediaEditionResponse(
    Guid Id, string Reference, MediaKind Kind, string Title, int? ReleaseYear, string? Artist, string? Label,
    string? CatalogueNumber, DiscSpeed? Speed, DiscDiameter? Diameter, DiscMaterial? Material, int? DiscCount,
    MediaPublication Publication, int Quantity);
