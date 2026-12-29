using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public enum CatalogItemKind { Book, Dvd, Disc }
public sealed record SearchPublicCatalogItemsQuery(string? Search, CatalogItemKind? Kind, bool IncludeExhausted,
    DiscSpeed? Speed, string? Sort, string? Cursor, int PageSize) : IRequest<ErrorOr<PublicCatalogItemsPage>>;
public sealed record PublicCatalogItem(CatalogItemKind Kind, string Id, string Title, string? Subtitle,
    int? Year, string? Edition, string? CoverUrl, DiscSpeed? Speed, bool Available);
public sealed record PublicCatalogItemsPage(IReadOnlyList<PublicCatalogItem> Items, string? NextCursor, bool MediaEnabled);
