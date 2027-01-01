using System.Security.Claims;
using FluentAssertions;
using MapsterMapper;
using MediatR;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using NSubstitute;
using Vole_Papillon_Damour.Api.Controllers;
using Vole_Papillon_Damour.Api.Controllers.AssoEventsController;
using Vole_Papillon_Damour.Api.LiveTableau;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;

namespace Vole_Papillon_Damour.Api.tests;

/// <summary>
/// Les points d'entrée sont déclarés un par un, et l'autorisation s'ajoute à la
/// main sur chacun : rien ne signale un oubli. `DELETE /asso-events/{id}` et
/// `DELETE /product/{productId}` sont ainsi restés ouverts à tous, alors que la
/// création et la modification voisines étaient bien protégées — n'importe qui
/// connaissant un identifiant pouvait supprimer un évènement ou un produit.
///
/// Ce test parcourt la table de routage réellement construite et refuse toute
/// écriture non protégée, plutôt que de vérifier les deux cas connus.
/// </summary>
public class EndpointAuthorizationTests
{
    private static readonly string[] MutatingMethods = ["POST", "PUT", "PATCH", "DELETE"];

    /// <summary>
    /// Écritures ouvertes, et pourquoi. Toute nouvelle entrée doit être justifiée
    /// ici : c'est le seul endroit où l'absence d'autorisation est un choix.
    /// </summary>
    private static readonly Dictionary<string, string> KnownPublicWrites = new()
    {
        // Délivre les jetons de l'authentification interne : il ne peut pas en exiger un.
        ["/auth/login"] = "point d'entrée de connexion",

        // Ouvert, et probablement à tort : `.RequireAuthorization("IsAdmin")` y est
        // commenté dans AuthenticationController. N'importe qui peut donc créer un
        // compte sur le mécanisme d'authentification interne. Laissé en l'état ici
        // faute de savoir ce qui en dépend encore (application de caisse, amorçage
        // du premier compte) ; à trancher avec le reste de la migration vers Entra.
        ["/auth/register"] = "création de compte héritée, à trancher",

        // Déclarations anonymes : seul l'ISBN est conservé, sans identifiant visiteur
        // (`RG-156`) ; la création est limitée par la politique FavoriteReference.
        ["/catalog/favorites/declarations"] = "déclaration anonyme limitée, sans identifiant",
        ["/catalog/favorites/declarations/{isbn13}"] = "retrait anonyme limité, sans identifiant",

        // La requête ne contient qu'une liste bornée d'ISBN et ne crée aucune donnée
        // de session (`RG-139`, `RG-156`).
        ["/catalog/favorites/suggestions"] = "suggestions anonymes à partir d'ISBN seulement",
    };

    [Fact]
    public void Every_mutating_endpoint_requires_authorization()
    {
        var unprotected = MutatingEndpoints()
            .Where(endpoint => !RequiresAuthorization(endpoint))
            .Where(endpoint => !KnownPublicWrites.ContainsKey(RouteOf(endpoint)))
            .Select(Describe)
            .ToList();

        unprotected.Should().BeEmpty(
            "toute écriture doit exiger une autorisation ; ajoutez `.RequireAuthorization(...)` "
            + "ou inscrivez le point d'entrée dans KnownPublicWrites en expliquant pourquoi");
    }

    [Fact]
    public void Deleting_an_event_or_a_product_requires_authorization()
    {
        var deletions = MutatingEndpoints()
            .Where(endpoint => RouteOf(endpoint) is "/asso-events/{id}" or "/product/{productId}")
            .Where(endpoint => HttpMethods(endpoint).Contains("DELETE"))
            .ToList();

        deletions.Should().HaveCount(2, "les deux suppressions doivent rester déclarées");
        deletions.Should().OnlyContain(endpoint => RequiresAuthorization(endpoint));
    }

    [Fact]
    public void Public_catalog_reads_are_anonymous()
    {
        var expectedRoutes = new[]
        {
            "/catalog/search",
            "/catalog/books/{isbn13}",
            "/catalog/works/{workId}",
            "/catalog/sitemap.xml",
            "/catalog/reference/search",
            "/catalog/reference/isbndb",
        };

        var publicCatalogEndpoints = RegisteredEndpoints()
            .Where(endpoint => expectedRoutes.Contains(RouteOf(endpoint)))
            .ToList();

        publicCatalogEndpoints.Should().HaveSameCount(expectedRoutes);
        publicCatalogEndpoints.Should().OnlyContain(endpoint => !RequiresAuthorization(endpoint));
    }

