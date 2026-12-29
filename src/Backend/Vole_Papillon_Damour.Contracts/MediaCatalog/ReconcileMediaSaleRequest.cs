namespace Vole_Papillon_Damour.Contracts.MediaCatalog;

public sealed record ReconcileMediaSaleRequest(Guid OperationId, Guid EditionId, string Note);
