namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaIdentifier
{
    public Guid EditionId { get; private set; }
    public string Gtin { get; private set; } = string.Empty;

    private MediaIdentifier() { }

    public static MediaIdentifier Create(Guid editionId, MediaGtin gtin)
    {
        if (editionId == Guid.Empty || string.IsNullOrEmpty(gtin.Value))
            throw new ArgumentException("A media edition and valid GTIN are required.");
        return new MediaIdentifier { EditionId = editionId, Gtin = gtin.Value };
    }
}
