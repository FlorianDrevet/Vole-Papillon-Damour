using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.BookAggregate.Entities;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class BookIsbndbOtherIsbnRelationConfiguration
    : IEntityTypeConfiguration<BookIsbndbOtherIsbnRelation>
{
    public void Configure(EntityTypeBuilder<BookIsbndbOtherIsbnRelation> builder)
    {
        builder.ToTable("BookIsbndbOtherIsbnRelations");
        builder.HasKey(relation => new { relation.SourceIsbn, relation.RelatedIsbn });
        builder.Property(relation => relation.SourceIsbn)
            .HasColumnType("char(13)")
            .IsUnicode(false)
            .ValueGeneratedNever()
            .HasConversion(code => code.Value, value => BookPersistenceConversions.ParseBookCode(value));
        builder.Property(relation => relation.RelatedIsbn)
            .HasColumnType("char(13)")
            .IsUnicode(false)
            .ValueGeneratedNever()
            .HasConversion(code => code.Value, value => BookPersistenceConversions.ParseBookCode(value));

        builder.HasOne<BookIsbndbRecord>()
            .WithMany()
            .HasForeignKey(relation => relation.SourceIsbn)
            .HasConstraintName("FK_BookIsbndbOtherIsbnRelations_BookIsbndbRecords_SourceIsbn")
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(relation => new { relation.RelatedIsbn, relation.SourceIsbn })
            .HasDatabaseName("IX_BookIsbndbOtherIsbnRelations_RelatedIsbn_SourceIsbn");
    }
}
