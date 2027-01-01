using ErrorOr;
using FluentAssertions;
using NSubstitute;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Products.Commands.ReplacePromotions;
using Vole_Papillon_Damour.Application.tests.Common;
using Vole_Papillon_Damour.Domain.ProductAggregate;
using Vole_Papillon_Damour.Domain.ProductAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.tests.Products.Commands;

public class ReplacePromotionsCommandTests
{
    private readonly IProductRepository _productRepository = Substitute.For<IProductRepository>();

    [Fact]
    public async Task Handle_ReplacesAndSavesThePromotions()
    {
        var product = CreateProduct(3);
        product.AddPromotion(new Promotion(3, 8));
        _productRepository.GetByIdAsync(product.Id).Returns(Task.FromResult<Product?>(product));

        var result = await Handle(product.Id, new Promotion(2, 5));

        result.IsError.Should().BeFalse();
        result.Value.Promotions.Should().ContainSingle().Which.DiscountedPrice.Should().Be(5);
        await _productRepository.Received(1).UpdateAsync(product);
    }

    [Fact]
    public async Task Handle_UnknownProduct_ReturnsNotFound()
    {
        var result = await Handle(ProductId.CreateUnique(), new Promotion(2, 5));

        result.FirstError.Type.Should().Be(ErrorType.NotFound);
        result.FirstError.Code.Should().Be("Product.NotFound");
    }

    [Theory]
    [InlineData(3, 2, 6)]
    [InlineData(3, 2, 7)]
    [InlineData(0.1, 3, 0.3)]
    public async Task Handle_LotPriceNotCheaperThanUnits_ReturnsValidationErrorAndSavesNothing(
        double unitPrice, int quantity, double lotPrice)
    {
        var product = CreateProduct(unitPrice);
        _productRepository.GetByIdAsync(product.Id).Returns(Task.FromResult<Product?>(product));

        var result = await Handle(product.Id, new Promotion(quantity, lotPrice));

        result.FirstError.Type.Should().Be(ErrorType.Validation);
        result.FirstError.Code.Should().Be("Promotion.InvalidDiscountedPrice");
        product.Promotions.Should().BeEmpty();
        await _productRepository.DidNotReceive().UpdateAsync(Arg.Any<Product>());
    }

    [Theory]
    [InlineData(2, 5)]
    [InlineData(2, 0.01)]
    [InlineData(10, 19.99)]
    public void Validator_AcceptsValidPromotions(int quantity, double price)
    {
        Validate([new Promotion(quantity, price)]).IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(1, 5)]
    [InlineData(0, 5)]
    [InlineData(-2, 5)]
    [InlineData(2, 0)]
    [InlineData(2, -1)]
    [InlineData(2, 5.001)]
    [InlineData(2, 1e300)]
    [InlineData(2, double.NaN)]
    public void Validator_RejectsInvalidPromotion(int quantity, double price)
    {
        Validate([new Promotion(quantity, price)]).IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validator_AcceptsAnEmptyListAndTenPromotions()
    {
        Validate([]).IsValid.Should().BeTrue();
        Validate(Enumerable.Range(2, 10).Select(quantity => new Promotion(quantity, 1)).ToArray())
            .IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validator_RejectsMissingList_NullLine_DuplicateQuantity_AndMoreThanTen()
    {
        Validate(null).IsValid.Should().BeFalse();
        Validate([null!]).IsValid.Should().BeFalse();
        Validate([new Promotion(2, 5), new Promotion(2, 4)]).IsValid.Should().BeFalse();
        Validate(Enumerable.Range(2, 11).Select(quantity => new Promotion(quantity, 1)).ToArray())
            .IsValid.Should().BeFalse();
    }

    private static FluentValidation.Results.ValidationResult Validate(IReadOnlyList<Promotion>? promotions) =>
        new ReplacePromotionsCommandValidator().Validate(
            new ReplacePromotionsCommand(ProductId.CreateUnique(), promotions));

    private Task<ErrorOr<Application.Products.Common.ProductResult>> Handle(ProductId id, params Promotion[] promotions) =>
        new ReplacePromotionsCommandHandler(TestMapperFactory.Create(), _productRepository)
            .Handle(new ReplacePromotionsCommand(id, promotions), CancellationToken.None);

    private static Product CreateProduct(double price) =>
        Product.Create(
            "Bingo",
            price,
            new Uri("https://cdn.example.test/bingo.png"),
            new ProductSection(ProductSection.ProductSectionEnum.Bingo),
            true,
            Array.Empty<Product>());
}
