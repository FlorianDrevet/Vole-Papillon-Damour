using ShopAppVpd.Dtos;

namespace ShopAppVpd.Services;

public static class PromotionPricing
{
    /// <summary>
    /// Total le moins cher d'une ligne : chaque lot autant de fois que voulu, le reste au prix unitaire.
    /// Calcul en decimal ; les promotions invalides (quantité &lt; 2 ou prix &lt;= 0) sont ignorées.
    /// </summary>
    public static double ComputeTotal(double unitPrice, IEnumerable<Promotion> promotions, int quantity)
    {
        if (quantity <= 0)
            return 0;

        var unit = (decimal)unitPrice;
        var lots = promotions
            .Where(p => p is { Quantity: >= 2, DiscountedPrice: > 0 })
            .Select(p => (p.Quantity, Price: (decimal)p.DiscountedPrice))
            .ToArray();

        // best[n] = prix le moins cher pour n articles.
        var best = new decimal[quantity + 1];
        for (var n = 1; n <= quantity; n++)
        {
            best[n] = best[n - 1] + unit;
            foreach (var lot in lots)
            {
                if (lot.Quantity <= n)
                    best[n] = Math.Min(best[n], best[n - lot.Quantity] + lot.Price);
            }
        }

        return (double)best[quantity];
    }
}
