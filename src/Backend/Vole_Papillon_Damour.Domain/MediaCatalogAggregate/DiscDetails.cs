namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed record DiscDetails(
    DiscSpeed Speed = DiscSpeed.Unknown,
    DiscDiameter Diameter = DiscDiameter.Unknown,
    DiscMaterial Material = DiscMaterial.Unknown,
    string? Artist = null,
    string? Label = null,
    string? CatalogueNumber = null,
    string? Country = null,
    int? DiscCount = null,
    decimal? OtherRpm = null,
    int? OtherDiameterMm = null,
    string? OtherMaterial = null,
    string? EditionType = null,
    string? Colour = null,
    string? OtherTitle = null,
    int? ReleaseYear = null);
