using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Recommendations.Similarity;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;

/// <summary>What the neighbour computation needs about one found and visible notice.</summary>
internal sealed record BookNeighborCatalogEntry(
    string Isbn13,
    SimilarityFeatures Raw,
    string? ProfileTextHash,
    string? EmbeddedTextHash,
    float[]? CurrentVector);

/// <summary>
/// Reads the catalogue for the neighbour computations from the compact feature table. A feature row whose fetch
/// time differs from its profile's is rebuilt from the notice first, in chunks, so the result never depends on a
/// stale row.
/// </summary>
internal static class BookNeighborCatalog
{
    private const int ChunkSize = 500;
    private const char SurnameSeparator = '\u001F';

    public static async Task<List<BookNeighborCatalogEntry>> LoadAsync(
        IProjectDbContext dbContext,
        HashSet<string> visibleIsbns,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var profiles = await ReadFoundProfilesAsync(dbContext, visibleIsbns, cancellationToken);
        await RebuildStaleFeaturesAsync(dbContext, profiles, now, cancellationToken);

        var rows = await dbContext.BookSimilarityFeatures
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        var entries = new List<BookNeighborCatalogEntry>(rows.Count);
        foreach (var row in rows)
        {
            if (!profiles.TryGetValue(row.Isbn13, out var profile))
            {
                continue;
            }

            entries.Add(new BookNeighborCatalogEntry(
                row.Isbn13,
                FeaturesFrom(row),
                profile.ProfileTextHash,
                profile.EmbeddedTextHash,
                CurrentVector(profile.Embedding, profile.ProfileTextHash, profile.EmbeddedTextHash)));
        }

        entries.Sort((left, right) => StringComparer.Ordinal.Compare(left.Isbn13, right.Isbn13));
        return entries;
    }

