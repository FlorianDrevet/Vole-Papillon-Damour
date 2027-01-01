using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Domain.ProductAggregate;
using Vole_Papillon_Damour.Domain.ProductAggregate.ValueObjects;
using Vole_Papillon_Damour.Infrastructure.Persistence;
using Vole_Papillon_Damour.Infrastructure.Persistence.Repositories;

namespace Vole_Papillon_Damour.Infrastructure.tests.Persistence;

public sealed class ProductRepositoryPromotionsTests
{
    [Fact]
    public async Task ReplacePromotions_WhenSavedAndReloaded_PersistsAdditions()
    {
        await AssertPersistedAsync(
            [],
            [new Promotion(2, 5), new Promotion(5, 12.5)]);
    }

    [Fact]
    public async Task ReplacePromotions_WhenSavedAndReloaded_PersistsChangesKeepingUntouchedLines()
    {
        await AssertPersistedAsync(
            [new Promotion(2, 5), new Promotion(3, 8)],
            [new Promotion(2, 5), new Promotion(3, 7)]);
    }

    [Fact]
    public async Task ReplacePromotions_WhenSavedAndReloaded_PersistsRemovals()
    {
        await AssertPersistedAsync(
            [new Promotion(2, 5), new Promotion(3, 8)],
            [new Promotion(3, 8)]);
        await AssertPersistedAsync(
            [new Promotion(2, 5), new Promotion(3, 8)],
            []);
    }

    private static async Task AssertPersistedAsync(Promotion[] initial, Promotion[] replacement)
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        connection.CreateCollation(
            "Latin1_General_100_CI_AI",
            (left, right) => string.Compare(left, right, StringComparison.OrdinalIgnoreCase));

        var product = Product.Create(
            "Bingo",
            3,
            new Uri("https://cdn.example.test/bingo.png"),
            new ProductSection(ProductSection.ProductSectionEnum.Bingo),
            true,
            Array.Empty<Product>());
        foreach (var promotion in initial)
        {
            product.AddPromotion(new Promotion(promotion.Quantity, promotion.DiscountedPrice));
        }

        await using (var seedContext = await CreateContextAsync(connection))
        {
            seedContext.Products.Add(product);
            await seedContext.SaveChangesAsync();
        }

        await using (var writeContext = await CreateContextAsync(connection))
        {
            var repository = new ProductRepository(writeContext);
            var loaded = (await repository.GetByIdAsync(product.Id))!;
            loaded.Promotions.Should().BeEquivalentTo(initial);

            loaded.ReplacePromotions(replacement);
            await repository.UpdateAsync(loaded);
        }

        await using var readContext = await CreateContextAsync(connection);
        var reloaded = (await new ProductRepository(readContext).GetByIdAsync(product.Id))!;

        reloaded.Promotions.Should().BeEquivalentTo(replacement);
    }

    private static async Task<ProjectDbContext> CreateContextAsync(SqliteConnection connection)
    {
        var options = new DbContextOptionsBuilder<ProjectDbContext>()
            .UseSqlite(connection)
            .Options;
        var context = new TestDbContext(options);
        if (await context.Database.EnsureCreatedAsync())
        {
            // SQLite cannot auto-increment a column of a composite key, unlike the SQL Server
            // identity of Promotions.PromotionId: recreate the table with an auto-incremented id.
            await context.Database.ExecuteSqlRawAsync(
                """
                DROP TABLE "Promotions";
                CREATE TABLE "Promotions" (
                    "PromotionId" INTEGER PRIMARY KEY AUTOINCREMENT,
                    "ProductId" TEXT NOT NULL REFERENCES "Products" ("Id") ON DELETE CASCADE,
                    "Quantity" INTEGER NOT NULL,
                    "DiscountedPrice" REAL NOT NULL);
                """);
        }

        return context;
    }

    private sealed class TestDbContext(DbContextOptions<ProjectDbContext> options)
        : ProjectDbContext(options)
    {
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Vole_Papillon_Damour.Domain.BookAggregate.Book>()
                .Property(book => book.RowVersion)
                .ValueGeneratedNever()
                .IsConcurrencyToken(false);

            foreach (var property in modelBuilder.Model
                         .GetEntityTypes()
                         .SelectMany(entityType => entityType.GetProperties())
                         .Where(property => property.GetColumnType() == "nvarchar(max)"))
            {
                property.SetColumnType("TEXT");
            }
        }
    }
}
