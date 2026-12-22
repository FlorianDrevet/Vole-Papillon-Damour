namespace Vole_Papillon_Damour.Application.Recommendations.Similarity;

public sealed record GroupedEdition(SimilarityEdition Edition, SimilarityFeatures Features, string? WorkSummary);

public static class WorkGrouping
{
    public static IReadOnlyList<GroupedEdition> Group(
        IReadOnlyList<SimilarityEdition> editions,
        IReadOnlyDictionary<string, string?>? summariesByIsbn = null)
    {
        var raw = editions.Select(e => SimilarityFeatureBuilder.Build(e)).ToArray();
        var roots = Partition(raw);
        var result = new GroupedEdition[editions.Count];
        foreach (var group in Enumerable.Range(0, editions.Count).GroupBy(i => roots[i]))
        {
            var members = group.ToArray();
            var summary = SummaryFor(members.Select(i => editions[i]).ToArray(), summariesByIsbn);
            var audience = AudienceFor(members.Select(i => raw[i].Audience));
            foreach (var i in members)
            {
                result[i] = new GroupedEdition(editions[i], raw[i] with { Audience = audience }, summary);
            }
        }

        return result;
    }

    /// <summary>
    /// Groups features alone, without summaries: returns each feature with its group's audience, and the
    /// group root of each index. The groups are the same as <see cref="Group"/> produces for the same features.
    /// </summary>
    public static (IReadOnlyList<SimilarityFeatures> Features, int[] Roots) GroupFeatures(
        IReadOnlyList<SimilarityFeatures> raw)
    {
        var roots = Partition(raw);
        var result = new SimilarityFeatures[raw.Count];
        foreach (var group in Enumerable.Range(0, raw.Count).GroupBy(i => roots[i]))
        {
            var members = group.ToArray();
            var audience = AudienceFor(members.Select(i => raw[i].Audience));
            foreach (var i in members)
            {
                result[i] = raw[i] with { Audience = audience };
            }
        }

        return (result, roots);
    }

    /// <summary>Union-find on the exact work keys. Returns the root index of each feature.</summary>
    public static int[] Partition(IReadOnlyList<SimilarityFeatures> raw)
    {
        var parent = Enumerable.Range(0, raw.Count).ToArray();

        int Find(int i) => parent[i] == i ? i : parent[i] = Find(parent[i]);

        // Regroupement par clés exactes pour rester en O(n) : œuvre BnF, œuvre OL, titre normalisé.
        void UnionBy(Func<SimilarityFeatures, string?> key)
        {
            foreach (var bucket in raw.Select((f, i) => (Key: key(f), Index: i))
                         .Where(x => x.Key is not null)
                         .GroupBy(x => x.Key, StringComparer.Ordinal))
            {
                var members = bucket.Select(x => x.Index).ToArray();
                for (var a = 0; a < members.Length; a++)
                for (var b = a + 1; b < members.Length; b++)
                {
                    if (SimilarityFeatureBuilder.SameWork(raw[members[a]], raw[members[b]]))
                    {
                        parent[Find(members[a])] = Find(members[b]);
                    }
                }
            }
        }

        UnionBy(f => f.BnfWorkId);
        UnionBy(f => f.OpenLibraryWorkKey);
        UnionBy(f => f.TitleKey);

        return Enumerable.Range(0, raw.Count).Select(Find).ToArray();
    }

    /// <summary>Audience of a group: the most frequent one, ties broken by enum order.</summary>
    public static SimilarityAudience AudienceFor(IEnumerable<SimilarityAudience> audiences) =>
        audiences
            .GroupBy(audience => audience)
            .OrderByDescending(group => group.Count())
            .ThenBy(group => group.Key)
            .First()
            .Key;

    /// <summary>Work summary of a group, from the stored book summaries first, then the edition's own texts.</summary>
    /// <param name="members">Group members, in the order used for tie-breaks (ascending ISBN).</param>
    public static string? SummaryFor(
        IReadOnlyList<SimilarityEdition> members,
        IReadOnlyDictionary<string, string?>? summariesByIsbn)
    {
        return members
                   .Select(edition => summariesByIsbn is not null &&
                                      summariesByIsbn.TryGetValue(edition.Isbn13, out var storedSummary)
                       ? SimilarityText.CleanSummary(storedSummary, edition.Title)
                       : null)
                   .Where(s => s is not null)
                   .OrderByDescending(s => s!.Length)
                   .FirstOrDefault()
               ?? members
                   .Select(edition => SimilarityText.CleanSummary(edition.EditionSummary, edition.Title))
                   .Where(s => s is not null)
                   .OrderByDescending(s => s!.Length)
                   .FirstOrDefault()
               ?? members
                   .Select(edition => SimilarityText.CleanSummary(edition.OpenLibraryDescription, edition.Title))
                   .FirstOrDefault(s => s is not null);
    }
}
