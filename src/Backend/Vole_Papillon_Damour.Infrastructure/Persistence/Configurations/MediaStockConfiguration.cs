using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaStockConfiguration : IEntityTypeConfiguration<MediaStock>
{
    public void Configure(EntityTypeBuilder<MediaStock> builder)
    {
        builder.ToTable("MediaStocks", table => table.HasCheckConstraint("CK_MediaStocks_Quantity", "[Quantity] >= 0"));
        builder.HasKey(stock => stock.EditionId);
        builder.Property(stock => stock.EditionId).ValueGeneratedNever();
        builder.Property(stock => stock.Version).IsConcurrencyToken();
        builder.HasOne<MediaEdition>().WithOne().HasForeignKey<MediaStock>(stock => stock.EditionId).OnDelete(DeleteBehavior.Restrict);
    }
}
