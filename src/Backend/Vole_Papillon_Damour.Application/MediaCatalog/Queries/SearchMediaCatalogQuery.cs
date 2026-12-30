using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record SearchMediaCatalogQuery(string? Search, MediaKind? Kind, int Page, int PageSize, Guid? FairId = null)
    : IRequest<ErrorOr<MediaPage<MediaEditionSummary>>>;
