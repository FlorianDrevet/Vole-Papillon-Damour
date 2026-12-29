using ErrorOr;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

internal static class MediaWrites
{
    internal static Error Invalid(string message) => Error.Validation("Media.Invalid", message);
    internal static Error Missing() => Error.NotFound("Media.NotFound", "La fiche est introuvable.");
    internal static Error Conflict() => Error.Conflict("Media.Conflict", "Les données ont changé. Actualisez puis réessayez avec la même opération.");
    internal static bool ValidAuthor(UserId? author) => author is not null && author.Value != Guid.Empty;
    internal static string? Note(string? note) => string.IsNullOrWhiteSpace(note) ? null : note.Trim();

    internal static bool TryGtins(IReadOnlyList<string>? input, out string[] codes)
    {
        codes = [];
        if (input is null || input.Count > 10) return false;
        var result = new HashSet<string>(StringComparer.Ordinal);
        foreach (var value in input)
        {
            if (!MediaGtin.TryCreate(value, out var code) || BookCode.TryCreate(code.Value, out _)) return false;
            result.Add(code.Value);
        }
        codes = result.Order(StringComparer.Ordinal).ToArray();
        return true;
    }

    internal static async Task<bool> SaveAsync(
        IProjectDbContext db, Func<Task<bool>> raced, CancellationToken cancellationToken)
    {
        try
        {
            // SaveChanges commits stock, ledger and discrepancy together. Version tokens protect stale reads.
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return false;
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            if (await raced()) return false;
            throw;
        }
    }
}
