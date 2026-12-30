using ErrorOr;
using MediatR;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record GetMediaCacheQuery(Guid WindowId, string? Cursor, int PageSize, bool Standard = false) : IRequest<ErrorOr<MediaCachePage>>;

public sealed record MediaCachePage(
    IReadOnlyList<MediaEditionSummary> Items, IReadOnlyList<Guid> Removed, string Cursor, bool HasMore);
