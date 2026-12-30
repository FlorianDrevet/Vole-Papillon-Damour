namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record MediaPageResponse<T>(IReadOnlyList<T> Items, int Page, int PageSize, bool HasMore);
