using System.Data;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Isbndb;
using Vole_Papillon_Damour.Domain.ActualityAggregate;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate.Entities;
using Vole_Papillon_Damour.Domain.AssociationSettingsAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate;
using Vole_Papillon_Damour.Domain.BookAggregate.Entities;
using Vole_Papillon_Damour.Domain.BookMovementAggregate;
using Vole_Papillon_Damour.Domain.EventsAggregate;
using Vole_Papillon_Damour.Domain.OrderAggregate;
using Vole_Papillon_Damour.Domain.MemberSelectionAggregate;
using Vole_Papillon_Damour.Domain.MemberCardAggregate;
using Vole_Papillon_Damour.Domain.CheckoutPassageAggregate;
using Vole_Papillon_Damour.Domain.NotFoundReportAggregate;
using Vole_Papillon_Damour.Domain.ManualRequestAggregate;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;
using Vole_Papillon_Damour.Domain.ProductAggregate;
using Vole_Papillon_Damour.Domain.RareBookAggregate;
using Vole_Papillon_Damour.Domain.RareBookAggregate.Entities;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate;
using Vole_Papillon_Damour.Domain.WatchlistAggregate;
using Vole_Papillon_Damour.Domain.IsbndbAggregate;
using Vole_Papillon_Damour.Domain.FavoriteBookAggregate;
using Vole_Papillon_Damour.Domain.FairDigestAggregate;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.AdminDashboardAggregate;
using Vole_Papillon_Damour.Infrastructure.Persistence.Outbox;

namespace Vole_Papillon_Damour.Infrastructure.Persistence;

