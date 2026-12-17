namespace Vole_Papillon_Damour.Application.Books.Common;

public sealed record ScanCatalogBookLookupResult(
    DateTime GeneratedAt,
    ScanCatalogBookResult? Book,
    ScanCatalogRareBookResult? RareBook,
    AssociationSettingsResult Settings,
    IReadOnlyList<ScanCatalogBookResult>? RelatedBooks);
