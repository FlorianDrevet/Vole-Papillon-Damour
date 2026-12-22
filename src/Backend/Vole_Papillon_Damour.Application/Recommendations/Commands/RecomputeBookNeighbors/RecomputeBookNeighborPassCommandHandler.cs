using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Recommendations.Similarity;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;

/// <summary>
/// Recomputes the neighbour lists of the pending books, as one new generation. A pending flag is cleared only when
/// it was set before this pass started, so a book marked during the pass keeps its flag for the next one.
/// </summary>
public sealed class RecomputeBookNeighborPassCommandHandler(
    IProjectDbContext dbContext,
    IRecommendationSettings settings,
    IBookNeighborWriter neighborWriter,
    IDateTimeProvider dateTimeProvider)
    : IRequestHandler<RecomputeBookNeighborPassCommand, BookNeighborPassResult>
{
    public async Task<BookNeighborPassResult> Handle(
        RecomputeBookNeighborPassCommand request,
        CancellationToken cancellationToken)
    {
        if (!settings.Enabled)
        {
            return new BookNeighborPassResult(0, 0, null);
        }

        var startedAt = dateTimeProvider.UtcNow;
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

        var catalog = await BookNeighborCatalog.LoadAsync(dbContext, visibleIsbns, startedAt, cancellationToken);
        if (catalog.Count == 0)
        {
            return new BookNeighborPassResult(0, 0, null);
        }

        var (groupedFeatures, _) = WorkGrouping.GroupFeatures(catalog.Select(entry => entry.Raw).ToArray());
        var features = new List<SimilarityFeatures>();
        var vectors = new List<float[]>();
        for (var index = 0; index < catalog.Count; index++)
        {
            if (catalog[index].CurrentVector is { } vector)
            {
                features.Add(groupedFeatures[index]);
                vectors.Add(vector);
            }
        }

        var pending = await dbContext.BookSimilarityFeatures
            .AsNoTracking()
            .Where(feature => feature.NeighborsPending)
            .Select(feature => feature.Isbn13)
            .ToListAsync(cancellationToken);
        var pendingSet = pending.ToHashSet(StringComparer.Ordinal);
        var targets = catalog.Select(entry => entry.Isbn13).Where(pendingSet.Contains).ToArray();

        if (targets.Length == 0)
        {
            // Flags on books outside the catalogue (hidden, redirected) would otherwise stay set forever.
            await ClearPendingAsync(startedAt, cancellationToken);
            return new BookNeighborPassResult(0, 0, null);
        }

        // When every book is pending, the whole catalogue is computed at once; otherwise only the pending books
        // are recomputed against the current generation.
        if (targets.Length == catalog.Count)
        {
            var generationId = Guid.NewGuid();
            var neighbors = NeighborComputer.Compute(features, vectors, settings.NeighborsPerBook, candidateEligible);
            var rows = ToRows(neighbors);
            await neighborWriter.WriteGenerationAsync(generationId, rows, features.Count, startedAt, cancellationToken);
            await ClearPendingAsync(startedAt, cancellationToken);
            return new BookNeighborPassResult(catalog.Count, rows.Count, generationId);
        }

        var currentGenerationId = await BookNeighborCatalog.CurrentGenerationIdAsync(dbContext, cancellationToken);
        var currentNeighbors = await BookNeighborCatalog.LoadCurrentNeighborsAsync(
            dbContext,
            currentGenerationId,
            catalog,
            cancellationToken);
        var neighborsByIsbn = new Dictionary<string, IReadOnlyList<NeighborCandidate>>(
            NeighborComputer.ComputeIncremental(
                features,
                vectors,
                targets,
                currentNeighbors,
                settings.NeighborsPerBook,
                candidateEligible),
            StringComparer.Ordinal);
        var incrementalRows = ToRows(neighborsByIsbn);
        var incrementalGenerationId = await neighborWriter.WriteIncrementalGenerationAsync(
            Guid.NewGuid(),
            neighborsByIsbn.Keys.ToArray(),
            incrementalRows,
            features.Count,
            startedAt,
            cancellationToken);
        await ClearPendingAsync(startedAt, cancellationToken);
        return new BookNeighborPassResult(targets.Length, incrementalRows.Count, incrementalGenerationId);
    }

    private static List<BookNeighborRow> ToRows(IEnumerable<KeyValuePair<string, IReadOnlyList<NeighborCandidate>>> neighborsByIsbn)
    {
        var rows = new List<BookNeighborRow>();
        foreach (var (isbn13, neighbors) in neighborsByIsbn)
        {
            AddRows(rows, isbn13, neighbors);
        }

        return rows;
    }

    private static void AddRows(List<BookNeighborRow> rows, string isbn13, IReadOnlyList<NeighborCandidate> neighbors)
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

    /// <summary>Clears the flags set before the pass started. Rows marked later keep theirs.</summary>
    private async Task ClearPendingAsync(DateTime startedAt, CancellationToken cancellationToken) =>
        await dbContext.BookSimilarityFeatures
            .Where(feature => feature.NeighborsPending && feature.UpdatedAt <= startedAt)
            .ExecuteUpdateAsync(setters => setters.SetProperty(feature => feature.NeighborsPending, false), cancellationToken);
}
