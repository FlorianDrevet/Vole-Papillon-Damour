using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class ListMediaPilotFairsQueryHandler(IProjectDbContext db)
    : IRequestHandler<ListMediaPilotFairsQuery, ErrorOr<MediaPage<MediaPilotFair>>>
{
    public async Task<ErrorOr<MediaPage<MediaPilotFair>>> Handle(ListMediaPilotFairsQuery query, CancellationToken cancellationToken)
    {
        if (!MediaQueries.ValidPage(query.Page, query.PageSize)) return MediaQueries.Invalid();
        var size = Math.Min(query.PageSize, 60);
        var fairs = db.AssoEvents.AsNoTracking().Where(f => !f.IsCancelled && f.EventsType == new EventsType(EventsType.EventsTypeEnum.Books));
        if (query.ActiveOnly) fairs = fairs.Where(f => db.MediaPilotWindows.Any(w => w.FairId == f.Id && w.ClosedAt == null));
        var page = await fairs.OrderByDescending(f => f.DateStart).ThenBy(f => f.Id)
            .Select(f => new MediaPilotFair(f.Id.Value, f.Name, f.DateStart,
                db.MediaPilotWindows.Where(w => w.FairId == f.Id && w.ClosedAt == null).Select(w => (Guid?)w.Id).FirstOrDefault(),
                db.MediaPilots.Any(p => p.FairId == f.Id && p.NoticesEnabled),
                db.MediaPilots.Any(p => p.FairId == f.Id && p.PublicEnabled)))
            .Skip((query.Page - 1) * size).Take(size + 1).ToListAsync(cancellationToken);
        return new MediaPage<MediaPilotFair>(page.Take(size).ToArray(), query.Page, size, page.Count > size);
    }
}
