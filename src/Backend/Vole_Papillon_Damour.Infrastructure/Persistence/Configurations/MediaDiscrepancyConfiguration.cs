using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaDiscrepancyConfiguration : IEntityTypeConfiguration<MediaDiscrepancy>
{
    public void Configure(EntityTypeBuilder<MediaDiscrepancy> builder)
    {
        builder.ToTable("MediaDiscrepancies", table => table.HasCheckConstraint("CK_MediaDiscrepancies_Quantity",
            "[OriginalQuantity] > 0 AND [RemainingQuantity] >= 0 AND [RemainingQuantity] <= [OriginalQuantity]"));
        builder.HasKey(discrepancy => discrepancy.SaleMovementId);
        builder.Property(discrepancy => discrepancy.SaleMovementId).ValueGeneratedNever();
        builder.Property(discrepancy => discrepancy.Kind).HasConversion<byte>();
        builder.Property(discrepancy => discrepancy.Status).HasConversion<byte>();
        builder.Property(discrepancy => discrepancy.Version).IsConcurrencyToken();
        builder.HasOne<MediaMovement>().WithOne().HasForeignKey<MediaDiscrepancy>(discrepancy => discrepancy.SaleMovementId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<MediaEdition>().WithMany().HasForeignKey(discrepancy => discrepancy.ResolvedEditionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<MediaMovement>().WithMany().HasForeignKey(discrepancy => discrepancy.ReconciliationMovementId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(discrepancy => new { discrepancy.Status, discrepancy.SaleMovementId });
    }
}
