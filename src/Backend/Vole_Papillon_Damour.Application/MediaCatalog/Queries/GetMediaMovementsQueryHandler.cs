using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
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
        var items = rows.Take(size).Select(m => new MediaMovementView(m.Id, m.Kind, m.EditionId, m.Type,
            m.Quantity, m.RequestedQuantity, m.Author.Value, m.OccurredAt, m.Note, m.ScanSessionId?.Value,
            m.FairId?.Value, m.CheckoutPassageId, m.RelatedMovementId)).ToArray();
        return new MediaPage<MediaMovementView>(items, query.Page, size, rows.Count > size);
    }
}
