using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record MediaNoticeInput(MediaKind Kind, string? Code, string? CatalogueNumber, string? Title, string? Artist);
public sealed record MediaNoticeCandidate(string Title, DvdDetails? Dvd, DiscDetails? Disc,
    MediaNoticeSource Source, string NoticeId, DateTime FetchedAt, IReadOnlyList<MediaFieldProvenance> Provenance);
public enum MediaNoticeStatus { Found, Empty, Ambiguous, Quota, Unavailable, Timeout, Disabled, Busy }
public sealed record MediaNoticeResult(MediaNoticeStatus Status, IReadOnlyList<MediaNoticeCandidate> Candidates);
public sealed record SearchMediaNoticesQuery(Guid WindowId, MediaNoticeInput Input, bool Standard = false) : IRequest<ErrorOr<MediaNoticeResult>>;
public interface IMediaNoticeSearch
{
    Task<MediaNoticeResult> SearchAsync(MediaNoticeInput input, CancellationToken cancellationToken);
}
