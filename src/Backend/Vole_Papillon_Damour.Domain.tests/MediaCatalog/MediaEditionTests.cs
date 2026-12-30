using FluentAssertions;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.tests.MediaCatalog;

public sealed class MediaEditionTests
{
    private static readonly Guid Id = Guid.Parse("00000000-0000-0000-0000-000000000001");
    private static readonly UserId Author = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002"));
    private static readonly DateTime Now = new(2026, 12, 28, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void CreateDisc_KeepsSpeedDiameterAndMaterialIndependent()
    {
        var edition = MediaEdition.CreateDisc(Id, "  Kind of Blue  ",
            new DiscDetails(DiscSpeed.Rpm45, DiscDiameter.Cm30, DiscMaterial.Shellac), Author, Now);

        edition.Title.Should().Be("Kind of Blue");
        edition.Speed.Should().Be(DiscSpeed.Rpm45);
        edition.Diameter.Should().Be(DiscDiameter.Cm30);
        edition.Material.Should().Be(DiscMaterial.Shellac);
        edition.Publication.Should().Be(MediaPublication.Internal);
    }

    [Fact]
    public void CreateDisc_RejectsAnUnspecifiedCustomSpeed()
    {
        var create = () => MediaEdition.CreateDisc(Id, "Disque",
            new DiscDetails(DiscSpeed.Other), Author, Now);

        create.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void PublishAndHide_DoNotChangeStock()
    {
        var edition = MediaEdition.CreateDvd(Id, "Film", new DvdDetails(), Author, Now);
        var stock = MediaStock.Create(Id);
        stock.ApplyDelta(2);

        edition.Publish(Author, Now);
        edition.Hide(Author, Now);

        edition.Publication.Should().Be(MediaPublication.Hidden);
        stock.Quantity.Should().Be(2);
    }

    [Fact]
    public void ApplyDelta_CannotMakeStockNegative()
    {
        var stock = MediaStock.Create(Id);
        var change = () => stock.ApplyDelta(-1);

        change.Should().Throw<InvalidOperationException>();
        stock.Quantity.Should().Be(0);
    }

    [Fact]
    public void Reference_RoundTripsWithoutResemblingBookCodes()
    {
        var reference = MediaReference.Format(Id);

        MediaReference.TryParse(reference, out var parsed).Should().BeTrue();
        parsed.Should().Be(Id);
        MediaReference.TryParse("9782070363735", out _).Should().BeFalse();
    }

    [Fact]
    public void Provenance_IdentifiesTheSourceAndNoticeForEachField()
    {
        var source = new MediaFieldProvenance(MediaMetadataField.Title, MediaNoticeSource.Bnf, "ark:/12148/test", Now);
        var edition = MediaEdition.CreateDvd(Id, "Film", new DvdDetails(), Author, Now, [source]);

        edition.Provenance.Should().Equal(source);
        edition.UpdateDvd("Film corrigé", new DvdDetails(), Author, Now);
        edition.Provenance.Should().BeEmpty("manual replacement clears the old attribution");
    }

    [Fact]
    public void Provenance_RejectsDuplicateFieldsAndFieldsFromAnotherSupport()
    {
        var source = new MediaFieldProvenance(MediaMetadataField.Title, MediaNoticeSource.Bnf, "notice", Now);
        var duplicate = () => MediaEdition.CreateDvd(Id, "Film", new DvdDetails(), Author, Now, [source, source]);
        var wrongKind = () => MediaEdition.CreateDvd(Id, "Film", new DvdDetails(), Author, Now,
            [source with { Field = MediaMetadataField.Artist }]);

        duplicate.Should().Throw<ArgumentException>();
        wrongKind.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Changes_AdvanceVersionsAndKeepTheAuthorAndTimestamp()
    {
        var editor = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000003"));
        var later = Now.AddMinutes(1);
        var edition = MediaEdition.CreateDisc(Id, "Album", new(), Author, Now);
        var stock = MediaStock.Create(Id);

        edition.UpdateDisc("Album corrigé", new(DiscSpeed.Rpm45), editor, later);
        edition.Publish(editor, later);
        edition.Publish(editor, later);
        edition.Hide(editor, later);
        stock.ApplyDelta(2);
        stock.ApplyDelta(0);

        edition.Version.Should().Be(3);
        edition.CreatedBy.Should().Be(Author);
        edition.CreatedAt.Should().Be(Now);
        edition.UpdatedBy.Should().Be(editor);
        edition.UpdatedAt.Should().Be(later);
        edition.Publication.Should().Be(MediaPublication.Hidden);
        stock.EditionId.Should().Be(Id);
        stock.Quantity.Should().Be(2);
        stock.Version.Should().Be(2);
    }

    [Fact]
    public void Stock_RejectsEmptyIdentityAndOverflowWithoutChangingTheVersion()
    {
        var create = () => MediaStock.Create(Guid.Empty);
        create.Should().Throw<ArgumentException>();
        var stock = MediaStock.Create(Id);
        stock.ApplyDelta(int.MaxValue);
        var overflow = () => stock.ApplyDelta(1);

        overflow.Should().Throw<InvalidOperationException>();
        stock.Quantity.Should().Be(int.MaxValue);
        stock.Version.Should().Be(1);
    }

    [Fact]
    public void Provenance_RejectsUnknownSourcesAndNonUtcDates()
    {
        var source = new MediaFieldProvenance(MediaMetadataField.Title, MediaNoticeSource.Bnf, "notice", Now);
        var unknown = () => MediaEdition.CreateDvd(Id, "Film", new(), Author, Now, [source with { Source = (MediaNoticeSource)99 }]);
        var local = () => MediaEdition.CreateDvd(Id, "Film", new(), Author, Now,
            [source with { FetchedAt = DateTime.SpecifyKind(Now, DateTimeKind.Unspecified) }]);

        unknown.Should().Throw<ArgumentException>();
        local.Should().Throw<ArgumentException>();
    }
}
