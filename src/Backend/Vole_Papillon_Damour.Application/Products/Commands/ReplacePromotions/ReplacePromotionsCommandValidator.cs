using FluentValidation;
using Vole_Papillon_Damour.Domain.ProductAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.Products.Commands.ReplacePromotions;

public sealed class ReplacePromotionsCommandValidator : AbstractValidator<ReplacePromotionsCommand>
{
    private const int MaxPromotionsPerProduct = 10;
    // Keeps the conversion to decimal safe.
    private const double MaxDiscountedPrice = 1_000_000;

    public ReplacePromotionsCommandValidator()
    {
        RuleFor(x => x.ProductId)
            .NotEmpty();
        RuleFor(x => x.Promotions)
            .Cascade(CascadeMode.Stop)
            .NotNull()
            .Must(promotions => promotions!.Count <= MaxPromotionsPerProduct)
            .WithMessage($"A product cannot have more than {MaxPromotionsPerProduct} promotions.")
            .Must(promotions => promotions!.All(promotion => promotion is not null))
            .WithMessage("A promotion cannot be null.")
            .Must(promotions => promotions!.DistinctBy(promotion => promotion.Quantity).Count() == promotions!.Count)
            .WithMessage("Only one promotion is allowed per quantity.");
        RuleForEach(x => x.Promotions)
            .ChildRules(promotion =>
            {
                promotion.RuleFor(x => x.Quantity)
                    .GreaterThanOrEqualTo(2);
                promotion.RuleFor(x => x.DiscountedPrice)
                    .Must(BeAValidPrice)
                    .WithMessage("The discounted price must be positive with at most two decimals.");
            });
    }

    private static bool BeAValidPrice(double price)
    {
        if (!(price > 0 && price <= MaxDiscountedPrice))
        {
            return false;
        }

        var value = (decimal)price;
        return value > 0 && decimal.Round(value, 2) == value;
    }
}
