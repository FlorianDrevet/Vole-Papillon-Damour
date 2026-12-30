using System.Data;
using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class ChangePreparedMediaCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<ChangePreparedMediaCommand, ErrorOr<Guid>>
{
    public async Task<ErrorOr<Guid>> Handle(ChangePreparedMediaCommand command, CancellationToken ct)
    {
        var note = MediaWrites.Note(command.Note);
        if (command.OperationId == Guid.Empty || command.PreparationId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author) ||
            string.IsNullOrEmpty(note) || note.Length > 500 || command.DestinationFairId == Guid.Empty ||
            (command.DestinationFairId.HasValue != command.NewPreparationId.HasValue) || command.NewPreparationId == Guid.Empty ||
            command.NewPreparationId == command.OperationId || command.NewPreparationId == command.PreparationId ||
            command.OperationId == command.PreparationId)
            return MediaWrites.Invalid("La préparation et un motif sont requis.");

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var prior = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.OperationId, ct);
        if (prior is not null)
        {
            if (prior.Type != MediaMovementType.PreparationCancelled || prior.RelatedMovementId != command.PreparationId ||
                prior.Author != command.Author || prior.Note != note) return MediaWrites.Conflict();
            var child = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m =>
                m.RelatedMovementId == command.PreparationId && m.Type == MediaMovementType.Prepared, ct);
            return child?.Id == command.NewPreparationId && child?.FairId?.Value == command.DestinationFairId
                ? prior.Id : MediaWrites.Conflict();
        }
        var preparation = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.PreparationId, ct);
        if (preparation?.Type != MediaMovementType.Prepared || preparation.EditionId is not { } editionId ||
            preparation.FairId is null || preparation.ScanSessionId is null) return MediaWrites.Missing();
        if (await db.MediaMovements.AnyAsync(m => m.RelatedMovementId == preparation.Id &&
                (m.Type == MediaMovementType.Released || m.Type == MediaMovementType.PreparationCancelled), ct))
            return MediaWrites.Conflict();

        AssoEventsId? destination = null;
        if (command.DestinationFairId is { } fairId)
        {
            destination = AssoEventsId.Create(fairId);
            if (destination == preparation.FairId || !await db.AssoEvents.AnyAsync(f => f.Id == destination && !f.IsCancelled &&
                    f.EventsType == new EventsType(EventsType.EventsTypeEnum.Books), ct))
                return MediaWrites.Invalid("La bourse de destination est invalide.");
        }
        db.MediaMovements.Add(MediaMovement.Create(command.OperationId, preparation.Kind, editionId,
            MediaMovementType.PreparationCancelled, preparation.Quantity, command.Author, clock.UtcNow, note,
            fairId: preparation.FairId, relatedMovementId: preparation.Id));
        if (destination is not null)
            db.MediaMovements.Add(MediaMovement.Create(command.NewPreparationId!.Value, preparation.Kind, editionId,
                MediaMovementType.Prepared, preparation.Quantity, command.Author, clock.UtcNow, note,
                sessionId: preparation.ScanSessionId, fairId: destination, relatedMovementId: preparation.Id));
        try
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return command.OperationId;
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            return MediaWrites.Conflict();
        }
    }
}
