using NSubstitute;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Application.tests.MediaCatalog;

public sealed class MediaNoticeQueryTests
{
    [Theory]
    [InlineData(MediaKind.Dvd, "---", null, null)]
    [InlineData(MediaKind.Dvd, null, "!!!", null)]
    [InlineData(MediaKind.Disc, null, "Album", "---")]
    public async Task RejectsSearchesWithoutVerifiableIdentifiers(MediaKind kind, string? reference, string? title, string? artist)
    {
        var db = Substitute.For<IProjectDbContext>();
        var search = Substitute.For<IMediaNoticeSearch>();
        var result = await new SearchMediaNoticesQueryHandler(db, search).Handle(
            new(Guid.NewGuid(), new(kind, null, reference, title, artist)), default);
        Assert.True(result.IsError);
        Assert.Empty(search.ReceivedCalls());
        Assert.Empty(db.ReceivedCalls());
    }
}
