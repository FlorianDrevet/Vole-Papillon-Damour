namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record MediaPage<T>(IReadOnlyList<T> Items, int Page, int PageSize, bool HasMore);
