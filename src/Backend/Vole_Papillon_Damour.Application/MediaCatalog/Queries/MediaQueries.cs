using ErrorOr;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

internal static class MediaQueries
{
    internal static IQueryable<MediaEditionSummary> Summaries(IProjectDbContext db) =>
        from edition in db.MediaEditions.AsNoTracking()
        join stock in db.MediaStocks.AsNoTracking() on edition.Id equals stock.EditionId
        select new MediaEditionSummary
        {
            Id = edition.Id, Kind = edition.Kind, Title = edition.Title, ReleaseYear = edition.ReleaseYear,
            Artist = edition.Artist, Label = edition.Label, CatalogueNumber = edition.CatalogueNumber,
            Speed = edition.Speed, Diameter = edition.Diameter, Material = edition.Material,
            DiscCount = edition.DiscCount, Publication = edition.Publication, Quantity = stock.Quantity
        };

    internal static bool ValidPage(int page, int pageSize) => page is > 0 and <= 1_000_000 && pageSize > 0;
    internal static Error Invalid() => Error.Validation("Media.InvalidQuery", "Les critères de recherche sont invalides.");
    internal static int Size(int size) => Math.Min(size, 100);
}
