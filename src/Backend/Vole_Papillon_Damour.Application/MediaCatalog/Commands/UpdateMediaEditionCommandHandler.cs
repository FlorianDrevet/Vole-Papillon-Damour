using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class UpdateMediaEditionCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<UpdateMediaEditionCommand, ErrorOr<Guid>>
{
    public async Task<ErrorOr<Guid>> Handle(UpdateMediaEditionCommand command, CancellationToken cancellationToken)
    {
        if (command.EditionId == Guid.Empty || !MediaWrites.ValidAuthor(command.Author) ||
            (command.Dvd is null) == (command.Disc is null) || !MediaWrites.TryGtins(command.Gtins, out var codes))
            return MediaWrites.Invalid("Un support, un auteur et des codes valides sont requis.");
        var edition = await db.MediaEditions.SingleOrDefaultAsync(item => item.Id == command.EditionId, cancellationToken);
        if (edition is null) return MediaWrites.Missing();
        if ((edition.Kind == MediaKind.Dvd) != (command.Dvd is not null))
            return MediaWrites.Invalid("Le support d’une fiche ne peut pas être modifié.");
        try
        {
            if (command.Dvd is not null) edition.UpdateDvd(command.Title, command.Dvd, command.Author, clock.UtcNow, command.Provenance);
            else edition.UpdateDisc(command.Title, command.Disc!, command.Author, clock.UtcNow, command.Provenance);
        }
        catch (ArgumentException)
        {
            return MediaWrites.Invalid("Le titre ou les détails du support sont invalides.");
        }

        var identifiers = await db.MediaIdentifiers.Where(item => item.EditionId == edition.Id).ToListAsync(cancellationToken);
        db.MediaIdentifiers.RemoveRange(identifiers.Where(item => !codes.Contains(item.Gtin)));
        foreach (var code in codes.Where(code => identifiers.All(item => item.Gtin != code)))
        {
            MediaGtin.TryCreate(code, out var gtin);
            db.MediaIdentifiers.Add(MediaIdentifier.Create(edition.Id, gtin));
        }
        return await MediaWrites.SaveAsync(db, () => Task.FromResult(false), cancellationToken)
            ? edition.Id : MediaWrites.Conflict();
    }
}
