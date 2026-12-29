using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record SetMediaPilotCommand(Guid FairId, bool InternalEnabled, bool NoticesEnabled, bool PublicEnabled, UserId Author)
    : IRequest<ErrorOr<MediaPilotState>>;

public sealed record MediaPilotState(Guid FairId, Guid? WindowId, bool InternalEnabled, bool NoticesEnabled, bool PublicEnabled);
