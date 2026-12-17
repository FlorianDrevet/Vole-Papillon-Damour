using System.Net;
using System.Text.Json;
using ErrorOr;
using FluentAssertions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using MediatR;
using NSubstitute;
using Vole_Papillon_Damour.Api.Controllers;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Books.Queries.GetScanCatalogBook;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Api.tests.Books;

public sealed class ScanCatalogBookEndpointTests
{
    [Fact]
    public async Task GetScanCatalogBook_UsesScanAuthorization()
    {
        await using var application = CreateApplication(Substitute.For<IMediator>());
        var endpoint = application.Services.GetRequiredService<EndpointDataSource>()
            .Endpoints.OfType<RouteEndpoint>()
            .Single(candidate =>
                candidate.RoutePattern.RawText == "/scan/catalog/books/{code}" &&
                candidate.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods.Contains("GET") == true);

        endpoint.Metadata.GetOrderedMetadata<Microsoft.AspNetCore.Authorization.IAuthorizeData>()
            .Should()
            .ContainSingle(metadata => metadata.Policy == "ScanVolunteer");
    }

    [Fact]
    public async Task GetScanCatalogBook_WithoutOptionalQuery_ReturnsLookupResponse()
    {
        var mediator = Substitute.For<IMediator>();
        var generatedAt = new DateTime(2026, 9, 3, 17, 0, 0, DateTimeKind.Utc);
        var settings = new AssociationSettingsResult(
            7, 2, 30, 1, 100, 30, 120, 120, generatedAt, UserId.Create(Guid.Empty), 10);
        var lookup = new ScanCatalogBookLookupResult(generatedAt, null, null, settings, null);
        mediator.Send(Arg.Any<GetScanCatalogBookQuery>(), Arg.Any<CancellationToken>())
            .Returns(ErrorOrFactory.From(lookup));
        await using var application = CreateApplication(mediator);
        var endpoint = FindScanCatalogBookEndpoint(application);

        var context = await InvokeAsync(application, endpoint, "9782070363735");

        context.Response.StatusCode.Should().Be((int)HttpStatusCode.OK);
        using var document = await JsonDocument.ParseAsync(context.Response.Body);
        document.RootElement.GetProperty("generatedAt").GetDateTime().Should().Be(generatedAt);
        document.RootElement.GetProperty("book").ValueKind.Should().Be(JsonValueKind.Null);
        document.RootElement.GetProperty("rareBook").ValueKind.Should().Be(JsonValueKind.Null);
        document.RootElement.GetProperty("relatedBooks").ValueKind.Should().Be(JsonValueKind.Null);
        await mediator.Received(1).Send(
            Arg.Is<GetScanCatalogBookQuery>(query =>
                query.Code == "9782070363735" && !query.IncludeRelated),
            Arg.Any<CancellationToken>());
    }

    private static WebApplication CreateApplication(IMediator mediator)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddSingleton(mediator);
        var application = builder.Build();
        application.UseRouting();
        application.UseBookController();
        return application;
    }

    private static RouteEndpoint FindScanCatalogBookEndpoint(WebApplication application) =>
        application.Services.GetRequiredService<EndpointDataSource>()
            .Endpoints.OfType<RouteEndpoint>()
            .Single(endpoint =>
                endpoint.RoutePattern.RawText == "/scan/catalog/books/{code}" &&
                endpoint.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods.Contains("GET") == true);

    private static async Task<DefaultHttpContext> InvokeAsync(
        WebApplication application,
        RouteEndpoint endpoint,
        string code)
    {
        var context = new DefaultHttpContext
        {
            RequestServices = application.Services,
            User = new System.Security.Claims.ClaimsPrincipal()
        };
        context.Request.Method = "GET";
        context.Request.RouteValues["code"] = code;
        context.Response.Body = new MemoryStream();
        context.SetEndpoint(endpoint);
        await endpoint.RequestDelegate!(context);
        context.Response.Body.Position = 0;
        return context;
    }
}
