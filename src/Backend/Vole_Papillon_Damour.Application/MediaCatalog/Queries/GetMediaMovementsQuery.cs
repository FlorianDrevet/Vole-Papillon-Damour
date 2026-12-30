using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record GetMediaMovementsQuery(
    Guid? EditionId, Guid? FairId, Guid? SessionId, MediaKind? Kind, int Page, int PageSize)
    : IRequest<ErrorOr<MediaPage<MediaMovementView>>>;
