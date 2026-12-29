using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.CheckoutPassageAggregate;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class RecordMediaSaleCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<RecordMediaSaleCommand, ErrorOr<MediaSaleResult>>
{
    public async Task<ErrorOr<MediaSaleResult>> Handle(RecordMediaSaleCommand command, CancellationToken cancellationToken)
    {
        var note = MediaWrites.Note(command.Note);
        if (command.OperationId == Guid.Empty || command.CheckoutPassageId == Guid.Empty || command.EditionId == Guid.Empty ||
            !Enum.IsDefined(command.Kind) || !MediaWrites.ValidAuthor(command.Author) || command.FairId is null ||
            command.Quantity is <= 0 or > 100_000 || note?.Length > 500 ||
            (command.OccurredAt is { } time && time.Kind != DateTimeKind.Utc) ||
            (command.EditionId is null && (!command.AllowDiscrepancy || note is null)))
            return MediaWrites.Invalid("La vente, la bourse ou la description sont invalides.");

        var existing = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == command.OperationId, cancellationToken);
        if (existing is not null)
        {
            var missing = (existing.RequestedQuantity ?? 0) + existing.Quantity;
            return existing.Type == MediaMovementType.Sale && existing.Kind == command.Kind && existing.EditionId == command.EditionId &&
                   existing.RequestedQuantity == command.Quantity && existing.Author.Value == command.Author.Value &&
                   existing.FairId == command.FairId && existing.CheckoutPassageId == command.CheckoutPassageId &&
                   existing.Note == note && (missing == 0 || command.AllowDiscrepancy)
                ? new MediaSaleResult(existing.Id, -existing.Quantity, missing) : MediaWrites.Conflict();
        }

        if (!await db.AssoEvents.AnyAsync(fair => fair.Id == command.FairId, cancellationToken))
            return MediaWrites.Invalid("La bourse est introuvable.");
        MediaStock? stock = null;
        if (command.EditionId is { } editionId)
        {
            var edition = await db.MediaEditions.AsNoTracking().SingleOrDefaultAsync(e => e.Id == editionId, cancellationToken);
            if (edition is null) return MediaWrites.Missing();
            if (edition.Kind != command.Kind) return MediaWrites.Invalid("Le support ne correspond pas à la fiche.");
            stock = await db.MediaStocks.SingleOrDefaultAsync(s => s.EditionId == editionId, cancellationToken);
            if (stock is null) return MediaWrites.Missing();
        }

        var deducted = Math.Min(stock?.Quantity ?? 0, command.Quantity);
        var missingQuantity = command.Quantity - deducted;
        if (missingQuantity > 0 && !command.AllowDiscrepancy) return MediaWrites.Conflict();
        stock?.ApplyDelta(-deducted);
        var newPassage = !await db.CheckoutPassages.AnyAsync(p => p.Id == command.CheckoutPassageId, cancellationToken);
        if (newPassage) db.CheckoutPassages.Add(CheckoutPassage.OpenFromSale(command.CheckoutPassageId, clock.UtcNow, clock.UtcNow));
        var movement = MediaMovement.Create(command.OperationId, command.Kind, command.EditionId, MediaMovementType.Sale,
            -deducted, command.Author, command.OccurredAt is { } at && at <= clock.UtcNow ? at : clock.UtcNow, note, command.Quantity, fairId: command.FairId,
            checkoutPassageId: command.CheckoutPassageId);
        db.MediaMovements.Add(movement);
        if (MediaDiscrepancy.FromSale(movement) is { } discrepancy) db.MediaDiscrepancies.Add(discrepancy);
        return await MediaWrites.SaveAsync(db,
            async () => await db.MediaMovements.AnyAsync(m => m.Id == command.OperationId, cancellationToken) ||
                        (newPassage && await db.CheckoutPassages.AnyAsync(p => p.Id == command.CheckoutPassageId, cancellationToken)),
            cancellationToken)
            ? new MediaSaleResult(movement.Id, deducted, missingQuantity) : MediaWrites.Conflict();
    }
}
