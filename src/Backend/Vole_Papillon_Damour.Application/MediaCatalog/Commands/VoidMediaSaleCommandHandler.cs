using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class VoidMediaSaleCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<VoidMediaSaleCommand, ErrorOr<Guid>>
{
    public async Task<ErrorOr<Guid>> Handle(VoidMediaSaleCommand command, CancellationToken cancellationToken)
    {
        var note = MediaWrites.Note(command.Note);
        if (command.OperationId == Guid.Empty || command.SaleMovementId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author) ||
            note is null || note.Length > 500) return MediaWrites.Invalid("Une vente et un motif sont requis.");

        var existing = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.OperationId, cancellationToken);
        if (existing is not null)
            return existing.Type == MediaMovementType.Reversal && existing.RelatedMovementId == command.SaleMovementId &&
                   existing.Note == note && existing.Author.Value == command.Author.Value
                ? existing.Id : MediaWrites.Conflict();
        var sale = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.SaleMovementId, cancellationToken);
        if (sale?.Type != MediaMovementType.Sale) return MediaWrites.Missing();
        if (await db.MediaMovements.AnyAsync(m => m.RelatedMovementId == sale.Id && m.Type == MediaMovementType.Reversal, cancellationToken))
            return MediaWrites.Conflict();

        var discrepancy = await db.MediaDiscrepancies.SingleOrDefaultAsync(d => d.SaleMovementId == sale.Id, cancellationToken);
        if (discrepancy?.Status == MediaDiscrepancyStatus.Voided) return MediaWrites.Conflict();
        var editionId = sale.EditionId ?? discrepancy?.ResolvedEditionId;
        var restore = -sale.Quantity;
        if (discrepancy?.ReconciliationMovementId is { } reconciliationId)
        {
            var reconciliation = await db.MediaMovements.AsNoTracking().SingleAsync(m => m.Id == reconciliationId, cancellationToken);
            restore -= reconciliation.Quantity;
        }
        if (restore > 0)
        {
            if (editionId is null) return MediaWrites.Conflict();
            var stock = await db.MediaStocks.SingleOrDefaultAsync(s => s.EditionId == editionId.Value, cancellationToken);
            if (stock is null) return MediaWrites.Missing();
            try { stock.ApplyDelta(restore); }
            catch (InvalidOperationException) { return MediaWrites.Conflict(); }
        }
        discrepancy?.Void();
        var movement = MediaMovement.Create(command.OperationId, sale.Kind, editionId, MediaMovementType.Reversal,
            restore, command.Author, clock.UtcNow, note, sessionId: sale.ScanSessionId, fairId: sale.FairId,
            checkoutPassageId: sale.CheckoutPassageId, relatedMovementId: sale.Id);
        db.MediaMovements.Add(movement);
        return await MediaWrites.SaveAsync(db,
            () => db.MediaMovements.AnyAsync(m => m.Id == command.OperationId ||
                (m.RelatedMovementId == sale.Id && m.Type == MediaMovementType.Reversal), cancellationToken), cancellationToken)
            ? movement.Id : MediaWrites.Conflict();
    }
}
