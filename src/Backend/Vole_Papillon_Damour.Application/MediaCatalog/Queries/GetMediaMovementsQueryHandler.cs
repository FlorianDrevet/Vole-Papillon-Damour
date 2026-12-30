using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class GetMediaMovementsQueryHandler(IProjectDbContext db)
    : IRequestHandler<GetMediaMovementsQuery, ErrorOr<MediaPage<MediaMovementView>>>
{
    public async Task<ErrorOr<MediaPage<MediaMovementView>>> Handle(GetMediaMovementsQuery query, CancellationToken cancellationToken)
    {
        if (!MediaQueries.ValidPage(query.Page, query.PageSize) || query.EditionId == Guid.Empty ||
            query.FairId == Guid.Empty || query.SessionId == Guid.Empty ||
            (query.Kind.HasValue && !Enum.IsDefined(query.Kind.Value))) return MediaQueries.Invalid();
        var size = MediaQueries.Size(query.PageSize);
        var movements = db.MediaMovements.AsNoTracking();
        if (query.PendingPreparations)
            movements = movements.Where(m => m.Type == MediaMovementType.Prepared &&
                !db.MediaMovements.Any(r => r.RelatedMovementId == m.Id &&
                    (r.Type == MediaMovementType.Released || r.Type == MediaMovementType.PreparationCancelled)));
        if (query.EditionId is { } editionId) movements = movements.Where(m => m.EditionId == editionId);
        if (query.FairId is { } fairId)
        {
            var id = AssoEventsId.Create(fairId);
            movements = movements.Where(m => m.FairId == id);
        }
        if (query.SessionId is { } sessionId)
        {
            var id = ScanSessionId.Create(sessionId);
            movements = movements.Where(m => m.ScanSessionId == id);
        }
        if (query.Kind is { } kind) movements = movements.Where(m => m.Kind == kind);
        var rows = await movements.OrderByDescending(m => m.OccurredAt).ThenByDescending(m => m.Id)
            .Skip((query.Page - 1) * size).Take(size + 1).ToListAsync(cancellationToken);
        var page = rows.Take(size).ToArray();
        var editionIds = page.Where(m => m.EditionId.HasValue).Select(m => m.EditionId!.Value).Distinct().ToArray();
        var movementIds = page.Where(m => m.FairId != null).Select(m => m.Id).ToArray();
        var titles = await db.MediaEditions.AsNoTracking().Where(e => editionIds.Contains(e.Id))
            .Select(e => new { e.Id, e.Title }).ToDictionaryAsync(e => e.Id, e => e.Title, cancellationToken);
        var fairs = await db.AssoEvents.AsNoTracking().Where(f => db.MediaMovements.Any(m =>
                movementIds.Contains(m.Id) && m.FairId == f.Id))
            .Select(f => new { f.Id, f.Name }).ToDictionaryAsync(f => f.Id, f => f.Name, cancellationToken);
        var items = page.Select(m => new MediaMovementView(m.Id, m.Kind, m.EditionId, m.Type,
            m.Quantity, m.RequestedQuantity, m.Author.Value, m.OccurredAt, m.Note, m.ScanSessionId?.Value,
            m.FairId?.Value, m.CheckoutPassageId, m.RelatedMovementId,
            m.EditionId is { } edition ? titles.GetValueOrDefault(edition) : null,
            m.FairId is { } fair ? fairs.GetValueOrDefault(fair) : null)).ToArray();
        return new MediaPage<MediaMovementView>(items, query.Page, size, rows.Count > size);
    }
}
