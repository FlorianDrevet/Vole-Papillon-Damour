namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public readonly record struct MediaGtin
{
    public string Value { get; }

    private MediaGtin(string value) => Value = value;

    public static bool TryCreate(string? input, out MediaGtin code)
    {
        code = default;
        if (string.IsNullOrWhiteSpace(input) || input.Length > 64)
        {
            return false;
        }

        var value = string.Concat(input.Where(character => !char.IsWhiteSpace(character) && character != '-'));
        if (value.Length == 12)
        {
            value = "0" + value;
        }

        if (value.Length != 13 || value.Any(character => character is < '0' or > '9') ||
            value.All(character => character == '0'))
        {
            return false;
        }

        var sum = 0;
        for (var index = 0; index < 12; index++)
        {
            sum += (value[index] - '0') * (index % 2 == 0 ? 1 : 3);
        }

        if ((10 - sum % 10) % 10 != value[12] - '0')
        {
            return false;
        }

        code = new MediaGtin(value);
        return true;
    }

    public override string ToString() => Value ?? string.Empty;
}
