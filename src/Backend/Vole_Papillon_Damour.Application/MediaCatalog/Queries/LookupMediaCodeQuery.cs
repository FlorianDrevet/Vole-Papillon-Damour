using ErrorOr;
using MediatR;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record LookupMediaCodeQuery(string Code) : IRequest<ErrorOr<MediaPage<MediaEditionSummary>>>;
