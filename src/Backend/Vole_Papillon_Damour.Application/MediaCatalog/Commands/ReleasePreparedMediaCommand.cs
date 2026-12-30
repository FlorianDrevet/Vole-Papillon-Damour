using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record ReleasePreparedMediaCommand(Guid OperationId, Guid PreparationId, UserId Author)
    : IRequest<ErrorOr<Guid>>;
