using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record ChangePreparedMediaCommand(Guid OperationId, Guid PreparationId, Guid? DestinationFairId,
    Guid? NewPreparationId, string Note, UserId Author) : IRequest<ErrorOr<Guid>>;
