using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaEditionConfiguration : IEntityTypeConfiguration<MediaEdition>
{
    public void Configure(EntityTypeBuilder<MediaEdition> builder)
    {
        builder.ToTable("MediaEditions", table =>
        {
            table.HasCheckConstraint("CK_MediaEditions_Kind", "[Kind] IN (1, 2)");
            table.HasCheckConstraint("CK_MediaEditions_Publication", "[Publication] IN (0, 1, 2)");
            table.HasCheckConstraint("CK_MediaEditions_Format",
                "([Kind] = 1 AND [Speed] IS NULL AND [Diameter] IS NULL AND [Material] IS NULL) OR " +
                "([Kind] = 2 AND [Speed] IS NOT NULL AND [Diameter] IS NOT NULL AND [Material] IS NOT NULL " +
                "AND [Speed] BETWEEN 0 AND 5 AND [Diameter] BETWEEN 0 AND 4 AND [Material] BETWEEN 0 AND 3)");
            table.HasCheckConstraint("CK_MediaEditions_Physical",
                "([DiscCount] IS NULL OR [DiscCount] > 0) AND ([ReleaseYear] IS NULL OR [ReleaseYear] BETWEEN 1 AND 9999)");
        });
        builder.HasKey(edition => edition.Id);
        builder.Property(edition => edition.Id).ValueGeneratedNever();
        builder.Property(edition => edition.Kind).HasConversion<byte>();
        builder.Property(edition => edition.Publication).HasConversion<byte>();
        builder.Property(edition => edition.Speed).HasConversion<byte>();
        builder.Property(edition => edition.Diameter).HasConversion<byte>();
        builder.Property(edition => edition.Material).HasConversion<byte>();
        builder.Property(edition => edition.Title).HasMaxLength(500).UseCollation("Latin1_General_100_CI_AI").IsRequired();
        builder.Property(edition => edition.Artist).HasMaxLength(500).UseCollation("Latin1_General_100_CI_AI");
        builder.Property(edition => edition.CatalogueNumber).HasMaxLength(100).UseCollation("Latin1_General_100_CI_AI");
        builder.Property(edition => edition.Distributor).HasMaxLength(200);
        builder.Property(edition => edition.Languages).HasMaxLength(200);
        builder.Property(edition => edition.Subtitles).HasMaxLength(200);
        builder.Property(edition => edition.Region).HasMaxLength(40);
        builder.Property(edition => edition.Label).HasMaxLength(200);
        builder.Property(edition => edition.Country).HasMaxLength(100);
        builder.Property(edition => edition.OtherMaterial).HasMaxLength(100);
        builder.Property(edition => edition.EditionType).HasMaxLength(100);
        builder.Property(edition => edition.Colour).HasMaxLength(100);
        builder.Property(edition => edition.OtherTitle).HasMaxLength(500);
        builder.Property(edition => edition.OtherRpm).HasPrecision(8, 3);
        var provenance = builder.Property(edition => edition.Provenance)
            .HasConversion(value => MediaProvenanceConversion.Serialize(value), json => MediaProvenanceConversion.Deserialize(json))
            .HasColumnType("nvarchar(max)").IsRequired();
        provenance.Metadata.SetValueComparer(new ValueComparer<IReadOnlyList<MediaFieldProvenance>>(
            (left, right) => left != null && right != null && left.SequenceEqual(right),
            values => values.Aggregate(0, (hash, value) => HashCode.Combine(hash, value)),
            values => values.ToArray()));
        builder.Property(edition => edition.CreatedBy).HasConversion(id => id.Value, value => UserId.Create(value));
        builder.Property(edition => edition.UpdatedBy).HasConversion(id => id.Value, value => UserId.Create(value));
        builder.Property(edition => edition.CreatedAt).HasConversion(BookPersistenceConversions.UtcDateTimeConverter);
        builder.Property(edition => edition.UpdatedAt).HasConversion(BookPersistenceConversions.UtcDateTimeConverter);
        builder.Property(edition => edition.Version).IsConcurrencyToken();
        builder.HasOne<User>().WithMany().HasForeignKey(edition => edition.CreatedBy).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(edition => edition.UpdatedBy).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(edition => new { edition.Title, edition.Id });
        builder.HasIndex(edition => new { edition.Artist, edition.Id });
        builder.HasIndex(edition => new { edition.CatalogueNumber, edition.Id });
    }
}
