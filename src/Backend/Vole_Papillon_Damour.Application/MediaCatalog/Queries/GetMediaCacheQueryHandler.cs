using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class GetMediaCacheQueryHandler(IProjectDbContext db)
    : IRequestHandler<GetMediaCacheQuery, ErrorOr<MediaCachePage>>
{
    public async Task<ErrorOr<MediaCachePage>> Handle(GetMediaCacheQuery query, CancellationToken cancellationToken)
    {
        if ((!query.Standard && query.WindowId == Guid.Empty) || query.PageSize is <= 0 or > 100 ||
            (query.Cursor is not null && (query.Cursor.Length != 16 || !query.Cursor.All(Uri.IsHexDigit))))
            return MediaQueries.Invalid();
        if (!query.Standard && !await db.MediaPilotWindows.AnyAsync(w => w.Id == query.WindowId && w.ClosedAt == null, cancellationToken))
            return Error.Forbidden("Media.PilotClosed", "Le pilote est suspendu.");

        var after = query.Cursor is null ? new byte[8] : Convert.FromHexString(query.Cursor);
        var changes = await db.ReadMediaChangesAsync(after, query.PageSize + 1, cancellationToken);
        var page = changes.Take(query.PageSize).ToArray();
        var ids = page.Select(c => c.EditionId).Distinct().ToArray();
        var items = await MediaQueries.Summaries(db)
            .Where(e => ids.Contains(e.Id) && e.Publication != MediaPublication.Hidden)
            .ToListAsync(cancellationToken);
        var identifiers = await db.MediaIdentifiers.AsNoTracking().Where(i => ids.Contains(i.EditionId)).ToListAsync(cancellationToken);
        items = items.Select(e => e with { Gtins = identifiers.Where(i => i.EditionId == e.Id).Select(i => i.Gtin).ToArray() }).ToList();
        var visible = items.Select(e => e.Id).ToHashSet();
        return new MediaCachePage(items, ids.Where(id => !visible.Contains(id)).ToArray(),
            Convert.ToHexString(page.Length == 0 ? after : page[^1].Stamp), changes.Count > query.PageSize);
    }
}
