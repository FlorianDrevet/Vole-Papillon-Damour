using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

public sealed class MediaPilotConfiguration :
    IEntityTypeConfiguration<MediaPilot>, IEntityTypeConfiguration<MediaPilotWindow>, IEntityTypeConfiguration<MediaScanReceipt>
{
    public void Configure(EntityTypeBuilder<MediaPilot> builder)
    {
        builder.ToTable("MediaPilots");
        builder.HasKey(p => p.FairId);
        builder.Property(p => p.FairId).ValueGeneratedNever().HasConversion(id => id.Value, value => AssoEventsId.Create(value));
        builder.Property(p => p.UpdatedBy).HasConversion(id => id.Value, value => UserId.Create(value));
        builder.Property(p => p.Version).IsConcurrencyToken();
        builder.HasOne<AssoEvents>().WithMany().HasForeignKey(p => p.FairId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(p => p.UpdatedBy).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<MediaPilotWindow> builder)
    {
        builder.ToTable("MediaPilotWindows");
        builder.HasKey(w => w.Id);
        builder.Property(w => w.Id).ValueGeneratedNever();
        builder.Property(w => w.FairId).HasConversion(id => id.Value, value => AssoEventsId.Create(value));
        builder.Property(w => w.OpenedAt).HasConversion(BookPersistenceConversions.UtcDateTimeConverter);
        builder.Property(w => w.ClosedAt).HasConversion(BookPersistenceConversions.NullableUtcDateTimeConverter);
        builder.HasOne<MediaPilot>().WithMany().HasForeignKey(w => w.FairId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(w => w.FairId).IsUnique().HasFilter("[ClosedAt] IS NULL");
    }

    public void Configure(EntityTypeBuilder<MediaScanReceipt> builder)
    {
        builder.ToTable("MediaScanReceipts");
        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).ValueGeneratedNever();
        builder.Property(r => r.Fingerprint).HasMaxLength(64).IsRequired();
        builder.HasOne<MediaPilotWindow>().WithMany().HasForeignKey(r => r.WindowId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(r => r.WindowId);
    }
}
