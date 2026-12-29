using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed record MediaDiscrepancyView(
    Guid SaleMovementId, MediaKind Kind, Guid? EditionId, Guid? ResolvedEditionId, int OriginalQuantity,
    int RemainingQuantity, MediaDiscrepancyStatus Status, Guid FairId, Guid CheckoutPassageId, string? Note, DateTime OccurredAt);
