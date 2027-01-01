using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Application.Events.Common;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.Events.Commands.Events.SetLivePause;

public record SetLivePauseCommand(
    AssoEventsId AssoEventsId, bool IsPaused
) : IRequest<ErrorOr<AssoEventResult>>;
