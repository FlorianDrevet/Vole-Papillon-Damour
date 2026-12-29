using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class LookupMediaCodeQueryHandler(IProjectDbContext db)
    : IRequestHandler<LookupMediaCodeQuery, ErrorOr<MediaPage<MediaEditionSummary>>>
{
    public async Task<ErrorOr<MediaPage<MediaEditionSummary>>> Handle(LookupMediaCodeQuery query, CancellationToken cancellationToken)
    {
        var code = query.Code?.Trim();
        if (string.IsNullOrEmpty(code) || code.Length > 64 || code.StartsWith("VPDC1.", StringComparison.Ordinal) ||
            BookCode.TryCreate(code, out _)) return MediaQueries.Invalid();

        var editions = MediaQueries.Summaries(db);
        if (MediaReference.TryParse(code, out var id)) editions = editions.Where(e => e.Id == id);
        else if (MediaGtin.TryCreate(code, out var gtin))
            editions = editions.Where(e => db.MediaIdentifiers.Any(i => i.EditionId == e.Id && i.Gtin == gtin.Value));
        else return MediaQueries.Invalid();

        var items = await editions.OrderBy(e => e.Title).ThenBy(e => e.Id).Take(21).ToListAsync(cancellationToken);
        return new MediaPage<MediaEditionSummary>(items.Take(20).ToArray(), 1, 20, items.Count > 20);
    }
}
