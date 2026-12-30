using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class ChangeMediaStockCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<ChangeMediaStockCommand, ErrorOr<MediaStockChangeResult>>
{
    public async Task<ErrorOr<MediaStockChangeResult>> Handle(ChangeMediaStockCommand command, CancellationToken cancellationToken)
    {
        var note = MediaWrites.Note(command.Note);
        if (command.OperationId == Guid.Empty || command.EditionId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author) ||
            command.Type is not (MediaMovementType.Entry or MediaMovementType.Withdrawal or MediaMovementType.Correction) ||
            command.Quantity is < 0 or > 100_000 || (command.Type != MediaMovementType.Correction && command.Quantity == 0) ||
            (command.Type != MediaMovementType.Entry && note is null) || note?.Length > 500)
            return MediaWrites.Invalid("Le mouvement, la quantité ou le motif sont invalides.");

        var existing = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.OperationId, cancellationToken);
        if (existing is not null)
        {
            var sameQuantity = command.Type == MediaMovementType.Correction
                ? existing.RequestedQuantity == command.Quantity
                : Math.Abs((long)existing.Quantity) == command.Quantity;
            return existing.Type == command.Type && existing.EditionId == command.EditionId && sameQuantity &&
                   existing.Note == note && existing.Author.Value == command.Author.Value &&
                   existing.ScanSessionId?.Value == command.SessionId?.Value && existing.FairId?.Value == command.FairId?.Value
                ? new MediaStockChangeResult(existing.Id, existing.Quantity) : MediaWrites.Conflict();
        }

        if (command.SessionId is not null)
        {
            if (command.Type == MediaMovementType.Correction) return MediaWrites.Invalid("La correction relève de l’administration.");
            var session = await db.ScanSessions.AsNoTracking().SingleOrDefaultAsync(s => s.Id == command.SessionId, cancellationToken);
            if (session is null || session.VolunteerId != command.Author || session.Mode != ScanMode.AvailableNow)
                return Error.Forbidden("Media.Session", "Cette session ne permet pas ce mouvement.");
        }
        if (command.FairId is not null && !await db.AssoEvents.AnyAsync(fair => fair.Id == command.FairId, cancellationToken))
            return MediaWrites.Invalid("La bourse est introuvable.");

        var edition = await db.MediaEditions.AsNoTracking().SingleOrDefaultAsync(e => e.Id == command.EditionId, cancellationToken);
        var stock = await db.MediaStocks.SingleOrDefaultAsync(s => s.EditionId == command.EditionId, cancellationToken);
        if (edition is null || stock is null) return MediaWrites.Missing();
        if (command.ExpectedQuantity is { } expected && expected != stock.Quantity) return MediaWrites.Conflict();
        var delta = command.Type switch
        {
            MediaMovementType.Entry => command.Quantity,
            MediaMovementType.Withdrawal => -command.Quantity,
            _ => command.Quantity - stock.Quantity
        };
        try { stock.ApplyDelta(delta); }
        catch (InvalidOperationException) { return MediaWrites.Conflict(); }

        var movement = MediaMovement.Create(command.OperationId, edition.Kind, edition.Id, command.Type, delta,
            command.Author, clock.UtcNow, note, command.Type == MediaMovementType.Correction ? command.Quantity : null,
            command.SessionId, command.FairId);
        db.MediaMovements.Add(movement);
        return await MediaWrites.SaveAsync(db,
            () => db.MediaMovements.AnyAsync(m => m.Id == command.OperationId, cancellationToken), cancellationToken)
            ? new MediaStockChangeResult(movement.Id, delta) : MediaWrites.Conflict();
    }
}
