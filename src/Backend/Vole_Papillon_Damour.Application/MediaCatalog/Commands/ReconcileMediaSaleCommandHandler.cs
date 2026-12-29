using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class ReconcileMediaSaleCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<ReconcileMediaSaleCommand, ErrorOr<Guid>>
{
    public async Task<ErrorOr<Guid>> Handle(ReconcileMediaSaleCommand command, CancellationToken cancellationToken)
    {
        var note = MediaWrites.Note(command.Note);
        if (command.OperationId == Guid.Empty || command.SaleMovementId == Guid.Empty || command.EditionId == Guid.Empty ||
            !MediaWrites.ValidAuthor(command.Author) || note is null || note.Length > 500)
            return MediaWrites.Invalid("Une fiche, une vente et un motif sont requis.");

        var existing = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.OperationId, cancellationToken);
        if (existing is not null)
            return existing.Type == MediaMovementType.Reconciliation && existing.RelatedMovementId == command.SaleMovementId &&
                   existing.EditionId == command.EditionId && existing.Note == note && existing.Author.Value == command.Author.Value
                ? existing.Id : MediaWrites.Conflict();

        var discrepancy = await db.MediaDiscrepancies.SingleOrDefaultAsync(d => d.SaleMovementId == command.SaleMovementId, cancellationToken);
        var sale = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.SaleMovementId, cancellationToken);
        if (discrepancy is null || sale?.Type != MediaMovementType.Sale) return MediaWrites.Missing();
        if (discrepancy.Status != MediaDiscrepancyStatus.Pending ||
            (sale.EditionId.HasValue && sale.EditionId != command.EditionId)) return MediaWrites.Conflict();
        var edition = await db.MediaEditions.AsNoTracking().SingleOrDefaultAsync(e => e.Id == command.EditionId, cancellationToken);
        var stock = await db.MediaStocks.SingleOrDefaultAsync(s => s.EditionId == command.EditionId, cancellationToken);
        if (edition is null || stock is null) return MediaWrites.Missing();
        if (edition.Kind != discrepancy.Kind) return MediaWrites.Invalid("Le support ne correspond pas à la vente.");
        if (stock.Quantity < discrepancy.RemainingQuantity) return MediaWrites.Conflict();

        var quantity = discrepancy.RemainingQuantity;
        stock.ApplyDelta(-quantity);
        var movement = MediaMovement.Create(command.OperationId, edition.Kind, edition.Id, MediaMovementType.Reconciliation,
            -quantity, command.Author, clock.UtcNow, note, sessionId: sale.ScanSessionId, fairId: sale.FairId,
            checkoutPassageId: sale.CheckoutPassageId, relatedMovementId: sale.Id);
        db.MediaMovements.Add(movement);
        discrepancy.Resolve(edition.Id, movement.Id);
        return await MediaWrites.SaveAsync(db,
            () => db.MediaMovements.AnyAsync(m => m.Id == command.OperationId ||
                (m.RelatedMovementId == command.SaleMovementId && m.Type == MediaMovementType.Reconciliation), cancellationToken),
            cancellationToken) ? movement.Id : MediaWrites.Conflict();
    }
}
