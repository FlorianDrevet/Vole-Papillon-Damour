using ErrorOr;
using MediatR;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record GetMediaEditionQuery(Guid EditionId) : IRequest<ErrorOr<MediaEditionDetails>>;
