using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record SearchPublicMediaQuery(string? Search, MediaKind? Kind, bool IncludeExhausted, int Page, int PageSize,
    DiscSpeed? Speed = null) : IRequest<ErrorOr<MediaPage<PublicMediaItem>>>;

public sealed record PublicMediaItem(Guid Id, string Reference, MediaKind Kind, string Title, int? ReleaseYear,
    string? Artist, string? Label, string? CatalogueNumber, DiscSpeed? Speed, DiscDiameter? Diameter,
    DiscMaterial? Material, int? DiscCount, bool Available);

public sealed record GetPublicMediaQuery(Guid Id) : IRequest<ErrorOr<PublicMediaDetails>>;
public sealed record PublicMediaDetails(PublicMediaItem Item, DvdDetails? Dvd, DiscDetails? Disc);
