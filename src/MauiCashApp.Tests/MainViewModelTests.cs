using System.Globalization;
using ShopAppVpd.Apis.Enums;
using ShopAppVpd.Apis.Responses;
using ShopAppVpd.Dtos;
using ShopAppVpd.Interfaces;
using ShopAppVpd.Services.Responses;
using ShopAppVpd.ViewModels;

namespace ShopAppVpd.Tests;

public sealed class MainViewModelTests
{
    [Fact]
    public void ApplyFilter_DisabledProduct_ExcludedFromCashierList()
    {
        var availableProduct = CreateProduct(
            Guid.Parse("11111111-1111-1111-1111-111111111111"),
            "Boisson disponible",
            isAvailable: true);
        var disabledProduct = CreateProduct(
            Guid.Parse("22222222-2222-2222-2222-222222222222"),
            "Produit désactivé",
            isAvailable: false);
        var viewModel = new MainViewModel(new StubProductService([availableProduct, disabledProduct]));

        Assert.Collection(viewModel.FilteredProducts, product => Assert.Equal(availableProduct.Id, product.Id));
    }

    [Fact]
    public void SelectingLivres_ShowsOnlyAvailableBooks()
    {
        var drink = CreateProduct(Guid.NewGuid(), "Boisson disponible", isAvailable: true);
        var book = CreateProduct(Guid.NewGuid(), "Livre disponible", isAvailable: true, ProductSection.Book, 2.00);
        var disabledBook = CreateProduct(Guid.NewGuid(), "Livre désactivé", isAvailable: false, ProductSection.Book);
        var viewModel = new MainViewModel(new StubProductService([drink, book, disabledBook]));

        viewModel.SetSelectedCategoryCommand.Execute(ShopAppVpd.Constants.Categories.Livres);

        Assert.Equal(["Livre disponible"], viewModel.FilteredProducts.Select(product => product.Name));
    }

    [Fact]
    public void AddingBook_TotalIncludesBookAndBuvetteProducts()
    {
        var drink = CreateProduct(Guid.NewGuid(), "Boisson", isAvailable: true, ProductSection.Bar, 3.00);
        var book = CreateProduct(Guid.NewGuid(), "Livre", isAvailable: true, ProductSection.Book, 2.00);
        var viewModel = new MainViewModel(new StubProductService([drink, book]));

        viewModel.AddToCartCommand.Execute(drink);
        viewModel.AddToCartCommand.Execute(book);

        Assert.Equal(5.00, viewModel.CartTotal, precision: 2);
    }

    [Fact]
    public void AddingSameBookTwice_IncreasesQuantityInsteadOfAddingLine()
    {
        var book = CreateProduct(Guid.NewGuid(), "Livre", isAvailable: true, ProductSection.Book, 2.00);
        var viewModel = new MainViewModel(new StubProductService([book]));

        viewModel.AddToCartCommand.Execute(book);
        viewModel.AddToCartCommand.Execute(book);

        var line = Assert.Single(viewModel.ShoppedProducts);
        Assert.Equal(2, line.Quantity);
        Assert.Equal(4.00, viewModel.CartTotal, precision: 2);
    }

    [Fact]
    public void LivresEmptyState_ShownOnlyWhenLivresSelectedAndNoAvailableBook()
    {
        var drink = CreateProduct(Guid.NewGuid(), "Boisson", isAvailable: true);
        var viewModel = new MainViewModel(new StubProductService([drink]));

        viewModel.SetSelectedCategoryCommand.Execute(ShopAppVpd.Constants.Categories.Buvette);
        Assert.False(viewModel.IsLivresEmptyVisible);

        viewModel.SetSelectedCategoryCommand.Execute(ShopAppVpd.Constants.Categories.Livres);
        Assert.True(viewModel.IsLivresEmptyVisible);
    }

    [Fact]
    public void LivresEmptyState_HiddenWhenABookIsAvailable()
    {
        var book = CreateProduct(Guid.NewGuid(), "Livre", isAvailable: true, ProductSection.Book, 2.00);
        var viewModel = new MainViewModel(new StubProductService([book]));

        viewModel.SetSelectedCategoryCommand.Execute(ShopAppVpd.Constants.Categories.Livres);

        Assert.False(viewModel.IsLivresEmptyVisible);
    }