public class ProjectDbContext(DbContextOptions<ProjectDbContext> options) : DbContext(options), IProjectDbContext
{
    public DbSet<Product> Products => Set<Product>();
    public DbSet<User> Users => Set<User>();
    public DbSet<MemberGenreFavorite> MemberGenreFavorites => Set<MemberGenreFavorite>();
    public DbSet<AssoEvents> AssoEvents => Set<AssoEvents>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<Actuality> Actualities => Set<Actuality>();
    public DbSet<SocialPostImport> SocialPostImports => Set<SocialPostImport>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<Book> Books => Set<Book>();
    public DbSet<BookIsbndbRecord> BookIsbndbRecords => Set<BookIsbndbRecord>();
    public DbSet<BookIsbndbOtherIsbnRelation> BookIsbndbOtherIsbnRelations => Set<BookIsbndbOtherIsbnRelation>();
    public DbSet<IsbndbQuotaState> IsbndbQuotaStates => Set<IsbndbQuotaState>();
    public DbSet<IsbndbDailyUsage> IsbndbDailyUsages => Set<IsbndbDailyUsage>();
    public DbSet<IsbndbCatchUpRun> IsbndbCatchUpRuns => Set<IsbndbCatchUpRun>();
    public DbSet<BookGenre> BookGenres => Set<BookGenre>();
    public DbSet<BookAnnouncement> BookAnnouncements => Set<BookAnnouncement>();
    public DbSet<BookMovement> BookMovements => Set<BookMovement>();
    public DbSet<MediaEdition> MediaEditions => Set<MediaEdition>();
    public DbSet<MediaIdentifier> MediaIdentifiers => Set<MediaIdentifier>();
    public DbSet<MediaStock> MediaStocks => Set<MediaStock>();
    public DbSet<MediaMovement> MediaMovements => Set<MediaMovement>();
    public DbSet<MediaDiscrepancy> MediaDiscrepancies => Set<MediaDiscrepancy>();
    public DbSet<Vole_Papillon_Damour.Infrastructure.Services.MediaNotices.MediaNoticeQuota> MediaNoticeQuotas => Set<Vole_Papillon_Damour.Infrastructure.Services.MediaNotices.MediaNoticeQuota>();
    public DbSet<MediaPilot> MediaPilots => Set<MediaPilot>();
    public DbSet<MediaPilotWindow> MediaPilotWindows => Set<MediaPilotWindow>();
    public DbSet<MediaScanReceipt> MediaScanReceipts => Set<MediaScanReceipt>();
    public DbSet<MediaCatalogChange> MediaCatalogChanges => Set<MediaCatalogChange>();
    public DbSet<ScanSession> ScanSessions => Set<ScanSession>();
    public DbSet<AssociationSettings> AssociationSettings => Set<AssociationSettings>();
    public DbSet<Watchlist> Watchlists => Set<Watchlist>();
    public DbSet<WatchlistItem> WatchlistItems => Set<WatchlistItem>();
    public DbSet<UserAlertHistory> UserAlertHistories => Set<UserAlertHistory>();
    public DbSet<EmailBounceEvent> EmailBounceEvents => Set<EmailBounceEvent>();
    public DbSet<RareBook> RareBooks => Set<RareBook>();
    public DbSet<RareBookPhoto> RareBookPhotos => Set<RareBookPhoto>();
    public DbSet<RareBookTombstone> RareBookTombstones => Set<RareBookTombstone>();
    public DbSet<MemberSelectionItem> MemberSelectionItems => Set<MemberSelectionItem>();
    public DbSet<MemberCard> MemberCards => Set<MemberCard>();
    public DbSet<CheckoutPassage> CheckoutPassages => Set<CheckoutPassage>();
    public DbSet<CheckoutPassageLine> CheckoutPassageLines => Set<CheckoutPassageLine>();
    public DbSet<BookNotFoundReport> BookNotFoundReports => Set<BookNotFoundReport>();
    public DbSet<BookSimilarityProfile> BookSimilarityProfiles => Set<BookSimilarityProfile>();
    public DbSet<BookRecommendationJob> BookRecommendationJobs => Set<BookRecommendationJob>();
    public DbSet<BookNeighbor> BookNeighbors => Set<BookNeighbor>();
    public DbSet<BookSimilarityFeature> BookSimilarityFeatures => Set<BookSimilarityFeature>();
    public DbSet<RecommendationGeneration> RecommendationGenerations => Set<RecommendationGeneration>();
    public DbSet<AdminDashboardSnapshot> AdminDashboardSnapshots => Set<AdminDashboardSnapshot>();
    public DbSet<MemberRecommendationPreference> MemberRecommendationPreferences => Set<MemberRecommendationPreference>();
    public DbSet<MemberFavoriteBook> MemberFavoriteBooks => Set<MemberFavoriteBook>();
    public DbSet<AnonymousFavoriteCount> AnonymousFavoriteCounts => Set<AnonymousFavoriteCount>();
    public DbSet<FairDigestCampaign> FairDigestCampaigns => Set<FairDigestCampaign>();
    public DbSet<FairDigestDelivery> FairDigestDeliveries => Set<FairDigestDelivery>();
    public DbSet<ManualRequester> ManualRequesters => Set<ManualRequester>();
    public DbSet<ManualBookRequest> ManualBookRequests => Set<ManualBookRequest>();

    public async Task<IReadOnlyList<MediaChangePosition>> ReadMediaChangesAsync(byte[] after, int take, CancellationToken cancellationToken)
    {
        if (Database.IsSqlServer())
        {
            // A committed higher stamp must never overtake a still-active lower stamp.
            var rows = await MediaCatalogChanges.FromSqlInterpolated($"SELECT TOP ({take}) * FROM [MediaCatalogChanges] WHERE [Stamp] > {after} AND [Stamp] < MIN_ACTIVE_ROWVERSION() ORDER BY [Stamp]")
                .AsNoTracking().ToListAsync(cancellationToken);
            return rows.Select(c => new MediaChangePosition(c.EditionId, c.Stamp)).ToArray();
        }
        var id = System.Buffers.Binary.BinaryPrimitives.ReadInt64BigEndian(after);
        var changes = await MediaCatalogChanges.AsNoTracking().Where(c => c.Id > id).OrderBy(c => c.Id).Take(take).ToListAsync(cancellationToken);
        return changes.Select(c =>
        {
            var stamp = new byte[8];
            System.Buffers.Binary.BinaryPrimitives.WriteInt64BigEndian(stamp, c.Id);
            return new MediaChangePosition(c.EditionId, stamp);
        }).ToArray();
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        return SaveChangesAsync(acceptAllChangesOnSuccess, CancellationToken.None)
            .GetAwaiter()
            .GetResult();
    }

