using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record RecordMediaSaleCommand(
    Guid OperationId, MediaKind Kind, Guid? EditionId, int Quantity, bool AllowDiscrepancy,
    string? Note, UserId Author, AssoEventsId FairId, Guid CheckoutPassageId, DateTime? OccurredAt = null) : IRequest<ErrorOr<MediaSaleResult>>;
