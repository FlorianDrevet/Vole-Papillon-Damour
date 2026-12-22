using System.Numerics.Tensors;
using Vole_Papillon_Damour.Domain.RecommendationAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.Recommendations.Similarity;

public sealed record NeighborCandidate(string NeighborIsbn13, float Score, NeighborReason Reason);

public static class NeighborComputer
{
    public const float SameSeriesBonus = 0.20f;
    public const float NextTomeBonus = 0.10f;
    public const float SameAuthorBonus = 0.08f;
    public const float SameFormBonus = 0.03f;
    public const float OppositeAudiencePenalty = 0.10f;

    /// <summary>Vecteurs normalisés (norme 1) : le produit scalaire est le cosinus.</summary>
    public static IReadOnlyDictionary<string, IReadOnlyList<NeighborCandidate>> Compute(
        IReadOnlyList<SimilarityFeatures> features,
        IReadOnlyList<float[]> vectors,
        int neighborsPerBook,
        IReadOnlySet<string>? candidateEligible = null)
    {
        return ComputeForBooks(
            features,
            vectors,
            features.Select(feature => feature.Isbn13),
            neighborsPerBook,
            candidateEligible);
    }

    public static IReadOnlyDictionary<string, IReadOnlyList<NeighborCandidate>> ComputeIncremental(
        IReadOnlyList<SimilarityFeatures> features,
        IReadOnlyList<float[]> vectors,
        IReadOnlyCollection<string> changedIsbns,
        IReadOnlyDictionary<string, IReadOnlyList<NeighborCandidate>> currentNeighbors,
        int neighborsPerBook,
        IReadOnlySet<string>? candidateEligible = null)
    {
        if (features.Count != vectors.Count)
        {
            throw new ArgumentException("One vector per book is required.", nameof(vectors));
        }

        ArgumentNullException.ThrowIfNull(changedIsbns);
        ArgumentNullException.ThrowIfNull(currentNeighbors);
        if (neighborsPerBook < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(neighborsPerBook));
        }

        var changed = changedIsbns.ToHashSet(StringComparer.Ordinal);
        var featuresByIsbn = features.ToDictionary(feature => feature.Isbn13, StringComparer.Ordinal);
        var fullRecompute = new HashSet<string>(changed, StringComparer.Ordinal);
        foreach (var (isbn13, neighbors) in currentNeighbors)
        {
            if (neighbors.Any(neighbor => changed.Contains(neighbor.NeighborIsbn13)))
            {
                fullRecompute.Add(isbn13);
            }
        }

        var vectorByIsbn = features
            .Select((feature, index) => (feature.Isbn13, Vector: vectors[index]))
            .ToDictionary(item => item.Isbn13, item => item.Vector, StringComparer.Ordinal);
        var changedCandidates = changed
            .Where(featuresByIsbn.ContainsKey)
            .Select(isbn13 => featuresByIsbn[isbn13])
            .ToArray();
        var incrementalUpdates = new Dictionary<string, IReadOnlyList<NeighborCandidate>>(StringComparer.Ordinal);
        foreach (var query in features)
        {
            if (fullRecompute.Contains(query.Isbn13))
            {
                continue;
            }

            currentNeighbors.TryGetValue(query.Isbn13, out var current);
            current ??= Array.Empty<NeighborCandidate>();
            var changedNeighbors = new List<NeighborCandidate>(changedCandidates.Length);
            foreach (var candidate in changedCandidates)
            {
                if ((candidateEligible is not null && !candidateEligible.Contains(candidate.Isbn13)) ||
                    SimilarityFeatureBuilder.SameWork(query, candidate))
                {
                    continue;
                }

                var (bonus, reason) = Adjust(query, candidate);
                var score = TensorPrimitives.Dot<float>(vectorByIsbn[query.Isbn13], vectorByIsbn[candidate.Isbn13]) + bonus;
                changedNeighbors.Add(new NeighborCandidate(candidate.Isbn13, score, reason));
            }

            if (changedNeighbors.Count == 0)
            {
                continue;
            }

            // A short existing list means some unchanged candidates may also be needed to fill
            // the requested top-K, so recompute that query against the complete candidate set.
            if (current.Count < neighborsPerBook)
            {
                fullRecompute.Add(query.Isbn13);
                continue;
            }

            var mergedCandidates = current.Concat(changedNeighbors).ToList();
            mergedCandidates.Sort(BestFirstComparer.Instance);
            var merged = mergedCandidates.Take(neighborsPerBook).ToArray();
            if (!SameNeighbors(current, merged))
            {
                incrementalUpdates[query.Isbn13] = merged;
            }
        }

        var recomputed = ComputeForBooks(
            features,
            vectors,
            fullRecompute.Where(featuresByIsbn.ContainsKey),
            neighborsPerBook,
            candidateEligible);
        var result = new Dictionary<string, IReadOnlyList<NeighborCandidate>>(incrementalUpdates, StringComparer.Ordinal);
        foreach (var isbn13 in fullRecompute)
        {
            result[isbn13] = recomputed.TryGetValue(isbn13, out var neighbors)
                ? neighbors
                : Array.Empty<NeighborCandidate>();
        }