    public override async Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default)
    {
        var autoDetectChangesEnabled = ChangeTracker.AutoDetectChangesEnabled;
        if (autoDetectChangesEnabled)
        {
            ChangeTracker.DetectChanges();
            ChangeTracker.AutoDetectChangesEnabled = false;
        }

        try
        {
            var mediaIds = ChangeTracker.Entries<MediaEdition>().Where(e => e.State is EntityState.Added or EntityState.Modified).Select(e => e.Entity.Id)
                .Concat(ChangeTracker.Entries<MediaStock>().Where(e => e.State is EntityState.Added or EntityState.Modified).Select(e => e.Entity.EditionId))
                .Concat(ChangeTracker.Entries<MediaIdentifier>().Where(e => e.State is EntityState.Added or EntityState.Deleted).Select(e => e.Entity.EditionId))
                .Distinct().ToArray();
            MediaCatalogChanges.AddRange(mediaIds.Select(MediaCatalogChange.Create));
            var changedRecords = ChangeTracker.Entries<BookIsbndbRecord>()
                .Where(entry => entry.State is EntityState.Added or EntityState.Modified)
                .Select(entry => entry.Entity)
                .ToArray();
            if (changedRecords.Length == 0)
            {
                return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken)
                    .ConfigureAwait(false);
            }

            if (Database.CurrentTransaction is not null)
            {
                await SynchronizeBookIsbndbOtherIsbnRelationsAsync(changedRecords, cancellationToken)
                    .ConfigureAwait(false);
                return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken)
                    .ConfigureAwait(false);
            }

            await using var transaction = await Database.BeginTransactionAsync(
                IsolationLevel.Serializable,
                cancellationToken).ConfigureAwait(false);
            await SynchronizeBookIsbndbOtherIsbnRelationsAsync(changedRecords, cancellationToken)
                .ConfigureAwait(false);
            var saveCount = await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken)
                .ConfigureAwait(false);
            await transaction.CommitAsync(cancellationToken).ConfigureAwait(false);
            return saveCount;
        }
        finally
        {
            ChangeTracker.AutoDetectChangesEnabled = autoDetectChangesEnabled;
        }
    }

    private async Task SynchronizeBookIsbndbOtherIsbnRelationsAsync(
        IReadOnlyCollection<BookIsbndbRecord> changedRecords,
        CancellationToken cancellationToken)
    {
        var sourceIsbns = changedRecords
            .Select(record => record.Isbn13)
            .Distinct()
            .ToArray();
        var currentRelations = await BookIsbndbOtherIsbnRelations
            .Where(relation => sourceIsbns.Contains(relation.SourceIsbn))
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
        var currentBySource = currentRelations
            .GroupBy(relation => relation.SourceIsbn)
            .ToDictionary(group => group.Key, group => group.ToList());

        foreach (var record in changedRecords)
        {
            var desiredCodes = IsbndbOtherIsbnParser.ParseCatalogRelatedCodes(record.OtherIsbns)
                .Where(code => code != record.Isbn13)
                .ToHashSet();
            if (currentBySource.TryGetValue(record.Isbn13, out var existingRelations))
            {
                foreach (var relation in existingRelations)
                {
                    if (desiredCodes.Remove(relation.RelatedIsbn))
                    {
                        continue;
                    }

                    BookIsbndbOtherIsbnRelations.Remove(relation);
                }
            }

            BookIsbndbOtherIsbnRelations.AddRange(desiredCodes.Select(code =>
                new BookIsbndbOtherIsbnRelation(record.Isbn13, code)));
        }
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder
            .ApplyConfigurationsFromAssembly(typeof(ProjectDbContext).Assembly);
        Configurations.IsbndbConfigurations.Apply(modelBuilder);
        if (!Database.IsSqlServer())
            modelBuilder.Entity<MediaCatalogChange>().Property(c => c.Stamp).ValueGeneratedNever().HasColumnType("BLOB");
        // SQLite ne connaît pas les séquences : elles ne sont déclarées que pour SQL Server (RG-171).
        if (Database.IsSqlServer())
        {
            Configurations.InternalBookCodeNumberingConfiguration.Apply(modelBuilder);
        }

        Vole_Papillon_Damour.Application.Common.Persistence.RowVersionQueries.Register(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }

}
