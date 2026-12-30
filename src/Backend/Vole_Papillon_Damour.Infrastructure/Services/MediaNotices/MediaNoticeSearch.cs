using System.Globalization;
using System.Diagnostics;
using Vole_Papillon_Damour.Application.Common.Observability;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;
using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Services.MediaNotices;

public sealed class MediaNoticeSearch : IMediaNoticeSearch, IDisposable
{
    private readonly IHttpClientFactory clients;
    private readonly IMediaNoticeQuota quota;
    private readonly TimeProvider clock;
    private readonly bool upcEnabled;
    private readonly SemaphoreSlim slots = new(2);
    private readonly MemoryCache cache = new(new MemoryCacheOptions { SizeLimit = 2000 });
    private readonly ConcurrentDictionary<string, Lazy<Task<MediaNoticeResult>>> active = new();
    private readonly object rateLock = new();
    private readonly Dictionary<MediaNoticeSource, Queue<DateTimeOffset>> calls = new();
    private readonly Dictionary<MediaNoticeSource, DateTimeOffset> blocked = new();

    public MediaNoticeSearch(IHttpClientFactory clients, IMediaNoticeQuota quota, TimeProvider clock, IConfiguration config)
    {
        this.clients = clients; this.quota = quota; this.clock = clock;
        upcEnabled = bool.TryParse(config["MediaNotices:UpcItemDb:Enabled"], out var enabled) && enabled &&
            bool.TryParse(config["MediaNotices:UpcItemDb:RightsConfirmed"], out var rights) && rights;
    }

    public async Task<MediaNoticeResult> SearchAsync(MediaNoticeInput input, CancellationToken ct)
    {
        var code = MediaGtin.TryCreate(input.Code, out var gtin) ? gtin.Value : null;
        var reference = string.IsNullOrWhiteSpace(input.CatalogueNumber) ? null : Normalize(input.CatalogueNumber);
        var normalized = input with {
            Code = code, CatalogueNumber = code is null ? reference : null,
            Title = code is null && reference is null ? input.Title?.Trim() : null,
            Artist = code is null && reference is null ? input.Artist?.Trim() : null
        };
        var identity = code is not null ? $"code:{code}" : reference is { Length: > 0 }
            ? $"ref:{reference}" : $"title:{Normalize(normalized.Title)}|{Normalize(normalized.Artist)}";
        var key = $"{(int)normalized.Kind}|{identity}";
        var task = active.GetOrAdd(key, _ => new Lazy<Task<MediaNoticeResult>>(() => RunAsync(normalized, key)));
        return await task.Value.WaitAsync(ct);
    }

