using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaCatalogChangeConfiguration : IEntityTypeConfiguration<MediaCatalogChange>
{
    public void Configure(EntityTypeBuilder<MediaCatalogChange> builder)
    {
        builder.ToTable("MediaCatalogChanges");
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).ValueGeneratedOnAdd();
        builder.Property(c => c.Stamp).IsRowVersion();
        builder.HasIndex(c => c.Stamp);
        builder.HasOne<MediaEdition>().WithMany().HasForeignKey(c => c.EditionId).OnDelete(DeleteBehavior.Restrict);
    }
}
