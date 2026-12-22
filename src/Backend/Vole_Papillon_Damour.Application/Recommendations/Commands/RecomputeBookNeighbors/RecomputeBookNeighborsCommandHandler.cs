using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Recommendations.Similarity;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;

/// <summary>
/// Recomputes the neighbour lists of the requested books. Memory stays small by design: every notice is
/// read once and reduced to its features and vector, the summaries and notice texts are read only for the
/// work groups whose text changes, and tracked entities are limited to the profiles that get written.
/// The results are the same as the former implementation, which kept every notice, summary and entity alive.
/// </summary>
public sealed class RecomputeBookNeighborsCommandHandler(
    IProjectDbContext dbContext,
    IRecommendationSettings settings,
    IBookEmbeddingService embeddings,
    IBookNeighborWriter neighborWriter,
    IDateTimeProvider dateTimeProvider)
    : IRequestHandler<RecomputeBookNeighborsCommand, RecomputeBookNeighborsResult>
{
    private const string FeatureTextVersion = "similarity-features-v1";
    private const int ProfileChunkSize = 500;

    /// <summary>Everything the neighbour computation needs about one found and visible notice.</summary>
    private sealed record CatalogEntry(
        string Isbn13,
        SimilarityFeatures Raw,
        string? ProfileTextHash,
        string? EmbeddedTextHash,
        float[]? CurrentVector);

    public async Task<RecomputeBookNeighborsResult> Handle(
        RecomputeBookNeighborsCommand request,
        CancellationToken cancellationToken)
    {
        if (!settings.Enabled || !embeddings.IsConfigured)
        {
            return new RecomputeBookNeighborsResult(0, 0, 0, null);
        }

        var now = dateTimeProvider.UtcNow;
        var books = await dbContext.Books
            .AsNoTracking()
            .Where(book => !book.IsHiddenFromCatalog && book.RedirectedToIsbn13 == null)
            .Select(book => new { Isbn13 = book.Id, book.IsFavoriteReference })
            .ToListAsync(cancellationToken);
        var visibleIsbns = books.Select(book => book.Isbn13.Value).ToHashSet(StringComparer.Ordinal);
        var candidateEligible = books
            .Where(book => !book.IsFavoriteReference)
            .Select(book => book.Isbn13.Value)
            .ToHashSet(StringComparer.Ordinal);

        var catalog = await ReadCatalogAsync(visibleIsbns, cancellationToken);
        var rawFeatures = catalog.Select(entry => entry.Raw).ToArray();
        var (groupedFeatures, roots) = WorkGrouping.GroupFeatures(rawFeatures);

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

        var features = new List<SimilarityFeatures>();
        var vectors = new List<float[]>();
        var changedSet = changedIndices.ToHashSet();
        for (var index = 0; index < catalog.Count; index++)
        {
            var vector = changedSet.Contains(index)
                ? CurrentVector(changedProfiles[catalog[index].Isbn13])
                : catalog[index].CurrentVector;
            if (vector is null)
            {
                continue;
            }

            features.Add(groupedFeatures[index]);
            vectors.Add(vector);
        }

        Dictionary<string, IReadOnlyList<NeighborCandidate>> neighborsByIsbn;
        if (requestedIsbns is null)
        {
            neighborsByIsbn = new Dictionary<string, IReadOnlyList<NeighborCandidate>>(
                NeighborComputer.Compute(features, vectors, settings.NeighborsPerBook, candidateEligible),
                StringComparer.Ordinal);
        }
        else
        {
            var currentNeighbors = await LoadCurrentNeighborsAsync(catalog, cancellationToken);
            var changedTargets = requestedIsbns.Concat(changedIsbns)
                .Distinct(StringComparer.Ordinal)
                .ToArray();
            neighborsByIsbn = new Dictionary<string, IReadOnlyList<NeighborCandidate>>(
                NeighborComputer.ComputeIncremental(
                    features,
                    vectors,
                    changedTargets,
                    currentNeighbors,
                    settings.NeighborsPerBook,
                    candidateEligible),
                StringComparer.Ordinal);
        }

        var rows = new List<BookNeighborRow>();
        foreach (var (isbn13, neighbors) in neighborsByIsbn)
        {
            for (var index = 0; index < neighbors.Count; index++)
            {
                var neighbor = neighbors[index];
                rows.Add(new BookNeighborRow(
                    isbn13,
                    checked((byte)(index + 1)),
                    neighbor.NeighborIsbn13,
                    neighbor.Score,
                    neighbor.Reason));
            }
        }

        var generationId = Guid.NewGuid();
        if (requestedIsbns is null)
        {
            await neighborWriter.WriteGenerationAsync(
                generationId,
                rows,
                features.Count,
                now,
                cancellationToken);
        }
        else
        {
            generationId = await neighborWriter.WriteIncrementalGenerationAsync(
                generationId,
                neighborsByIsbn.Keys.ToArray(),
                rows,
                features.Count,
                now,
                cancellationToken);
        }

        return new RecomputeBookNeighborsResult(
            requestedIsbns is null ? features.Count : requestedIsbns.Count,
            embeddedCount,
            rows.Count,
            generationId);
    }

    /// <summary>Reads each found, visible notice once, in ISBN order, keeping only what the computation uses.</summary>
    private async Task<List<CatalogEntry>> ReadCatalogAsync(
        HashSet<string> visibleIsbns,
        CancellationToken cancellationToken)
    {
        var entries = new List<CatalogEntry>();
        var profiles = dbContext.BookSimilarityProfiles
            .AsNoTracking()
            .Where(profile => profile.NoticeFound)
            .Select(profile => new
            {
                profile.Isbn13,
                profile.NoticeJson,
                profile.Embedding,
                profile.ProfileTextHash,
                profile.EmbeddedTextHash,
            })
            .AsAsyncEnumerable();
        await foreach (var profile in profiles.WithCancellation(cancellationToken))
        {
            if (!visibleIsbns.Contains(profile.Isbn13))
            {
                continue;
            }

            var edition = ParseEdition(profile.Isbn13, profile.NoticeJson);
            entries.Add(new CatalogEntry(
                profile.Isbn13,
                SimilarityFeatureBuilder.Build(edition),
                profile.ProfileTextHash,
                profile.EmbeddedTextHash,
                CurrentVector(profile.Embedding, profile.ProfileTextHash, profile.EmbeddedTextHash)));
        }

        entries.Sort((left, right) => StringComparer.Ordinal.Compare(left.Isbn13, right.Isbn13));
        return entries;
    }

    private static SimilarityEdition ParseEdition(string isbn13, string? noticeJson)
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

    /// <summary>
    /// Rewrites the text and embedding of the changed books. Only the work groups that contain a changed book
    /// are read in full, because their summary is the only input the text needs from other editions.
    /// </summary>
    private async Task<(int EmbeddedCount, HashSet<string> ChangedIsbns, Dictionary<string, BookSimilarityProfile> ChangedProfiles)>
        RefreshTextsAndEmbeddingsAsync(
            List<CatalogEntry> catalog,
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

        foreach (var chunk in changedIndices.Select(index => catalog[index].Isbn13).Chunk(ProfileChunkSize))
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

    /// <summary>The vector a profile contributes to the neighbour computation, or null when its embedding is stale.</summary>
    private static float[]? CurrentVector(BookSimilarityProfile profile) =>
        CurrentVector(profile.Embedding, profile.ProfileTextHash, profile.EmbeddedTextHash);

    private static float[]? CurrentVector(byte[]? embedding, string? profileTextHash, string? embeddedTextHash) =>
        embedding is not null && string.Equals(embeddedTextHash, profileTextHash, StringComparison.Ordinal)
            ? EmbeddingBytes.ToFloats(embedding)
            : null;

    private async Task<Dictionary<string, SimilarityEdition>> ReadEditionsAsync(
        HashSet<string> isbns,
        CancellationToken cancellationToken)
    {
        var editions = new Dictionary<string, SimilarityEdition>(StringComparer.Ordinal);
        var profiles = dbContext.BookSimilarityProfiles
            .AsNoTracking()
            .Where(profile => profile.NoticeFound)
            .Select(profile => new { profile.Isbn13, profile.NoticeJson })
            .AsAsyncEnumerable();
        await foreach (var profile in profiles.WithCancellation(cancellationToken))
        {
            if (isbns.Contains(profile.Isbn13))
            {
                editions[profile.Isbn13] = ParseEdition(profile.Isbn13, profile.NoticeJson);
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

    /// <summary>Streams the current neighbour lists, reusing the catalogue's ISBN strings instead of new copies.</summary>
    private async Task<Dictionary<string, IReadOnlyList<NeighborCandidate>>> LoadCurrentNeighborsAsync(
        List<CatalogEntry> catalog,
        CancellationToken cancellationToken)
    {
        var generation = await dbContext.RecommendationGenerations
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == 1, cancellationToken);
        if (generation?.CurrentGenerationId is not { } currentGenerationId)
        {
            return new Dictionary<string, IReadOnlyList<NeighborCandidate>>(StringComparer.Ordinal);
        }

        var known = catalog.ToDictionary(entry => entry.Isbn13, entry => entry.Isbn13, StringComparer.Ordinal);
        var lists = new Dictionary<string, List<NeighborCandidate>>(StringComparer.Ordinal);
        var rows = dbContext.BookNeighbors
            .AsNoTracking()
            .Where(row => row.GenerationId == currentGenerationId)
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
}
