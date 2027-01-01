using ShopAppVpd.Dtos;
using ShopAppVpd.Services;

namespace ShopAppVpd.Tests;

public sealed class PromotionPricingTests
{
    private static readonly Promotion[] Bingo = [new(2, 5)];

    [Theory]
    [InlineData(0, 0)]
    [InlineData(1, 3)]
    [InlineData(2, 5)]
    [InlineData(3, 8)]
    [InlineData(4, 10)]
    [InlineData(5, 13)]
    public void ComputeTotal_AppliesPromotionAsOftenAsPossible(int quantity, double expected)
    {
        Assert.Equal(expected, PromotionPricing.ComputeTotal(3, Bingo, quantity));
    }

    [Theory]
    [InlineData(4, 9)]
    [InlineData(6, 14)]
    public void ComputeTotal_PicksCheapestCombination(int quantity, double expected)
    {
        // 4 : 2 x (2 pour 4,50) bat 3 pour 7 + 1 ; 6 : 2 x (3 pour 7) bat 3 x (2 pour 4,90).
        Promotion[] promotions = quantity == 4 ? [new(2, 4.5), new(3, 7)] : [new(2, 4.9), new(3, 7)];

        Assert.Equal(expected, PromotionPricing.ComputeTotal(3, promotions, quantity));
    }

    [Fact]
    public void ComputeTotal_IgnoresLotDearerThanUnitPrice()
    {
        Assert.Equal(4, PromotionPricing.ComputeTotal(2, Bingo, 2));
    }

    [Fact]
    public void ComputeTotal_DecimalPrices_HaveNoRoundingDrift()
    {
        Assert.Equal(0.3, PromotionPricing.ComputeTotal(0.1, [], 3));
        Assert.Equal(3.2, PromotionPricing.ComputeTotal(1.1, [new Promotion(2, 2.1)], 3));
    }

    [Fact]
    public void ComputeTotal_IgnoresInvalidPromotions()
    {
        Promotion[] invalid = [new(1, 0.5), new(0, 1), new(-2, 1), new(2, 0), new(2, -5), null!];

        Assert.Equal(6, PromotionPricing.ComputeTotal(3, invalid, 2));
    }

    [Fact]
    public void ComputeTotal_NegativeQuantity_IsZero()
    {
        Assert.Equal(0, PromotionPricing.ComputeTotal(3, Bingo, -1));
    }
}
