using FluentAssertions;
using NSubstitute;
using Vole_Papillon_Damour.Application.Books.Queries.GetScanCatalogBook;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.BookAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate.Entities;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.tests.Books.Queries;

public sealed class GetScanCatalogBookQueryHandlerTests
{
    [Fact]
    public async Task Handle_WhenInternalCodeExists_ProjectsItWithoutCatalogScanning()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var code = BookCode.CreateInternal("2000000000015");
        var book = Book.CreateWithInternalCode(code, GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        book.RecordAvailableEntry(GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        fixture.Context.Books.Add(book);
        await fixture.AddSettingsAsync();
        await fixture.SaveAsync();

        var handler = CreateHandler(fixture.Context);
        var result = await handler.Handle(
            new GetScanCatalogBookQuery(code.Value),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.GeneratedAt.Should().Be(GetCatalogDeltaQueryHandlerTests.GeneratedAt);
        result.Value.Book.Should().NotBeNull();
        result.Value.Book!.Isbn13.Should().Be(code.Value);
        result.Value.Book.QtyAvailable.Should().Be(1);
        result.Value.Book.FavoriteCount.Should().Be(0);
        result.Value.RelatedBooks.Should().BeNull();
        result.Value.Settings.Should().NotBeNull();
        fixture.Context.ChangeTracker.HasChanges().Should().BeFalse();
    }

    [Fact]
    public async Task Handle_WhenCodeIsAbsent_ReturnsAuthoritativeEmptyLookup()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var handler = CreateHandler(fixture.Context);

        var result = await handler.Handle(
            new GetScanCatalogBookQuery("9782070408504", IncludeRelated: true),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Book.Should().BeNull();
        result.Value.RareBook.Should().BeNull();
        result.Value.RelatedBooks.Should().BeEmpty();
        fixture.Context.ChangeTracker.HasChanges().Should().BeFalse();
    }

    [Fact]
    public async Task Handle_WhenOtherIsbnLinkPointsIntoTarget_ReturnsAsymmetricStrongSibling()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        const string targetIsbn = "9782070363735";
        const string candidateIsbn = "9782070612758";
        var target = await fixture.AddBookAsync(targetIsbn, GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        var candidate = await fixture.AddBookAsync(candidateIsbn, GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        Isbn13.TryCreate(candidateIsbn, out var candidateCode).Should().BeTrue();
        fixture.Context.BookIsbndbRecords.Add(BookIsbndbRecord.Create(
            candidateCode,
            GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1),
            otherIsbns: "[{\"isbn\":\"978-2-0703-6373-5\"}]"));
        fixture.Context.BookIsbndbOtherIsbnRelations.Add(
            new BookIsbndbOtherIsbnRelation(candidate.Id, target.Id));
        await fixture.SaveAsync();

        var result = await CreateHandler(fixture.Context).Handle(
            new GetScanCatalogBookQuery(targetIsbn, IncludeRelated: true),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.RelatedBooks.Should().ContainSingle(book => book.Isbn13 == candidateIsbn);
        result.Value.RelatedBooks!.Single().OtherIsbns.Should().Contain("978-2-0703-6373-5");
    }

    [Fact]
    public async Task Handle_WhenRelatedEditionCandidatesExceedLimit_ReturnsNullForLocalFallback()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        const string workId = "/works/OL123456W";
        var updatedAt = GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1);
        BookCode.TryCreate("9782070363735", out var targetCode).Should().BeTrue();
        var target = Book.Create(targetCode, updatedAt);
        ApplyWorkId(target, workId, updatedAt);
        fixture.Context.Books.Add(target);

        for (var index = 0; index <= 50; index++)
        {
            var isbn = CreateIsbn13(index);
            if (!Isbn13.TryCreate(isbn, out var siblingIsbn))
            {
                continue;
            }

            var sibling = Book.Create(siblingIsbn, updatedAt);
            ApplyWorkId(sibling, workId, updatedAt);
            fixture.Context.Books.Add(sibling);
        }

        await fixture.SaveAsync();

        var result = await CreateHandler(fixture.Context).Handle(
            new GetScanCatalogBookQuery(targetCode.Value, IncludeRelated: true),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Book.Should().NotBeNull();
        result.Value.RelatedBooks.Should().BeNull();
    }

    private static GetScanCatalogBookQueryHandler CreateHandler(CatalogDeltaTestDbContext context)
    {
        var dateTimeProvider = Substitute.For<IDateTimeProvider>();
        dateTimeProvider.UtcNow.Returns(GetCatalogDeltaQueryHandlerTests.GeneratedAt);
        return new GetScanCatalogBookQueryHandler(context, dateTimeProvider);
    }

    private static void ApplyWorkId(Book book, string workId, DateTime updatedAt)
    {
        book.ApplyAutomaticMetadata(
            new BookMetadataPatch(null, null, null, null, null, null, null, null,
                [BookMetadataField.WorkId], workId),
            BookMetadataSource.OpenLibrary,
            updatedAt,
            rawPayload: null);
    }

    private static string CreateIsbn13(int sequence)
    {
        var body = $"978000000{sequence:000}";
        var sum = body.Select((digit, index) => (digit - '0') * (index % 2 == 0 ? 1 : 3)).Sum();
        return $"{body}{(10 - sum % 10) % 10}";
    }
}
