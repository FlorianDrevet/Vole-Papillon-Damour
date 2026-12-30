using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Vole_Papillon_Damour.Infrastructure.Persistence;

namespace Vole_Papillon_Damour.Infrastructure.Services.MediaNotices;

public sealed class MediaNoticeQuota
{
    public string Source { get; set; } = "";
    public DateTime NextAllowedAt { get; set; }
    public DateTime DayUtc { get; set; }
    public int DayCount { get; set; }
    public DateTime? BlockedUntil { get; set; }
}

public sealed class MediaNoticeQuotaConfiguration : IEntityTypeConfiguration<MediaNoticeQuota>
{
    public void Configure(EntityTypeBuilder<MediaNoticeQuota> b)
    {
        b.ToTable("MediaNoticeQuotas");
        b.HasKey(q => q.Source);
        b.Property(q => q.Source).HasMaxLength(40);
        b.Property(q => q.DayUtc).HasColumnType("date");
    }
}

public interface IMediaNoticeQuota
{
    Task<bool> AcquireUpcAsync(CancellationToken ct);
    Task BlockUpcAsync(TimeSpan delay, CancellationToken ct);
}

public sealed class SqlMediaNoticeQuota(IServiceScopeFactory scopes) : IMediaNoticeQuota
{
    public async Task<bool> AcquireUpcAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectDbContext>();
        await db.Database.OpenConnectionAsync(ct);
        await using var cmd = db.Database.GetDbConnection().CreateCommand();
        cmd.CommandTimeout = 2;
        cmd.CommandText = """
            SET NOCOUNT ON; SET XACT_ABORT ON;
            BEGIN TRANSACTION;
            DECLARE @now datetime2 = SYSUTCDATETIME(), @day date = CONVERT(date, SYSUTCDATETIME()), @allowed bit = 0;
            IF NOT EXISTS (SELECT 1 FROM MediaNoticeQuotas WITH (UPDLOCK, HOLDLOCK) WHERE Source = N'UpcItemDb')
                INSERT INTO MediaNoticeQuotas (Source, NextAllowedAt, DayUtc, DayCount) VALUES (N'UpcItemDb', @now, @day, 0);
            UPDATE MediaNoticeQuotas SET NextAllowedAt = DATEADD(second, 15, @now),
                DayCount = CASE WHEN DayUtc = @day THEN DayCount + 1 ELSE 1 END, DayUtc = @day
            WHERE Source = N'UpcItemDb' AND NextAllowedAt <= @now AND (BlockedUntil IS NULL OR BlockedUntil <= @now)
                AND (DayUtc <> @day OR DayCount < 60);
            IF @@ROWCOUNT = 1 SET @allowed = 1;
            COMMIT;
            SELECT @allowed;
            """;
        return await cmd.ExecuteScalarAsync(ct) is true;
    }

    public async Task BlockUpcAsync(TimeSpan delay, CancellationToken ct)
    {
        var seconds = (int)Math.Clamp(delay.TotalSeconds, 15, 86400);
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectDbContext>();
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE MediaNoticeQuotas SET BlockedUntil = DATEADD(second, {seconds}, SYSUTCDATETIME())
            WHERE Source = N'UpcItemDb' AND (BlockedUntil IS NULL OR BlockedUntil < DATEADD(second, {seconds}, SYSUTCDATETIME()))
            """, ct);
    }
}