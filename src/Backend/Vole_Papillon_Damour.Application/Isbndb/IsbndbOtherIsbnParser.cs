using System.Text.Json;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.Isbndb;

public static class IsbndbOtherIsbnParser
{
    public static IReadOnlyList<string> ParseForScan(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return [];
        }

        try
        {
            return (JsonSerializer.Deserialize<IsbndbOtherIsbn[]>(json) ?? [])
                .Where(otherIsbn => otherIsbn is not null)
                .Select(otherIsbn => otherIsbn.Isbn?.Trim())
                .Where(value => BookCode.TryCreate(value, out _))
                .Select(value => value!)
                .Distinct(StringComparer.Ordinal)
                .ToArray();
        }
        catch (JsonException)
        {
            return [];
        }
    }

    public static IReadOnlyList<BookCode> ParseCatalogRelatedCodes(string? json)
    {
        return ParseForScan(json)
            .Select(NormalizeCatalogCode)
            .Where(code => code.HasValue)
            .Select(code => code!.Value)
            .Distinct()
            .ToArray();
    }

    private static BookCode? NormalizeCatalogCode(string value)
    {
        // Scan's existing sibling comparison removes whitespace and hyphens, then
        // compares the result with a 13-character catalog code. In particular, an
        // ISBN-10 alias is not converted to ISBN-13 by that comparison.
        var normalized = string.Concat(value.Where(character =>
            !char.IsWhiteSpace(character) && character != '-')).ToUpperInvariant();
        return BookCode.TryCreate(normalized, out var code) &&
               string.Equals(normalized, code.Value, StringComparison.Ordinal)
            ? code
            : null;
    }
}
