using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class BookSimilarityFeatureConfiguration : IEntityTypeConfiguration<BookSimilarityFeature>
{
    public void Configure(EntityTypeBuilder<BookSimilarityFeature> builder)
    {
        builder.ToTable("BookSimilarityFeatures");
        builder.HasKey(feature => feature.Isbn13);
        builder.Property(feature => feature.Isbn13)
            .HasColumnType("char(13)")
            .IsUnicode(false)
            .ValueGeneratedNever();
        builder.Property(feature => feature.NoticeFetchedAt).HasColumnType("datetime2(7)").IsRequired();
        builder.Property(feature => feature.Tome);
        builder.Property(feature => feature.Audience).IsRequired();
        builder.Property(feature => feature.Form).IsRequired();
        builder.Property(feature => feature.TitleKey).IsRequired();
        builder.Property(feature => feature.Surnames).IsRequired();
        builder.Property(feature => feature.NeighborsPending).IsRequired();
        builder.Property(feature => feature.UpdatedAt).HasColumnType("datetime2(7)").IsRequired();
        builder.HasIndex(feature => feature.NeighborsPending);
    }
}
