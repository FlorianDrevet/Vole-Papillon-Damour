using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.CheckoutPassageAggregate;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaMovementConfiguration : IEntityTypeConfiguration<MediaMovement>
{
    public void Configure(EntityTypeBuilder<MediaMovement> builder)
    {
        builder.ToTable("MediaMovements", table =>
        {
            table.HasCheckConstraint("CK_MediaMovements_Kind", "[Kind] IN (1, 2)");
            table.HasCheckConstraint("CK_MediaMovements_Quantity",
                "([Type] = 1 AND [Quantity] > 0) OR ([Type] IN (2, 5) AND [Quantity] < 0) OR " +
                "([Type] = 3) OR ([Type] = 4 AND [Quantity] <= 0) OR ([Type] = 6 AND [Quantity] >= 0) OR " +
                "([Type] IN (7, 8, 9, 10) AND [Quantity] > 0)");
        });
        builder.HasKey(movement => movement.Id);
        builder.Property(movement => movement.Id).ValueGeneratedNever();
        builder.Property(movement => movement.Kind).HasConversion<byte>();
        builder.Property(movement => movement.Type).HasConversion<byte>();
        builder.Property(movement => movement.Author).HasConversion(id => id.Value, value => UserId.Create(value));
        builder.Property(movement => movement.ScanSessionId).HasConversion(
            id => id == null ? (Guid?)null : id.Value, value => value.HasValue ? ScanSessionId.Create(value.Value) : null);
        builder.Property(movement => movement.FairId).HasConversion(
            id => id == null ? (Guid?)null : id.Value, value => value.HasValue ? AssoEventsId.Create(value.Value) : null);
        builder.Property(movement => movement.OccurredAt).HasConversion(BookPersistenceConversions.UtcDateTimeConverter);
        builder.Property(movement => movement.Note).HasMaxLength(500);
        builder.HasOne<MediaEdition>().WithMany().HasForeignKey(movement => movement.EditionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(movement => movement.Author).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ScanSession>().WithMany().HasForeignKey(movement => movement.ScanSessionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AssoEvents>().WithMany().HasForeignKey(movement => movement.FairId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<CheckoutPassage>().WithMany().HasForeignKey(movement => movement.CheckoutPassageId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<MediaMovement>().WithMany().HasForeignKey(movement => movement.RelatedMovementId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(movement => new { movement.RelatedMovementId, movement.Type }).IsUnique()
            .HasFilter("[RelatedMovementId] IS NOT NULL");
        builder.HasIndex(movement => new { movement.OccurredAt, movement.Id });
        builder.HasIndex(movement => new { movement.FairId, movement.OccurredAt, movement.Id });
        builder.HasIndex(movement => new { movement.ScanSessionId, movement.OccurredAt });
        builder.HasIndex(movement => new { movement.EditionId, movement.OccurredAt });
        builder.HasIndex(movement => movement.CheckoutPassageId);
    }
}
