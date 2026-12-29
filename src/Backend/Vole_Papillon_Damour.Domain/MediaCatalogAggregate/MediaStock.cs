namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaStock
{
    public Guid EditionId { get; private set; }
    public int Quantity { get; private set; }
    public long Version { get; private set; }

    private MediaStock() { }

    public static MediaStock Create(Guid editionId) => editionId == Guid.Empty
        ? throw new ArgumentException("A media edition identifier is required.", nameof(editionId))
        : new MediaStock { EditionId = editionId };

    public void ApplyDelta(int delta)
    {
        var quantity = (long)Quantity + delta;
        if (quantity is < 0 or > int.MaxValue)
            throw new InvalidOperationException("Stock must remain a non-negative integer.");
        var version = checked(Version + 1);
        Quantity = (int)quantity;
        Version = version;
    }
}