    private async Task<MediaNoticeResult> RunAsync(MediaNoticeInput input, string key)
    {
        try
        {
            if (!await slots.WaitAsync(0)) return Result(MediaNoticeStatus.Busy);
            try
            {
                using var deadline = new CancellationTokenSource(TimeSpan.FromMilliseconds(1500));
                using var client = clients.CreateClient("MediaNotices");
                var sources = input.Code is not null
                    ? new[] { MediaNoticeSource.Bnf, input.Kind == MediaKind.Dvd ? MediaNoticeSource.Sudoc : MediaNoticeSource.UpcItemDb }
                    : new[] { MediaNoticeSource.Bnf, MediaNoticeSource.Dnb };
                var statuses = new List<MediaNoticeStatus>();
                var budget = new CallBudget();
                foreach (var source in sources)
                {
                    var started = Stopwatch.GetTimestamp();
                    var status = MediaNoticeStatus.Unavailable;
                    try
                    {
                        if (source == MediaNoticeSource.UpcItemDb && !upcEnabled)
                        { status = MediaNoticeStatus.Disabled; statuses.Add(status); continue; }
                        var cacheKey = $"{(int)source}|{key}";
                        if (cache.TryGetValue<MediaNoticeResult>("result|" + cacheKey, out var cached) && cached is not null)
                        { status = cached.Status; return cached; }
                        if (cache.TryGetValue("empty|" + cacheKey, out _))
                        { status = MediaNoticeStatus.Empty; statuses.Add(status); continue; }
                        using var sourceDeadline = CancellationTokenSource.CreateLinkedTokenSource(deadline.Token);
                        if (source == MediaNoticeSource.Bnf) sourceDeadline.CancelAfter(TimeSpan.FromMilliseconds(800));
                        var candidates = source switch
                        {
                            MediaNoticeSource.Bnf => await BnfAsync(client, budget, input, sourceDeadline.Token),
                            MediaNoticeSource.Sudoc => await SudocAsync(client, budget, input, sourceDeadline.Token),
                            MediaNoticeSource.Dnb => await DnbAsync(client, budget, input, sourceDeadline.Token),
                            _ => await UpcAsync(client, budget, input, sourceDeadline.Token)
                        };
                        if (candidates.Count > 0)
                        {
                            status = candidates.Count == 1 ? MediaNoticeStatus.Found : MediaNoticeStatus.Ambiguous;
                            var result = new MediaNoticeResult(status, candidates);
                            cache.Set("result|" + cacheKey, result, new MemoryCacheEntryOptions().SetSize(1).SetAbsoluteExpiration(TimeSpan.FromMinutes(15)));
                            return result;
                        }
                        status = MediaNoticeStatus.Empty;
                        statuses.Add(status);
                    }
                    catch (AmbiguousSourceException e) { status = MediaNoticeStatus.Ambiguous; return new(status, e.Candidates); }
                    catch (EmptySourceException)
                    {
                        cache.Set($"empty|{(int)source}|{key}", true, new MemoryCacheEntryOptions().SetSize(1).SetAbsoluteExpiration(TimeSpan.FromHours(24)));
                        status = MediaNoticeStatus.Empty; statuses.Add(status);
                    }
                    catch (QuotaException) { status = MediaNoticeStatus.Quota; statuses.Add(status); }
                    catch (OperationCanceledException) when (deadline.IsCancellationRequested)
                    { status = MediaNoticeStatus.Timeout; return Result(status); }
                    catch (OperationCanceledException) { status = MediaNoticeStatus.Timeout; statuses.Add(status); }
                    catch (Exception e) when (e is HttpRequestException or XmlException or JsonException or InvalidDataException or FormatException or System.Data.Common.DbException)
                    { status = MediaNoticeStatus.Unavailable; statuses.Add(status); }
                    finally { MediaNoticeTelemetry.Record(input.Kind, source, status, Stopwatch.GetElapsedTime(started)); }
                }
                return Result(statuses.Contains(MediaNoticeStatus.Quota) ? MediaNoticeStatus.Quota :
                    statuses.Contains(MediaNoticeStatus.Timeout) ? MediaNoticeStatus.Timeout :
                    statuses.Contains(MediaNoticeStatus.Unavailable) ? MediaNoticeStatus.Unavailable :
                    statuses.Contains(MediaNoticeStatus.Disabled) ? MediaNoticeStatus.Disabled : MediaNoticeStatus.Empty);
            }
            finally { slots.Release(); }
        }
        finally { active.TryRemove(key, out _); }
    }

    private static MediaNoticeResult Result(MediaNoticeStatus status) => new(status, []);
    private sealed class CallBudget { public int Used; }
    private sealed class EmptySourceException : Exception { }
    private sealed class QuotaException : Exception { }
    private sealed class AmbiguousSourceException(IReadOnlyList<MediaNoticeCandidate> candidates) : Exception
    { public IReadOnlyList<MediaNoticeCandidate> Candidates { get; } = candidates; }

