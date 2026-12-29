namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public static class MediaReference
{
    private const string Prefix = "VPD-M-";

    public static string Format(Guid id) => id == Guid.Empty
        ? throw new ArgumentException("A media edition identifier is required.", nameof(id))
        : Prefix + id.ToString("N").ToUpperInvariant();

    public static bool TryParse(string? value, out Guid id)
    {
        id = Guid.Empty;
        return value is not null && value.Length == Prefix.Length + 32 &&
               value.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase) &&
               Guid.TryParseExact(value[Prefix.Length..], "N", out id) && id != Guid.Empty;
    }
}
