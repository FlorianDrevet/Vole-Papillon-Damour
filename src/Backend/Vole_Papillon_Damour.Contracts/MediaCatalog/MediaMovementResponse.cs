using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record MediaMovementResponse(
    Guid Id, MediaKind Kind, Guid? EditionId, MediaMovementType Type, int Quantity, int? RequestedQuantity,
    Guid AuthorId, DateTime OccurredAt, string? Note, Guid? SessionId, Guid? FairId, Guid? CheckoutPassageId,
    Guid? RelatedMovementId, string? EditionTitle = null, string? FairName = null);
