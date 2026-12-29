using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record ChangeMediaStockCommand(
    Guid OperationId, Guid EditionId, MediaMovementType Type, int Quantity, string? Note, UserId Author,
    ScanSessionId? SessionId = null, AssoEventsId? FairId = null, int? ExpectedQuantity = null) : IRequest<ErrorOr<MediaStockChangeResult>>;
