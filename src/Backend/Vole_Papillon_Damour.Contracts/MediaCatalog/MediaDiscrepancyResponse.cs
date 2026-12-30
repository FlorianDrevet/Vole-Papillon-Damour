using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record MediaDiscrepancyResponse(
    Guid SaleMovementId, MediaKind Kind, Guid? EditionId, Guid? ResolvedEditionId, int OriginalQuantity,
    int RemainingQuantity, MediaDiscrepancyStatus Status, Guid FairId, Guid CheckoutPassageId, string? Note, DateTime OccurredAt);
