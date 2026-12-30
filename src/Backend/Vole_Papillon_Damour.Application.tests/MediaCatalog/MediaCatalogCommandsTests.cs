using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.MediaCatalog.Commands;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;
using Vole_Papillon_Damour.Infrastructure.Persistence;

namespace Vole_Papillon_Damour.Application.tests.MediaCatalog;

public sealed class MediaCatalogCommandsTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 12, 0, 0, DateTimeKind.Utc);
    private static readonly UserId Author = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001"));
    private static readonly Guid EditionId = Guid.Parse("00000000-0000-0000-0000-000000000002");

    [Fact]
    public async Task Create_AllowsTheSameGtinForDistinctPressings_AndKeepsThemInternal()
    {
        await using var fixture = await Fixture.CreateAsync();
        var handler = new CreateMediaEditionCommandHandler(fixture.Context, fixture.Clock);
        var first = await handler.Handle(new(EditionId, "Album", null, new(DiscSpeed.Rpm33), ["012345678905"], Author), default);
        var second = await handler.Handle(new(Guid.NewGuid(), "Album", null, new(DiscSpeed.Rpm45), ["0012345678905"], Author), default);

        first.IsError.Should().BeFalse();
        second.IsError.Should().BeFalse();
        (await fixture.Context.MediaIdentifiers.Select(item => item.Gtin).Distinct().ToListAsync()).Should().Equal("0012345678905");
        (await fixture.Context.MediaEditions.CountAsync(item => item.Publication == MediaPublication.Internal)).Should().Be(2);
    }

    [Fact]
    public async Task Create_RejectsInvalidCodeAndMixedSupport()
    {
        await using var fixture = await Fixture.CreateAsync();
        var handler = new CreateMediaEditionCommandHandler(fixture.Context, fixture.Clock);

        var invalidCode = await handler.Handle(new(EditionId, "Film", new(), null, ["123"], Author), default);
        var mixed = await handler.Handle(new(EditionId, "Film", new(), new(), [], Author), default);

        invalidCode.IsError.Should().BeTrue();
        mixed.IsError.Should().BeTrue();
        (await fixture.Context.MediaEditions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Create_RejectsCodesReservedForBooks()
    {
        await using var fixture = await Fixture.CreateAsync();
        var create = new CreateMediaEditionCommandHandler(fixture.Context, fixture.Clock);
        var internalCode = BookCode.CreateInternalFromSequence(42).Value;

        (await create.Handle(new(EditionId, "Film", new(), null, ["9782070363735"], Author), default)).IsError.Should().BeTrue();
        (await create.Handle(new(EditionId, "Film", new(), null, [internalCode], Author), default)).IsError.Should().BeTrue();
        (await fixture.Context.MediaEditions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Provenance_RoundTripsWithItsSourceAndIsClearedByManualReplacement()
    {
        await using var fixture = await Fixture.CreateAsync();
        var source = new MediaFieldProvenance(MediaMetadataField.Title, MediaNoticeSource.Bnf, "ark:/12148/test", Now);
        var create = new CreateMediaEditionCommandHandler(fixture.Context, fixture.Clock);
        var update = new UpdateMediaEditionCommandHandler(fixture.Context, fixture.Clock);
        var lookup = new GetMediaEditionQueryHandler(fixture.Context);

        (await create.Handle(new(EditionId, "Film", new(), null, [], Author, [source]), default)).IsError.Should().BeFalse();
        fixture.Context.ChangeTracker.Clear();
        (await lookup.Handle(new(EditionId), default)).Value.Provenance.Should().Equal(source);
        (await update.Handle(new(EditionId, "Film corrigé", new(), null, [], Author), default)).IsError.Should().BeFalse();
        fixture.Context.ChangeTracker.Clear();
        (await lookup.Handle(new(EditionId), default)).Value.Provenance.Should().BeEmpty();
    }

    [Fact]
    public async Task UpdateAndPublish_KeepTheEditionAndItsStock_AndReplaceIdentifiers()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var update = new UpdateMediaEditionCommandHandler(fixture.Context, fixture.Clock);
        var publish = new SetMediaPublicationCommandHandler(fixture.Context, fixture.Clock);
        var result = await update.Handle(new(EditionId, "Album corrigé", null,
            new(DiscSpeed.Rpm78), ["4006381333931"], Author), default);
        var published = await publish.Handle(new(EditionId, true, Author), default);

        result.IsError.Should().BeFalse();
        published.IsError.Should().BeFalse();
        var edition = await fixture.Context.MediaEditions.SingleAsync();
        edition.Speed.Should().Be(DiscSpeed.Rpm78);
        edition.Publication.Should().Be(MediaPublication.Published);
        (await fixture.Context.MediaIdentifiers.SingleAsync()).Gtin.Should().Be("4006381333931");
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
    }

    [Fact]
    public async Task Stock_ReplayingAnOperationReturnsItsOriginalDelta_AndRejectsChangedInput()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var handler = new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock);
        var operation = Guid.NewGuid();
        var command = new ChangeMediaStockCommand(operation, EditionId, MediaMovementType.Correction, 3, "Comptage", Author);

        var first = await handler.Handle(command, default);
        await handler.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        var replay = await handler.Handle(command, default);
        var changed = await handler.Handle(command with { Quantity = 5 }, default);

        first.Value.Delta.Should().Be(3);
        replay.Value.Delta.Should().Be(3);
        changed.IsError.Should().BeTrue();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(4);
        (await fixture.Context.MediaMovements.CountAsync()).Should().Be(2);
    }

    [Fact]
    public async Task Count_RejectsStaleStock_AndFiltersByFair()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var fair = await fixture.AddFairAsync();
        var otherFair = await fixture.AddFairAsync();
        var stock = new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock);
        var count = new ChangeMediaStockCommand(Guid.NewGuid(), EditionId, MediaMovementType.Correction,
            1, "Comptage", Author, FairId: fair, ExpectedQuantity: 0);
        (await stock.Handle(count, default)).IsError.Should().BeFalse();
        (await stock.Handle(count with { OperationId = Guid.NewGuid(), Quantity = 2 }, default)).IsError.Should().BeTrue();
        var search = new SearchMediaCatalogQueryHandler(fixture.Context);
        (await search.Handle(new(null, null, 1, 25, fair.Value), default)).Value.Items.Should().ContainSingle();
        (await search.Handle(new(null, null, 1, 25, otherFair.Value), default)).Value.Items.Should().BeEmpty();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(1);
    }

    [Fact]
    public async Task Sale_Reconcile_AndVoid_RestoreOnlyUnitsActuallyDeducted()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var fairId = await fixture.AddFairAsync();
        var change = new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock);
        var sale = new RecordMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        var reconcile = new ReconcileMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        var voidSale = new VoidMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        await change.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        var first = await sale.Handle(new(Guid.NewGuid(), MediaKind.Disc, EditionId, 1, true, null, Author, fairId, Guid.NewGuid()), default);
        var secondId = Guid.NewGuid();
        var secondCommand = new RecordMediaSaleCommand(secondId, MediaKind.Disc, EditionId, 1, true, null, Author, fairId, Guid.NewGuid());
        var second = await sale.Handle(secondCommand, default);
        var replay = await sale.Handle(secondCommand with { FairId = AssoEventsId.Create(fairId.Value) }, default);

        first.Value.Deducted.Should().Be(1);
        second.Value.Missing.Should().Be(1);
        replay.Value.Should().Be(second.Value);
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
        await change.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        var resolved = await reconcile.Handle(new(Guid.NewGuid(), secondId, EditionId, "Édition vérifiée", Author), default);
        resolved.IsError.Should().BeFalse();
        var cancelled = await voidSale.Handle(new(Guid.NewGuid(), secondId, "Vente annulée", Author), default);

        cancelled.IsError.Should().BeFalse();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(1);
        (await fixture.Context.MediaDiscrepancies.SingleAsync()).Status.Should().Be(MediaDiscrepancyStatus.Voided);
        var discrepancies = new GetMediaDiscrepanciesQueryHandler(fixture.Context);
        (await discrepancies.Handle(new(fairId.Value, MediaDiscrepancyStatus.Voided, 1, 25, MediaKind.Disc), default))
            .Value.Items.Should().ContainSingle();
    }

    [Fact]
    public async Task UnknownSale_CannotBeReconciledWithAnotherSupport()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var fairId = await fixture.AddFairAsync();
        var saleId = Guid.NewGuid();
        var sale = new RecordMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        var result = await sale.Handle(new(saleId, MediaKind.Dvd, null, 1, true, "Film inconnu", Author, fairId, Guid.NewGuid()), default);
        var reconcile = new ReconcileMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        var wrong = await reconcile.Handle(new(Guid.NewGuid(), saleId, EditionId, "Contrôle", Author), default);

        result.IsError.Should().BeFalse();
        wrong.IsError.Should().BeTrue();
        (await fixture.Context.MediaDiscrepancies.SingleAsync()).Status.Should().Be(MediaDiscrepancyStatus.Pending);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Sale_ReconcilesOnlyMissingUnits_AndVoidsOnce(bool unknownEdition)
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var fair = await fixture.AddFairAsync();
        var stock = new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock);
        var sale = new RecordMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        var reconcile = new ReconcileMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        var voidSale = new VoidMediaSaleCommandHandler(fixture.Context, fixture.Clock);
        await stock.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);

        var quantity = unknownEdition ? 2 : 3;
        var command = new RecordMediaSaleCommand(Guid.NewGuid(), MediaKind.Disc, unknownEdition ? null : EditionId,
            quantity, true, "Vente vérifiée", Author, fair, Guid.NewGuid());
        var result = await sale.Handle(command, default);
        result.Value.Deducted.Should().Be(unknownEdition ? 0 : 1);
        result.Value.Missing.Should().Be(2);
        (await sale.Handle(command with { Quantity = quantity + 1 }, default)).IsError.Should().BeTrue();

        var resolution = new ReconcileMediaSaleCommand(Guid.NewGuid(), command.OperationId, EditionId, "Contrôle", Author);
        (await reconcile.Handle(resolution, default)).IsError.Should().BeTrue("the remaining stock is insufficient");
        await stock.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, unknownEdition ? 1 : 2, null, Author), default);
        (await reconcile.Handle(resolution, default)).IsError.Should().BeFalse();
        (await reconcile.Handle(resolution, default)).IsError.Should().BeFalse("the same operation can be replayed");

        var cancellation = new VoidMediaSaleCommand(Guid.NewGuid(), command.OperationId, "Annulation", Author);
        (await voidSale.Handle(cancellation, default)).IsError.Should().BeFalse();
        (await voidSale.Handle(cancellation, default)).IsError.Should().BeFalse("the same cancellation can be replayed");
        (await voidSale.Handle(cancellation with { OperationId = Guid.NewGuid() }, default)).IsError.Should().BeTrue();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(quantity);
        (await fixture.Context.MediaDiscrepancies.SingleAsync()).Status.Should().Be(MediaDiscrepancyStatus.Voided);
    }

    [Fact]
    public async Task Lookup_ReturnsAllMatchingPressings_AndLeavesBookAndMemberCodesToTheirRoutes()
    {
        await using var fixture = await Fixture.CreateAsync();
        var create = new CreateMediaEditionCommandHandler(fixture.Context, fixture.Clock);
        await create.Handle(new(EditionId, "Album", null, new(DiscSpeed.Rpm33), ["012345678905"], Author), default);
        await create.Handle(new(Guid.NewGuid(), "Album", null, new(DiscSpeed.Rpm45), ["0012345678905"], Author), default);
        var lookup = new LookupMediaCodeQueryHandler(fixture.Context);

        var result = await lookup.Handle(new("012345678905"), default);
        var book = await lookup.Handle(new("9782070363735"), default);
        var member = await lookup.Handle(new("VPDC1.payload.signature"), default);

        result.Value.Items.Should().HaveCount(2);
        book.IsError.Should().BeTrue();
        member.IsError.Should().BeTrue();
    }

    [Fact]
    public async Task Search_ClampsPageSize_AndKeepsStableOrder()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var search = new SearchMediaCatalogQueryHandler(fixture.Context);

        var result = await search.Handle(new("Alb", MediaKind.Disc, 1, 1000), default);

        result.Value.PageSize.Should().Be(100);
        result.Value.Items.Should().ContainSingle().Which.Id.Should().Be(EditionId);
    }

    [Fact]
    public async Task MovementJournal_FiltersByFairAndKind_AndPagesWithoutRepeatingRows()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var fair = await fixture.AddFairAsync();
        var change = new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock);
        await change.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author, FairId: fair), default);
        await change.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 2, null, Author, FairId: fair), default);
        await change.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 3, null, Author), default);
        var journal = new GetMediaMovementsQueryHandler(fixture.Context);
        var query = new GetMediaMovementsQuery(EditionId, fair.Value, null, MediaKind.Disc, 1, 1);

        var first = (await journal.Handle(query, default)).Value;
        var second = (await journal.Handle(query with { Page = 2 }, default)).Value;
        var otherKind = (await journal.Handle(query with { Kind = MediaKind.Dvd }, default)).Value;

        first.HasMore.Should().BeTrue();
        second.HasMore.Should().BeFalse();
        first.Items.Should().ContainSingle().Which.FairId.Should().Be(fair.Value);
        second.Items.Should().ContainSingle().Which.Id.Should().NotBe(first.Items[0].Id);
        otherKind.Items.Should().BeEmpty();
        (await journal.Handle(query with { FairId = Guid.Empty }, default)).IsError.Should().BeTrue();
    }


    [Fact]
    public async Task Scan_ReplaysAfterPause_ButRejectsNewGestures_AndKeepsTheOriginalResult()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        var pilot = new SetMediaPilotCommandHandler(fixture.Context, fixture.Clock);
        var scan = new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock);
        var enabled = (await pilot.Handle(new(fair.Value, true, false, false, Author), default)).Value;
        var create = new SubmitMediaScanCommand(Guid.NewGuid(), enabled.WindowId!.Value, Now,
            MediaScanAction.Create, Author, Title: "Film", Dvd: new DvdDetails(), Gtins: ["4006381333931"]);
        var first = await scan.Handle(create, default);
        first.IsError.Should().BeFalse();
        fixture.Clock.UtcNow.Returns(Now.AddMinutes(2));
        (await pilot.Handle(new(fair.Value, false, false, false, Author), default)).IsError.Should().BeFalse();

        (await scan.Handle(create, default)).Value.Should().Be(first.Value);
        (await scan.Handle(create with { OperationId = Guid.NewGuid(), OccurredAt = Now.AddMinutes(3) }, default))
            .IsError.Should().BeTrue();
        (await scan.Handle(create with { Title = "Autre film" }, default)).IsError.Should().BeTrue();
        (await fixture.Context.MediaEditions.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Scan_SortAndSale_AreRecordedOnce_AndRejectAnotherVolunteersSession()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        var pilot = new SetMediaPilotCommandHandler(fixture.Context, fixture.Clock);
        var scan = new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock);
        var window = (await pilot.Handle(new(fair.Value, true, false, false, Author), default)).Value.WindowId!.Value;
        await fixture.AddDiscAsync();
        var session = Vole_Papillon_Damour.Domain.ScanSessionAggregate.ScanSession.Create(
            Author, Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects.ScanMode.AvailableNow, null, Now);
        fixture.Context.ScanSessions.Add(session);
        await fixture.Context.SaveChangesAsync();
        var keep = new SubmitMediaScanCommand(Guid.NewGuid(), window, Now, MediaScanAction.Keep, Author,
            EditionId, MediaKind.Disc, session.Id.Value);
        (await scan.Handle(keep, default)).IsError.Should().BeFalse();
        (await scan.Handle(keep, default)).IsError.Should().BeFalse();
        (await scan.Handle(keep with { OperationId = Guid.NewGuid(), Author = UserId.Create(Guid.NewGuid()) }, default))
            .IsError.Should().BeTrue();
        var sale = new SubmitMediaScanCommand(Guid.NewGuid(), window, Now, MediaScanAction.Sale, Author,
            EditionId, MediaKind.Disc, CheckoutPassageId: Guid.NewGuid());
        var sold = (await scan.Handle(sale, default)).Value;
        sold.Deducted.Should().Be(1);
        (await scan.Handle(sale, default)).Value.Should().Be(sold);
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
        (await fixture.Context.ScanSessions.SingleAsync()).KeptCount.Should().Be(1);
    }

    [Fact]
    public async Task Cache_TracksStockAndHiding_AndDoesNotExposeClosedPilot()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        var pilot = new SetMediaPilotCommandHandler(fixture.Context, fixture.Clock);
        var window = (await pilot.Handle(new(fair.Value, true, false, false, Author), default)).Value.WindowId!.Value;
        await fixture.AddDiscAsync();
        var cache = new GetMediaCacheQueryHandler(fixture.Context);
        var first = (await cache.Handle(new(window, null, 25), default)).Value;
        first.Items.Should().ContainSingle().Which.Id.Should().Be(EditionId);

        await new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        await new SetMediaPublicationCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(EditionId, false, Author), default);
        var delta = (await cache.Handle(new(window, first.Cursor, 25), default)).Value;
        delta.Removed.Should().Contain(EditionId);
        await pilot.Handle(new(fair.Value, false, false, false, Author), default);
        (await cache.Handle(new(window, delta.Cursor, 25), default)).IsError.Should().BeTrue();
    }

    [Fact]
    public async Task PublicMedia_RequiresPublication_AndIncludesExhaustedOnlyWhenRequested()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        await fixture.AddDiscAsync();
        var publication = new SetMediaPublicationCommandHandler(fixture.Context, fixture.Clock);
        var search = new SearchPublicMediaQueryHandler(fixture.Context);
        await publication.Handle(new(EditionId, true, Author), default);
        (await search.Handle(new(null, null, false, 1, 25), default)).Value.Items.Should().BeEmpty();
        (await search.Handle(new(null, null, true, 1, 25), default)).Value.Items.Should().ContainSingle();
        await publication.Handle(new(EditionId, false, Author), default);
        (await search.Handle(new(null, null, true, 1, 25), default)).Value.Items.Should().BeEmpty();
    }

    [Fact]
    public async Task MixedPublicCatalog_PaginatesAcrossSupportsAndHidesInternalItems()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        await fixture.AddDiscAsync();
        var dvdId = Guid.NewGuid();
        await new CreateMediaEditionCommandHandler(fixture.Context, fixture.Clock).Handle(new(dvdId, "Film", new(), null, [], Author), default);
        var publication = new SetMediaPublicationCommandHandler(fixture.Context, fixture.Clock);
        await publication.Handle(new(EditionId, true, Author), default);
        await publication.Handle(new(dvdId, true, Author), default);
        var stock = new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock);
        await stock.Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        await stock.Handle(new(Guid.NewGuid(), dvdId, MediaMovementType.Entry, 1, null, Author), default);
        var code = BookCode.CreateInternalFromSequence(12);
        var book = Vole_Papillon_Damour.Domain.BookAggregate.Book.CreateWithInternalCode(code, Now);
        book.ApplyManualMetadata(new BookMetadataPatch("Livre", null, null, null, null, null, null, null, [BookMetadataField.Title]), Now);
        book.RecordAvailableEntry(Now); fixture.Context.Books.Add(book); await fixture.Context.SaveChangesAsync();
        var search = new SearchPublicCatalogItemsQueryHandler(fixture.Context);
        (await search.Handle(new(null, CatalogItemKind.Book, false, null, null, null, 5), default)).Value.Items.Should().ContainSingle().Which.Kind.Should().Be(CatalogItemKind.Book);
        var page = (await search.Handle(new(null, null, false, null, "recent", null, 1), default)).Value;
        var kinds = new List<CatalogItemKind> { page.Items.Single().Kind };
        while (page.NextCursor is { } cursor) {
            page = (await search.Handle(new(null, null, false, null, "recent", cursor, 1), default)).Value;
            kinds.Add(page.Items.Single().Kind);
        }
        kinds.Should().BeEquivalentTo([CatalogItemKind.Book, CatalogItemKind.Dvd, CatalogItemKind.Disc]);
        (await search.Handle(new(null, null, false, null, null, "-1:0", 5), default)).IsError.Should().BeTrue();
    }

    [Fact]
    public async Task Sale_RetriesAConcurrentStockChange_WithoutDuplicatingTheMovement()
    {
        await using var fixture = await Fixture.CreateAsync();
        await fixture.AddDiscAsync();
        var fair = await fixture.AddFairAsync();
        var window = (await new SetMediaPilotCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(fair.Value, true, false, false, Author), default)).Value.WindowId!.Value;
        await new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        ((MediaTestDbContext)fixture.Context).FailNextSale = true;
        var sale = await new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(Guid.NewGuid(), window, Now, MediaScanAction.Sale, Author,
                EditionId, MediaKind.Disc, CheckoutPassageId: Guid.NewGuid()), default);
        sale.IsError.Should().BeFalse();
        sale.Value.Deducted.Should().Be(1);
        (await fixture.Context.MediaMovements.CountAsync(m => m.Type == MediaMovementType.Sale)).Should().Be(1);
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
    }

    [Fact]
    public async Task Pilot_AcceptsAnIdentityCreatedOnFirstUse()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        var externalId = Guid.NewGuid();
        var identity = new Vole_Papillon_Damour.Application.Common.Services.MemberIdentityService(fixture.Context, fixture.Clock);
        await identity.EnsureAsync(externalId, "admin@example.test", default);
        var pilot = await new SetMediaPilotCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(fair.Value, true, false, false, UserId.Create(externalId)), default);
        pilot.IsError.Should().BeFalse();
    }

    [Fact]
    public async Task NextFairScan_DoesNotAddStockOrCreateAnAnnouncement()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        var next = await fixture.AddFairAsync();
        await fixture.AddDiscAsync();
        var pilot = new SetMediaPilotCommandHandler(fixture.Context, fixture.Clock);
        var window = (await pilot.Handle(new(fair.Value, true, false, false, Author), default)).Value.WindowId!.Value;
        var session = Vole_Papillon_Damour.Domain.ScanSessionAggregate.ScanSession.Create(
            Author, Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects.ScanMode.NextFair, next, Now);
        fixture.Context.ScanSessions.Add(session);
        await fixture.Context.SaveChangesAsync();
        var result = await new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(Guid.NewGuid(), window, Now, MediaScanAction.Keep, Author, EditionId, MediaKind.Disc, session.Id.Value), default);
        result.IsError.Should().BeTrue();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
        (await fixture.Context.MediaMovements.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task StandardPreparation_ReleasesOnce_AndAcceptsLateScansAfterRelease()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        await fixture.AddDiscAsync();
        var session = Vole_Papillon_Damour.Domain.ScanSessionAggregate.ScanSession.Create(
            Author, Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects.ScanMode.NextFair, fair, Now);
        fixture.Context.ScanSessions.Add(session);
        await fixture.Context.SaveChangesAsync();
        var scan = new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock);
        var first = Guid.NewGuid();
        SubmitStandardMediaScanCommand Keep(Guid id) => new(fair.Value, new(id, Guid.Empty, Now,
            MediaScanAction.Keep, Author, EditionId, MediaKind.Disc, session.Id.Value), MediaPhysicalCondition.Good, MediaCompleteness.Complete);
        (await scan.HandleStandard(Keep(first), default)).IsError.Should().BeFalse();
        (await scan.HandleStandard(Keep(first), default)).IsError.Should().BeFalse();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
        var release = new ReleasePreparedMediaCommandHandler(fixture.Context, fixture.Clock);
        var releaseId = Guid.NewGuid();
        (await release.Handle(new(releaseId, first, Author), default)).IsError.Should().BeFalse();
        (await release.Handle(new(releaseId, first, Author), default)).IsError.Should().BeFalse();
        (await release.Handle(new(Guid.NewGuid(), first, Author), default)).IsError.Should().BeTrue();
        var late = Guid.NewGuid();
        (await scan.HandleStandard(Keep(late), default)).IsError.Should().BeFalse();
        (await release.Handle(new(Guid.NewGuid(), late, Author), default)).IsError.Should().BeFalse();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(2);
    }

    [Fact]
    public async Task Preparation_CanBeMovedOrCancelledWithoutChangingAvailableStock()
    {
        await using var fixture = await Fixture.CreateAsync();
        var fair = await fixture.AddFairAsync();
        var destination = await fixture.AddFairAsync();
        await fixture.AddDiscAsync();
        var session = Vole_Papillon_Damour.Domain.ScanSessionAggregate.ScanSession.Create(
            Author, Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects.ScanMode.NextFair, fair, Now);
        fixture.Context.ScanSessions.Add(session);
        await fixture.Context.SaveChangesAsync();
        var preparation = Guid.NewGuid();
        (await new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock).HandleStandard(new(fair.Value,
            new(preparation, Guid.Empty, Now, MediaScanAction.Keep, Author, EditionId, MediaKind.Disc, session.Id.Value),
            MediaPhysicalCondition.Good, MediaCompleteness.Complete), default)).IsError.Should().BeFalse();
        var change = new ChangePreparedMediaCommandHandler(fixture.Context, fixture.Clock);
        var moved = Guid.NewGuid();
        var transfer = new ChangePreparedMediaCommand(Guid.NewGuid(), preparation, destination.Value, moved, "Report", Author);
        (await change.Handle(transfer, default)).IsError.Should().BeFalse();
        (await change.Handle(transfer, default)).IsError.Should().BeFalse();
        (await new ReleasePreparedMediaCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(Guid.NewGuid(), preparation, Author), default)).IsError.Should().BeTrue();
        (await change.Handle(new(Guid.NewGuid(), moved, null, null, "Annulation", Author), default)).IsError.Should().BeFalse();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
        (await new GetMediaMovementsQueryHandler(fixture.Context)
            .Handle(new(null, null, null, null, 1, 25, true), default)).Value.Items.Should().BeEmpty();
    }

    [Fact]
    public async Task StandardSale_RequiresAnOpenFair_AndReplaysWithoutASecondDeduction()
    {
        await using var fixture = await Fixture.CreateAsync();
        var closed = await fixture.AddFairAsync();
        var open = await fixture.AddOpenFairAsync();
        await fixture.AddDiscAsync();
        await new ChangeMediaStockCommandHandler(fixture.Context, fixture.Clock)
            .Handle(new(Guid.NewGuid(), EditionId, MediaMovementType.Entry, 1, null, Author), default);
        var scan = new SubmitMediaScanCommandHandler(fixture.Context, fixture.Clock);
        var sale = new SubmitMediaScanCommand(Guid.NewGuid(), Guid.Empty, Now, MediaScanAction.Sale, Author,
            EditionId, MediaKind.Disc, CheckoutPassageId: Guid.NewGuid());
        (await scan.HandleStandard(new(closed.Value, sale), default)).IsError.Should().BeTrue();
        (await scan.HandleStandard(new(open.Value, sale), default)).Value.Deducted.Should().Be(1);
        (await scan.HandleStandard(new(open.Value, sale), default)).Value.Deducted.Should().Be(1);
        (await scan.HandleStandard(new(open.Value, sale with { Note = "Différent" }), default)).IsError.Should().BeTrue();
        (await fixture.Context.MediaStocks.SingleAsync()).Quantity.Should().Be(0);
        (await fixture.Context.MediaMovements.CountAsync(m => m.Type == MediaMovementType.Sale)).Should().Be(1);
    }
    private sealed class Fixture : IAsyncDisposable
    {
        private readonly SqliteConnection _connection;
        public ProjectDbContext Context { get; }
        public IDateTimeProvider Clock { get; }

        private Fixture(SqliteConnection connection, ProjectDbContext context)
        {
            _connection = connection;
            Context = context;
            Clock = Substitute.For<IDateTimeProvider>();
            Clock.UtcNow.Returns(Now);
        }

        public static async Task<Fixture> CreateAsync()
        {
            var connection = new SqliteConnection("Data Source=:memory:");
            await connection.OpenAsync();
            connection.CreateCollation("Latin1_General_100_CI_AI", (a, b) => string.Compare(a, b, StringComparison.OrdinalIgnoreCase));
            var context = new MediaTestDbContext(new DbContextOptionsBuilder<ProjectDbContext>().UseSqlite(connection).Options);
            await context.Database.EnsureCreatedAsync();
            context.Users.Add(User.CreateFromExternalIdentity(Author, "media-test", "media@example.test", Now));
            await context.SaveChangesAsync();
            return new Fixture(connection, context);
        }

        public async Task AddDiscAsync()
        {
            var handler = new CreateMediaEditionCommandHandler(Context, Clock);
            var result = await handler.Handle(new(EditionId, "Album", null, new(), [], Author), default);
            result.IsError.Should().BeFalse();
        }

        public async Task<AssoEventsId> AddFairAsync()
        {
            var start = new DateTimeOffset(Now.AddDays(1));
            var fair = AssoEvents.Create("Bourse", null, new EventsType(EventsType.EventsTypeEnum.Books),
                start, start.AddDays(1), null, null, null, new Adresse(null, "Paris", "Rue de test", 75000), null, [], string.Empty);
            Context.AssoEvents.Add(fair);
            await Context.SaveChangesAsync();
            return fair.Id;
        }

        public async Task<AssoEventsId> AddOpenFairAsync()
        {
            var fair = AssoEvents.Create("Bourse ouverte", null, new EventsType(EventsType.EventsTypeEnum.Books),
                new DateTimeOffset(Now.AddHours(-1)), new DateTimeOffset(Now.AddHours(1)), null, null, null,
                new Adresse(null, "Paris", "Rue de test", 75000), null, [], string.Empty);
            Context.AssoEvents.Add(fair);
            await Context.SaveChangesAsync();
            return fair.Id;
        }

        public async ValueTask DisposeAsync()
        {
            await Context.DisposeAsync();
            await _connection.DisposeAsync();
        }
    }

    private sealed class MediaTestDbContext(DbContextOptions<ProjectDbContext> options) : ProjectDbContext(options)
    {
        public bool FailNextSale { get; set; }

        public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
        {
            if (FailNextSale && ChangeTracker.Entries<MediaMovement>().Any(e => e.State == EntityState.Added && e.Entity.Type == MediaMovementType.Sale))
            {
                FailNextSale = false;
                throw new DbUpdateConcurrencyException();
            }
            return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<Vole_Papillon_Damour.Domain.BookAggregate.Book>().Property(b => b.RowVersion).ValueGeneratedNever();
            foreach (var property in modelBuilder.Model.GetEntityTypes().SelectMany(entity => entity.GetProperties())
                         .Where(property => property.GetColumnType() == "nvarchar(max)"))
                property.SetColumnType("TEXT");
        }
    }
}
