using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class CreateMediaEditionCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<CreateMediaEditionCommand, ErrorOr<Guid>>
{
    public async Task<ErrorOr<Guid>> Handle(CreateMediaEditionCommand command, CancellationToken cancellationToken)
    {
        if (command.EditionId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author) ||
            (command.Dvd is null) == (command.Disc is null) || !MediaWrites.TryGtins(command.Gtins, out var codes))
            return MediaWrites.Invalid("Un support, un auteur et des codes valides sont requis.");
        if (await db.MediaEditions.AnyAsync(item => item.Id == command.EditionId, cancellationToken))
            return MediaWrites.Conflict();

        MediaEdition edition;
        try
        {
            edition = command.Dvd is not null
                ? MediaEdition.CreateDvd(command.EditionId, command.Title, command.Dvd, command.Author, clock.UtcNow, command.Provenance)
                : MediaEdition.CreateDisc(command.EditionId, command.Title, command.Disc!, command.Author, clock.UtcNow, command.Provenance);
        }
        catch (ArgumentException)
        {
            return MediaWrites.Invalid("Le titre ou les détails du support sont invalides.");
        }

        db.MediaEditions.Add(edition);
        db.MediaStocks.Add(MediaStock.Create(edition.Id));
        foreach (var code in codes)
        {
            MediaGtin.TryCreate(code, out var gtin);
            db.MediaIdentifiers.Add(MediaIdentifier.Create(edition.Id, gtin));
        }
        return await MediaWrites.SaveAsync(db,
            () => db.MediaEditions.AnyAsync(item => item.Id == edition.Id, cancellationToken), cancellationToken)
            ? edition.Id : MediaWrites.Conflict();
    }
}
