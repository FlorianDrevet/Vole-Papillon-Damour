using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed record CreateMediaEditionCommand(
    Guid EditionId, string Title, DvdDetails? Dvd, DiscDetails? Disc,
    IReadOnlyList<string> Gtins, UserId Author, IReadOnlyList<MediaFieldProvenance>? Provenance = null) : IRequest<ErrorOr<Guid>>;
