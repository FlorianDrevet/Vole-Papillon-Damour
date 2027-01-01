namespace Vole_Papillon_Damour.Contracts.Product.Requests;

public sealed record ReplacePromotionsRequest(IReadOnlyList<ReplacePromotionRequest>? Promotions);

public sealed record ReplacePromotionRequest(int Quantity, double DiscountedPrice);
