using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using NSubstitute;
using Vole_Papillon_Damour.Application.Books.Queries.GetCatalogDelta;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Contracts.Books.Responses;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.AssociationSettingsAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate.Entities;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.BookMovementAggregate;
using Vole_Papillon_Damour.Domain.BookMovementAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.CheckoutPassageAggregate;
using Vole_Papillon_Damour.Domain.CheckoutPassageAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.FavoriteBookAggregate;
using Vole_Papillon_Damour.Domain.FairDigestAggregate;
using Vole_Papillon_Damour.Domain.ManualRequestAggregate;
using Vole_Papillon_Damour.Domain.ManualRequestAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MemberSelectionAggregate;
using Vole_Papillon_Damour.Domain.MemberSelectionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.OrderAggregate;
using Vole_Papillon_Damour.Domain.ProductAggregate;
using Vole_Papillon_Damour.Domain.RareBookAggregate;
using Vole_Papillon_Damour.Domain.RareBookAggregate.Entities;
using Vole_Papillon_Damour.Domain.RareBookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;
using Vole_Papillon_Damour.Domain.WatchlistAggregate;
using Vole_Papillon_Damour.Domain.WatchlistAggregate.ValueObjects;
using Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

namespace Vole_Papillon_Damour.Application.tests.Books.Queries;

