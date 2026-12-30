using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class ListMediaFairsQueryHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<ListMediaFairsQuery, ErrorOr<MediaPage<MediaFair>>>
{
    public async Task<ErrorOr<MediaPage<MediaFair>>> Handle(ListMediaFairsQuery query, CancellationToken ct)
    {
        if (!MediaQueries.ValidPage(query.Page, query.PageSize) || query.FairId == Guid.Empty) return MediaQueries.Invalid();
        var size = Math.Min(query.PageSize, 60);
        var source = db.AssoEvents.AsNoTracking()
            .Where(f => !f.IsCancelled && f.EventsType == new EventsType(EventsType.EventsTypeEnum.Books));
        var now = clock.UtcNow;
        if (query.FairId is { } fairId)
        {
            var id = AssoEventsId.Create(fairId);
            source = source.Where(f => f.Id == id);
        }
        else if (query.Scan)
        {
            var earliest = now.Date.AddDays(-1);
            source = source.Where(f => (f.DateEnd ?? f.DateStart) >= earliest);
        }
        if (query.OpenOnly)
        {
            // Door times can be stored separately from the event date. Narrow the SQL candidates
            // first, then use the same opening rules as book sales.
            var earliest = now.Date.AddDays(-1);
            var latest = now.Date.AddDays(2);
            var candidates = await source.Where(f => f.DateStart < latest && (f.DateEnd ?? f.DateStart) >= earliest)
                .OrderBy(f => f.DateStart).ThenBy(f => f.Id).ToListAsync(ct);
            var open = candidates.Where(f => BookFairResolver.IsOpen(f, now)).Skip((query.Page - 1) * size).Take(size + 1).ToList();
            return Page(open, query.Page, size, now);
        }
        var ordered = query.Scan ? source.OrderBy(f => f.DateStart).ThenBy(f => f.Id)
            : source.OrderByDescending(f => f.DateStart).ThenBy(f => f.Id);
        var fairs = await ordered
            .Skip((query.Page - 1) * size).Take(size + 1).ToListAsync(ct);
        return Page(fairs, query.Page, size, now);
    }

    private static MediaPage<MediaFair> Page(List<AssoEvents> fairs, int page, int size, DateTime now) =>
        new(fairs.Take(size).Select(f => new MediaFair(f.Id.Value, f.Name, f.DateStart,
            BookFairResolver.IsOpen(f, now), BookFairSchedule.GetOpeningInstant(f).UtcDateTime,
            BookFairResolver.GetClosingInstantUtc(f))).ToArray(), page, size, fairs.Count > size);
}