    private async Task<string> GetAsync(HttpClient client, CallBudget budget, MediaNoticeSource source, string url, CancellationToken ct)
    {
        if (++budget.Used > 3) throw new QuotaException();
        lock (rateLock)
        {
            var now = clock.GetUtcNow();
            if (blocked.TryGetValue(source, out var until) && until > now) throw new QuotaException();
            if (!calls.TryGetValue(source, out var queue)) calls[source] = queue = new();
            while (queue.TryPeek(out var oldest) && now - oldest >= TimeSpan.FromSeconds(1)) queue.Dequeue();
            if (queue.Count >= (source == MediaNoticeSource.Sudoc ? 4 : 2)) throw new QuotaException();
            queue.Enqueue(now);
        }
        if (source == MediaNoticeSource.UpcItemDb && !await quota.AcquireUpcAsync(ct)) throw new QuotaException();
        using var response = await client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct);
        if (response.StatusCode == HttpStatusCode.TooManyRequests)
        {
            var delay = response.Headers.RetryAfter?.Delta ??
                (response.Headers.RetryAfter?.Date is { } date ? date - clock.GetUtcNow() : TimeSpan.FromMinutes(10));
            lock (rateLock) blocked[source] = clock.GetUtcNow() + (delay > TimeSpan.Zero ? delay : TimeSpan.FromMinutes(1));
            if (source == MediaNoticeSource.UpcItemDb) await quota.BlockUpcAsync(delay, ct);
            throw new QuotaException();
        }
        if (response.StatusCode == HttpStatusCode.NotFound && source == MediaNoticeSource.UpcItemDb) throw new EmptySourceException();
        response.EnsureSuccessStatusCode();
        if (response.Content.Headers.ContentLength > 262144) throw new InvalidDataException();
        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var bytes = new MemoryStream();
        var buffer = new byte[8192];
        int n;
        while ((n = await stream.ReadAsync(buffer, ct)) != 0)
        {
            if (bytes.Length + n > 262144) throw new InvalidDataException();
            bytes.Write(buffer, 0, n);
        }
        return Encoding.UTF8.GetString(bytes.ToArray());
    }

    private static XDocument Xml(string text)
    {
        using var reader = XmlReader.Create(new StringReader(text), new XmlReaderSettings {
            DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 262144
        });
        return XDocument.Load(reader);
    }

    private static string Normalize(string? s) => string.Concat((s ?? "").Where(char.IsLetterOrDigit)).ToUpperInvariant();
    private static string Cql(string s) => "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
    private static string? Value(XElement e, string name) => e.Descendants().FirstOrDefault(n => n.Name.LocalName == name)?.Value.Trim();
    private static string? Field(XElement e, string tag, string code) => e.Descendants()
        .Where(n => n.Name.LocalName == "datafield" && (string?)n.Attribute("tag") == tag)
        .SelectMany(n => n.Elements().Where(s => s.Name.LocalName == "subfield" && (string?)s.Attribute("code") == code))
        .Select(n => n.Value.Trim()).FirstOrDefault();
    private static int? Year(string? s) => int.TryParse(Regex.Match(s ?? "", @"\b(18|19|20)\d{2}\b").Value, out var year) ? year : null;
    private static int? Count(string? s) => int.TryParse(Regex.Match(s ?? "", @"^\s*(\d{1,3})\s*(?:DVD|disque|Schallplatte|Schellackplatte)").Groups[1].Value, out var n) && n > 0 ? n : null;

    private static MediaNoticeCandidate? Candidate(MediaNoticeInput input, MediaNoticeSource source, string? id,
        string? title, string? artist, string? label, string? reference, string? physical, string? date, DateTime at)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 200 || string.IsNullOrWhiteSpace(title) || title.Length > 500) return null;
        var format = physical ?? "";
        var dvd = Regex.IsMatch(format, @"\bDVD\s*(?:vidéo|video)\b", RegexOptions.IgnoreCase);
        var disc = Regex.IsMatch(format, @"(?:vinyl|vinyle|gomme.la(h|q)ue|Schellackplatte|Schallplatte|phonograph|gramophone|\b(?:33|45|78|16)\s*(?:⅓|⅔|t\b|tours|rpm|UpM))", RegexOptions.IgnoreCase)
            && !Regex.IsMatch(format, @"compact\s*disc|CD[- ]?ROM|Blu.?ray", RegexOptions.IgnoreCase);
        if (input.Kind == MediaKind.Dvd ? !dvd : !disc) return null;
        if (input.CatalogueNumber is { Length: > 0 } r && !Normalize(reference).Contains(r, StringComparison.Ordinal)) return null;
        if (input.Code is null && input.CatalogueNumber is null &&
            (!Normalize(title).Contains(Normalize(input.Title), StringComparison.Ordinal) ||
             (!string.IsNullOrWhiteSpace(input.Artist) && !Normalize(artist).Contains(Normalize(input.Artist), StringComparison.Ordinal)))) return null;
        var year = Year(date);
        DvdDetails? dvdDetails = null; DiscDetails? discDetails = null;
        if (dvd) dvdDetails = new(Count(format), label, ReleaseYear: year);
        else
        {
            var speed = Regex.Match(format, @"\b(33|45|78|16)\s*(?:⅓|⅔|t\b|tours|rpm|UpM)", RegexOptions.IgnoreCase).Groups[1].Value switch
            { "33" => DiscSpeed.Rpm33, "45" => DiscSpeed.Rpm45, "78" => DiscSpeed.Rpm78, "16" => DiscSpeed.Rpm16, _ => DiscSpeed.Unknown };
            var diameter = Regex.Match(format, @"\b(17|25|30)\s*cm\b", RegexOptions.IgnoreCase).Groups[1].Value switch
            { "17" => DiscDiameter.Cm17, "25" => DiscDiameter.Cm25, "30" => DiscDiameter.Cm30, _ => DiscDiameter.Unknown };
            var material = Regex.IsMatch(format, "Schellack|gomme.la(h|q)ue", RegexOptions.IgnoreCase) ? DiscMaterial.Shellac :
                Regex.IsMatch(format, "vinyl|vinyle", RegexOptions.IgnoreCase) ? DiscMaterial.Vinyl : DiscMaterial.Unknown;
            discDetails = new(speed, diameter, material, artist, label, reference, DiscCount: Count(format), ReleaseYear: year);
        }
        var fields = new List<MediaMetadataField> { MediaMetadataField.Title };
        if (year.HasValue) fields.Add(MediaMetadataField.ReleaseYear);
        if ((dvdDetails?.DiscCount ?? discDetails?.DiscCount).HasValue) fields.Add(MediaMetadataField.DiscCount);
        if (dvdDetails?.Distributor is not null) fields.Add(MediaMetadataField.Distributor);
        if (discDetails is not null)
        {
            if (discDetails.Speed != DiscSpeed.Unknown) fields.Add(MediaMetadataField.Speed);
            if (discDetails.Diameter != DiscDiameter.Unknown) fields.Add(MediaMetadataField.Diameter);
            if (discDetails.Material != DiscMaterial.Unknown) fields.Add(MediaMetadataField.Material);
            if (!string.IsNullOrWhiteSpace(artist)) fields.Add(MediaMetadataField.Artist);
            if (!string.IsNullOrWhiteSpace(label)) fields.Add(MediaMetadataField.Label);
            if (!string.IsNullOrWhiteSpace(reference)) fields.Add(MediaMetadataField.CatalogueNumber);
        }
        return new(title, dvdDetails, discDetails, source, id, at, fields.Select(f => new MediaFieldProvenance(f, source, id, at)).ToArray());
    }

    private async Task<List<MediaNoticeCandidate>> BnfAsync(HttpClient client, CallBudget budget, MediaNoticeInput input, CancellationToken ct)
    {
        var query = input.Code is { } code ? "bib.ean all " + Cql(code) :
            input.CatalogueNumber is { Length: > 0 } reference ? "bib.comref all " + Cql(reference) :
            "bib.title all " + Cql(input.Title ?? "") + (string.IsNullOrWhiteSpace(input.Artist) ? "" : " and bib.author all " + Cql(input.Artist));
        if (input.Code is { } upc && upc.StartsWith('0')) query = "(" + query + " or bib.ean all " + Cql(upc[1..]) + ")";
        var url = "https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=dublincore&maximumRecords=3&query=" + Uri.EscapeDataString(query);
        var doc = Xml(await GetAsync(client, budget, MediaNoticeSource.Bnf, url, ct));
        if (Value(doc.Root!, "numberOfRecords") == "0") throw new EmptySourceException();
        var at = clock.GetUtcNow().UtcDateTime;
        var result = new List<MediaNoticeCandidate>();
        foreach (var record in doc.Descendants().Where(n => n.Name.LocalName == "recordData").Take(3))
        {
            var descriptions = record.Descendants().Where(n => n.Name.LocalName == "description").Select(n => n.Value).ToArray();
            if (input.Code is { } gtin && !descriptions.SelectMany(d => Regex.Matches(d, @"\b[0-9]{12,13}\b").Select(m => m.Value))
                .Any(s => MediaGtin.TryCreate(s, out var found) && found.Value == gtin)) continue;
            var commercial = descriptions.FirstOrDefault(d => d.StartsWith("Numéro commercial", StringComparison.OrdinalIgnoreCase))?.Split(':', 2).Last().Trim();
            var title = Value(record, "title")?.Split(" / ", 2)[0].Trim();
            var candidate = Candidate(input, MediaNoticeSource.Bnf, Value(record, "identifier"), title,
                Value(record, "creator"), Value(record, "publisher"), commercial, Value(record, "format"), Value(record, "date"), at);
            if (candidate is not null) result.Add(candidate);
        }
        return result.DistinctBy(c => c.NoticeId).ToList();
    }

    private async Task<List<MediaNoticeCandidate>> SudocAsync(HttpClient client, CallBudget budget, MediaNoticeInput input, CancellationToken ct)
    {
        var code = input.Code ?? throw new InvalidDataException();
        var codes = code.StartsWith('0') ? code + "," + code[1..] : code;
        var lookup = Xml(await GetAsync(client, budget, MediaNoticeSource.Sudoc, "https://www.sudoc.fr/services/ean2ppn/" + codes, ct));
        var ppns = lookup.Descendants().Where(n => n.Name.LocalName == "ppn").Select(n => n.Value.Trim())
            .Where(s => Regex.IsMatch(s, @"^[0-9X]{9}$")).Distinct().Take(2).ToArray();
        if (ppns.Length == 0) throw new EmptySourceException();
        var doc = Xml(await GetAsync(client, budget, MediaNoticeSource.Sudoc, "https://www.sudoc.fr/" + ppns[0] + ".xml", ct));
        var root = doc.Root!;
        if (!MediaGtin.TryCreate(Field(root, "073", "a"), out var gtin) || gtin.Value != code) return [];
        var physical = Field(root, "215", "a");
        if (physical is not null && Regex.IsMatch(physical, @"\bDVD\b") && Field(root, "182", "c") == "v") physical += " vidéo";
        var candidate = Candidate(input, MediaNoticeSource.Sudoc, ppns[0], Field(root, "200", "a"),
            null, Field(root, "210", "c") ?? Field(root, "214", "c"), Field(root, "071", "a"),
            physical, Field(root, "210", "d") ?? Field(root, "214", "d"), clock.GetUtcNow().UtcDateTime);
        if (ppns.Length > 1) throw new AmbiguousSourceException(candidate is null ? [] : [candidate]);
        return candidate is null ? [] : [candidate];
    }

    private async Task<List<MediaNoticeCandidate>> DnbAsync(HttpClient client, CallBudget budget, MediaNoticeInput input, CancellationToken ct)
    {
        var query = input.CatalogueNumber is { Length: > 0 } r ? "dnb.kn=" + Cql(r) :
            "dnb.tit all " + Cql(input.Title ?? "") + " and dnb.per all " + Cql(input.Artist ?? "");
        var url = "https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=MARC21-xml&maximumRecords=3&query=" + Uri.EscapeDataString(query);
        var doc = Xml(await GetAsync(client, budget, MediaNoticeSource.Dnb, url, ct));
        if (Value(doc.Root!, "numberOfRecords") == "0") throw new EmptySourceException();
        var result = new List<MediaNoticeCandidate>();
        foreach (var record in doc.Descendants().Where(n => n.Name.LocalName == "recordData").Take(3))
        {
            var id = Value(record, "controlfield");
            var candidate = Candidate(input, MediaNoticeSource.Dnb, id, Field(record, "245", "a"),
                Field(record, "100", "a") ?? Field(record, "700", "a"), Field(record, "028", "b") ?? Field(record, "264", "b"),
                Field(record, "028", "a"), string.Join(" ", new[] { Field(record, "300", "a"), Field(record, "300", "b"), Field(record, "300", "c") }),
                Field(record, "264", "c") ?? Field(record, "260", "c"), clock.GetUtcNow().UtcDateTime);
            if (candidate is not null) result.Add(candidate);
        }
        return result.DistinctBy(c => c.NoticeId).ToList();
    }

    private async Task<List<MediaNoticeCandidate>> UpcAsync(HttpClient client, CallBudget budget, MediaNoticeInput input, CancellationToken ct)
    {
        var code = input.Code ?? throw new InvalidDataException();
        using var doc = JsonDocument.Parse(await GetAsync(client, budget, MediaNoticeSource.UpcItemDb,
            "https://api.upcitemdb.com/prod/trial/lookup?upc=" + code, ct));
        if (!doc.RootElement.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array) throw new InvalidDataException();
        if (items.GetArrayLength() == 0) throw new EmptySourceException();
        var result = new List<MediaNoticeCandidate>();
        foreach (var item in items.EnumerateArray().Take(3))
        {
            if (!item.TryGetProperty("ean", out var ean) || !MediaGtin.TryCreate(ean.GetString(), out var gtin) || gtin.Value != code ||
                !item.TryGetProperty("title", out var t)) continue;
            var title = t.GetString();
            if (title is null || !Regex.IsMatch(title, @"\b(vinyl|vinyle|LP|78\s*rpm|45\s*rpm|33\s*rpm)\b", RegexOptions.IgnoreCase)) continue;
            var candidate = Candidate(input, MediaNoticeSource.UpcItemDb, code, title, null, null, null, "vinyl", null, clock.GetUtcNow().UtcDateTime);
            if (candidate is not null) result.Add(candidate);
        }
        return result;
    }

    public void Dispose() { slots.Dispose(); cache.Dispose(); }
}