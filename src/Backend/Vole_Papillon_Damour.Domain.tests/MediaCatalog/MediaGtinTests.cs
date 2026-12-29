using FluentAssertions;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Domain.tests.MediaCatalog;

public sealed class MediaGtinTests
{
    [Theory]
    [InlineData("012345678905", "0012345678905")]
    [InlineData("0012345678905", "0012345678905")]
    [InlineData("400 6381-333931", "4006381333931")]
    public void TryCreate_NormalizesEquivalentCommercialCodes(string input, string expected)
    {
        MediaGtin.TryCreate(input, out var code).Should().BeTrue();
        code.Value.Should().Be(expected);
    }

    [Theory]
    [InlineData("4006381333932")]
    [InlineData("12345678")]
    [InlineData("４００６３８１３３３９３１")]
    [InlineData("")]
    public void TryCreate_RejectsInvalidCommercialCodes(string input)
    {
        MediaGtin.TryCreate(input, out _).Should().BeFalse();
    }
}
