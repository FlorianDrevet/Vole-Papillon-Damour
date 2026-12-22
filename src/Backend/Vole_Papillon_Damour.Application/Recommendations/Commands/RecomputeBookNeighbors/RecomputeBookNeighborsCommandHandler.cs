using System.Security.Cryptography;
using System.Text;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Recommendations.Similarity;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;

/// <summary>
/// Refreshes the text and the embedding of the requested books and of the books sharing their work, then marks
/// the books whose neighbour lists must change. The neighbour lists themselves are computed by
/// <see cref="RecomputeBookNeighborPassCommand"/>, which runs on its own timer, so a job waits for the embedding
/// only and never for the whole catalogue. Work groups are read in full only when they change.
/// </summary>
public sealed class RecomputeBookNeighborsCommandHandler(
    IProjectDbContext dbContext,
    IRecommendationSettings settings,
    IBookEmbeddingService embeddings,
    IDateTimeProvider dateTimeProvider)
    : IRequestHandler<RecomputeBookNeighborsCommand, RecomputeBookNeighborsResult>
{
    private const string FeatureTextVersion = "similarity-features-v1";
    private const int ChunkSize = 500;

    public async Task<RecomputeBookNeighborsResult> Handle(
        RecomputeBookNeighborsCommand request,
        CancellationToken cancellationToken)
    {
        if (!settings.Enabled || !embeddings.IsConfigured)
        {
            return new RecomputeBookNeighborsResult(0, 0, 0, null);
        }

        var now = dateTimeProvider.UtcNow;
        var visibleIsbns = await ReadVisibleIsbnsAsync(cancellationToken);
        var catalog = await BookNeighborCatalog.LoadAsync(dbContext, visibleIsbns, now, cancellationToken);
        var (groupedFeatures, roots) = WorkGrouping.GroupFeatures(catalog.Select(entry => entry.Raw).ToArray());

        var requestedIsbns = request.Isbn13s?.ToHashSet(StringComparer.Ordinal);
        var requestedFeatures = requestedIsbns is null
            ? Array.Empty<SimilarityFeatures>()
            : catalog
                .Select((entry, index) => (entry, index))
                .Where(item => requestedIsbns.Contains(item.entry.Isbn13))
                .Select(item => groupedFeatures[item.index])
                .ToArray();
        var changedIndices = new List<int>();
        for (var index = 0; index < catalog.Count; index++)
        {
            var requestedBook = requestedIsbns is null || requestedIsbns.Contains(catalog[index].Isbn13);
            var sharesRequestedWork = requestedFeatures.Any(target =>
                SimilarityFeatureBuilder.SameWork(groupedFeatures[index], target));
            if (requestedBook || sharesRequestedWork)
            {
                changedIndices.Add(index);
            }
        }

        var (embeddedCount, changedIsbns, changedProfiles) = await RefreshTextsAndEmbeddingsAsync(
            catalog,
            roots,
            changedIndices,
            now,
            cancellationToken);

        var booksWithVector = 0;
        var changedSet = changedIndices.ToHashSet();
        for (var index = 0; index < catalog.Count; index++)
        {
            var vector = changedSet.Contains(index)
                ? BookNeighborCatalog.CurrentVector(
                    changedProfiles[catalog[index].Isbn13].Embedding,
                    changedProfiles[catalog[index].Isbn13].ProfileTextHash,
                    changedProfiles[catalog[index].Isbn13].EmbeddedTextHash)
                : catalog[index].CurrentVector;
            if (vector is not null)
            {
                booksWithVector++;
            }
        }

        var targets = (requestedIsbns ?? catalog.Select(entry => entry.Isbn13).ToHashSet(StringComparer.Ordinal))
            .Concat(changedIsbns)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        await MarkNeighborsPendingAsync(targets, cancellationToken);

        return new RecomputeBookNeighborsResult(
            requestedIsbns?.Count ?? booksWithVector,
            embeddedCount,
            0,
            null);
    }

    private async Task<HashSet<string>> ReadVisibleIsbnsAsync(CancellationToken cancellationToken)
    {
        var books = await dbContext.Books
            .AsNoTracking()
            .Where(book => !book.IsHiddenFromCatalog && book.RedirectedToIsbn13 == null)
            .Select(book => book.Id)
            .ToListAsync(cancellationToken);
        return books.Select(isbn => isbn.Value).ToHashSet(StringComparer.Ordinal);
    }

    /// <summary>
    /// Rewrites the text and embedding of the changed books. Only the work groups that contain a changed book
    /// are read in full, because their summary is the only input the text needs from other editions.
    /// </summary>
    private async Task<(int EmbeddedCount, HashSet<string> ChangedIsbns, Dictionary<string, BookSimilarityProfile> ChangedProfiles)>
        RefreshTextsAndEmbeddingsAsync(
            List<BookNeighborCatalogEntry> catalog,
            int[] roots,
            List<int> changedIndices,
            DateTime now,
            CancellationToken cancellationToken)
    {
        var changedIsbns = new HashSet<string>(StringComparer.Ordinal);
        var changedProfiles = new Dictionary<string, BookSimilarityProfile>(StringComparer.Ordinal);
        if (changedIndices.Count == 0)
        {
            return (0, changedIsbns, changedProfiles);
        }

        var changedRoots = changedIndices.Select(index => roots[index]).ToHashSet();
        var membersByRoot = Enumerable.Range(0, catalog.Count)
            .Where(index => changedRoots.Contains(roots[index]))
            .GroupBy(index => roots[index])
            .ToDictionary(group => group.Key, group => group.ToArray());
        var memberIsbns = membersByRoot.Values
            .SelectMany(indices => indices)
            .Select(index => catalog[index].Isbn13)
            .ToHashSet(StringComparer.Ordinal);
        var editionsByIsbn = await ReadEditionsAsync(memberIsbns, cancellationToken);
        var summariesByIsbn = await ReadSummariesAsync(memberIsbns, cancellationToken);

        var summaryByRoot = membersByRoot.ToDictionary(
            pair => pair.Key,
            pair => WorkGrouping.SummaryFor(
                pair.Value.Select(index => editionsByIsbn[catalog[index].Isbn13]).ToArray(),
                summariesByIsbn));

        foreach (var chunk in changedIndices.Select(index => catalog[index].Isbn13).Chunk(ChunkSize))
        {
            var loaded = await dbContext.BookSimilarityProfiles
                .Where(profile => chunk.Contains(profile.Isbn13))
                .ToListAsync(cancellationToken);
            foreach (var profile in loaded)
            {
                changedProfiles[profile.Isbn13] = profile;
            }
        }

        var profilesNeedingEmbedding = new List<(BookSimilarityProfile Profile, string TextHash, string Text)>();
        foreach (var index in changedIndices)
        {
            var entry = catalog[index];
            var edition = editionsByIsbn[entry.Isbn13];
            var text = SimilarityFeatureBuilder.ComposeText(edition, summaryByRoot[roots[index]]);
            var textHash = Convert.ToHexString(
                    SHA256.HashData(Encoding.UTF8.GetBytes(
                        $"{FeatureTextVersion}\n{settings.EmbeddingModelVersion ?? "unspecified"}\n{text}")))
                .ToLowerInvariant();
            var profile = changedProfiles[entry.Isbn13];
            profile.SetProfileText(text, textHash);
            if (profile.NeedsEmbedding)
            {
                profilesNeedingEmbedding.Add((profile, textHash, text));
                changedIsbns.Add(entry.Isbn13);
            }
        }

        var embeddedCount = 0;
        if (profilesNeedingEmbedding.Count > 0)
        {
            var vectors = await embeddings.EmbedAsync(
                profilesNeedingEmbedding.Select(item => item.Text).ToArray(),
                cancellationToken);
            if (vectors.Count != profilesNeedingEmbedding.Count)
            {
                throw new InvalidOperationException(
                    $"The embedding provider returned {vectors.Count} vectors for {profilesNeedingEmbedding.Count} texts.");
            }

            for (var index = 0; index < vectors.Count; index++)
            {
                profilesNeedingEmbedding[index].Profile.RecordEmbedding(
                    EmbeddingBytes.ToBytes(vectors[index]),
                    profilesNeedingEmbedding[index].TextHash,
                    now);
                embeddedCount++;
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return (embeddedCount, changedIsbns, changedProfiles);
    }

    /// <summary>
    /// Sets the pending flag with a set-based update. The flag is read by the pass without tracking, so the
    /// database stays the single source of truth for it.
    /// </summary>
    private async Task MarkNeighborsPendingAsync(string[] isbns, CancellationToken cancellationToken)
    {
        foreach (var chunk in isbns.Chunk(ChunkSize))
        {
            var markedAt = dateTimeProvider.UtcNow;
            await dbContext.BookSimilarityFeatures
                .Where(feature => chunk.Contains(feature.Isbn13))
                .ExecuteUpdateAsync(
                    setters => setters
                        .SetProperty(feature => feature.NeighborsPending, true)
                        .SetProperty(feature => feature.UpdatedAt, markedAt),
                    cancellationToken);
        }
    }

    private async Task<Dictionary<string, SimilarityEdition>> ReadEditionsAsync(
        HashSet<string> isbns,
        CancellationToken cancellationToken)
    {
        var editions = new Dictionary<string, SimilarityEdition>(StringComparer.Ordinal);
        foreach (var chunk in isbns.Order(StringComparer.Ordinal).Chunk(ChunkSize))
        {
            var profiles = await dbContext.BookSimilarityProfiles
                .AsNoTracking()
                .Where(profile => chunk.Contains(profile.Isbn13))
                .Select(profile => new { profile.Isbn13, profile.NoticeJson })
                .ToListAsync(cancellationToken);
            foreach (var profile in profiles)
            {
                editions[profile.Isbn13] = BookNeighborCatalog.ParseEdition(profile.Isbn13, profile.NoticeJson);
            }
        }

        return editions;
    }

    private async Task<Dictionary<string, string?>> ReadSummariesAsync(
        HashSet<string> isbns,
        CancellationToken cancellationToken)
    {
        var summaries = new Dictionary<string, string?>(StringComparer.Ordinal);
        var books = dbContext.Books
            .AsNoTracking()
            .Where(book => !book.IsHiddenFromCatalog && book.RedirectedToIsbn13 == null)
            .Select(book => new { Isbn13 = book.Id, book.Summary })
            .AsAsyncEnumerable();
        await foreach (var book in books.WithCancellation(cancellationToken))
        {
            if (isbns.Contains(book.Isbn13.Value))
            {
                summaries[book.Isbn13.Value] = book.Summary;
            }
        }

        return summaries;
    }
}