        return result;
    }

    private static bool SameNeighbors(
        IReadOnlyList<NeighborCandidate> current,
        IReadOnlyList<NeighborCandidate> updated)
    {
        if (current.Count != updated.Count)
        {
            return false;
        }

        for (var index = 0; index < current.Count; index++)
        {
            if (current[index] != updated[index])
            {
                return false;
            }
        }

        return true;
    }

    public static IReadOnlyDictionary<string, IReadOnlyList<NeighborCandidate>> ComputeForBooks(
        IReadOnlyList<SimilarityFeatures> features,
        IReadOnlyList<float[]> vectors,
        IEnumerable<string> queryIsbns,
        int neighborsPerBook,
        IReadOnlySet<string>? candidateEligible = null)
    {
        if (features.Count != vectors.Count)
        {
            throw new ArgumentException("One vector per book is required.", nameof(vectors));
        }

        if (neighborsPerBook < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(neighborsPerBook));
        }

        var querySet = queryIsbns.ToHashSet(StringComparer.Ordinal);
        var results = new Dictionary<string, IReadOnlyList<NeighborCandidate>>(StringComparer.Ordinal);
        var indexByIsbn = features.Select((feature, index) => (feature.Isbn13, index))
            .ToDictionary(item => item.Isbn13, item => item.index, StringComparer.Ordinal);
        foreach (var queryIsbn in querySet)
        {
            if (!indexByIsbn.TryGetValue(queryIsbn, out var i))
            {
                results[queryIsbn] = Array.Empty<NeighborCandidate>();
                continue;
            }

            var heap = new PriorityQueue<NeighborCandidate, NeighborPriority>(
                Math.Max(1, neighborsPerBook + 1),
                NeighborPriorityComparer.Instance);
            for (var j = 0; j < features.Count; j++)
            {
                if (i == j ||
                    (candidateEligible is not null && !candidateEligible.Contains(features[j].Isbn13)) ||
                    SimilarityFeatureBuilder.SameWork(features[i], features[j]))
                {
                    continue;
                }

                var (bonus, reason) = Adjust(features[i], features[j]);
                var score = TensorPrimitives.Dot<float>(vectors[i], vectors[j]) + bonus;
                var priority = new NeighborPriority(score, features[j].Isbn13);
                // Le tas est plein : un candidat plus faible que le plus faible retenu n'entre pas.
                // On ne crée l'objet candidat qu'à l'entrée, ce qui évite une allocation par paire.
                if (heap.Count >= neighborsPerBook &&
                    (heap.Count == 0 || !heap.TryPeek(out _, out var weakest) ||
                     NeighborPriorityComparer.Instance.Compare(priority, weakest) <= 0))
                {
                    continue;
                }

                heap.Enqueue(new NeighborCandidate(features[j].Isbn13, score, reason), priority);
                if (heap.Count > neighborsPerBook)
                {
                    heap.Dequeue(); // retire le plus faible
                }
            }

            var ordered = new List<NeighborCandidate>(heap.Count);
            while (heap.Count > 0)
            {
                ordered.Add(heap.Dequeue());
            }

            ordered.Sort(BestFirstComparer.Instance);
            results[queryIsbn] = ordered;
        }

        return results;
    }

    public static (float Bonus, NeighborReason Reason) Adjust(SimilarityFeatures query, SimilarityFeatures candidate)
    {
        var bonus = 0f;
        NeighborReason? reason = null;
        if (query.SeriesKey is not null && query.SeriesKey == candidate.SeriesKey)
        {
            bonus += SameSeriesBonus;
            reason = NeighborReason.SameSeries;
            if (query.Tome is { } tome && candidate.Tome == tome + 1)
            {
                bonus += NextTomeBonus;
                reason = NeighborReason.NextTome;
            }
        }

        if (query.Surnames.Overlaps(candidate.Surnames))
        {
            bonus += SameAuthorBonus;
            reason ??= NeighborReason.SameAuthor;
        }

        if (query.Form == candidate.Form)
        {
            bonus += SameFormBonus;
        }

        if ((query.Audience, candidate.Audience) is (SimilarityAudience.Youth, SimilarityAudience.Adult)
            or (SimilarityAudience.Adult, SimilarityAudience.Youth))
        {
            bonus -= OppositeAudiencePenalty;
        }

        return (bonus, reason ?? NeighborReason.Theme);
    }

    private readonly record struct NeighborPriority(float Score, string Isbn13);

    private sealed class NeighborPriorityComparer : IComparer<NeighborPriority>
    {
        public static NeighborPriorityComparer Instance { get; } = new();

        public int Compare(NeighborPriority left, NeighborPriority right)
        {
            var byScore = left.Score.CompareTo(right.Score);
            return byScore != 0 ? byScore : string.CompareOrdinal(right.Isbn13, left.Isbn13);
        }
    }

    private sealed class BestFirstComparer : IComparer<NeighborCandidate>
    {
        public static BestFirstComparer Instance { get; } = new();

        public int Compare(NeighborCandidate? left, NeighborCandidate? right)
        {
            if (ReferenceEquals(left, right)) return 0;
            if (left is null) return 1;
            if (right is null) return -1;
            var byScore = right.Score.CompareTo(left.Score);
            return byScore != 0 ? byScore : string.CompareOrdinal(left.NeighborIsbn13, right.NeighborIsbn13);
        }
    }
}