public sealed class GetCatalogDeltaQueryHandlerTests
{
    internal static readonly DateTime GeneratedAt =
        new(2026, 9, 3, 17, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Handle_WhenSinceIsProvided_ReturnsChangedBooksAndCurrentSettings()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var unchanged = await fixture.AddBookAsync(
            "9782070363735",
            GeneratedAt.AddMinutes(-10));
        await fixture.AddBookAsync("9783140464079", GeneratedAt.AddMinutes(-1));
        unchanged.Should().NotBeNull();
        await fixture.AddSettingsAsync();

        var handler = fixture.CreateHandler();
        var result = await handler.Handle(
            new GetCatalogDeltaQuery(GeneratedAt.AddMinutes(-5).ToString("O")),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Should().ContainSingle(book => book.Isbn13 == "9783140464079");
        result.Value.Books.Should().NotContain(book => book.Isbn13 == "9782070363735");
        result.Value.Settings.DuplicateThreshold.Should().Be(7);
        result.Value.NextWatermark.Should().StartWith("v2.");
    }

    [Fact]
    public async Task Handle_CountsMembersAndAnonymousFavoritesAcrossEditionsWithSameWorkId()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var scannedEdition = await fixture.AddBookAsync(
            "9782070363735",
            GeneratedAt.AddMinutes(-1),
            workId: "OL123W");
        var otherEdition = await fixture.AddBookAsync(
            "9783140464079",
            GeneratedAt.AddMinutes(-1),
            workId: "OL123W");
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000010"),
            scannedEdition.Id.Value);
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000011"),
            otherEdition.Id.Value);
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000010"),
            otherEdition.Id.Value);
        await fixture.AddAnonymousFavoriteCountAsync(otherEdition.Id.Value, count: 1);

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single(book => book.Isbn13 == scannedEdition.Id.Value)
            .FavoriteCount.Should().Be(3);
        result.Value.Books.Single(book => book.Isbn13 == otherEdition.Id.Value)
            .FavoriteCount.Should().Be(3);
    }

    [Fact]
    public async Task Handle_KeepsFavoriteCountsSeparateForBooksWithoutWorkIds()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var firstBook = await fixture.AddBookAsync(
            "9782070363735",
            GeneratedAt.AddMinutes(-1));
        var secondBook = await fixture.AddBookAsync(
            "9783140464079",
            GeneratedAt.AddMinutes(-1));
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000010"),
            firstBook.Id.Value);
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000011"),
            secondBook.Id.Value);

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single(book => book.Isbn13 == firstBook.Id.Value)
            .FavoriteCount.Should().Be(1);
        result.Value.Books.Single(book => book.Isbn13 == secondBook.Id.Value)
            .FavoriteCount.Should().Be(1);
    }

    [Fact]
    public async Task Handle_WhenFullDeltaContainsInternalCode_ReturnsBookWithoutFavoriteCount()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var internalCode = BookCode.CreateInternalFromSequence(1);
        fixture.Context.Books.Add(Book.CreateWithInternalCode(
            internalCode,
            GeneratedAt.AddMinutes(-1)));
        await fixture.Context.SaveChangesAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Should().ContainSingle(book => book.Isbn13 == internalCode.Value)
            .Which.FavoriteCount.Should().Be(0);
    }

    [Fact]
    public async Task Handle_WhenInternalCodeSharesWorkWithIsbn_DoesNotTreatInternalCodeAsIsbn()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var updatedAt = GeneratedAt.AddMinutes(-1);
        var internalCode = BookCode.CreateInternalFromSequence(2);
        var internalBook = Book.CreateWithInternalCode(internalCode, updatedAt);
        internalBook.ApplyAutomaticMetadata(
            new BookMetadataPatch(
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                [BookMetadataField.WorkId],
                "OL123W"),
            BookMetadataSource.OpenLibrary,
            updatedAt,
            rawPayload: null);
        fixture.Context.Books.Add(internalBook);
        var isbnBook = await fixture.AddBookAsync("9782070363735", updatedAt, workId: "OL123W");
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000010"),
            isbnBook.Id.Value);

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single(book => book.Isbn13 == internalCode.Value)
            .FavoriteCount.Should().Be(0);
        result.Value.Books.Single(book => book.Isbn13 == isbnBook.Id.Value)
            .FavoriteCount.Should().Be(1);
    }

    [Fact]
    public async Task Handle_IncrementalDeltaReprojectsBookWhenFavoriteCountChanges()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var scannedEdition = await fixture.AddBookAsync(
            "9782070363735",
            GeneratedAt.AddMinutes(-20),
            workId: "OL123W");
        var favoriteEdition = await fixture.AddBookAsync(
            "9783140464079",
            GeneratedAt.AddMinutes(-20),
            workId: "OL123W");
        var initial = await fixture.CreateHandler(GeneratedAt.AddMinutes(-10)).Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);
        initial.IsError.Should().BeFalse();

        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000010"),
            favoriteEdition.Id.Value);
        favoriteEdition.RecordFavoriteCountChanged(GeneratedAt.AddMinutes(-5));
        await fixture.SaveAsync();
        var incremental = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(initial.Value.NextWatermark),
            CancellationToken.None);

        incremental.IsError.Should().BeFalse();
        incremental.Value.Books.Should().HaveCount(2);
        incremental.Value.Books.Single(resultBook => resultBook.Isbn13 == scannedEdition.Id.Value)
            .FavoriteCount.Should().Be(1);
        incremental.Value.Books.Single(resultBook => resultBook.Isbn13 == favoriteEdition.Id.Value)
            .FavoriteCount.Should().Be(1);
    }

    [Fact]
    public async Task Handle_WhenIsbndbRecordExists_ProjectsWorkDetailsAndOtherEditionIsbns()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        Isbn13.TryCreate("9782070409228", out var isbn13).Should().BeTrue();
        var book = Book.Create(isbn13, GeneratedAt.AddMinutes(-1));
        book.ApplyIsbndbNotice(
            new BookMetadataPatch(
                "Les Misérables",
                "Victor Hugo",
                "Gallimard",
                1862,
                null,
                null,
                null,
                null,
                [BookMetadataField.Title, BookMetadataField.Authors, BookMetadataField.Publisher,
                    BookMetadataField.PublicationYear]),
            GeneratedAt.AddMinutes(-1));
        fixture.Context.Books.Add(book);
        fixture.Context.BookIsbndbRecords.Add(BookIsbndbRecord.Create(
            isbn13,
            GeneratedAt.AddMinutes(-1),
            otherIsbns: """[{"isbn":"9782070612758","binding":"Paperback"}]"""));
        await fixture.Context.SaveChangesAsync();
        var linkedFavoriteEdition = await fixture.AddBookAsync("9782070612758", GeneratedAt.AddMinutes(-1));
        await fixture.AddMemberFavoriteAsync(
            Guid.Parse("00000000-0000-0000-0000-000000000012"),
            linkedFavoriteEdition.Id.Value);
        await fixture.AddBookAsync("9780306406157", GeneratedAt.AddMinutes(-1));

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        var projectedBook = result.Value.Books.Single(item => item.Isbn13 == isbn13.Value);
        projectedBook.WorkKey.Should().Be("MISERABLES|HUGO");
        projectedBook.Publisher.Should().Be("Gallimard");
        projectedBook.PublicationYear.Should().Be(1862);
        projectedBook.OtherIsbns.Should().Equal("9782070612758");
        projectedBook.FavoriteCount.Should().Be(1);
        result.Value.Books.Single(item => item.Isbn13 == "9780306406157").OtherIsbns.Should().BeEmpty();
    }

    [Fact]
    public async Task Handle_WhenEditionIsOnAnActiveWatchlist_ProjectsWantedFlag()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var memberId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000010"));
        await fixture.AddBookAsync("9782070363735", GeneratedAt.AddMinutes(-1));
        await fixture.AddWatchlistAsync(memberId, WatchlistAlertStatus.Active);
        fixture.Context.WatchlistItems.Add(
            WatchlistItem.CreateEdition(
                Guid.Parse("00000000-0000-0000-0000-000000000011"),
                memberId,
                ParseIsbn("9782070363735"),
                GeneratedAt.AddMinutes(-1)));
        await fixture.Context.SaveChangesAsync();

        var handler = fixture.CreateHandler();
        var result = await handler.Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single().IsWanted.Should().BeTrue();
    }

    [Fact]
    public async Task Delta_FullSync_FlagsBooksMatchingSearchingRequests()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var edition = await fixture.AddBookAsync("9782070363735", GeneratedAt.AddMinutes(-1));
        var work = await fixture.AddBookAsync(
            "9783140464079",
            GeneratedAt.AddMinutes(-1),
            workId: "OL123W");
        var foundBook = await fixture.AddBookAsync("9791036377426", GeneratedAt.AddMinutes(-1));
        var givenBook = await fixture.AddBookAsync("9780306406157", GeneratedAt.AddMinutes(-1));
        var requester = await fixture.AddManualRequesterAsync(GeneratedAt.AddMinutes(-10));

        await fixture.AddManualEditionRequestAsync(
            requester.Id,
            edition.Id.Value,
            GeneratedAt.AddMinutes(-9));
        await fixture.AddManualWorkRequestAsync(
            requester.Id,
            "OL123W",
            GeneratedAt.AddMinutes(-8));
        var foundRequest = await fixture.AddManualEditionRequestAsync(
            requester.Id,
            foundBook.Id.Value,
            GeneratedAt.AddMinutes(-7));
        foundRequest.MarkFoundFromStock(
            foundBook.Id.AsIsbn13(),
            null,
            null,
            BookMovementId.CreateUnique(),
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            GeneratedAt.AddMinutes(-6));
        var givenRequest = await fixture.AddManualEditionRequestAsync(
            requester.Id,
            givenBook.Id.Value,
            GeneratedAt.AddMinutes(-5));
        givenRequest.MarkFoundFromStock(
            givenBook.Id.AsIsbn13(),
            null,
            null,
            BookMovementId.CreateUnique(),
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            GeneratedAt.AddMinutes(-4));
        givenRequest.MarkGiven(
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            GeneratedAt.AddMinutes(-3));
        await fixture.SaveAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single(book => book.Isbn13 == edition.Id.Value).IsManuallyRequested.Should().BeTrue();
        result.Value.Books.Single(book => book.Isbn13 == work.Id.Value).IsManuallyRequested.Should().BeTrue();
        result.Value.Books.Single(book => book.Isbn13 == foundBook.Id.Value).IsManuallyRequested.Should().BeFalse();
        result.Value.Books.Single(book => book.Isbn13 == givenBook.Id.Value).IsManuallyRequested.Should().BeFalse();
    }

    [Fact]
    public async Task Delta_Incremental_ReprojectsBooksWhoseManualRequestChanged()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var book = await fixture.AddBookAsync("9782070363735", GeneratedAt.AddMinutes(-60));
        var initial = await fixture.CreateHandler(GeneratedAt.AddMinutes(-30)).Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);
        initial.IsError.Should().BeFalse();

        var requester = await fixture.AddManualRequesterAsync(GeneratedAt.AddMinutes(-20));
        var request = await fixture.AddManualEditionRequestAsync(
            requester.Id,
            book.Id.Value,
            GeneratedAt.AddMinutes(-20));
        var created = await fixture.CreateHandler(GeneratedAt.AddMinutes(-10)).Handle(
            new GetCatalogDeltaQuery(initial.Value.NextWatermark),
            CancellationToken.None);

        created.IsError.Should().BeFalse();
        created.Value.Books.Should().ContainSingle(resultBook => resultBook.Isbn13 == book.Id.Value);
        created.Value.Books.Single().IsManuallyRequested.Should().BeTrue();

        request.MarkFoundFromStock(
            book.Id.AsIsbn13(),
            null,
            null,
            BookMovementId.CreateUnique(),
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            GeneratedAt.AddMinutes(-5));
        await fixture.SaveAsync();
        var found = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(created.Value.NextWatermark),
            CancellationToken.None);

        found.IsError.Should().BeFalse();
        found.Value.Books.Should().ContainSingle(resultBook => resultBook.Isbn13 == book.Id.Value);
        found.Value.Books.Single().IsManuallyRequested.Should().BeFalse();

        request.Cancel(
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            BookMovementId.CreateUnique(),
            GeneratedAt.AddMinutes(1));
        await fixture.SaveAsync();
        var cancelled = await fixture.CreateHandler(GeneratedAt.AddMinutes(2)).Handle(
            new GetCatalogDeltaQuery(found.Value.NextWatermark),
            CancellationToken.None);

        cancelled.IsError.Should().BeFalse();
        cancelled.Value.Books.Should().ContainSingle(resultBook => resultBook.Isbn13 == book.Id.Value);
        cancelled.Value.Books.Single().IsManuallyRequested.Should().BeFalse();
    }

    [Fact]
    public void Delta_Response_HasNoRequesterData()
    {
        typeof(ScanCatalogBookResponse)
            .GetProperties()
            .Select(property => property.Name)
            .Should()
            .NotContain(name =>
                name.Contains("FirstName", StringComparison.OrdinalIgnoreCase) ||
                name.Contains("LastName", StringComparison.OrdinalIgnoreCase) ||
                name.Contains("Phone", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Handle_WhenPublishedRareBookExists_ReturnsItsDetailsAndAvailability()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var book = await fixture.AddBookAsync("9782070363735", GeneratedAt.AddMinutes(-1));
        await fixture.AddRareBookAsync(book);

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single().IsRare.Should().BeTrue();
        result.Value.RareBooks.Should().ContainSingle();
        result.Value.RareBooks.Single().Price.Should().Be(42.50m);
        result.Value.RareBooks.Single().IsAvailable.Should().BeTrue();
        result.Value.RareBooks.Single().Thumbnail.Should().Be(
            new Uri("https://cdn.example.test/rare-books/cover.jpg"));
    }

    [Fact]
    public async Task Handle_WhenPublishedRareBookHasNoIsbn_ReturnsItForOfflineCashier()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        await fixture.AddRareBookWithoutIsbnAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.RareBooks.Should().ContainSingle(rareBook =>
            rareBook.Title == "Livre rare sans ISBN" &&
            rareBook.Isbn13 == null);
    }

    [Fact]
    public async Task Handle_WhenRareBookWasDeleted_ReturnsItsTombstoneForOfflineRemoval()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var deletedId = RareBookId.Create(Guid.Parse("00000000-0000-0000-0000-000000000099"));
        fixture.Context.RareBookTombstones.Add(
            RareBookTombstone.Create(deletedId, GeneratedAt.AddMinutes(-1)));
        await fixture.SaveAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(GeneratedAt.AddMinutes(-5).ToString("O")),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.RemovedRareBookIds.Should().Contain(deletedId.Value);
    }

    [Fact]
    public async Task Handle_WhenRareBookIsUnpublishedAfterWatermark_ReturnsItAsRemoval()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var rareBook = await fixture.AddRareBookWithoutIsbnAsync();
        rareBook.Unpublish(
            GetCatalogDeltaQueryHandlerTests.GeneratedAt,
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")));
        await fixture.SaveAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(GeneratedAt.AddMinutes(-5).ToString("O")),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.RareBooks.Should().BeEmpty();
        result.Value.RemovedRareBookIds.Should().Contain(rareBook.Id.Value);
    }

    [Fact]
    public async Task Handle_WhenBookIsHiddenAfterWatermark_ReturnsItAsRemoval()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var book = await fixture.AddBookAsync(
            "9782070363735",
            GeneratedAt.AddMinutes(-1));
        book.UpdateCatalogVisibility(true, GeneratedAt);
        await fixture.Context.SaveChangesAsync();

        var handler = fixture.CreateHandler();
        var result = await handler.Handle(
            new GetCatalogDeltaQuery(GeneratedAt.AddMinutes(-5).ToString("O")),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Single().IsHidden.Should().BeTrue();
    }

    [Fact]
    public async Task Handle_WhenOfflineSaleHasAnOlderBusinessTimestamp_ReturnsTheBookAfterItsRowVersionChanges()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var book = await fixture.AddBookAsync(
            "9782070363735",
            GeneratedAt.AddMinutes(-10));
        fixture.SetRowVersion(book, [0, 0, 0, 0, 0, 0, 0, 1]);
        await fixture.SaveAsync();

        var handler = fixture.CreateHandler();
        var initial = await handler.Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);
        initial.IsError.Should().BeFalse();

        book.RecordSale(GeneratedAt.AddMinutes(-20));
        fixture.SetRowVersion(book, [0, 0, 0, 0, 0, 0, 0, 2]);
        await fixture.SaveAsync();

        var result = await handler.Handle(
            new GetCatalogDeltaQuery(initial.Value.NextWatermark),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Should().ContainSingle(book => book.Isbn13 == "9782070363735");
    }

    [Fact]
    public async Task Handle_WhenWatchlistStateChangesAfterWatermark_ReprojectsTheVisibleCatalog()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var memberId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000012"));
        await fixture.AddBookAsync("9782070363735", GeneratedAt.AddMinutes(-10));
        await fixture.AddBookAsync("9783140464079", GeneratedAt.AddMinutes(-9));
        var watchlist = Watchlist.Create(memberId, GeneratedAt.AddMinutes(-20));
        watchlist.SuspendAlerts(GeneratedAt.AddMinutes(-8));
        watchlist.ActivateAlerts(GeneratedAt.AddMinutes(-1));
        fixture.Context.Watchlists.Add(watchlist);
        fixture.Context.WatchlistItems.Add(
            WatchlistItem.CreateEdition(
                Guid.Parse("00000000-0000-0000-0000-000000000013"),
                memberId,
                ParseIsbn("9782070363735"),
                GeneratedAt.AddMinutes(-10)));
        await fixture.Context.SaveChangesAsync();

        var handler = fixture.CreateHandler();
        var result = await handler.Handle(
            new GetCatalogDeltaQuery(GeneratedAt.AddMinutes(-5).ToString("O")),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Books.Should().HaveCount(2);
        result.Value.Books.Single(book => book.Isbn13 == "9782070363735").IsWanted.Should().BeTrue();
    }

    [Fact]
    public async Task Handle_AlwaysIncludesTheNextBookFairDatesForOfflineScanMode()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        var nextFair = fixture.AddFair(
            "Bourse de septembre",
            new DateTimeOffset(2026, 9, 14, 9, 0, 0, TimeSpan.FromHours(2)),
            new DateTimeOffset(2026, 9, 14, 18, 0, 0, TimeSpan.FromHours(2)));
        fixture.AddFair(
            "Bingo",
            new DateTimeOffset(2026, 9, 10, 9, 0, 0, TimeSpan.FromHours(2)),
            new DateTimeOffset(2026, 9, 10, 18, 0, 0, TimeSpan.FromHours(2)),
            EventsType.EventsTypeEnum.Bingo);
        await fixture.SaveAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.NextFair.Should().NotBeNull();
        result.Value.NextFair!.Id.Should().Be(nextFair.Id.Value);
        result.Value.NextFair.Name.Should().Be("Bourse de septembre");
        result.Value.NextFair.OpenAt.Should().Be(new DateTimeOffset(2026, 9, 14, 9, 0, 0, TimeSpan.Zero));
        result.Value.NextFair.CloseAt.Should().Be(new DateTimeOffset(2026, 9, 14, 18, 0, 0, TimeSpan.Zero));
    }

    [Fact]
    public async Task Handle_SelectsOnlyOneUpcomingBookFairInTheDatabase()
    {
        await using var fixture = await CatalogDeltaFixture.CreateAsync();
        fixture.AddFair(
            "Bourse passée",
            new DateTimeOffset(2026, 8, 1, 9, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 8, 1, 18, 0, 0, TimeSpan.Zero));
        fixture.AddFair(
            "Bourse suivante",
            new DateTimeOffset(2026, 9, 14, 9, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 9, 14, 18, 0, 0, TimeSpan.Zero));
        await fixture.SaveAsync();

        var result = await fixture.CreateHandler().Handle(
            new GetCatalogDeltaQuery(null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.NextFair!.Name.Should().Be("Bourse suivante");
        fixture.ExecutedCommands
            .Where(command =>
                command.Contains("Executing DbCommand", StringComparison.Ordinal)
                && command.Contains("\"AssoEvents\"", StringComparison.Ordinal))
            .Should().ContainSingle(command => command.Contains("LIMIT 1", StringComparison.Ordinal));
    }

    private static BookCode ParseBookCode(string value) =>

        BookCode.TryCreate(value, out var code) ? code : throw new ArgumentException(value);

    private static Isbn13 ParseIsbn(string value)
    {
        Isbn13.TryCreate(value, out var isbn).Should().BeTrue();
        return isbn;
    }

}

internal sealed class CatalogDeltaFixture : IAsyncDisposable
{
    private readonly SqliteConnection connection;
    private readonly List<string> executedCommands;

    private CatalogDeltaFixture(
        SqliteConnection connection,
        CatalogDeltaTestDbContext context,
        List<string> executedCommands)
    {
        this.connection = connection;
        Context = context;
        this.executedCommands = executedCommands;
    }

    public CatalogDeltaTestDbContext Context { get; }

    public IReadOnlyList<string> ExecutedCommands => executedCommands;

    public static async Task<CatalogDeltaFixture> CreateAsync()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        connection.CreateCollation(
            "Latin1_General_100_CI_AI",
            (left, right) => string.Compare(left, right, StringComparison.OrdinalIgnoreCase));
        var executedCommands = new List<string>();
        var options = new DbContextOptionsBuilder<CatalogDeltaTestDbContext>()
            .UseSqlite(connection)
            .LogTo(executedCommands.Add)
            .Options;
        var context = new CatalogDeltaTestDbContext(options);
        await context.Database.EnsureCreatedAsync();
        executedCommands.Clear();
        return new CatalogDeltaFixture(connection, context, executedCommands);
    }

    public async Task<Book> AddBookAsync(string isbn, DateTime updatedAt, string? workId = null)
    {
        var book = Book.Create(ParseIsbn(isbn), updatedAt);
        if (workId is not null)
        {
            book.ApplyAutomaticMetadata(
                new BookMetadataPatch(
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    [BookMetadataField.WorkId],
                    workId),
                BookMetadataSource.OpenLibrary,
                updatedAt,
                rawPayload: null);
        }

        if (updatedAt == GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1))
        {
            book.RecordAvailableEntry(updatedAt);
        }

        Context.Books.Add(book);
        await Context.SaveChangesAsync();
        return book;
    }

    public async Task<ManualRequester> AddManualRequesterAsync(DateTime consentAt)
    {
        var requester = ManualRequester.Create(
            Guid.NewGuid(),
            "Martin",
            "Jeanne",
            "0612345678",
            consentGiven: true,
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            consentAt);
        Context.ManualRequesters.Add(requester);
        await Context.SaveChangesAsync();
        return requester;
    }

    public async Task<ManualBookRequest> AddManualEditionRequestAsync(
        Guid requesterId,
        string isbn,
        DateTime requestedAt)
    {
        var request = ManualBookRequest.CreateEdition(
            Guid.NewGuid(),
            requesterId,
            ParseIsbn(isbn),
            "Livre demandé",
            null,
            null,
            null,
            requestedAt);
        Context.ManualBookRequests.Add(request);
        await Context.SaveChangesAsync();
        return request;
    }

    public async Task<ManualBookRequest> AddManualWorkRequestAsync(
        Guid requesterId,
        string workId,
        DateTime requestedAt)
    {
        var request = ManualBookRequest.CreateWork(
            Guid.NewGuid(),
            requesterId,
            workId,
            "Livre demandé",
            null,
            null,
            null,
            requestedAt);
        Context.ManualBookRequests.Add(request);
        await Context.SaveChangesAsync();
        return request;
    }

    public async Task AddSettingsAsync()
    {
        var settings = AssociationSettings.Create(
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001")),
            GetCatalogDeltaQueryHandlerTests.GeneratedAt);
        settings.Update(7, 2, 30, 1, 100, 30, 120, 120, 10, settings.UpdatedBy, GetCatalogDeltaQueryHandlerTests.GeneratedAt);
        Context.AssociationSettings.Add(settings);
        await Context.SaveChangesAsync();
    }

    public async Task AddMemberFavoriteAsync(Guid userId, string isbn)
    {
        Context.MemberFavoriteBooks.Add(MemberFavoriteBook.Create(
            UserId.Create(userId),
            ParseIsbn(isbn),
            GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1)));
        await Context.SaveChangesAsync();
    }

    public async Task AddAnonymousFavoriteCountAsync(string isbn, int count)
    {
        var favoriteCount = AnonymousFavoriteCount.Create(
            ParseIsbn(isbn),
            GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        for (var index = 0; index < count; index++)
        {
            favoriteCount.Increment(GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        }

        Context.AnonymousFavoriteCounts.Add(favoriteCount);
        await Context.SaveChangesAsync();
    }

    public async Task AddBookEntryMovementAsync(
        string isbn,
        DateTime occurredAt,
        BookMovementType type = BookMovementType.DirectEntry)
    {
        var parsedIsbn = ParseIsbn(isbn);
        Context.BookMovements.Add(BookMovement.Create(
            BookMovementId.CreateUnique(),
            parsedIsbn,
            type,
            quantity: 1,
            occurredAt,
            occurredAt,
            clockSuspect: false,
            scanSessionId: null,
            volunteerId: null,
            assoEventsId: null,
            note: null,
            clientGestureId: null));
        await Context.SaveChangesAsync();
    }

    public async Task<RareBook> AddRareBookAsync(Book book)
    {
        var volunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001"));
        var rareBook = RareBook.Create(
            book.Title ?? "Livre rare",
            42.50m,
            GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1),
            volunteerId,
            authorMention: book.Authors,
            condition: RareBookCondition.AsNew,
            isbn13: book.Id.AsIsbn13());
        rareBook.Publish(volunteerId, GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        rareBook.AddPhoto(
            RareBookPhoto.Create(
                rareBook.Id,
                new Uri("https://cdn.example.test/rare-books/cover.jpg"),
                "cover.jpg",
                "Première de couverture",
                0,
                "image/jpeg",
                1024,
                GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1),
                volunteerId),
            GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1),
            volunteerId);
        Context.RareBooks.Add(rareBook);
        await Context.SaveChangesAsync();
        return rareBook;
    }

    public async Task<RareBook> AddRareBookWithoutIsbnAsync()
    {
        var volunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001"));
        var rareBook = RareBook.Create(
            "Livre rare sans ISBN",
            18.00m,
            GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1),
            volunteerId,
            condition: RareBookCondition.GoodWithFlaws);
        rareBook.Publish(volunteerId, GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        Context.RareBooks.Add(rareBook);
        await Context.SaveChangesAsync();
        return rareBook;
    }

    public async Task AddWatchlistAsync(UserId memberId, WatchlistAlertStatus status)
    {
        var watchlist = Watchlist.Create(memberId, GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        if (status == WatchlistAlertStatus.Suspended)
        {
            watchlist.SuspendAlerts(GetCatalogDeltaQueryHandlerTests.GeneratedAt.AddMinutes(-1));
        }

        Context.Watchlists.Add(watchlist);
        await Context.SaveChangesAsync();
    }

    public AssoEvents AddFair(
        string name,
        DateTimeOffset start,
        DateTimeOffset end,
        EventsType.EventsTypeEnum eventType = EventsType.EventsTypeEnum.Books)
    {
        var fair = AssoEvents.Create(
            name,
            urlImage: null,
            new EventsType(eventType),
            start,
            end,
            new DateTimeOffset(start.Date, TimeSpan.Zero).AddHours(9),
            new DateTimeOffset(end.Date, TimeSpan.Zero).AddHours(18),
            urlImageMap: null,
            new Adresse(12, "Paris", "Rue des livres", 75001),
            urlRegistration: null,
            parties: [],
            description: "Bourse aux livres");
        Context.AssoEvents.Add(fair);
        return fair;
    }

    public async Task SaveAsync() => await Context.SaveChangesAsync();

    public void SetRowVersion(Book book, byte[] rowVersion)
    {
        Context.Entry(book).Property(nameof(Book.RowVersion)).CurrentValue = rowVersion;
    }

    public GetCatalogDeltaQueryHandler CreateHandler()
    {
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(GetCatalogDeltaQueryHandlerTests.GeneratedAt);
        return new GetCatalogDeltaQueryHandler(Context, clock);
    }

    public GetCatalogDeltaQueryHandler CreateHandler(DateTime generatedAt)
    {
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(generatedAt);
        return new GetCatalogDeltaQueryHandler(Context, clock);
    }

    public async ValueTask DisposeAsync()
    {
        await Context.DisposeAsync();
        await connection.DisposeAsync();
    }

    private static BookCode ParseBookCode(string value) =>

        BookCode.TryCreate(value, out var code) ? code : throw new ArgumentException(value);

    private static Isbn13 ParseIsbn(string value)
    {
        Isbn13.TryCreate(value, out var isbn).Should().BeTrue();
        return isbn;
    }
}

