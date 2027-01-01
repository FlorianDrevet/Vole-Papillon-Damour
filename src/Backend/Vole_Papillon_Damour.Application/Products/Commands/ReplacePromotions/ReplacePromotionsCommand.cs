using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Application.Products.Common;
using Vole_Papillon_Damour.Domain.ProductAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.Products.Commands.ReplacePromotions;

public sealed record ReplacePromotionsCommand(
    ProductId ProductId,
    IReadOnlyList<Promotion>? Promotions
) : IRequest<ErrorOr<ProductResult>>;
