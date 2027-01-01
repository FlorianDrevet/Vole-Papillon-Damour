using FluentAssertions;
using Vole_Papillon_Damour.Domain.ProductAggregate;
using Vole_Papillon_Damour.Domain.ProductAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.tests.ProductAggregateTests;

public sealed class ProductPromotionsTests
{
    [Fact]
    public void ReplacePromotions_KeepsIdenticalLinesAndReplacesTheOthers()
    {
        var product = CreateProduct();
        var kept = new Promotion(2, 5);
        product.AddPromotion(kept);
        product.AddPromotion(new Promotion(3, 8));
        product.AddPromotion(new Promotion(4, 10));

        product.ReplacePromotions([new Promotion(2, 5), new Promotion(3, 7), new Promotion(6, 14)]);

        product.Promotions.Should().BeEquivalentTo(
            new[] { new Promotion(2, 5), new Promotion(3, 7), new Promotion(6, 14) });
        product.Promotions.Single(promotion => promotion.Quantity == 2).Should().BeSameAs(kept);
    }

    [Fact]
    public void ReplacePromotions_WithAnEmptyList_RemovesEverything()
    {
        var product = CreateProduct();
        product.AddPromotion(new Promotion(2, 5));

        product.ReplacePromotions([]);

        product.Promotions.Should().BeEmpty();
    }

    private static Product CreateProduct() =>
        Product.Create(
            "Bingo",
            3,
            new Uri("https://cdn.example.test/bingo.png"),
            new ProductSection(ProductSection.ProductSectionEnum.Bingo),
            true,
            Array.Empty<Product>());
}
