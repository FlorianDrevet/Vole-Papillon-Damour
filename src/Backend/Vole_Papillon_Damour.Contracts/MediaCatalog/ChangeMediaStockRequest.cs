using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record ChangeMediaStockRequest(Guid OperationId, MediaMovementType Type, int Quantity, string? Note, Guid? FairId, int? ExpectedQuantity = null);
