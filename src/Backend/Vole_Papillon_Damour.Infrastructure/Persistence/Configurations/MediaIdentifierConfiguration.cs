using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaIdentifierConfiguration : IEntityTypeConfiguration<MediaIdentifier>
{
    public void Configure(EntityTypeBuilder<MediaIdentifier> builder)
    {
        builder.ToTable("MediaIdentifiers");
        builder.HasKey(identifier => new { identifier.EditionId, identifier.Gtin });
        builder.Property(identifier => identifier.Gtin).HasColumnType("char(13)").IsUnicode(false);
        builder.HasOne<MediaEdition>().WithMany().HasForeignKey(identifier => identifier.EditionId).OnDelete(DeleteBehavior.Restrict);
        // A commercial code may identify several physical editions.
        builder.HasIndex(identifier => identifier.Gtin);
    }
}
