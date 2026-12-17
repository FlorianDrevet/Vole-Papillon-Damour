using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Domain.BookAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate.Entities;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Infrastructure.Persistence;

namespace Vole_Papillon_Damour.Infrastructure.tests.Persistence;

public sealed class BookIsbndbOtherIsbnRelationTests
{
    private static readonly DateTime Now = new(2026, 12, 17, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task SaveChanges_UpsertsNormalizedOtherIsbnLinksAtomically()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        connection.CreateCollation(
            "Latin1_General_100_CI_AI",
            (left, right) => string.Compare(left, right, StringComparison.OrdinalIgnoreCase));
        await using var context = new TestDbContext(
            new DbContextOptionsBuilder<ProjectDbContext>().UseSqlite(connection).Options);
        await context.Database.EnsureCreatedAsync();

        var source = ParseBookCode("9782070612758");
        var firstRelated = ParseBookCode("9782070363735");
        var secondRelated = ParseBookCode("9782070408504");
        context.Books.Add(Book.Create(source, Now));
        await context.SaveChangesAsync();

        context.BookIsbndbRecords.Add(BookIsbndbRecord.Create(
            source.AsIsbn13(),
            Now,
            otherIsbns: "[{\"isbn\":\" 978-2-0703-6373-5 \",\"binding\":\"poche\"}]"));
        await context.SaveChangesAsync();

        var initialLinks = await context.BookIsbndbOtherIsbnRelations
            .AsNoTracking()
            .Where(relation => relation.SourceIsbn == source)
            .Select(relation => relation.RelatedIsbn)
            .ToArrayAsync();
        initialLinks.Should().Equal(firstRelated);

        context.ChangeTracker.Clear();
        context.BookIsbndbRecords.Update(BookIsbndbRecord.Create(
            source.AsIsbn13(),
            Now.AddMinutes(1),
            otherIsbns: "[{\"isbn\":\"978 2 0704 0850 4\"}]"));
        await context.SaveChangesAsync();

        var updatedLinks = await context.BookIsbndbOtherIsbnRelations
            .AsNoTracking()
            .Where(relation => relation.SourceIsbn == source)
            .Select(relation => relation.RelatedIsbn)
            .ToArrayAsync();
        updatedLinks.Should().Equal(secondRelated);
    }

    private static BookCode ParseBookCode(string value) =>
        BookCode.TryCreate(value, out var code)
            ? code
            : throw new InvalidOperationException($"'{value}' should be a valid test book code.");

    private sealed class TestDbContext(DbContextOptions<ProjectDbContext> options)
        : ProjectDbContext(options)
    {
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<Book>()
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
