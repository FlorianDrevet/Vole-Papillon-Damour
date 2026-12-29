namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaDiscrepancy
{
    public Guid SaleMovementId { get; private set; }
    public MediaKind Kind { get; private set; }
    public int OriginalQuantity { get; private set; }
    public int RemainingQuantity { get; private set; }
    public MediaDiscrepancyStatus Status { get; private set; }
    public Guid? ResolvedEditionId { get; private set; }
    public Guid? ReconciliationMovementId { get; private set; }
    public long Version { get; private set; }

    private MediaDiscrepancy() { }

    public static MediaDiscrepancy? FromSale(MediaMovement sale)
    {
        ArgumentNullException.ThrowIfNull(sale);
        if (sale.Type != MediaMovementType.Sale || sale.RequestedQuantity is null)
            throw new ArgumentException("A sale movement is required.", nameof(sale));
        var missing = sale.RequestedQuantity.Value + sale.Quantity;
        return missing == 0 ? null : new MediaDiscrepancy
        {
            SaleMovementId = sale.Id, Kind = sale.Kind, OriginalQuantity = missing,
            RemainingQuantity = missing, Status = MediaDiscrepancyStatus.Pending
        };
    }

    public void Resolve(Guid editionId, Guid movementId)
    {
        if (Status != MediaDiscrepancyStatus.Pending)
            throw new InvalidOperationException("Only a pending discrepancy can be resolved.");
        if (editionId == Guid.Empty || movementId == Guid.Empty)
            throw new ArgumentException("An edition and a reconciliation movement are required.");
        ResolvedEditionId = editionId;
        ReconciliationMovementId = movementId;
        RemainingQuantity = 0;
        Status = MediaDiscrepancyStatus.Resolved;
        Version = checked(Version + 1);
    }

    public void Void()
    {
        if (Status == MediaDiscrepancyStatus.Voided)
            throw new InvalidOperationException("The discrepancy has already been voided.");
        RemainingQuantity = 0;
        Status = MediaDiscrepancyStatus.Voided;
        Version = checked(Version + 1);
    }
}
