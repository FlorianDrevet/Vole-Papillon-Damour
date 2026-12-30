using ErrorOr;
using MediatR;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record MediaFair(Guid Id, string Name, DateTimeOffset DateStart, bool IsOpen,
    DateTime? OpensAt = null, DateTime? ClosesAt = null);
public sealed record ListMediaFairsQuery(int Page, int PageSize, bool Scan = false, bool OpenOnly = false, Guid? FairId = null)
    : IRequest<ErrorOr<MediaPage<MediaFair>>>;
