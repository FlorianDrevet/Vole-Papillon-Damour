using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.MediaCatalog.Commands;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class GetMediaPilotQueryHandler(IProjectDbContext db)
    : IRequestHandler<GetMediaPilotQuery, ErrorOr<MediaPilotState>>,
      IRequestHandler<GetMediaPilotWindowQuery, ErrorOr<MediaPilotState>>
{
    public async Task<ErrorOr<MediaPilotState>> Handle(GetMediaPilotQuery query, CancellationToken cancellationToken)
    {
        if (query.FairId == Guid.Empty) return MediaQueries.Invalid();
        var fair = AssoEventsId.Create(query.FairId);
        if (!await db.AssoEvents.AnyAsync(f => f.Id == fair, cancellationToken))
            return Error.NotFound("Media.Fair", "La bourse est introuvable.");
        var pilot = await db.MediaPilots.AsNoTracking().SingleOrDefaultAsync(p => p.FairId == fair, cancellationToken);
        var window = await db.MediaPilotWindows.AsNoTracking().Where(w => w.FairId == fair && w.ClosedAt == null)
            .Select(w => (Guid?)w.Id).SingleOrDefaultAsync(cancellationToken);
        return new MediaPilotState(query.FairId, window, window is not null, pilot?.NoticesEnabled ?? false, pilot?.PublicEnabled ?? false);
    }

    public async Task<ErrorOr<MediaPilotState>> Handle(GetMediaPilotWindowQuery query, CancellationToken cancellationToken)
    {
        var window = await db.MediaPilotWindows.AsNoTracking().SingleOrDefaultAsync(w => w.Id == query.WindowId && w.ClosedAt == null, cancellationToken);
        return window is null ? Error.Forbidden("Media.PilotClosed", "Le pilote est suspendu.") :
            await Handle(new GetMediaPilotQuery(window.FairId.Value), cancellationToken);
    }
}