    public static async Task<Guid?> CurrentGenerationIdAsync(IProjectDbContext dbContext, CancellationToken cancellationToken)
    {
        var generation = await dbContext.RecommendationGenerations
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == 1, cancellationToken);
        return generation?.CurrentGenerationId;
    }

    /// <summary>Streams the current neighbour lists, reusing the catalogue's ISBN strings instead of new copies.</summary>
    public static async Task<Dictionary<string, IReadOnlyList<NeighborCandidate>>> LoadCurrentNeighborsAsync(
        IProjectDbContext dbContext,
        Guid? currentGenerationId,
        IReadOnlyCollection<BookNeighborCatalogEntry> catalog,
        CancellationToken cancellationToken)
    {
        if (currentGenerationId is not { } generationId)
        {
            return new Dictionary<string, IReadOnlyList<NeighborCandidate>>(StringComparer.Ordinal);
        }

        var known = catalog.ToDictionary(entry => entry.Isbn13, entry => entry.Isbn13, StringComparer.Ordinal);
        var lists = new Dictionary<string, List<NeighborCandidate>>(StringComparer.Ordinal);
        var rows = dbContext.BookNeighbors
            .AsNoTracking()
            .Where(row => row.GenerationId == generationId)
            .OrderBy(row => row.Isbn13)
            .ThenBy(row => row.Rank)
            .Select(row => new { row.Isbn13, row.NeighborIsbn13, row.Score, row.Reason })
            .AsAsyncEnumerable();
        await foreach (var row in rows.WithCancellation(cancellationToken))
        {
            var isbn13 = known.TryGetValue(row.Isbn13, out var canonical) ? canonical : row.Isbn13;
            var neighborIsbn13 = known.TryGetValue(row.NeighborIsbn13, out var canonicalNeighbor)
                ? canonicalNeighbor
                : row.NeighborIsbn13;
            if (!lists.TryGetValue(isbn13, out var list))
            {
                list = [];
                lists[isbn13] = list;
            }

            list.Add(new NeighborCandidate(neighborIsbn13, row.Score, row.Reason));
        }

        return lists.ToDictionary(
            pair => pair.Key,
            pair => (IReadOnlyList<NeighborCandidate>)pair.Value.ToArray(),
            StringComparer.Ordinal);
    }

    public static SimilarityEdition ParseEdition(string isbn13, string? noticeJson)
    {
        if (string.IsNullOrWhiteSpace(noticeJson))
        {
            throw new InvalidOperationException($"Found notice for {isbn13} has no JSON payload.");
        }

        var edition = JsonSerializer.Deserialize<SimilarityEdition>(noticeJson)
                      ?? throw new InvalidOperationException($"Found notice for {isbn13} is empty.");
        if (!string.Equals(edition.Isbn13, isbn13, StringComparison.Ordinal))
        {
            throw new InvalidOperationException($"Notice ISBN does not match profile {isbn13}.");
        }

        return edition;
    }

    /// <summary>The vector a profile contributes to the neighbour computation, or null when its embedding is stale.</summary>
    public static float[]? CurrentVector(byte[]? embedding, string? profileTextHash, string? embeddedTextHash) =>
        embedding is not null && string.Equals(embeddedTextHash, profileTextHash, StringComparison.Ordinal)
            ? EmbeddingBytes.ToFloats(embedding)
            : null;

    private static async Task<Dictionary<string, FoundProfile>> ReadFoundProfilesAsync(
        IProjectDbContext dbContext,
        HashSet<string> visibleIsbns,
        CancellationToken cancellationToken)
    {
        var profiles = new Dictionary<string, FoundProfile>(StringComparer.Ordinal);
        var stream = dbContext.BookSimilarityProfiles
            .AsNoTracking()
            .Where(profile => profile.NoticeFound)
            .Select(profile => new
            {
                profile.Isbn13,
                profile.NoticeFetchedAt,
                profile.ProfileTextHash,
                profile.EmbeddedTextHash,
                profile.Embedding,
            })
            .AsAsyncEnumerable();
        await foreach (var profile in stream.WithCancellation(cancellationToken))
        {
            if (visibleIsbns.Contains(profile.Isbn13))
            {
                profiles[profile.Isbn13] = new FoundProfile(
                    profile.NoticeFetchedAt ?? DateTime.MinValue,
                    profile.ProfileTextHash,
                    profile.EmbeddedTextHash,
                    profile.Embedding);
            }
        }

        return profiles;
    }

    private static async Task RebuildStaleFeaturesAsync(
        IProjectDbContext dbContext,
        Dictionary<string, FoundProfile> profiles,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var fetchedByIsbn = new Dictionary<string, DateTime>(StringComparer.Ordinal);
        var existing = dbContext.BookSimilarityFeatures
            .AsNoTracking()
            .Select(feature => new { feature.Isbn13, feature.NoticeFetchedAt })
            .AsAsyncEnumerable();
        await foreach (var feature in existing.WithCancellation(cancellationToken))
        {
            fetchedByIsbn[feature.Isbn13] = feature.NoticeFetchedAt;
        }

        var stale = profiles
            .Where(pair => !fetchedByIsbn.TryGetValue(pair.Key, out var fetched) || fetched != pair.Value.NoticeFetchedAt)
            .Select(pair => pair.Key)
            .Order(StringComparer.Ordinal)
            .ToArray();
        foreach (var chunk in stale.Chunk(ChunkSize))
        {
            var notices = await dbContext.BookSimilarityProfiles
                .AsNoTracking()
                .Where(profile => chunk.Contains(profile.Isbn13))
                .Select(profile => new { profile.Isbn13, profile.NoticeJson })
                .ToListAsync(cancellationToken);
            var rows = await dbContext.BookSimilarityFeatures
                .Where(feature => chunk.Contains(feature.Isbn13))
                .ToListAsync(cancellationToken);
            var rowsByIsbn = rows.ToDictionary(row => row.Isbn13, StringComparer.Ordinal);
            foreach (var notice in notices)
            {
                var features = SimilarityFeatureBuilder.Build(ParseEdition(notice.Isbn13, notice.NoticeJson));
                if (!rowsByIsbn.TryGetValue(notice.Isbn13, out var row))
                {
                    row = BookSimilarityFeature.Create(notice.Isbn13, now);
                    dbContext.BookSimilarityFeatures.Add(row);
                }

                row.UpdateFeatures(
                    profiles[notice.Isbn13].NoticeFetchedAt,
                    features.TitleKey,
                    string.Join(SurnameSeparator, features.Surnames.Order(StringComparer.Ordinal)),
                    features.BnfWorkId,
                    features.OpenLibraryWorkKey,
                    features.SeriesKey,
                    features.Tome,
                    (byte)features.Audience,
                    (byte)features.Form,
                    now);
            }

            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    private static SimilarityFeatures FeaturesFrom(BookSimilarityFeature row) => new(
        row.Isbn13,
        row.TitleKey,
        row.Surnames.Length == 0
            ? new HashSet<string>(StringComparer.Ordinal)
            : new HashSet<string>(row.Surnames.Split(SurnameSeparator), StringComparer.Ordinal),
        row.BnfWorkId,
        row.OpenLibraryWorkKey,
        row.SeriesKey,
        row.Tome,
        (SimilarityAudience)row.Audience,
        (SimilarityForm)row.Form);

    private sealed record FoundProfile(
        DateTime NoticeFetchedAt,
        string? ProfileTextHash,
        string? EmbeddedTextHash,
        byte[]? Embedding);
}
