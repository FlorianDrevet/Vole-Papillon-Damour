namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaCatalogChange
{
    public long Id { get; private set; }
    public Guid EditionId { get; private set; }
    public byte[] Stamp { get; private set; } = new byte[8];

    private MediaCatalogChange() { }

    public static MediaCatalogChange Create(Guid editionId) => editionId == Guid.Empty
        ? throw new ArgumentException("An edition is required.", nameof(editionId))
        : new() { EditionId = editionId };
}

public sealed record MediaChangePosition(Guid EditionId, byte[] Stamp);
