namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed record MediaFieldProvenance(
    MediaMetadataField Field, MediaNoticeSource Source, string NoticeId, DateTime FetchedAt);
