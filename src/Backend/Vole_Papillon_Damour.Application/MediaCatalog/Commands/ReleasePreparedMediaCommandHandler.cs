using System.Data;
using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class ReleasePreparedMediaCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<ReleasePreparedMediaCommand, ErrorOr<Guid>>
{
    public async Task<ErrorOr<Guid>> Handle(ReleasePreparedMediaCommand command, CancellationToken ct)
    {
        if (command.OperationId == Guid.Empty || command.PreparationId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author))
            return MediaWrites.Invalid("La préparation et son auteur sont requis.");

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var existing = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m =>
            m.RelatedMovementId == command.PreparationId && m.Type == MediaMovementType.Released, ct);
        if (existing is not null)
            return existing.Author == command.Author && existing.Id == command.OperationId ? existing.Id : MediaWrites.Conflict();
        if (await db.MediaMovements.AnyAsync(m => m.RelatedMovementId == command.PreparationId &&
                m.Type == MediaMovementType.PreparationCancelled, ct)) return MediaWrites.Conflict();

        var preparation = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.PreparationId, ct);
        if (preparation?.Type != MediaMovementType.Prepared || preparation.EditionId is not { } editionId || preparation.FairId is null)
            return MediaWrites.Missing();
        if (await db.AssoEvents.AnyAsync(f => f.Id == preparation.FairId && f.IsCancelled, ct))
            return MediaWrites.Invalid("La bourse est annulée.");

        var stock = await db.MediaStocks.SingleOrDefaultAsync(s => s.EditionId == editionId, ct);
        if (stock is null) return MediaWrites.Missing();
        try { stock.ApplyDelta(preparation.Quantity); }
        catch (InvalidOperationException) { return MediaWrites.Conflict(); }

        db.MediaMovements.Add(MediaMovement.Create(command.OperationId, preparation.Kind, editionId,
            MediaMovementType.Released, preparation.Quantity, command.Author, clock.UtcNow,
            fairId: preparation.FairId, relatedMovementId: preparation.Id));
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