    [Fact]
    public async Task IsLoading_TrueWhileCatalogueLoads_ThenFalse()
    {
        var service = new PendingProductService();
        var viewModel = new MainViewModel(service);

        Assert.True(viewModel.IsLoading);

        service.Complete(new ProductCatalog([], IsFromCache: false));
        await viewModel.LoadProductsCommand.ExecutionTask!;

        Assert.False(viewModel.IsLoading);
    }

    [Fact]
    public async Task CatalogueLoadedWhileLivresSelected_ShowsBooks()
    {
        var service = new PendingProductService();
        var viewModel = new MainViewModel(service);
        viewModel.SetSelectedCategoryCommand.Execute(ShopAppVpd.Constants.Categories.Livres);

        var book = CreateProduct(Guid.NewGuid(), "Livre", isAvailable: true, ProductSection.Book, 2.00);
        service.Complete(new ProductCatalog([book], IsFromCache: false));
        await viewModel.LoadProductsCommand.ExecutionTask!;

        Assert.Equal(["Livre"], viewModel.FilteredProducts.Select(product => product.Name));
    }

    [Fact]
    public void CatalogueFromCache_SetsOfflineFlag_AndKeepsCachedBooks()
    {
        var book = CreateProduct(Guid.NewGuid(), "Livre", isAvailable: true, ProductSection.Book, 2.00);
        var viewModel = new MainViewModel(new StubProductService([book], isFromCache: true));

        viewModel.SetSelectedCategoryCommand.Execute(ShopAppVpd.Constants.Categories.Livres);

        Assert.True(viewModel.IsCatalogFromCache);
        Assert.Single(viewModel.FilteredProducts);
    }

    [Theory]
    [InlineData(1, 3.00, false)]
    [InlineData(2, 5.00, true)]
    [InlineData(3, 8.00, true)]
    [InlineData(4, 10.00, true)]
    [InlineData(5, 13.00, true)]
    public void AddingBingo_LineAndCartTotalsApplyPromotion(int quantity, double expected, bool promoApplied)
    {
        var bingo = CreateBingo();
        var viewModel = new MainViewModel(new StubProductService([bingo]));

        for (var i = 0; i < quantity; i++)
            viewModel.AddToCartCommand.Execute(bingo);

        var line = Assert.Single(viewModel.ShoppedProducts);
        Assert.Equal(expected, line.Total, precision: 2);
        Assert.Equal(expected, viewModel.CartTotal, precision: 2);
        Assert.Equal(promoApplied, line.HasPromotionApplied);
        Assert.Equal(promoApplied ? "Promo appliquée" : string.Empty, line.PromotionLabel);
    }

    [Fact]
    public void AddingSameProductAgain_NotifiesLineTotalAndPromotion()
    {
        var bingo = CreateBingo();
        var viewModel = new MainViewModel(new StubProductService([bingo]));
        viewModel.AddToCartCommand.Execute(bingo);
        var notified = RecordNotifications(viewModel.ShoppedProducts[0]);

        viewModel.AddToCartCommand.Execute(bingo);

        AssertLineNotified(notified);
    }

    [Fact]
    public void IncreaseAndDecreaseQuantity_UpdateTotalsAndNotify()
    {
        var bingo = CreateBingo();
        var viewModel = new MainViewModel(new StubProductService([bingo]));
        viewModel.AddToCartCommand.Execute(bingo);
        var line = viewModel.ShoppedProducts[0];
        var notified = RecordNotifications(line);

        viewModel.IncreaseQuantityCommand.Execute(line);

        AssertLineNotified(notified);
        Assert.Equal(5.00, viewModel.CartTotal, precision: 2);
        notified.Clear();

        viewModel.DecreaseQuantityCommand.Execute(line);

        AssertLineNotified(notified);
        Assert.Equal(3.00, line.Total, precision: 2);
        Assert.Equal(3.00, viewModel.CartTotal, precision: 2);
        Assert.False(line.HasPromotionApplied);
    }

