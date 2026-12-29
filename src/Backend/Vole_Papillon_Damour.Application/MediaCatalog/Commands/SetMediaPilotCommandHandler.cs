using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class SetMediaPilotCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<SetMediaPilotCommand, ErrorOr<MediaPilotState>>
{
    public async Task<ErrorOr<MediaPilotState>> Handle(SetMediaPilotCommand command, CancellationToken cancellationToken)
    {
        if (command.FairId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author))
            return MediaWrites.Invalid("Une bourse et un auteur sont requis.");
        var fairId = AssoEventsId.Create(command.FairId);
        if (!await db.AssoEvents.AnyAsync(f => f.Id == fairId && !f.IsCancelled && f.EventsType == new EventsType(EventsType.EventsTypeEnum.Books), cancellationToken))
            return MediaWrites.Invalid("La bourse est introuvable ou annulée.");

        var pilot = await db.MediaPilots.SingleOrDefaultAsync(p => p.FairId == fairId, cancellationToken);
        if (pilot is null)
        {
            pilot = MediaPilot.Create(fairId, command.Author);
            db.MediaPilots.Add(pilot);
        }
        var window = await db.MediaPilotWindows.SingleOrDefaultAsync(w => w.FairId == fairId && w.ClosedAt == null, cancellationToken);
        if (command.InternalEnabled && window is null)
        {
            window = MediaPilotWindow.Open(fairId, clock.UtcNow);
            db.MediaPilotWindows.Add(window);
        }
        else if (!command.InternalEnabled && window is not null)
        {
            window.Close(clock.UtcNow);
            window = null;
        }
        pilot.Configure(command.NoticesEnabled, command.PublicEnabled, command.Author);
        try { await db.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            return MediaWrites.Conflict();
        }
        return new MediaPilotState(command.FairId, window?.Id, window is not null, pilot.NoticesEnabled, pilot.PublicEnabled);
    }
}
