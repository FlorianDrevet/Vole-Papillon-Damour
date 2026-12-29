using System.Net;
using System.Collections.Concurrent;
using System.Diagnostics.Metrics;
using Microsoft.Extensions.Configuration;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Infrastructure.Services.MediaNotices;

namespace Vole_Papillon_Damour.Infrastructure.tests.MediaCatalog;

public sealed class MediaNoticeSearchTests
{
    private const string Code = "3384442032803";
    private const string Empty = "<response><numberOfRecords>0</numberOfRecords></response>";
    private const string Bnf = """
        <response><numberOfRecords>1</numberOfRecords><recordData><identifier>ark:/test/1</identifier>
        <title>Film</title><publisher>Éditeur</publisher><date>2020</date><format>1 DVD vidéo</format>
        <description>Code à barres commercial : EAN 3384442032803</description></recordData></response>
        """;

    [Fact]
    public async Task NoticeMetrics_ContainOnlySupportProviderAndStatus()
    {
        var measurements = new ConcurrentBag<string>();
        using var listener = new MeterListener();
        listener.InstrumentPublished = (instrument, meter) => {
            if (instrument.Meter.Name == "Vpd.Media" && instrument.Name == "vpd.media.notice.requests")
                meter.EnableMeasurementEvents(instrument);
        };
        listener.SetMeasurementEventCallback<long>((_, _, tags, _) => measurements.Add(
            string.Join(",", tags.ToArray().Select(t => $"{t.Key}={t.Value}"))));
        listener.Start();
        using var search = Create(new StubHandler(_ => Task.FromResult(Ok(Bnf))));
        await search.SearchAsync(new(MediaKind.Dvd, Code, null, null, null), default);
        Assert.Contains(measurements, m => m.Contains("kind=Dvd") && m.Contains("source=Bnf") && m.Contains("status=Found"));
        Assert.All(measurements, m => Assert.DoesNotContain(Code, m));
    }

    [Fact]
    public async Task Bnf_VerifiesCodeAndPhysicalSupport_AndSharesAnActiveRequest()
    {
        var response = new TaskCompletionSource<HttpResponseMessage>();
        var handler = new StubHandler(_ => response.Task);
        using var search = Create(handler);
        var input = new MediaNoticeInput(MediaKind.Dvd, Code, null, null, null);
        var first = search.SearchAsync(input, default);
        var second = search.SearchAsync(input, default);
        response.SetResult(Ok(Bnf));
        var results = await Task.WhenAll(first, second);
        Assert.All(results, r => { Assert.Equal(MediaNoticeStatus.Found, r.Status); Assert.Equal("Film", Assert.Single(r.Candidates).Title); });
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Bnf_ReusesVerifiedResultsForEquivalentCodes()
    {
        var handler = new StubHandler(_ => Task.FromResult(Ok(Bnf)));
        using var search = Create(handler);
        var first = await search.SearchAsync(new(MediaKind.Dvd, Code, null, null, null), default);
        var second = await search.SearchAsync(new(MediaKind.Dvd, Code, null, "Autre saisie", null), default);
        Assert.Equal(first, second);
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Sudoc_RequiresExactGtinAndVideoCarrier_AndCachesVerifiedResults()
    {
        var handler = new StubHandler(request => Task.FromResult(Ok(request.RequestUri!.Host switch {
            "catalogue.bnf.fr" => Empty,
            _ when request.RequestUri.AbsolutePath.Contains("ean2ppn") => "<sudoc><query><result><ppn>087958058</ppn></result></query></sudoc>",
            _ => """
                <record><datafield tag="073"><subfield code="a">3384442032803</subfield></datafield>
                <datafield tag="182"><subfield code="c">v</subfield></datafield>
                <datafield tag="200"><subfield code="a">Film</subfield></datafield>
                <datafield tag="215"><subfield code="a">1 DVD</subfield></datafield></record>
                """
        })));
        using var search = Create(handler);
        var input = new MediaNoticeInput(MediaKind.Dvd, Code, null, null, null);
        var first = await search.SearchAsync(input, default);
        var second = await search.SearchAsync(input, default);
        Assert.Equal(MediaNoticeSource.Sudoc, Assert.Single(first.Candidates).Source);
        Assert.Equal(MediaNoticeStatus.Found, second.Status);
        Assert.Equal(3, handler.Calls);
    }

    [Fact]
    public async Task Dnb_RejectsWrongPhysicalSupport_AndReturnsAmbiguousFaces()
    {
        const string record = """
            <recordData><controlfield tag="001">123</controlfield>
            <datafield tag="245"><subfield code="a">La mer</subfield></datafield>
            <datafield tag="028"><subfield code="a">DF 3096</subfield></datafield>
            <datafield tag="300"><subfield code="a">1 Schellackplatte</subfield><subfield code="b">78 UpM</subfield><subfield code="c">25 cm</subfield></datafield></recordData>
            """;
        var handler = new StubHandler(r => Task.FromResult(Ok(r.RequestUri!.Host == "catalogue.bnf.fr" ? Empty :
            "<response><numberOfRecords>2</numberOfRecords>" + record + record.Replace(">123<", ">124<") + "</response>")));
        using var search = Create(handler);
        var result = await search.SearchAsync(new(MediaKind.Disc, null, "DF 3096", null, null), default);
        Assert.Equal(MediaNoticeStatus.Ambiguous, result.Status);
        Assert.Equal(2, result.Candidates.Count);
        Assert.All(result.Candidates, c => Assert.Equal(DiscSpeed.Rpm78, c.Disc!.Speed));
    }

    [Fact]
    public async Task Upc_IsDisabledWithoutConfirmedRights_AndHonoursSharedQuota()
    {
        var handler = new StubHandler(r => Task.FromResult(r.RequestUri!.Host == "catalogue.bnf.fr"
            ? Ok(Empty) : new HttpResponseMessage(HttpStatusCode.TooManyRequests)));
        var quota = new Quota();
        using (var disabled = Create(handler, quota)) {
            var result = await disabled.SearchAsync(new(MediaKind.Disc, Code, null, null, null), default);
            Assert.Equal(MediaNoticeStatus.Disabled, result.Status);
            Assert.Equal(1, handler.Calls);
        }
        using var enabled = Create(handler, quota, true);
        var limited = await enabled.SearchAsync(new(MediaKind.Disc, Code, null, null, null), default);
        Assert.Equal(MediaNoticeStatus.Quota, limited.Status);
        Assert.Equal(1, quota.Acquired);
        Assert.Equal(1, quota.Blocked);
    }

    private static MediaNoticeSearch Create(StubHandler handler, Quota? quota = null, bool upc = false)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
            ["MediaNotices:UpcItemDb:Enabled"] = upc.ToString(),
            ["MediaNotices:UpcItemDb:RightsConfirmed"] = upc.ToString()
        }).Build();
        return new(new Factory(handler), quota ?? new Quota(), TimeProvider.System, config);
    }

    private static HttpResponseMessage Ok(string text) => new(HttpStatusCode.OK) { Content = new StringContent(text) };
    private sealed class Factory(StubHandler handler) : IHttpClientFactory
    { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class StubHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> send) : HttpMessageHandler
    {
        private int calls;
        public int Calls => calls;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        { Interlocked.Increment(ref calls); return send(request); }
    }
    private sealed class Quota : IMediaNoticeQuota
    {
        public int Acquired; public int Blocked;
        public Task<bool> AcquireUpcAsync(CancellationToken ct) { Acquired++; return Task.FromResult(true); }
        public Task BlockUpcAsync(TimeSpan delay, CancellationToken ct) { Blocked++; return Task.CompletedTask; }
    }
}
