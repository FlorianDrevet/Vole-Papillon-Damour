using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class SearchMediaCatalogQueryHandler(IProjectDbContext db)
    : IRequestHandler<SearchMediaCatalogQuery, ErrorOr<MediaPage<MediaEditionSummary>>>
{
    public async Task<ErrorOr<MediaPage<MediaEditionSummary>>> Handle(SearchMediaCatalogQuery query, CancellationToken cancellationToken)
    {
        var search = query.Search?.Trim();
        if (!MediaQueries.ValidPage(query.Page, query.PageSize) || search?.Length > 100 ||
            (query.Kind.HasValue && !Enum.IsDefined(query.Kind.Value))) return MediaQueries.Invalid();
        var size = MediaQueries.Size(query.PageSize);
        var editions = MediaQueries.Summaries(db);
        if (query.Kind is { } kind) editions = editions.Where(e => e.Kind == kind);
        if (query.FairId == Guid.Empty) return MediaQueries.Invalid();
        if (query.FairId is { } fair)
        {
            var fairId = Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects.AssoEventsId.Create(fair);
            editions = editions.Where(e => db.MediaMovements.Any(m => m.EditionId == e.Id && m.FairId == fairId));
        }
        if (!string.IsNullOrEmpty(search))
        {
            if (MediaReference.TryParse(search, out var id)) editions = editions.Where(e => e.Id == id);
            else if (MediaGtin.TryCreate(search, out var gtin))
                editions = editions.Where(e => db.MediaIdentifiers.Any(i => i.EditionId == e.Id && i.Gtin == gtin.Value));
            else editions = editions.Where(e => e.Title.StartsWith(search) ||
                (e.Artist != null && e.Artist.StartsWith(search)) ||
                (e.CatalogueNumber != null && e.CatalogueNumber.StartsWith(search)));
        }

        var items = await editions.OrderBy(e => e.Title).ThenBy(e => e.Id)
            .Skip((query.Page - 1) * size).Take(size + 1).ToListAsync(cancellationToken);
        return new MediaPage<MediaEditionSummary>(items.Take(size).ToArray(), query.Page, size, items.Count > size);
    }
}
