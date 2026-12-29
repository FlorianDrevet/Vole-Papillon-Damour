using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class SetMediaPublicationCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<SetMediaPublicationCommand, ErrorOr<bool>>
{
    public async Task<ErrorOr<bool>> Handle(SetMediaPublicationCommand command, CancellationToken cancellationToken)
    {
        if (!MediaWrites.ValidAuthor(command.Author)) return MediaWrites.Invalid("Un auteur est requis.");
        var edition = await db.MediaEditions.SingleOrDefaultAsync(item => item.Id == command.EditionId, cancellationToken);
        if (edition is null) return MediaWrites.Missing();
        var previous = edition.Publication;
        if (command.Published) edition.Publish(command.Author, clock.UtcNow);
        else edition.Hide(command.Author, clock.UtcNow);
        if (previous == edition.Publication) return false;
        return await MediaWrites.SaveAsync(db, () => Task.FromResult(false), cancellationToken)
            ? true : MediaWrites.Conflict();
    }
}