    [Fact]
    public void CartTotal_DoesNotMixPromotionsBetweenProducts()
    {
        var bingo = CreateBingo();
        var otherBingo = CreateBingo();
        var viewModel = new MainViewModel(new StubProductService([bingo, otherBingo]));

        viewModel.AddToCartCommand.Execute(bingo);
        viewModel.AddToCartCommand.Execute(otherBingo);

        Assert.Equal(6.00, viewModel.CartTotal, precision: 2);
    }

    [Fact]
    public void CachedProductWithoutPromotions_UsesUnitPrice()
    {
        var product = new Product { Id = Guid.NewGuid(), Price = 3.00, PromotionsJson = null! };

        var line = new ShoppedProductViewModel(product, 2);

        Assert.Equal(6.00, line.Total, precision: 2);
        Assert.False(line.HasPromotionApplied);
        Assert.False(product.HasPromotions);
        Assert.Equal(string.Empty, product.PromotionsText);
    }

    [Theory]
    [InlineData("en-US")]
    [InlineData("fr-FR")]
    public void PromotionsText_IsFrenchWhateverTheTabletCulture(string culture)
    {
        var previous = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
            var product = CreateBingo(new(2, 5), new(3, 7.5));

            Assert.True(product.HasPromotions);
            Assert.Equal("2 pour 5,00 €\n3 pour 7,50 €", product.PromotionsText);
        }
        finally
        {
            CultureInfo.CurrentCulture = previous;
        }
    }

    [Fact]
    public void PromotionsText_ShowsTwoSmallestWorthwhileLots()
    {
        // 1 : lot invalide ; 2 pour 7 € : plus cher que l'unité (P5).
        var product = CreateBingo(new(10, 20), new(1, 2), new(2, 7), new(5, 12), new(3, 8));

        Assert.Equal("3 pour 8,00 €\n5 pour 12,00 €", product.PromotionsText);
    }

    [Fact]
    public void LocalCacheSchema_IsUnchanged()
    {
        var columns = new SQLite.TableMapping(typeof(Product)).Columns.Select(column => column.Name);

        Assert.Equal(
            new[] { "Available", "Id", "Index", "Name", "Price", "ProductCategory", "ProductSection", "PromotionsJson", "UrlImage" },
            columns.Order(StringComparer.Ordinal));
    }

    private static Product CreateBingo(params PromotionResponse[] promotions)
    {
        return new Product(new ProductResponse(
            Guid.NewGuid(),
            "Bingo",
            3.00,
            new Uri("https://example.test/bingo.png"),
            ProductCategory.Salt.ToString(),
            ProductSection.Bar.ToString(),
            promotions.Length > 0 ? [.. promotions] : [new PromotionResponse(2, 5.00)],
            0,
            true));
    }

    private static List<string?> RecordNotifications(ShoppedProductViewModel line)
    {
        var notified = new List<string?>();
        line.PropertyChanged += (_, e) => notified.Add(e.PropertyName);
        return notified;
    }

    private static void AssertLineNotified(List<string?> notified)
    {
        Assert.Contains(nameof(ShoppedProductViewModel.Total), notified);
        Assert.Contains(nameof(ShoppedProductViewModel.HasPromotionApplied), notified);
        Assert.Contains(nameof(ShoppedProductViewModel.PromotionLabel), notified);
    }

    private static Product CreateProduct(
        Guid id,
        string name,
        bool isAvailable,
        ProductSection section = ProductSection.Bar,
        double price = 1.50)
    {
        return new Product(new ProductResponse(
            id,
            name,
            price,
            new Uri("https://example.test/product.png"),
            ProductCategory.Salt.ToString(),
            section.ToString(),
            [],
            0,
            isAvailable));
    }

    private sealed class StubProductService(IEnumerable<Product> products, bool isFromCache = false) : IProductService
    {
        public Task<ProductCatalog> GetProductsAsync(CancellationToken cancellationToken)
            => Task.FromResult(new ProductCatalog(products, isFromCache));
    }

    private sealed class PendingProductService : IProductService
    {
        private readonly TaskCompletionSource<ProductCatalog> _completion = new();

        public Task<ProductCatalog> GetProductsAsync(CancellationToken cancellationToken) => _completion.Task;

        public void Complete(ProductCatalog catalog) => _completion.SetResult(catalog);
    }
}
