namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record MediaSaleResult(Guid MovementId, int Deducted, int Missing);
