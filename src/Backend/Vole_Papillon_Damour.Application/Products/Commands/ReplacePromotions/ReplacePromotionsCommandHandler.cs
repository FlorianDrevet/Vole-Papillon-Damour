using ErrorOr;
using MapsterMapper;
using MediatR;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Products.Common;
using Vole_Papillon_Damour.Domain.Common.Errors;

namespace Vole_Papillon_Damour.Application.Products.Commands.ReplacePromotions;

public sealed class ReplacePromotionsCommandHandler(
    IMapper mapper,
    IProductRepository productRepository)
    : IRequestHandler<ReplacePromotionsCommand, ErrorOr<ProductResult>>
{
    public async Task<ErrorOr<ProductResult>> Handle(
        ReplacePromotionsCommand command,
        CancellationToken cancellationToken)
    {
        var product = await productRepository.GetByIdAsync(command.ProductId);
        if (product is null)
        {
            return Errors.Product.ProductNotFound();
        }

        var promotions = command.Promotions!;
        var unitPrice = (decimal)product.Price;
        if (promotions.Any(promotion => (decimal)promotion.DiscountedPrice >= promotion.Quantity * unitPrice))
        {
            return Errors.Promotion.InvalidDiscountedPrice();
        }

        product.ReplacePromotions(promotions);
        await productRepository.UpdateAsync(product);

        return mapper.Map<ProductResult>(product);
    }
}
