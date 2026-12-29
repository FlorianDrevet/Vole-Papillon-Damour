using System.Diagnostics;
using System.Diagnostics.Metrics;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.Common.Observability;

public static class MediaNoticeTelemetry
{
    public const string MeterName = "Vpd.Media";
    private static readonly Meter Meter = new(MeterName);
    private static readonly Counter<long> Requests = Meter.CreateCounter<long>("vpd.media.notice.requests");
    private static readonly Histogram<double> Duration = Meter.CreateHistogram<double>("vpd.media.notice.duration", "ms");

    public static void Record(MediaKind kind, MediaNoticeSource source, MediaNoticeStatus status, TimeSpan duration)
    {
        var tags = new TagList { { "kind", kind.ToString() }, { "source", source.ToString() }, { "status", status.ToString() } };
        Requests.Add(1, tags);
        Duration.Record(duration.TotalMilliseconds, tags);
    }
}
