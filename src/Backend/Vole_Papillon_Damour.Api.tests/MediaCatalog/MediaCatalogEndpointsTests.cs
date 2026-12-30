using FluentAssertions;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using NSubstitute;
using Vole_Papillon_Damour.Api.Controllers;

namespace Vole_Papillon_Damour.Api.tests.MediaCatalog;

public sealed class MediaCatalogEndpointsTests
{
    [Theory]
    [InlineData("/scan/media/operations", "ScanVolunteer")]
    [InlineData("/scan/media/fairs", "ScanVolunteer")]
    [InlineData("/scan/media/standard/operations", "ScanVolunteer")]
    [InlineData("/scan/media/standard/notices", "Tri")]
    [InlineData("/administration/media/preparations", "Administration")]
    [InlineData("/administration/media/preparations/{id:guid}/release", "Administration")]
    [InlineData("/administration/media/preparations/{id:guid}/change", "Administration")]
    [InlineData("/scan/media/cache", "ScanVolunteer")]
    [InlineData("/administration/media/pilots/{fairId:guid}", "Administration")]
    [InlineData("/scan/media/pilots", "ScanVolunteer")]
    [InlineData("/scan/media/lookup", "ScanVolunteer")]
    [InlineData("/administration/media", "Administration")]
    [InlineData("/administration/media/{id:guid}", "Administration")]
    [InlineData("/administration/media/{id:guid}/stock", "Administration")]
    [InlineData("/administration/media/{id:guid}/publication", "Administration")]
    [InlineData("/administration/media/movements", "Administration")]
    [InlineData("/administration/media/discrepancies", "Administration")]
    [InlineData("/administration/media/discrepancies/{id:guid}/resolve", "Administration")]
    [InlineData("/administration/media/sales/{id:guid}/void", "Administration")]
    public async Task Endpoint_RequiresTheExpectedPolicy(string route, string policy)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddAuthorization();
        builder.Services.AddSingleton(Substitute.For<IMediator>());
        await using var app = builder.Build();
        app.UseRouting();
        app.UseMediaCatalogController();
        var endpoints = ((IEndpointRouteBuilder)app).DataSources.SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>().Where(endpoint => endpoint.RoutePattern.RawText == route).ToArray();

        endpoints.Should().NotBeEmpty();
        foreach (var endpoint in endpoints)
        {
            endpoint.Metadata.GetMetadata<IAllowAnonymous>().Should().BeNull();
            endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Should().Contain(data => data.Policy == policy);
        }
    }
}
