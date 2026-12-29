using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Application.MediaCatalog.Commands;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record GetMediaPilotQuery(Guid FairId) : IRequest<ErrorOr<MediaPilotState>>;
public sealed record GetMediaPilotWindowQuery(Guid WindowId) : IRequest<ErrorOr<MediaPilotState>>;
