using CommunityToolkit.Mvvm.ComponentModel;
using ShopAppVpd.Dtos;
using ShopAppVpd.Services;

namespace ShopAppVpd.ViewModels;

public partial class ShoppedProductViewModel: ObservableObject
{
    public Product Product { get; }
    
    private readonly List<Promotion> _promotions;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Total), nameof(HasPromotionApplied), nameof(PromotionLabel))]
    private int _quantity = 1;

    public double Total => PromotionPricing.ComputeTotal(Product.Price, _promotions, Quantity);

    public bool HasPromotionApplied => (decimal)Total < (decimal)Product.Price * Quantity;

    public string PromotionLabel => HasPromotionApplied ? "Promo appliquée" : string.Empty;

    public ShoppedProductViewModel(Product product, int quantity = 1)
    {
        Product = product;
        _promotions = product.GetPromotions();
        Quantity = quantity;
    }
    
    public void IncrementQuantity()
    {
        Quantity++;
    }
    
    public void DecrementQuantity()
    {
        if (Quantity > 0)
        {
            Quantity--;
        }
    }
}