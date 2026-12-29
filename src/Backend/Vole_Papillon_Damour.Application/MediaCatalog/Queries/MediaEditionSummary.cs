using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record MediaEditionSummary
{
    public Guid Id { get; init; }
    public MediaKind Kind { get; init; }
    public string Title { get; init; } = string.Empty;
    public int? ReleaseYear { get; init; }
    public string? Artist { get; init; }
    public string? Label { get; init; }
    public string? CatalogueNumber { get; init; }
    public DiscSpeed? Speed { get; init; }
    public DiscDiameter? Diameter { get; init; }
    public DiscMaterial? Material { get; init; }
    public int? DiscCount { get; init; }
    public MediaPublication Publication { get; init; }
    public int Quantity { get; init; }
    public IReadOnlyList<string> Gtins { get; init; } = [];
    public string Reference => MediaReference.Format(Id);
}
