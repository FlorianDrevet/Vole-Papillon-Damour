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

        public async ValueTask DisposeAsync()
        {
            await Context.DisposeAsync();
            await _connection.DisposeAsync();
        }
    }

    private sealed class MediaTestDbContext(DbContextOptions<ProjectDbContext> options) : ProjectDbContext(options)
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
