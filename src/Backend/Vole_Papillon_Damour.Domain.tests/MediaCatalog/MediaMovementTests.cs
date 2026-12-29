using FluentAssertions;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.tests.MediaCatalog;

public sealed class MediaMovementTests
{
    private static readonly Guid Id = Guid.Parse("00000000-0000-0000-0000-000000000001");
    private static readonly Guid EditionId = Guid.Parse("00000000-0000-0000-0000-000000000002");
    private static readonly UserId Author = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000003"));
    private static readonly AssoEventsId Fair = AssoEventsId.Create(Guid.Parse("00000000-0000-0000-0000-000000000004"));
    private static readonly DateTime Now = new(2026, 12, 28, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Sale_WithInsufficientStock_RecordsOnlyTheUnfulfilledQuantityAsDiscrepancy()
    {
        var sale = MediaMovement.Create(Id, MediaKind.Disc, EditionId, MediaMovementType.Sale,
            -1, Author, Now, requestedQuantity: 3, fairId: Fair, checkoutPassageId: Id);

        var discrepancy = MediaDiscrepancy.FromSale(sale);

        discrepancy.RemainingQuantity.Should().Be(2);
        discrepancy.Status.Should().Be(MediaDiscrepancyStatus.Pending);
    }

    [Fact]
    public void Sale_WithoutMissingCopies_HasNoDiscrepancy()
    {
        var sale = MediaMovement.Create(Id, MediaKind.Dvd, EditionId, MediaMovementType.Sale,
            -2, Author, Now, requestedQuantity: 2, fairId: Fair, checkoutPassageId: Id);

        MediaDiscrepancy.FromSale(sale).Should().BeNull();
    }

    [Fact]
    public void Resolve_CannotResolveAnAlreadyClosedDiscrepancy()
    {
        var sale = MediaMovement.Create(Id, MediaKind.Disc, null, MediaMovementType.Sale,
            0, Author, Now, requestedQuantity: 1, fairId: Fair, checkoutPassageId: Id, note: "Disque inconnu");
        var discrepancy = MediaDiscrepancy.FromSale(sale)!;
        discrepancy.Resolve(EditionId, Guid.Parse("00000000-0000-0000-0000-000000000005"));

        var resolveAgain = () => discrepancy.Resolve(EditionId, Guid.NewGuid());

        resolveAgain.Should().Throw<InvalidOperationException>();
        discrepancy.RemainingQuantity.Should().Be(0);
    }

    [Fact]
    public void Create_RejectsAnUnexplainedStockCorrection()
    {
        var create = () => MediaMovement.Create(Id, MediaKind.Dvd, EditionId,
            MediaMovementType.Correction, -1, Author, Now);

        create.Should().Throw<ArgumentException>();
    }

    [Theory]
    [InlineData(MediaMovementType.Entry, -1, null)]
    [InlineData(MediaMovementType.Withdrawal, 1, null)]
    [InlineData(MediaMovementType.Correction, 1, -1)]
    [InlineData(MediaMovementType.Sale, 1, 1)]
    [InlineData(MediaMovementType.Reconciliation, -1, null)]
    [InlineData(MediaMovementType.Reversal, -1, null)]
    public void Create_RejectsQuantitiesOrLinksInconsistentWithTheMovement(
        MediaMovementType type, int quantity, int? requested)
    {
        var create = () => MediaMovement.Create(Id, MediaKind.Disc, EditionId, type, quantity,
            Author, Now, "Motif", requested, fairId: Fair, checkoutPassageId: Id);

        create.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Discrepancy_TracksResolutionAndPreventsRepeatedVoiding()
    {
        var sale = MediaMovement.Create(Id, MediaKind.Disc, null, MediaMovementType.Sale,
            0, Author, Now, "Disque inconnu", 2, fairId: Fair, checkoutPassageId: Id);
        var discrepancy = MediaDiscrepancy.FromSale(sale)!;

        discrepancy.Resolve(EditionId, Guid.NewGuid());
        discrepancy.Version.Should().Be(1);
        discrepancy.ResolvedEditionId.Should().Be(EditionId);
        discrepancy.Void();
        var again = () => discrepancy.Void();

        discrepancy.Status.Should().Be(MediaDiscrepancyStatus.Voided);
        discrepancy.Version.Should().Be(2);
        again.Should().Throw<InvalidOperationException>();
    }
}
