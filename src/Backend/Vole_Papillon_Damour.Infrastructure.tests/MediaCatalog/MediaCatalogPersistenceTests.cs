using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;
using Vole_Papillon_Damour.Infrastructure.Persistence;

namespace Vole_Papillon_Damour.Infrastructure.tests.MediaCatalog;

public sealed class MediaCatalogPersistenceTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Stock_RejectsAConcurrentUpdateOfTheLastCopy()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        connection.CreateCollation("Latin1_General_100_CI_AI", (a, b) => string.Compare(a, b, StringComparison.OrdinalIgnoreCase));
        var options = new DbContextOptionsBuilder<ProjectDbContext>().UseSqlite(connection).Options;
        var author = UserId.CreateUnique();
        var editionId = Guid.NewGuid();
        await using (var seed = new TestContext(options))
        {
            await seed.Database.EnsureCreatedAsync();
            seed.Users.Add(User.CreateFromExternalIdentity(author, "stock-test", "stock@example.test", Now));
            seed.MediaEditions.Add(MediaEdition.CreateDvd(editionId, "Film", new(), author, Now));
            var stock = MediaStock.Create(editionId);
            stock.ApplyDelta(1);
            seed.MediaStocks.Add(stock);
            await seed.SaveChangesAsync();
        }

        await using var first = new TestContext(options);
        await using var second = new TestContext(options);
        var firstStock = await first.MediaStocks.SingleAsync();
        var secondStock = await second.MediaStocks.SingleAsync();
        firstStock.ApplyDelta(-1);
        secondStock.ApplyDelta(-1);
        await first.SaveChangesAsync();
        var staleSave = () => second.SaveChangesAsync();

        await staleSave.Should().ThrowAsync<DbUpdateConcurrencyException>();
        await using var check = new TestContext(options);
        (await check.MediaStocks.AsNoTracking().SingleAsync()).Quantity.Should().Be(0);
    }

    [Fact]
    public void SqlServerModel_ProtectsStockAndAllowsSharedCommercialCodes()
    {
        using var context = new ProjectDbContext(new DbContextOptionsBuilder<ProjectDbContext>()
            .UseSqlServer("Server=(localdb)\\MSSQLLocalDB;Database=MediaModelTests;Trusted_Connection=True").Options);
        var model = context.GetService<IDesignTimeModel>().Model;
        var stock = model.FindEntityType(typeof(MediaStock))!;
        var identifiers = model.FindEntityType(typeof(MediaIdentifier))!;

        stock.FindProperty(nameof(MediaStock.Version))!.IsConcurrencyToken.Should().BeTrue();
        stock.GetCheckConstraints().Should().Contain(c => c.Name == "CK_MediaStocks_Quantity");
        identifiers.GetIndexes().Should().Contain(i => !i.IsUnique &&
            i.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(MediaIdentifier.Gtin) }));
    }

    private sealed class TestContext(DbContextOptions<ProjectDbContext> options) : ProjectDbContext(options)
    {
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            foreach (var property in modelBuilder.Model.GetEntityTypes().SelectMany(entity => entity.GetProperties())
                         .Where(property => property.GetColumnType() == "nvarchar(max)"))
                property.SetColumnType("TEXT");
        }
    }
}
