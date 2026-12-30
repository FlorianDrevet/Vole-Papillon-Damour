using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaPilot
{
    public AssoEventsId FairId { get; private set; } = null!;
    public bool NoticesEnabled { get; private set; }
    public bool PublicEnabled { get; private set; }
    public long Version { get; private set; }
    public UserId UpdatedBy { get; private set; } = null!;

    private MediaPilot() { }

    public static MediaPilot Create(AssoEventsId fair, UserId author) =>
        new() { FairId = fair, UpdatedBy = author };

    public void Configure(bool notices, bool publicEnabled, UserId author)
    {
        NoticesEnabled = notices;
        PublicEnabled = publicEnabled;
        UpdatedBy = author;
        Version = checked(Version + 1);
    }
}

public sealed class MediaPilotWindow
{
    public Guid Id { get; private set; }
    public AssoEventsId FairId { get; private set; } = null!;
    public DateTime OpenedAt { get; private set; }
    public DateTime? ClosedAt { get; private set; }

    private MediaPilotWindow() { }

    public static MediaPilotWindow Open(AssoEventsId fair, DateTime at) =>
        new() { Id = Guid.NewGuid(), FairId = fair, OpenedAt = at };

    public void Close(DateTime at) => ClosedAt = at < OpenedAt ? OpenedAt : at;

    public bool Includes(DateTime at) => at >= OpenedAt && (ClosedAt is null || at < ClosedAt);
}

public sealed class MediaScanReceipt
{
    public Guid Id { get; private set; }
    public Guid? WindowId { get; private set; }
    public string Fingerprint { get; private set; } = string.Empty;
    public Guid? EditionId { get; private set; }
    public int Deducted { get; private set; }
    public int Missing { get; private set; }

    private MediaScanReceipt() { }

    public static MediaScanReceipt Create(Guid id, Guid? windowId, string fingerprint, Guid? editionId, int deducted, int missing) =>
        new() { Id = id, WindowId = windowId, Fingerprint = fingerprint, EditionId = editionId, Deducted = deducted, Missing = missing };
}
