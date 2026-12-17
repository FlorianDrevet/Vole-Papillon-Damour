namespace Vole_Papillon_Damour.Contracts.Books.Responses;

public sealed record ScanCatalogBookLookupResponse(
    DateTime GeneratedAt,
    ScanCatalogBookResponse? Book,
    ScanCatalogRareBookResponse? RareBook,
    ScanAssociationSettingsResponse Settings,
    IReadOnlyList<ScanCatalogBookResponse>? RelatedBooks);