internal sealed class CatalogDeltaTestDbContext(DbContextOptions<CatalogDeltaTestDbContext> options)
    : DbContext(options), IProjectDbContext
{
    public DbSet<Book> Books => Set<Book>();
    public DbSet<BookIsbndbRecord> BookIsbndbRecords => Set<BookIsbndbRecord>();
    public DbSet<BookIsbndbOtherIsbnRelation> BookIsbndbOtherIsbnRelations => Set<BookIsbndbOtherIsbnRelation>();
    public DbSet<BookAnnouncement> BookAnnouncements => Set<BookAnnouncement>();
    public DbSet<Watchlist> Watchlists => Set<Watchlist>();
    public DbSet<WatchlistItem> WatchlistItems => Set<WatchlistItem>();
    public DbSet<AssociationSettings> AssociationSettings => Set<AssociationSettings>();
    public DbSet<AssoEvents> AssoEvents => Set<AssoEvents>();
    public DbSet<RareBook> RareBooks => Set<RareBook>();
    public DbSet<RareBookPhoto> RareBookPhotos => Set<RareBookPhoto>();
    public DbSet<RareBookTombstone> RareBookTombstones => Set<RareBookTombstone>();
    public DbSet<ManualRequester> ManualRequesters => Set<ManualRequester>();
    public DbSet<ManualBookRequest> ManualBookRequests => Set<ManualBookRequest>();
    public DbSet<MemberFavoriteBook> MemberFavoriteBooks => Set<MemberFavoriteBook>();
    public DbSet<AnonymousFavoriteCount> AnonymousFavoriteCounts => Set<AnonymousFavoriteCount>();
    public DbSet<BookMovement> BookMovements => Set<BookMovement>();
    public DbSet<User> Users => Set<User>();
    public DbSet<MemberRecommendationPreference> MemberRecommendationPreferences => Set<MemberRecommendationPreference>();
    public DbSet<FairDigestCampaign> FairDigestCampaigns => Set<FairDigestCampaign>();
    public DbSet<FairDigestDelivery> FairDigestDeliveries => Set<FairDigestDelivery>();
    public DbSet<CheckoutPassage> CheckoutPassages => Set<CheckoutPassage>();
    public DbSet<CheckoutPassageLine> CheckoutPassageLines => Set<CheckoutPassageLine>();
    public DbSet<MemberSelectionItem> MemberSelectionItems => Set<MemberSelectionItem>();

    DbSet<Product> IProjectDbContext.Products => throw new NotSupportedException();
    DbSet<User> IProjectDbContext.Users => Users;
    DbSet<AssoEvents> IProjectDbContext.AssoEvents => AssoEvents;
    DbSet<Order> IProjectDbContext.Orders => throw new NotSupportedException();
    DbSet<BookMovement> IProjectDbContext.BookMovements => BookMovements;
    DbSet<BookIsbndbRecord> IProjectDbContext.BookIsbndbRecords => BookIsbndbRecords;
    DbSet<BookIsbndbOtherIsbnRelation> IProjectDbContext.BookIsbndbOtherIsbnRelations =>
        BookIsbndbOtherIsbnRelations;
    DbSet<ScanSession> IProjectDbContext.ScanSessions => throw new NotSupportedException();
    DbSet<UserAlertHistory> IProjectDbContext.UserAlertHistories => throw new NotSupportedException();
    DbSet<EmailBounceEvent> IProjectDbContext.EmailBounceEvents => throw new NotSupportedException();
    DbSet<RareBook> IProjectDbContext.RareBooks => RareBooks;
    DbSet<RareBookPhoto> IProjectDbContext.RareBookPhotos => RareBookPhotos;
    DbSet<RareBookTombstone> IProjectDbContext.RareBookTombstones => RareBookTombstones;
    DbSet<ManualRequester> IProjectDbContext.ManualRequesters => ManualRequesters;
    DbSet<ManualBookRequest> IProjectDbContext.ManualBookRequests => ManualBookRequests;
    DbSet<MemberFavoriteBook> IProjectDbContext.MemberFavoriteBooks => MemberFavoriteBooks;
    DbSet<AnonymousFavoriteCount> IProjectDbContext.AnonymousFavoriteCounts => AnonymousFavoriteCounts;
    DbSet<MemberRecommendationPreference> IProjectDbContext.MemberRecommendationPreferences => MemberRecommendationPreferences;
    DbSet<FairDigestCampaign> IProjectDbContext.FairDigestCampaigns => FairDigestCampaigns;
    DbSet<FairDigestDelivery> IProjectDbContext.FairDigestDeliveries => FairDigestDeliveries;
    DbSet<CheckoutPassage> IProjectDbContext.CheckoutPassages => CheckoutPassages;
    DbSet<CheckoutPassageLine> IProjectDbContext.CheckoutPassageLines => CheckoutPassageLines;
    DbSet<MemberSelectionItem> IProjectDbContext.MemberSelectionItems => MemberSelectionItems;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfiguration(new BookGenreConfiguration());
        modelBuilder.ApplyConfiguration(new BookPhotoConfiguration());
        modelBuilder.ApplyConfiguration(new BookIsbndbOtherIsbnRelationConfiguration());
        Vole_Papillon_Damour.Application.Common.Persistence.RowVersionQueries.Register(modelBuilder);
        modelBuilder.ApplyConfiguration(new ManualRequesterConfiguration());
        modelBuilder.ApplyConfiguration(new ManualBookRequestConfiguration());
        modelBuilder.Entity<MemberFavoriteBook>(builder =>
        {
            builder.HasKey(favorite => new { favorite.UserId, favorite.Isbn13 });
            builder.Property(favorite => favorite.UserId)
                .HasConversion(userId => userId.Value, value => UserId.Create(value));
            builder.Property(favorite => favorite.Isbn13)
                .HasConversion(isbn => isbn.Value, value => ParseBookCode(value));
        });
        modelBuilder.Entity<AnonymousFavoriteCount>(builder =>
        {
            builder.Ignore(favorite => favorite.Isbn13);
            builder.HasKey(favorite => favorite.Id);
            builder.Property(favorite => favorite.Id)
                .HasColumnName("Isbn13")
                .ValueGeneratedNever()
                .HasConversion(isbn => isbn.Value, value => ParseBookCode(value));
        });
        modelBuilder.Entity<User>(builder =>
        {
            builder.HasKey(user => user.Id);
            builder.Property(user => user.Id)
                .HasConversion(userId => userId.Value, value => UserId.Create(value));
            builder.Ignore(user => user.Password);
            builder.Ignore(user => user.Salt);
            builder.Ignore(user => user.Role);
            builder.Ignore(user => user.Name);
            builder.Ignore(user => user.CreatedAt);
            builder.Ignore(user => user.LastSeenAt);
            builder.Ignore(user => user.AnonymizedAt);
        });
        modelBuilder.Entity<MemberRecommendationPreference>(builder =>
        {
            builder.HasKey(preference => preference.UserId);
            builder.Property(preference => preference.UserId)
                .HasConversion(userId => userId.Value, value => UserId.Create(value));
        });
        modelBuilder.Entity<FairDigestCampaign>(builder =>
        {
            builder.HasKey(campaign => campaign.Id);
            builder.Ignore(campaign => campaign.CampaignId);
            builder.Property(campaign => campaign.AssoEventsId)
                .HasConversion(id => id.Value, value => AssoEventsId.Create(value));
            builder.Property(campaign => campaign.SuspendedBy)
                .HasConversion(
                    (UserId? userId) => userId == null ? (Guid?)null : userId.Value,
                    (Guid? value) => value.HasValue ? UserId.Create(value.Value) : null);
        });
        modelBuilder.Entity<FairDigestDelivery>(builder =>
        {
            builder.HasKey(delivery => new { delivery.CampaignId, delivery.UserId });
            builder.Property(delivery => delivery.UserId)
                .HasConversion(userId => userId.Value, value => UserId.Create(value));
            builder.Property(delivery => delivery.Status).HasConversion<byte>();
        });
        modelBuilder.Entity<CheckoutPassage>(builder =>
        {
            builder.HasKey(passage => passage.Id);
            builder.Property(passage => passage.UserId)
                .HasConversion(
                    (UserId? userId) => userId == null ? (Guid?)null : userId.Value,
                    (Guid? value) => value.HasValue ? UserId.Create(value.Value) : null);
            builder.Property(passage => passage.Status).HasConversion<byte>();
            builder.Ignore(passage => passage.AssociatedByVolunteerId);
            builder.Ignore(passage => passage.DissociatedByUserId);
        });
        modelBuilder.Entity<CheckoutPassageLine>(builder =>
        {
            builder.HasKey(line => line.Id);
            builder.Property(line => line.Isbn13)
                .HasConversion(new ValueConverter<BookCode?, string?>(
                    isbn => isbn == null ? null : isbn.Value.Value,
                    value => value == null ? null : ParseBookCode(value)));
            builder.Ignore(line => line.SaleMovementId);
            builder.Ignore(line => line.RareBookId);
            builder.Ignore(line => line.AssoEventsId);
        });
        modelBuilder.Entity<MemberSelectionItem>(builder =>
        {
            builder.HasKey(item => item.Id);
            builder.Property(item => item.UserId)
                .HasConversion(userId => userId.Value, value => UserId.Create(value));
            builder.Property(item => item.Isbn13)
                .HasConversion(new ValueConverter<BookCode?, string?>(
                    isbn => isbn == null ? null : isbn.Value.Value,
                    value => value == null ? null : ParseBookCode(value)));
            builder.Ignore(item => item.RareBookId);
            builder.Property(item => item.Status).HasConversion<byte>();
        });
        modelBuilder.Entity<BookMovement>(builder =>
        {
            builder.HasKey(movement => movement.Id);
            builder.Property(movement => movement.Id)
                .ValueGeneratedNever()
                .HasConversion(id => id.Value, value => BookMovementId.Create(value));
            builder.Property(movement => movement.Isbn13)
                .HasConversion(isbn => isbn.Value, value => ParseBookCode(value));
            builder.Property(movement => movement.Type).HasConversion<byte>();
            builder.Ignore(movement => movement.ScanSessionId);
            builder.Ignore(movement => movement.VolunteerId);
            builder.Property(movement => movement.AssoEventsId)
                .HasConversion(new ValueConverter<AssoEventsId?, Guid?>(
                    id => id == null ? null : id.Value,
                    value => value.HasValue ? AssoEventsId.Create(value.Value) : null));
            builder.Ignore(movement => movement.ReversalOfMovementId);
        });
        modelBuilder.Entity<Book>(builder =>
        {
            builder.HasKey(book => book.Id);
            builder.Property(book => book.Id)
                .HasColumnName("Isbn13")
                .ValueGeneratedNever()
                .HasConversion(isbn => isbn.Value, value => ParseBookCode(value));
            builder.Property(book => book.RedirectedToIsbn13)
                .HasConversion(
                    (BookCode? isbn) => isbn.HasValue ? isbn.Value.Value : null,
                    (string? value) => value == null ? (BookCode?)null : ParseIsbn(value));
            builder.Property(book => book.IsbndbCompletedBy)
                .HasConversion(
                    (UserId? userId) => userId == null ? (Guid?)null : userId.Value,
                    (Guid? value) => value.HasValue ? UserId.Create(value.Value) : null);
        });
        modelBuilder.Entity<BookIsbndbRecord>(builder =>
        {
            builder.HasKey(record => record.Isbn13);
            builder.Property(record => record.Isbn13)
                .HasConversion(isbn => isbn.Value, value => ParseIsbn(value));
        });

        modelBuilder.Entity<BookAnnouncement>(builder =>
        {
            builder.HasKey(announcement => announcement.Id);
            builder.Property(announcement => announcement.Id)
                .ValueGeneratedNever()
                .HasConversion(id => id.Value, value => BookAnnouncementId.Create(value));
            builder.Property(announcement => announcement.Isbn13)
                .HasConversion(isbn => isbn.Value, value => ParseBookCode(value));
            builder.Property(announcement => announcement.Status).HasConversion<byte>();
            builder.Property(announcement => announcement.Quantity);
            builder.Ignore(announcement => announcement.AssoEventsId);
            builder.Ignore(announcement => announcement.CreatedAt);
            builder.Ignore(announcement => announcement.ReleasedAt);
            builder.Ignore(announcement => announcement.ScanSessionId);
            builder.Ignore(announcement => announcement.ClientGestureId);
        });

        modelBuilder.Entity<Watchlist>(builder =>
        {
            builder.HasKey(watchlist => watchlist.Id);
            builder.Property(watchlist => watchlist.Id)
                .HasColumnName("UserId")
                .ValueGeneratedNever()
                .HasConversion(id => id.Value, value => UserId.Create(value));
            builder.Property(watchlist => watchlist.AlertStatus).HasConversion<byte>();
            builder.Ignore(watchlist => watchlist.BounceCount);
            builder.Property(watchlist => watchlist.CreatedAt);
            builder.Property(watchlist => watchlist.UpdatedAt);
        });

        modelBuilder.Entity<WatchlistItem>(builder =>
        {
            builder.HasKey(item => item.Id);
            builder.Property(item => item.UserId)
                .HasConversion(id => id.Value, value => UserId.Create(value));
            builder.Property(item => item.Scope).HasConversion<byte>();
            builder.Property(item => item.Isbn13)
                .HasConversion(
                    (BookCode? isbn) => isbn.HasValue ? isbn.Value.Value : null,
                    (string? value) => value == null ? (BookCode?)null : ParseBookCode(value));
            builder.Property(item => item.RareBookId)
                .HasConversion(new ValueConverter<RareBookId?, Guid?>(
                    id => id == null ? null : id.Value,
                    value => value == null ? null : RareBookId.Create(value.Value)));
            builder.Property(item => item.WorkId);
            builder.Property(item => item.AddedAt);
        });

        modelBuilder.Entity<AssociationSettings>(builder =>
        {
            builder.HasKey(settings => settings.Id);
            builder.Property(settings => settings.UpdatedBy)
                .HasConversion(id => id.Value, value => UserId.Create(value));
        });

        modelBuilder.Ignore<Product>();
        modelBuilder.Entity<AssoEvents>(builder =>
        {
            builder.HasKey(assoEvent => assoEvent.Id);
            builder.Property(assoEvent => assoEvent.Id)
                .ValueGeneratedNever()
                .HasConversion(id => id.Value, value => AssoEventsId.Create(value));
            builder.Property(assoEvent => assoEvent.EventsType)
                .HasConversion(
                    type => (int)type.Value,
                    value => new EventsType((EventsType.EventsTypeEnum)value));
            builder.Property(assoEvent => assoEvent.DateStart)
                .HasConversion(new ValueConverter<DateTimeOffset, long>(
                    value => value.UtcDateTime.Ticks,
                    value => new DateTimeOffset(value, TimeSpan.Zero)));
            builder.Property(assoEvent => assoEvent.DateEnd)
                .HasConversion(new ValueConverter<DateTimeOffset?, long?>(
                    value => value.HasValue ? value.Value.UtcDateTime.Ticks : null,
                    value => value.HasValue ? new DateTimeOffset(value.Value, TimeSpan.Zero) : null));
            builder.Property(assoEvent => assoEvent.LiveTheme)
                .HasConversion(
                    theme => (int)theme.Value,
                    value => new LiveTheme((LiveTheme.LiveThemeEnum)value))
                .HasDefaultValueSql("0");
            builder.Ignore(assoEvent => assoEvent.UrlImage);
            builder.Ignore(assoEvent => assoEvent.UrlRegistration);
            builder.Ignore(assoEvent => assoEvent.UrlImageMap);
            builder.Ignore(assoEvent => assoEvent.Adresse);
            builder.Ignore(assoEvent => assoEvent.Description);
            builder.Ignore(assoEvent => assoEvent.BingoHasBeenWon);
            builder.Ignore(assoEvent => assoEvent.CurrentPartieIndex);
            builder.Ignore(assoEvent => assoEvent.Parties);
            builder.Ignore(assoEvent => assoEvent.BingoNumeros);
        });
        modelBuilder.Ignore<Order>();
        modelBuilder.Ignore<ScanSession>();
        modelBuilder.Ignore<UserAlertHistory>();
        modelBuilder.Ignore<EmailBounceEvent>();

        modelBuilder.Entity<RareBook>(builder =>
        {
            builder.Property(book => book.InternalCode).HasConversion(new ValueConverter<BookCode?, string?>(code => code.HasValue ? code.Value.Value : null, value => value == null ? null : BookCode.CreateInternal(value)));
            builder.Property(book => book.Isbn13)
                .HasConversion(new ValueConverter<BookCode?, string?>(
                    isbn => isbn.HasValue ? isbn.Value.Value : null,
                    value => value == null ? null : ParseIsbn(value)));
            builder.HasKey(book => book.Id);
            builder.Property(book => book.Id)
                .ValueGeneratedNever()
                .HasConversion(id => id.Value, value => RareBookId.Create(value));
            builder.Property(book => book.Slug)
                .HasConversion(slug => slug.Value, value => RareBookSlug.Create(value));
            builder.Property(book => book.Condition)
                .HasConversion(
                    condition => (byte)condition.Value,
                    value => new RareBookCondition((RareBookCondition.RareBookConditionEnum)value));
            builder.Property(book => book.Status).HasConversion<byte>();
            builder.Property(book => book.SoldAtFairId)
                .HasConversion(new ValueConverter<AssoEventsId?, Guid?>(
                    id => id == null ? null : id.Value,
                    value => value.HasValue ? AssoEventsId.Create(value.Value) : null));
            builder.Property(book => book.SoldInSessionId)
                .HasConversion(new ValueConverter<ScanSessionId?, Guid?>(
                    id => id == null ? null : id.Value,
                    value => value.HasValue ? ScanSessionId.Create(value.Value) : null));
            builder.Property(book => book.CreatedBy)
                .HasConversion(id => id.Value, value => UserId.Create(value));
            builder.Property(book => book.UpdatedBy)
                .HasConversion(id => id.Value, value => UserId.Create(value));
            builder.Property(book => book.RowVersion).IsConcurrencyToken();
            builder.HasMany(book => book.Photos)
                .WithOne()
                .HasForeignKey(photo => photo.RareBookId)
                .OnDelete(DeleteBehavior.Cascade);
            builder.Metadata.FindNavigation(nameof(RareBook.Photos))!
                .SetPropertyAccessMode(PropertyAccessMode.Field);
        });

        modelBuilder.Entity<RareBookPhoto>(builder =>
        {
            builder.HasKey(photo => photo.Id);
            builder.Property(photo => photo.Id)
                .ValueGeneratedNever()
                .HasConversion(id => id.Value, value => RareBookPhotoId.Create(value));
            builder.Property(photo => photo.RareBookId)
                .HasConversion(id => id.Value, value => RareBookId.Create(value));
            builder.Property(photo => photo.BlobUri)
                .HasConversion(uri => uri.ToString(), value => new Uri(value, UriKind.Absolute));
            builder.Property(photo => photo.UploadedBy)
                .HasConversion(id => id.Value, value => UserId.Create(value));
        });

        modelBuilder.Entity<RareBookTombstone>(builder =>
        {
            builder.HasKey(tombstone => tombstone.RareBookId);
            builder.Property(tombstone => tombstone.DeletedAt);
        });
    }

    private static BookCode ParseBookCode(string value) =>

        BookCode.TryCreate(value, out var code) ? code : throw new ArgumentException(value);

    private static Isbn13 ParseIsbn(string value)
    {
        Isbn13.TryCreate(value, out var isbn).Should().BeTrue();
        return isbn;
    }
}
