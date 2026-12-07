namespace Vole_Papillon_Damour.Contracts.Books.Responses;

public sealed record DiscardBookCopyResponse(
    string Isbn13,
    int QuantityAvailable,
    Guid MovementId,
    bool AlreadyProcessed);
