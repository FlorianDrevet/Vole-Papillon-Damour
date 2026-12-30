using ErrorOr;
using MediatR;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record ListMediaPilotFairsQuery(bool ActiveOnly, int Page, int PageSize) : IRequest<ErrorOr<MediaPage<MediaPilotFair>>>;
public sealed record MediaPilotFair(Guid Id, string Name, DateTimeOffset DateStart, Guid? WindowId, bool NoticesEnabled, bool PublicEnabled);
