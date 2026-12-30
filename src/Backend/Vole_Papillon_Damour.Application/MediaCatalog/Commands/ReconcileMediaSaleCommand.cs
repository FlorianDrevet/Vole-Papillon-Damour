using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record ReconcileMediaSaleCommand(
    Guid OperationId, Guid SaleMovementId, Guid EditionId, string Note, UserId Author) : IRequest<ErrorOr<Guid>>;
