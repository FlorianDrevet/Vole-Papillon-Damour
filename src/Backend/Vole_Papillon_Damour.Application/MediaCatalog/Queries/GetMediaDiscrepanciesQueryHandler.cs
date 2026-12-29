using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class GetMediaDiscrepanciesQueryHandler(IProjectDbContext db)
    : IRequestHandler<GetMediaDiscrepanciesQuery, ErrorOr<MediaPage<MediaDiscrepancyView>>>
{
    public async Task<ErrorOr<MediaPage<MediaDiscrepancyView>>> Handle(GetMediaDiscrepanciesQuery query, CancellationToken cancellationToken)
    {
        if (!MediaQueries.ValidPage(query.Page, query.PageSize) || query.FairId == Guid.Empty ||
            (query.Status.HasValue && !Enum.IsDefined(query.Status.Value)) ||
            (query.Kind.HasValue && !Enum.IsDefined(query.Kind.Value))) return MediaQueries.Invalid();
        var size = MediaQueries.Size(query.PageSize);
        var rows = from discrepancy in db.MediaDiscrepancies.AsNoTracking()
                   join sale in db.MediaMovements.AsNoTracking() on discrepancy.SaleMovementId equals sale.Id
                   select new { Discrepancy = discrepancy, Sale = sale };
        if (query.FairId is { } fairId)
        {
            var id = AssoEventsId.Create(fairId);
            rows = rows.Where(row => row.Sale.FairId == id);
        }
        if (query.Status is { } status) rows = rows.Where(row => row.Discrepancy.Status == status);
        if (query.Kind is { } kind) rows = rows.Where(row => row.Discrepancy.Kind == kind);
        var results = await rows.OrderByDescending(row => row.Sale.OccurredAt).ThenByDescending(row => row.Sale.Id)
            .Skip((query.Page - 1) * size).Take(size + 1).ToListAsync(cancellationToken);
        var items = results.Take(size).Select(row => new MediaDiscrepancyView(row.Sale.Id, row.Discrepancy.Kind,
            row.Sale.EditionId, row.Discrepancy.ResolvedEditionId, row.Discrepancy.OriginalQuantity,
            row.Discrepancy.RemainingQuantity, row.Discrepancy.Status, row.Sale.FairId!.Value,
            row.Sale.CheckoutPassageId!.Value, row.Sale.Note, row.Sale.OccurredAt)).ToArray();
        return new MediaPage<MediaDiscrepancyView>(items, query.Page, size, results.Count > size);
    }
}
