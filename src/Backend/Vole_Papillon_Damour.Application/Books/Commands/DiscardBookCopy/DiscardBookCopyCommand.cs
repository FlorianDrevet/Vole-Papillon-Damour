using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.Books.Commands.DiscardBookCopy;

public sealed record DiscardBookCopyCommand(
    string Isbn,
    UserId VolunteerId,
    Guid ClientGestureId) : IRequest<ErrorOr<DiscardBookCopyResult>>;
