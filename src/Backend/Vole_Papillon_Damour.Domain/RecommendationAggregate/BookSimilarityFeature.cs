namespace Vole_Papillon_Damour.Domain.RecommendationAggregate;

/// <summary>
/// Compact copy, per found book, of the features the neighbour computation reads from its notice, so that the
/// computation does not parse every notice on each run. The copy follows the notice through
/// <see cref="NoticeFetchedAt"/>: a row whose fetch time differs from the profile's is rebuilt. A pending flag
/// marks the books whose neighbour lists must be recomputed by the next neighbour pass. The flag is set and
/// cleared with set-based updates, so that tracked copies never disagree with the database.
/// </summary>
public sealed class BookSimilarityFeature
{
    public string Isbn13 { get; private set; } = string.Empty;
    public DateTime NoticeFetchedAt { get; private set; }
    public string TitleKey { get; private set; } = string.Empty;

    /// <summary>Normalised author surnames, sorted and joined by the unit separator U+001F.</summary>
    public string Surnames { get; private set; } = string.Empty;
    public string? BnfWorkId { get; private set; }
    public string? OpenLibraryWorkKey { get; private set; }
    public string? SeriesKey { get; private set; }
    public int? Tome { get; private set; }
    public byte Audience { get; private set; }
    public byte Form { get; private set; }
    public bool NeighborsPending { get; private set; }
    public DateTime UpdatedAt { get; private set; }

    private BookSimilarityFeature()
    {
    }

    public static BookSimilarityFeature Create(string isbn13, DateTime now) => new()
    {
        Isbn13 = isbn13,
        NoticeFetchedAt = DateTime.MinValue,
        UpdatedAt = now,
    };

    /// <summary>Replaces the stored features. Does not change the pending flag: only a changed embedding asks for a neighbour pass.</summary>
    public void UpdateFeatures(
        DateTime noticeFetchedAt,
        string titleKey,
        string surnames,
        string? bnfWorkId,
        string? openLibraryWorkKey,
        string? seriesKey,
        int? tome,
        byte audience,
        byte form,
        DateTime now)
    {
        NoticeFetchedAt = noticeFetchedAt;
        TitleKey = titleKey;
        Surnames = surnames;
        BnfWorkId = bnfWorkId;
        OpenLibraryWorkKey = openLibraryWorkKey;
        SeriesKey = seriesKey;
        Tome = tome;
        Audience = audience;
        Form = form;
        UpdatedAt = now;
    }
}