    [Fact]
    public void Removed_legacy_next_fair_endpoint_is_not_registered()
    {
        RegisteredEndpoints()
            .Should()
            .NotContain(endpoint => RouteOf(endpoint) == "/catalog/fairs/next");
    }

    [Fact]
    public void Book_photo_upload_disables_antiforgery_like_the_other_uploads()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/books/{code}/photos" && HttpMethods(endpoint).Contains("POST"));

        var antiforgery = endpoint.Metadata.GetMetadata<IAntiforgeryMetadata>();
        antiforgery.Should().NotBeNull("l'upload de photo doit appeler DisableAntiforgery() comme les autres uploads multipart");
        antiforgery!.RequiresValidation.Should().BeFalse();
    }

    [Fact]
    public void Dead_stock_read_requires_administration()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/books/admin/dead-stock");

        RequiresAuthorization(endpoint).Should().BeTrue();
        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "Administration");
    }

    [Fact]
    public async Task Isbndb_administration_routes_require_administration_and_return_401_or_403_by_identity()
    {
        var routes = new[]
        {
            "/books/admin/isbndb/status",
            "/books/admin/books/isbndb-absent",
            "/books/admin/books/{isbn13}/isbndb-completion",
            "/books/admin/books/{isbn13}/isbndb-recheck"
        };
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddAuthorization(options =>
            options.AddPolicy("Administration", policy => policy.RequireRole("Administration", "Admin")));
        builder.Services.AddSingleton(Substitute.For<IMediator>());
        await using var application = builder.Build();
        application.UseRouting();
        application.UseIsbndbAdministrationController();

        var endpoints = application.Services.GetRequiredService<EndpointDataSource>()
            .Endpoints.OfType<RouteEndpoint>()
            .Where(endpoint => routes.Contains(RouteOf(endpoint)))
            .ToArray();
        endpoints.Should().HaveCount(routes.Length);
        endpoints.SelectMany(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>())
            .Should().OnlyContain(data => data.Policy == "Administration");

        var authorization = application.Services.GetRequiredService<IAuthorizationService>();
        var anonymous = new ClaimsPrincipal(new ClaimsIdentity());
        var authenticatedMember = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.Role, "Volunteer")], "test"));

        (await Task.WhenAll(endpoints.Select(endpoint => AuthorizeIsbndbAsync(authorization, endpoint, anonymous))))
            .Should().OnlyContain(status => status == StatusCodes.Status401Unauthorized);
        (await Task.WhenAll(endpoints.Select(endpoint => AuthorizeIsbndbAsync(authorization, endpoint, authenticatedMember))))
            .Should().OnlyContain(status => status == StatusCodes.Status403Forbidden);
    }

    [Fact]
    public async Task Navigation_counts_allow_rare_book_volunteers_and_administrators_only()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddAuthorization(options =>
            options.AddPolicy("RareBooks", policy => policy.RequireRole("LivresRares", "Administration", "Admin")));
        builder.Services.AddSingleton(Substitute.For<IMediator>());
        await using var application = builder.Build();
        application.UseRouting();
        application.UseBookAdministrationController();

        var endpoint = application.Services.GetRequiredService<EndpointDataSource>()
            .Endpoints.OfType<RouteEndpoint>()
            .Single(candidate => RouteOf(candidate) == "/books/admin/navigation-counts");
        var policy = endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Should().ContainSingle().Subject.Policy;
        policy.Should().Be("RareBooks");

        var authorization = application.Services.GetRequiredService<IAuthorizationService>();
        var anonymous = new ClaimsPrincipal(new ClaimsIdentity());
        var member = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Role, "Volunteer")], "test"));
        var rareBooksVolunteer = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Role, "LivresRares")], "test"));
        var administrator = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Role, "Administration")], "test"));

        (await AuthorizeIsbndbAsync(authorization, endpoint, anonymous)).Should().Be(StatusCodes.Status401Unauthorized);
        (await AuthorizeIsbndbAsync(authorization, endpoint, member)).Should().Be(StatusCodes.Status403Forbidden);
        (await AuthorizeIsbndbAsync(authorization, endpoint, rareBooksVolunteer)).Should().Be(StatusCodes.Status200OK);
        (await AuthorizeIsbndbAsync(authorization, endpoint, administrator)).Should().Be(StatusCodes.Status200OK);
    }

    [Fact]
    public void Cash_sales_require_the_caisse_policy()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/scan/sales" &&
                                HttpMethods(endpoint).Contains("POST"));

        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "Caisse");
    }

    [Fact]
    public void Cash_sale_corrections_require_the_caisse_policy()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/scan/sales/{saleMovementId:guid}/void");

        RequiresAuthorization(endpoint).Should().BeTrue();
        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "Caisse");
    }

    [Fact]
    public void Manual_request_scan_candidate_requires_the_scan_volunteer_policy()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/scan/manual-requests/candidate");

        RequiresAuthorization(endpoint).Should().BeTrue();
        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "Tri");
    }

    [Fact]
    public void Volunteer_statistics_require_the_scan_volunteer_policy()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/scan/me/statistics");

        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "ScanVolunteer");
    }

    [Fact]
    public void Member_watchlist_endpoints_require_an_authenticated_member()
    {
        var expectedRoutes = new[]
        {
            "/catalog/me/watchlist",
            "/catalog/me/watchlist/{itemId:guid}",
            "/catalog/me/alerts",
        };

        var memberEndpoints = RegisteredEndpoints()
            .Where(endpoint => expectedRoutes.Contains(RouteOf(endpoint)))
            .ToList();

        memberEndpoints.Should().HaveCount(4);
        memberEndpoints.Should().OnlyContain(endpoint => RequiresAuthorization(endpoint));
        memberEndpoints
            .Where(endpoint => RouteOf(endpoint) == "/catalog/me/watchlist")
            .SelectMany(endpoint => HttpMethods(endpoint))
            .Should()
            .BeEquivalentTo("GET", "POST");
        memberEndpoints
            .Where(endpoint => RouteOf(endpoint) == "/catalog/me/alerts")
            .SelectMany(endpoint => HttpMethods(endpoint))
            .Should()
            .BeEquivalentTo("PATCH");
    }

    [Fact]
    public void Administration_catalog_endpoints_require_administration_policy()
    {
        var administrationEndpoints = RegisteredEndpoints()
            .Where(endpoint => RouteOf(endpoint).StartsWith("/books/admin", StringComparison.Ordinal))
            .ToList();

        administrationEndpoints.Should().NotBeEmpty();
        administrationEndpoints.Should().OnlyContain(endpoint => RequiresAuthorization(endpoint));
        administrationEndpoints
            .SelectMany(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>())
            .Should()
            .Contain(data => data.Policy == "Administration");
    }

    [Fact]
    public void Book_metadata_queue_and_isbn_not_found_endpoints_require_administration_policy()
    {
        var endpoints = RegisteredEndpoints()
            .Where(endpoint => RouteOf(endpoint) is
                "/books/admin/books/metadata-queue" or
                "/books/admin/books/isbn-not-found" or
                "/books/admin/books/isbn-not-found/export" or
                "/books/admin/books/isbn-not-found/import/preview" or
                "/books/admin/books/isbn-not-found/import" or
                "/books/admin/books/{isbn13}/metadata/retry")
            .ToList();

        endpoints.Should().HaveCount(6);
        endpoints.Should().OnlyContain(endpoint => RequiresAuthorization(endpoint));
        endpoints.SelectMany(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>())
            .Should().Contain(data => data.Policy == "Administration");
    }

    [Fact]
    public void Force_closing_a_scan_session_requires_the_administration_policy()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/books/admin/sessions/{scanSessionId:guid}/force-close");

        RequiresAuthorization(endpoint).Should().BeTrue();
        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "Administration");
    }

    [Fact]
    public void Account_administration_endpoints_require_administration_policy()
    {
        var accountEndpoints = RegisteredEndpoints()
            .Where(endpoint => RouteOf(endpoint).StartsWith("/accounts/admin", StringComparison.Ordinal))
            .ToList();

        accountEndpoints.Should().HaveCount(5);
        accountEndpoints.Should().OnlyContain(endpoint => RequiresAuthorization(endpoint));
        accountEndpoints
            .SelectMany(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>())
            .Should()
            .OnlyContain(data => data.Policy == "Administration");
    }

    [Fact]
    public void Actuality_administration_endpoints_require_the_admin_policy()
    {
        var expectedRoutes = new[]
        {
            "/actuality/drafts",
            "/actuality/{id}/publish",
        };

        var administrationEndpoints = RegisteredEndpoints()
            .Where(endpoint => expectedRoutes.Contains(RouteOf(endpoint)))
            .ToList();

        administrationEndpoints.Should().HaveCount(2);
        administrationEndpoints.Should().OnlyContain(endpoint => RequiresAuthorization(endpoint));
        administrationEndpoints
            .SelectMany(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>())
            .Should()
            .OnlyContain(data => data.Policy == "IsAdmin");
    }

    [Fact]
    public void Replacing_product_promotions_requires_the_admin_policy()
    {
        var endpoint = RegisteredEndpoints()
            .Single(endpoint => RouteOf(endpoint) == "/product/{id:guid}/promotions");

        HttpMethods(endpoint).Should().BeEquivalentTo("PUT");
        endpoint.Metadata
            .GetOrderedMetadata<IAuthorizeData>()
            .Should()
            .Contain(data => data.Policy == "IsAdmin");
    }

    private static IReadOnlyList<RouteEndpoint> MutatingEndpoints() =>
        RegisteredEndpoints()
            .Where(endpoint => HttpMethods(endpoint).Intersect(MutatingMethods).Any())
            .ToList();

    /// <summary>
    /// Construit la table de routage sans démarrer l'application : les délégués ne
    /// sont pas exécutés, aucune base ni aucun service externe n'est nécessaire.
    /// </summary>
    private static IReadOnlyList<RouteEndpoint> RegisteredEndpoints()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddAuthorization();

        // Pour construire un point d'entrée, le routage doit savoir distinguer un
        // paramètre de service d'un paramètre de corps de requête. Des doublures
        // suffisent : aucun délégué n'est exécuté ici. Si une nouvelle dépendance
        // apparaît dans une signature, ce test le dira.
        builder.Services.AddSingleton(Substitute.For<IMediator>());
        builder.Services.AddSingleton(Substitute.For<IMapper>());
        builder.Services.AddSingleton(Substitute.For<ILiveTableauHub>());
        builder.Services.AddSingleton(Substitute.For<IAccountDeletionService>());

        var application = builder.Build();
        application.UseRouting();

        application.UseAuthenticationController();
        application.UseAccountController();
        application.UseAccountAdministrationController();
        application.UseBookController();
        application.UseMemberAccountController();
        application.UseCheckoutPassageController();
        application.UseRareBookController();
        application.UseBibliographicReferenceController();
        application.UseBookAdministrationController();
        application.UseManualRequestAdministrationController();
        application.UseIsbndbAdministrationController();
        application.UseActualityController();
        application.UseProductController();
        application.UseOrdersController();
        application.UseEventsController();

        return application.Services
            .GetRequiredService<EndpointDataSource>()
            .Endpoints
            .OfType<RouteEndpoint>()
            .ToList();
    }

    private static IReadOnlyCollection<string> HttpMethods(Endpoint endpoint) =>
        endpoint.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? [];

    private static bool RequiresAuthorization(Endpoint endpoint) =>
        endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Count > 0;

    private static string RouteOf(RouteEndpoint endpoint) =>
        endpoint.RoutePattern.RawText ?? string.Empty;

    private static string Describe(RouteEndpoint endpoint) =>
        $"{string.Join('/', HttpMethods(endpoint))} {RouteOf(endpoint)}";

    private static async Task<int> AuthorizeIsbndbAsync(
        IAuthorizationService authorization,
        Endpoint endpoint,
        ClaimsPrincipal principal)
    {
        var policyName = endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Single().Policy!;
        var result = await authorization.AuthorizeAsync(principal, resource: null, policyName);
        return result.Succeeded ? StatusCodes.Status200OK :
            principal.Identity?.IsAuthenticated == true ? StatusCodes.Status403Forbidden : StatusCodes.Status401Unauthorized;
    }
}
