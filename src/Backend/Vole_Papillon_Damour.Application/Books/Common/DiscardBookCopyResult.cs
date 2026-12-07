namespace Vole_Papillon_Damour.Application.Books.Common;

public sealed record DiscardBookCopyResult(
    string Isbn13,
    int QuantityAvailable,
    Guid MovementId,
    bool AlreadyProcessed);
