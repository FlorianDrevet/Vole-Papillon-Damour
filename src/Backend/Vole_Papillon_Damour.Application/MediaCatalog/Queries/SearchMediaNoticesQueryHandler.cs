using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Queries;

public sealed class SearchMediaNoticesQueryHandler(IProjectDbContext db, IMediaNoticeSearch search)
    : IRequestHandler<SearchMediaNoticesQuery, ErrorOr<MediaNoticeResult>>
{
    public async Task<ErrorOr<MediaNoticeResult>> Handle(SearchMediaNoticesQuery query, CancellationToken ct)
    {
        var input = query.Input;
        if (query.Standard && input.Kind == MediaKind.Dvd && string.IsNullOrWhiteSpace(input.Code))
            return new MediaNoticeResult(MediaNoticeStatus.Disabled, []);
        if ((!query.Standard && query.WindowId == Guid.Empty) || !Enum.IsDefined(input.Kind) ||
            new[] { input.Code, input.CatalogueNumber, input.Title, input.Artist }.Any(s => s?.Length > 100) ||
            (string.IsNullOrWhiteSpace(input.Code) &&
                (string.IsNullOrWhiteSpace(input.CatalogueNumber)
                    ? input.Title?.Any(char.IsLetterOrDigit) != true ||
                        (input.Kind == MediaKind.Disc && input.Artist?.Any(char.IsLetterOrDigit) != true)
                    : !input.CatalogueNumber.Any(char.IsLetterOrDigit))) ||
            (!string.IsNullOrWhiteSpace(input.Code) && (!MediaGtin.TryCreate(input.Code, out _) || BookCode.TryCreate(input.Code, out _))))
            return MediaQueries.Invalid();
        if (!query.Standard)
        {
            var window = await db.MediaPilotWindows.AsNoTracking().SingleOrDefaultAsync(w => w.Id == query.WindowId && w.ClosedAt == null, ct);
            if (window is null || !await db.MediaPilots.AnyAsync(p => p.FairId == window.FairId && p.NoticesEnabled, ct))
                return Error.Forbidden("Media.NoticesDisabled", "La recherche de notices est suspendue.");
        }
        return await search.SearchAsync(input, ct);
    }
}
