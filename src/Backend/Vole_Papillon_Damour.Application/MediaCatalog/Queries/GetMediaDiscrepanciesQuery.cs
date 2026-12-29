using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record GetMediaDiscrepanciesQuery(
    Guid? FairId, MediaDiscrepancyStatus? Status, int Page, int PageSize, MediaKind? Kind = null)
    : IRequest<ErrorOr<MediaPage<MediaDiscrepancyView>>>;
