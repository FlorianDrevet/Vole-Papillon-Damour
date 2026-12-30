using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record SetMediaPublicationCommand(Guid EditionId, bool Published, UserId Author) : IRequest<ErrorOr<bool>>;
