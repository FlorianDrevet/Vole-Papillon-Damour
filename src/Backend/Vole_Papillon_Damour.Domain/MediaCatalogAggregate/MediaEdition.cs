using Vole_Papillon_Damour.Domain.Common;
using Vole_Papillon_Damour.Domain.Common.Models;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaEdition : Entity<Guid>
{
    public MediaKind Kind { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public int? ReleaseYear { get; private set; }
    public int? DiscCount { get; private set; }
    public string? Distributor { get; private set; }
    public string? Languages { get; private set; }
    public string? Subtitles { get; private set; }
    public string? Region { get; private set; }
    public DiscSpeed? Speed { get; private set; }
    public DiscDiameter? Diameter { get; private set; }
    public DiscMaterial? Material { get; private set; }
    public decimal? OtherRpm { get; private set; }
    public int? OtherDiameterMm { get; private set; }
    public string? OtherMaterial { get; private set; }
    public string? Artist { get; private set; }
    public string? Label { get; private set; }
    public string? CatalogueNumber { get; private set; }
    public string? Country { get; private set; }
    public string? EditionType { get; private set; }
    public string? Colour { get; private set; }
    public string? OtherTitle { get; private set; }
    public IReadOnlyList<MediaFieldProvenance> Provenance { get; private set; } = Array.Empty<MediaFieldProvenance>();
    public MediaPublication Publication { get; private set; }
    public UserId CreatedBy { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }
    public UserId UpdatedBy { get; private set; } = null!;
    public DateTime UpdatedAt { get; private set; }
    public long Version { get; private set; }

    private MediaEdition() { }

    private MediaEdition(Guid id, MediaKind kind, string title, UserId author, DateTime at) : base(id)
    {
        if (id == Guid.Empty)
        {
            throw new ArgumentException("A media edition identifier is required.", nameof(id));
        }

        Kind = kind;
        Title = RequiredText(title, 500, nameof(title));
        SetAuthor(author, at);
        CreatedBy = UpdatedBy;
        CreatedAt = UpdatedAt;
        Publication = MediaPublication.Internal;
    }

    public static MediaEdition CreateDvd(Guid id, string title, DvdDetails details, UserId author, DateTime at,
        IReadOnlyList<MediaFieldProvenance>? provenance = null)
    {
        var edition = new MediaEdition(id, MediaKind.Dvd, title, author, at);
        edition.SetDvdDetails(details);
        edition.Provenance = NormalizeProvenance(MediaKind.Dvd, provenance);
        return edition;
    }

    public static MediaEdition CreateDisc(Guid id, string title, DiscDetails details, UserId author, DateTime at,
        IReadOnlyList<MediaFieldProvenance>? provenance = null)
    {
        var edition = new MediaEdition(id, MediaKind.Disc, title, author, at);
        edition.SetDiscDetails(details);
        edition.Provenance = NormalizeProvenance(MediaKind.Disc, provenance);
        return edition;
    }

    public void UpdateDvd(string title, DvdDetails details, UserId author, DateTime at,
        IReadOnlyList<MediaFieldProvenance>? provenance = null)
    {
        RequireKind(MediaKind.Dvd);
        var normalizedTitle = RequiredText(title, 500, nameof(title));
        ValidateAuthor(author, at);
        var sources = NormalizeProvenance(MediaKind.Dvd, provenance);
        SetDvdDetails(details);
        Title = normalizedTitle;
        Provenance = sources;
        SetAuthor(author, at);
        Version = checked(Version + 1);
    }

    public void UpdateDisc(string title, DiscDetails details, UserId author, DateTime at,
        IReadOnlyList<MediaFieldProvenance>? provenance = null)
    {
        RequireKind(MediaKind.Disc);
        var normalizedTitle = RequiredText(title, 500, nameof(title));
        ValidateAuthor(author, at);
        var sources = NormalizeProvenance(MediaKind.Disc, provenance);
        SetDiscDetails(details);
        Title = normalizedTitle;
        Provenance = sources;
        SetAuthor(author, at);
        Version = checked(Version + 1);
    }

    public void Publish(UserId author, DateTime at)
    {
        ValidateAuthor(author, at);
        if (Publication == MediaPublication.Published) return;
        Publication = MediaPublication.Published;
        SetAuthor(author, at);
        Version = checked(Version + 1);
    }

    public void Hide(UserId author, DateTime at)
    {
        ValidateAuthor(author, at);
        if (Publication == MediaPublication.Hidden) return;
        Publication = MediaPublication.Hidden;
        SetAuthor(author, at);
        Version = checked(Version + 1);
    }

    private void SetDvdDetails(DvdDetails details)
    {
        ArgumentNullException.ThrowIfNull(details);
        ValidatePhysical(details.DiscCount, details.ReleaseYear);
        var distributor = OptionalText(details.Distributor, 200);
        var languages = OptionalText(details.Languages, 200);
        var subtitles = OptionalText(details.Subtitles, 200);
        var region = OptionalText(details.Region, 40);
        DiscCount = details.DiscCount;
        ReleaseYear = details.ReleaseYear;
        Distributor = distributor;
        Languages = languages;
        Subtitles = subtitles;
        Region = region;
    }

    private void SetDiscDetails(DiscDetails details)
    {
        ArgumentNullException.ThrowIfNull(details);
        ValidatePhysical(details.DiscCount, details.ReleaseYear);
        if (!Enum.IsDefined(details.Speed) || !Enum.IsDefined(details.Diameter) || !Enum.IsDefined(details.Material) ||
            (details.Speed == DiscSpeed.Other
                ? details.OtherRpm is not > 0 or > 9999.999m || decimal.Round(details.OtherRpm.Value, 3) != details.OtherRpm
                : details.OtherRpm is not null) ||
            (details.Diameter == DiscDiameter.Other ? details.OtherDiameterMm is not > 0 : details.OtherDiameterMm is not null) ||
            (details.Material != DiscMaterial.Other && !string.IsNullOrWhiteSpace(details.OtherMaterial)))
        {
            throw new ArgumentException("Invalid disc format details.", nameof(details));
        }

        var artist = OptionalText(details.Artist, 500);
        var label = OptionalText(details.Label, 200);
        var catalogueNumber = OptionalText(details.CatalogueNumber, 100);
        var country = OptionalText(details.Country, 100);
        var otherMaterial = OptionalText(details.OtherMaterial, 100);
        var editionType = OptionalText(details.EditionType, 100);
        var colour = OptionalText(details.Colour, 100);
        var otherTitle = OptionalText(details.OtherTitle, 500);
        Speed = details.Speed;
        Diameter = details.Diameter;
        Material = details.Material;
        OtherRpm = details.OtherRpm;
        OtherDiameterMm = details.OtherDiameterMm;
        OtherMaterial = otherMaterial;
        Artist = artist;
        Label = label;
        CatalogueNumber = catalogueNumber;
        Country = country;
        EditionType = editionType;
        Colour = colour;
        OtherTitle = otherTitle;
        DiscCount = details.DiscCount;
        ReleaseYear = details.ReleaseYear;
    }

    private void RequireKind(MediaKind kind)
    {
        if (Kind != kind) throw new InvalidOperationException("The media kind cannot be changed.");
    }

    private void SetAuthor(UserId author, DateTime at)
    {
        ValidateAuthor(author, at);
        UpdatedBy = author;
        UpdatedAt = at;
    }

    private static void ValidateAuthor(UserId author, DateTime at)
    {
        ArgumentNullException.ThrowIfNull(author);
        if (author.Value == Guid.Empty) throw new ArgumentException("An author is required.", nameof(author));
        DomainTime.RequireUtc(at, nameof(at));
    }

    private static void ValidatePhysical(int? discCount, int? year)
    {
        if (discCount is <= 0 or > 1000 || year is <= 0 or > 9999)
            throw new ArgumentException("Invalid disc count or release year.");
    }

    private static IReadOnlyList<MediaFieldProvenance> NormalizeProvenance(
        MediaKind kind, IReadOnlyList<MediaFieldProvenance>? provenance)
    {
        if (provenance is null || provenance.Count == 0) return Array.Empty<MediaFieldProvenance>();
        if (provenance.Count > Enum.GetValues<MediaMetadataField>().Length)
            throw new ArgumentException("Too many field sources.", nameof(provenance));

        var fields = new HashSet<MediaMetadataField>();
        var result = new List<MediaFieldProvenance>(provenance.Count);
        foreach (var source in provenance)
        {
            if (source is null || !Enum.IsDefined(source.Field) || !Enum.IsDefined(source.Source) ||
                !fields.Add(source.Field) || string.IsNullOrWhiteSpace(source.NoticeId) ||
                source.NoticeId.Trim().Length > 200 ||
                (kind == MediaKind.Dvd && (int)source.Field >= (int)MediaMetadataField.Speed) ||
                (kind == MediaKind.Disc && (int)source.Field >= (int)MediaMetadataField.Distributor &&
                    (int)source.Field <= (int)MediaMetadataField.Region))
                throw new ArgumentException("Invalid field source.", nameof(provenance));
            DomainTime.RequireUtc(source.FetchedAt, nameof(source.FetchedAt));
            result.Add(source with { NoticeId = source.NoticeId.Trim() });
        }
        return result.OrderBy(source => source.Field).ToArray();
    }

    private static string RequiredText(string? value, int maxLength, string name) =>
        OptionalText(value, maxLength) ?? throw new ArgumentException("A title is required.", name);

    private static string? OptionalText(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : throw new ArgumentException("Text exceeds the permitted length.");
    }
}
