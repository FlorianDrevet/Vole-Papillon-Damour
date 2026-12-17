using Vole_Papillon_Damour.Application.Books.Commands.BookPhotos.DeleteBookPhoto;
using Vole_Papillon_Damour.Application.Books.Commands.BookPhotos.AddBookPhoto;
using Vole_Papillon_Damour.Application.Books.Commands.Admin;
using System.Security.Claims;
using System.Globalization;
using System.Text;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.AspNetCore.RateLimiting;
using Vole_Papillon_Damour.Api.Common;
using Vole_Papillon_Damour.Api.Common.RateLimiting;
using Vole_Papillon_Damour.Api.Errors;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Favorites.Commands.DeclareAnonymousFavorite;
using Vole_Papillon_Damour.Application.Favorites.Commands.WithdrawAnonymousFavorite;
using Vole_Papillon_Damour.Application.Books.Commands.RegisterSale;
using Vole_Papillon_Damour.Application.Books.Commands.DiscardBookCopy;
using Vole_Papillon_Damour.Application.Books.Commands.VoidSale;
using Vole_Papillon_Damour.Application.Books.Commands.ScanBook;
using Vole_Papillon_Damour.Application.Books.Commands.ScanSession;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Common.Services;
using Vole_Papillon_Damour.Application.Books.Queries.GetCatalogDelta;
using Vole_Papillon_Damour.Application.Books.Queries.GetScanCatalogBook;
using Vole_Papillon_Damour.Application.Books.Queries.GetBookMetadata;
using Vole_Papillon_Damour.Application.Books.Queries.GetBookPhotos;
using Vole_Papillon_Damour.Application.Books.Queries.GetDeadStock;
using Vole_Papillon_Damour.Application.Books.Queries.GetPublicBook;
using Vole_Papillon_Damour.Application.Books.Queries.GetPublicCatalogSitemap;
using Vole_Papillon_Damour.Application.Books.Queries.GetPublicWork;
using Vole_Papillon_Damour.Application.Books.Queries.SearchCatalog;
using Vole_Papillon_Damour.Application.Books.Queries.GetVolunteerStatistics;
using Vole_Papillon_Damour.Application.Recommendations.Queries.GetSimilarBooks;
using Vole_Papillon_Damour.Application.Recommendations.Queries.GetMyRecommendations;
using Vole_Papillon_Damour.Application.Recommendations.Queries.GetSuggestionsForFavorites;
using Vole_Papillon_Damour.Application.RareBooks.Common;
using Vole_Papillon_Damour.Application.WatchlistFeature.Common;
using Vole_Papillon_Damour.Application.WatchlistFeature.Commands.AddWatchlistItem;
using Vole_Papillon_Damour.Application.WatchlistFeature.Commands.RemoveWatchlistItem;
using Vole_Papillon_Damour.Application.WatchlistFeature.Queries.GetMyWatchlist;
using Vole_Papillon_Damour.Application.WatchlistFeature.Commands.SetMyAlertStatus;
using Vole_Papillon_Damour.Application.ManualRequests.Queries.GetScanCandidate;
using Vole_Papillon_Damour.Contracts.Books.Requests;
using Vole_Papillon_Damour.Contracts.Books.Responses;
using Vole_Papillon_Damour.Contracts.ManualRequests;
using Vole_Papillon_Damour.Contracts.Recommendations;
using Vole_Papillon_Damour.Contracts.Favorites;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.BookMovementAggregate.ValueObjects;
using DomainErrors = Vole_Papillon_Damour.Domain.Common.Errors.Errors;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.WatchlistAggregate.ValueObjects;
using PublicRareBookResponse = Vole_Papillon_Damour.Contracts.RareBooks.Responses.PublicRareBookResponse;

namespace Vole_Papillon_Damour.Api.Controllers;

public static class BookController
{
    public static IApplicationBuilder UseBookController(this IApplicationBuilder builder)
    {
        return builder.UseEndpoints(endpoints =>
        {
            endpoints.MapPost(
                    "/catalog/favorites/declarations",
                    async (
                        FavoriteRequest request,
                        HttpContext httpContext,
                        IMediator mediator,
                        [FromServices] IRecommendationSettings recommendationSettings,
                        CancellationToken cancellationToken) =>
                    {
                        httpContext.Response.Headers.CacheControl = "no-store";
                        if (!recommendationSettings.Enabled)
                        {
                            return Results.NotFound();
                        }

                        var result = await mediator.Send(
                            new DeclareAnonymousFavoriteCommand(request.Isbn13),
                            cancellationToken);
                        return result.Match(
                            favorite => Results.Ok(new AnonymousFavoriteResponse(
                                favorite.Isbn13,
                                favorite.Count)),
                            error => error.Result());
                    })
                .WithName("DeclareAnonymousBookFavorite")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.FavoriteReference);

            endpoints.MapDelete(
                    "/catalog/favorites/declarations/{isbn13}",
                    async (
                        string isbn13,
                        HttpContext httpContext,
                        IMediator mediator,
                        [FromServices] IRecommendationSettings recommendationSettings,
                        CancellationToken cancellationToken) =>
                    {
                        httpContext.Response.Headers.CacheControl = "no-store";
                        if (!recommendationSettings.Enabled)
                        {
                            return Results.NotFound();
                        }

                        var result = await mediator.Send(
                            new WithdrawAnonymousFavoriteCommand(isbn13),
                            cancellationToken);
                        return result.Match(
                            favorite => Results.Ok(new AnonymousFavoriteResponse(
                                favorite.Isbn13,
                                favorite.Count)),
                            error => error.Result());
                    })
                .WithName("WithdrawAnonymousBookFavorite")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog);

            endpoints.MapPost(
                    "/catalog/favorites/suggestions",
                    async (
                        FavoriteSuggestionsRequest request,
                        HttpContext httpContext,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        httpContext.Response.Headers.CacheControl = "no-store";
                        if (request.Isbn13s is null || request.Isbn13s.Count > 50)
                        {
                            return Results.BadRequest(new { error = "At most 50 favorite ISBNs are allowed." });
                        }

                        var result = await mediator.Send(
                            new GetSuggestionsForFavoritesQuery(request.Isbn13s, request.MinimumHearts),
                            cancellationToken);
                        return result.Match(
                            suggestions => Results.Ok(new FavoriteSuggestionsResponse(
                                suggestions.Status.ToString(),
                                suggestions.MinimumHearts,
                                suggestions.Items.Select(ToFavoriteSuggestionResponse).ToArray(),
                                suggestions.Seeds.Select(seed => new FavoriteSuggestionSeedResponse(
                                    seed.Isbn13,
                                    seed.Status,
                                    seed.Stage)).ToArray())),
                            error => error.Result());
                    })
                .WithName("GetAnonymousFavoriteSuggestions")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog);

            endpoints.MapGet(
                    "/catalog/search",
                    async (
                        [FromQuery(Name = "q")] string? search,
                        string? genre,
                        string? availability,
                        bool? includeExhausted,
                        bool? rare,
                        string? sort,
                        int? page,
                        int? pageSize,
                        bool? includeTotalCount,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryParseAvailability(availability, out var availabilityFilter))
                        {
                            return Results.BadRequest(new
                            {
                                error = "availability must be one of all, available, or next-fair."
                            });
                        }

                        if (!TryParseSort(sort, out var sortOrder))
                        {
                            return Results.BadRequest(new
                            {
                                error = "sort must be one of relevance or recent."
                            });
                        }

                        var result = await mediator.Send(
                            new SearchCatalogQuery(
                                search,
                                genre,
                                availabilityFilter,
                                rare == true,
                                sortOrder,
                                page ?? 1,
                                pageSize ?? 24,
                                IncludeExhausted: includeExhausted == true,
                                IncludeTotalCount: includeTotalCount == true),
                            cancellationToken);

                        return result.Match(
                            catalog => Results.Ok(ToResponse(catalog)),
                            error => error.Result());
                    })
                .WithName("SearchPublicCatalog")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog);

            endpoints.MapGet(
                    "/catalog/books/{isbn13}",
                    async (
                        string isbn13,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetPublicBookQuery(isbn13),
                            cancellationToken);

                        return result.Match(
                            book => Results.Ok(ToResponse(book)),
                            error => error.Result());
                    })
                .WithName("GetPublicCatalogBook")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog);

            endpoints.MapGet(
                    "/catalog/books/{isbn13}/similar",
                    async (
                        string isbn13,
                        HttpContext httpContext,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetSimilarBooksQuery(isbn13),
                            cancellationToken);

                        return result.Match(
                            books =>
                            {
                                httpContext.Response.Headers.CacheControl = "public, max-age=300";
                                return Results.Ok(new SimilarBooksResponse(
                                    books.Select(ToSimilarBookResponse).ToArray()));
                            },
                            error => error.Result());
                    })
                .WithName("GetSimilarBooks")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog);

            endpoints.MapGet(
                    "/catalog/works/{workId}",
                    async (
                        string workId,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetPublicWorkQuery(workId),
                            cancellationToken);

                        return result.Match(
                            work => Results.Ok(new PublicCatalogWorkResponse(
                                work.WorkId,
                                work.Title,
                                work.Authors,
                                work.Editions.Select(ToResponse).ToArray())),
                            error => error.Result());
                    })
                .WithName("GetPublicCatalogWork")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog);

            endpoints.MapGet(
                    "/catalog/sitemap.xml",
                    async (
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetPublicCatalogSitemapQuery(),
                            cancellationToken);

                        return result.Match(
                            sitemap => Results.Content(
                                ToSitemapXml(sitemap),
                                "application/xml",
                                Encoding.UTF8),
                            error => error.Result());
                    })
                .WithName("GetPublicCatalogSitemap")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.PublicCatalog)
                .CacheOutput(policy => policy.Expire(TimeSpan.FromMinutes(10)));

            endpoints.MapGet(
                    "/catalog/me/watchlist",
                    async (
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!MemberIdentityClaims.TryGetMemberIdentity(principal, out var identity))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new GetMyWatchlistQuery(
                                identity.ExternalId,
                                identity.Email,
                                identity.FirstName,
                                identity.LastName),
                            cancellationToken);

                        return result.Match(
                            watchlist => Results.Ok(ToResponse(watchlist)),
                            error => error.Result());
                    })
                .WithName("GetMyCatalogWatchlist")
                .RequireAuthorization();

            endpoints.MapPost(
                    "/catalog/me/watchlist",
                    async (
                        AddWatchlistItemRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!MemberIdentityClaims.TryGetMemberIdentity(principal, out var identity))
                        {
                            return Results.Unauthorized();
                        }

                        if (!Enum.TryParse<WatchlistItemScope>(
                                request.Scope,
                                ignoreCase: true,
                                out var scope) ||
                            !Enum.IsDefined(scope))
                        {
                            return DomainErrors.Watchlist.InvalidScope().Result();
                        }

                        var result = await mediator.Send(
                            new AddWatchlistItemCommand(
                                identity.ExternalId,
                                identity.Email,
                                scope,
                                request.WorkId,
                                request.Isbn13,
                                identity.FirstName,
                                identity.LastName,
                                request.Title,
                                request.Authors,
                                request.Publisher,
                                request.PublicationYear,
                                request.CoverUrl,
                                request.RareBookId),
                            cancellationToken);

                        return result.Match(
                            item => Results.Ok(ToResponse(item)),
                            error => error.Result());
                    })
                .WithName("AddCatalogWatchlistItem")
                .RequireAuthorization();

            endpoints.MapDelete(
                    "/catalog/me/watchlist/{itemId:guid}",
                    async (
                        Guid itemId,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!MemberIdentityClaims.TryGetMemberIdentity(principal, out var identity))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new RemoveWatchlistItemCommand(
                                identity.ExternalId,
                                identity.Email,
                                itemId,
                                identity.FirstName,
                                identity.LastName),
                            cancellationToken);

                        return result.Match(
                            _ => Results.NoContent(),
                            error => error.Result());
                    })
                .WithName("RemoveCatalogWatchlistItem")
                .RequireAuthorization();

            endpoints.MapPatch(
                    "/catalog/me/alerts",
                    async (
                        SetMyAlertStatusRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!MemberIdentityClaims.TryGetMemberIdentity(principal, out var identity))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new SetMyAlertStatusCommand(
                                identity.ExternalId,
                                identity.Email,
                                request.Enabled,
                                identity.FirstName,
                                identity.LastName),
                            cancellationToken);

                        return result.Match(
                            preferences => Results.Ok(new MyAlertPreferencesResponse(
                                preferences.AlertStatus.ToString(),
                                preferences.BounceCount,
                                preferences.Changed)),
                            error => error.Result());
                    })
                .WithName("SetMyCatalogAlertStatus")
                .RequireAuthorization();

            endpoints.MapGet(
                    "/books/admin/dead-stock",
                    async (
                        int? minAgeMonths,
                        int? minQuantity,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetDeadStockQuery(
                                minAgeMonths ?? GetDeadStockQuery.DefaultMinAgeMonths,
                                minQuantity ?? GetDeadStockQuery.DefaultMinQuantity),
                            cancellationToken);

                        return result.Match(
                            deadStock => Results.Ok(ToResponse(deadStock)),
                            error => error.Result());
                    })
                .WithName("GetDeadStockCandidates")
                .RequireAuthorization("Administration");

            endpoints.MapGet(
                    "/books/{isbn13}/metadata",
                    async (
                        string isbn13,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!Isbn13.TryCreate(isbn13, out var normalizedIsbn13))
                        {
                            return DomainErrors.Book.InvalidIsbn(isbn13).Result();
                        }

                        var result = await mediator.Send(
                            new GetBookMetadataQuery(normalizedIsbn13),
                            cancellationToken);

                        return result.Match(
                            metadata => Results.Ok(new BookMetadataResponse(
                                metadata.Isbn13,
                                metadata.Title,
                                metadata.Authors,
                                metadata.Publisher,
                                metadata.PublicationYear,
                                metadata.CoverUrl,
                                metadata.Source,
                                metadata.WorkId,
                                metadata.RetrievedAt,
                                metadata.CoverSource,
                                metadata.Genre,
                                metadata.Summary,
                                metadata.PhysicalFormat,
                                metadata.Language,
                                metadata.WorkKey,
                                metadata.Pages,
                                metadata.Edition)),
                            error => error.Result());
                    })
                .WithName("GetBookMetadata")
                .AllowAnonymous()
                .RequireRateLimiting(RateLimitingPolicies.BibliographicMetadata);

            endpoints.MapGet(
                    "/scan/catalog/delta",
                    async (
                        string? since,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetCatalogDeltaQuery(since),
                            cancellationToken);

                        return result.Match(
                            delta => Results.Ok(ToResponse(delta)),
                            error => error.Result());
                    })
                .WithName("GetScanCatalogDelta")
                .RequireAuthorization("ScanVolunteer");

            endpoints.MapGet(
                    "/scan/catalog/books/{code}",
                    async (
                        string code,
                        bool? includeRelated,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetScanCatalogBookQuery(code, includeRelated == true),
                            cancellationToken);

                        return result.Match(
                            lookup => Results.Ok(ToResponse(lookup)),
                            error => error.Result());
                    })
                .WithName("GetScanCatalogBook")
                .RequireAuthorization("ScanVolunteer");

            endpoints.MapGet(
                    "/scan/me/statistics",
                    async (
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new GetVolunteerStatisticsQuery(volunteerId),
                            cancellationToken);

                        return result.Match(
                            statistics => Results.Ok(ToResponse(statistics)),
                            error => error.Result());
                    })
                .WithName("GetMyVolunteerStatistics")
                .RequireAuthorization("ScanVolunteer");

            endpoints.MapPost(
                    "/scan/sales",
                    async (
                        RegisterSaleRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new RegisterSaleCommand(
                                request.Isbn,
                                request.Quantity,
                                request.OccurredAt,
                                volunteerId,
                                request.ClientGestureId,
                                request.CheckoutPassageId is Guid checkoutPassageId && checkoutPassageId != Guid.Empty
                                    ? checkoutPassageId
                                    : null),
                            cancellationToken);

                        return result.Match(
                            sale => Results.Ok(ToResponse(sale)),
                            error => error.Result());
                    })
                .WithName("RegisterBookSale")
                .RequireAuthorization("Caisse");

            endpoints.MapPost(
                    "/scan/books/{isbn13}/discard",
                    async (
                        string isbn13,
                        DiscardBookCopyRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new DiscardBookCopyCommand(isbn13, volunteerId, request.ClientGestureId),
                            cancellationToken);

                        return result.Match(
                            discarded => Results.Ok(new DiscardBookCopyResponse(
                                discarded.Isbn13,
                                discarded.QuantityAvailable,
                                discarded.MovementId,
                                discarded.AlreadyProcessed)),
                            error => error.Result());
                    })
                .WithName("DiscardBookCopyFromScan")
                .RequireAuthorization("Tri");

            endpoints.MapPost(
                    "/scan/sales/{saleMovementId:guid}/void",
                    async (
                        Guid saleMovementId,
                        VoidSaleRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new VoidSaleCommand(
                                BookMovementId.Create(saleMovementId),
                                request.OccurredAt,
                                volunteerId,
                                request.ClientGestureId),
                            cancellationToken);

                        return result.Match(
                            correction => Results.Ok(ToResponse(correction)),
                            error => error.Result());
                    })
                .WithName("VoidBookSale")
                .RequireAuthorization("Caisse");

            endpoints.MapPost(
                    "/scan/sessions",
                    async (
                        OpenScanSessionRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        [FromServices] MemberIdentityService memberIdentityService,
                        CancellationToken cancellationToken) =>
                    {
                        if (!MemberIdentityClaims.TryGetMemberIdentity(principal, out var identity))
                        {
                            return Results.Unauthorized();
                        }

                        var volunteerId = UserId.Create(identity.ExternalId);

                        if (!Enum.TryParse<ScanMode>(request.Mode, ignoreCase: true, out var mode) ||
                            !Enum.IsDefined(mode))
                        {
                            return DomainErrors.Book.InvalidScanMode().Result();
                        }

                        await memberIdentityService.EnsureAsync(
                            identity.ExternalId,
                            identity.Email,
                            identity.FirstName,
                            identity.LastName,
                            cancellationToken);

                        var result = await mediator.Send(
                            new OpenScanSessionCommand(
                                volunteerId,
                                mode,
                                ToAssoEventsId(request.TargetAssoEventsId),
                                request.ClientSessionId,
                                request.StartedAt),
                            cancellationToken);

                        return result.Match(
                            session => Results.Ok(ToResponse(session)),
                            error => error.Result());
                    })
                .WithName("OpenScanSession")
                .RequireAuthorization("Tri");

            endpoints.MapPost(
                    "/scan/sessions/{scanSessionId:guid}/scans",
                    async (
                        Guid scanSessionId,
                        ScanBookRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new ScanBookCommand(
                                ScanSessionId.Create(scanSessionId),
                                request.Isbn,
                                request.Kept,
                                request.OccurredAt,
                                request.ClientGestureId,
                                volunteerId),
                            cancellationToken);

                        return result.Match(
                            scan => Results.Ok(ToResponse(scan)),
                            error => error.Result());
                    })
                .WithName("ScanBook")
                .RequireAuthorization("Tri");

            endpoints.MapPost(
                    "/scan/sessions/{scanSessionId:guid}/scans/{clientGestureId:guid}/remove",
                    async (
                        Guid scanSessionId,
                        Guid clientGestureId,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new RemoveScanBookCommand(
                                ScanSessionId.Create(scanSessionId),
                                clientGestureId,
                                volunteerId),
                            cancellationToken);

                        return result.Match(
                            removal => Results.Ok(ToResponse(removal)),
                            error => error.Result());
                    })
                .WithName("RemoveOwnScanSessionBook")
                .RequireAuthorization("Tri");

            endpoints.MapGet(
                    "/scan/manual-requests/candidate",
                    async (
                        string isbn13,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(
                            new GetManualRequestScanCandidateQuery(isbn13),
                            cancellationToken);

                        return result.Match(
                            candidate => candidate is null
                                ? Results.NoContent()
                                : Results.Ok(new ManualRequestScanCandidateResponse(
                                    candidate.RequestId,
                                    candidate.FirstName,
                                    candidate.LastName,
                                    candidate.Phone)),
                            error => error.Result());
                    })
                .WithName("GetManualRequestScanCandidate")
                .RequireAuthorization("Tri");

            endpoints.MapPost(
                    "/scan/sessions/{scanSessionId:guid}/close",
                    async (
                        Guid scanSessionId,
                        CloseScanSessionRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var volunteerId))
                        {
                            return Results.Unauthorized();
                        }

                        if (!Enum.TryParse<ScanCloseReason>(request.CloseReason, ignoreCase: true, out var closeReason) ||
                            !Enum.IsDefined(closeReason))
                        {
                            return Results.BadRequest(new {error = "A valid close reason is required."});
                        }

                        var result = await mediator.Send(
                            new CloseScanSessionCommand(
                                ScanSessionId.Create(scanSessionId),
                                closeReason,
                                volunteerId),
                            cancellationToken);

                        return result.Match(
                            session => Results.Ok(ToResponse(session)),
                            error => error.Result());
                    })
                .WithName("CloseScanSession")
                .RequireAuthorization("Tri");

            endpoints.MapPost(
                    "/books/without-isbn",
                    async (
                        CreateBookWithoutIsbnRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var userId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new CreateBookWithoutIsbnCommand(
                                request.Title,
                                request.QuantityAvailable,
                                userId,
                                request.Authors,
                                request.Publisher,
                                request.PublicationYear,
                                request.PhysicalFormat,
                                request.Language,
                                request.Genre,
                                request.Summary,
                                request.Edition,
                                request.Pages),
                            cancellationToken);
                        return result.Match(
                            operation => Results.Ok(new CreatedBookWithoutIsbnResponse(
                                operation.Isbn13,
                                operation.QuantityAvailable)),
                            error => error.Result());
                    })
                .WithName("CreateBookWithoutIsbn")
                .RequireAuthorization("TriOrAdmin");

            endpoints.MapPost(
                    "/books/{code}/photos",
                    async (
                        string code,
                        [FromForm] AddBookPhotoRequest request,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (request.File is null)
                        {
                            return Results.BadRequest(new { error = "A photo file is required." });
                        }

                        if (!TryGetUserId(principal, out var userId))
                        {
                            return Results.Unauthorized();
                        }

                        await using var stream = request.File.OpenReadStream();
                        var result = await mediator.Send(
                            new AddBookPhotoCommand(
                                code,
                                stream,
                                request.File.FileName,
                                request.File.ContentType,
                                request.File.Length,
                                userId),
                            cancellationToken);
                        return result.Match(
                            photo => Results.Ok(new BookPhotoResponse(
                                photo.Id,
                                photo.Url,
                                photo.Position,
                                photo.ContentType)),
                            error => error.Result());
                    })
                .WithName("AddBookPhoto")
                .DisableAntiforgery()
                .RequireAuthorization("TriOrAdmin");

            endpoints.MapGet(
                    "/books/{code}/photos",
                    async (
                        string code,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        var result = await mediator.Send(new GetBookPhotosQuery(code), cancellationToken);
                        return result.Match(
                            photos => Results.Ok(photos.Select(photo => new BookPhotoResponse(
                                photo.Id,
                                photo.Url,
                                photo.Position,
                                photo.ContentType))),
                            error => error.Result());
                    })
                .WithName("GetBookPhotos")
                .RequireAuthorization("TriOrAdmin");

            endpoints.MapDelete(
                    "/books/{code}/photos/{photoId:guid}",
                    async (
                        string code,
                        Guid photoId,
                        ClaimsPrincipal principal,
                        IMediator mediator,
                        CancellationToken cancellationToken) =>
                    {
                        if (!TryGetUserId(principal, out var userId))
                        {
                            return Results.Unauthorized();
                        }

                        var result = await mediator.Send(
                            new DeleteBookPhotoCommand(code, photoId, userId),
                            cancellationToken);
                        return result.Match(
                            _ => Results.NoContent(),
                            error => error.Result());
                    })
                .WithName("DeleteBookPhoto")
                .RequireAuthorization("TriOrAdmin");        });
    }

    private static bool TryGetUserId(ClaimsPrincipal principal, out UserId userId)
    {
        var externalId = principal.FindFirst("oid")?.Value
            ?? principal.FindFirst(
                "http://schemas.microsoft.com/identity/claims/objectidentifier")?.Value;

        if (Guid.TryParse(externalId, out var value) && value != Guid.Empty)
        {
            userId = UserId.Create(value);
            return true;
        }

        userId = null!;
        return false;
    }

    private static AssoEventsId? ToAssoEventsId(Guid? value)
    {
        if (value is null || value == Guid.Empty)
        {
            return null;
        }

        return AssoEventsId.Create(value.Value);
    }

    private static ScanCatalogDeltaResponse ToResponse(ScanCatalogDeltaResult result)
    {
        return new ScanCatalogDeltaResponse(
            result.GeneratedAt,
            result.NextWatermark,
            result.Books
                .Select(ToResponse)
                .ToArray(),
            result.RareBooks
                .Select(ToResponse)
                .ToArray(),
            result.RemovedRareBookIds,
            ToResponse(result.Settings),
            result.NextFair is null
                ? null
                : new ScanNextBookFairResponse(
                    result.NextFair.Id,
                    result.NextFair.Name,
                    result.NextFair.DateStart,
                    result.NextFair.DateEnd,
                    result.NextFair.OpenAt,
                    result.NextFair.CloseAt));
    }

    private static ScanCatalogBookLookupResponse ToResponse(ScanCatalogBookLookupResult result) =>
        new(
            result.GeneratedAt,
            result.Book is null ? null : ToResponse(result.Book),
            result.RareBook is null ? null : ToResponse(result.RareBook),
            ToResponse(result.Settings),
            result.RelatedBooks?.Select(ToResponse).ToArray());

    private static ScanCatalogBookResponse ToResponse(ScanCatalogBookResult book) =>
        new(
            book.Isbn13,
            book.Title,
            book.Authors,
            book.WorkId,
            book.QtyAvailable,
            book.QtyAnnounced,
            book.SalesCount,
            book.IsWanted,
            book.IsManuallyRequested,
            book.IsRare,
            book.IsHidden,
            book.UpdatedAt,
            book.WorkKey,
            book.Publisher,
            book.PublicationYear,
            book.OtherIsbns,
            book.FavoriteCount,
            book.PhysicalFormat);

    private static ScanCatalogRareBookResponse ToResponse(ScanCatalogRareBookResult book) =>
        new(
            book.Id,
            book.Isbn13,
            book.InternalCode,
            book.Title,
            book.AuthorMention,
            book.Price,
            book.Condition,
            book.ShortDescription,
            book.Thumbnail,
            book.IsAvailable,
            book.UpdatedAt);

    private static ScanAssociationSettingsResponse ToResponse(AssociationSettingsResult settings) =>
        new(
            settings.DuplicateThreshold,
            settings.DemandSalesThreshold,
            settings.DeadStockMinAgeDays,
            settings.DeadStockMinQuantity,
            settings.WatchlistMaxItems,
            settings.AlertCooldownDays,
            settings.SessionIdleTimeoutMinutes,
            settings.AlertDelayMinutes,
            settings.UpdatedAt);

    private static ScanSessionResponse ToResponse(ScanSessionResult result)
    {
        return new ScanSessionResponse(
            result.ScanSessionId.Value,
            result.VolunteerId.Value,
            result.Mode.ToString(),
            result.TargetAssoEventsId?.Value,
            result.StartedAt,
            result.LastScanAt,
            result.LastSyncAt,
            result.LateArrivals,
            result.EndedAt,
            result.CloseReason?.ToString(),
            result.Status.ToString(),
            result.ReusedExistingSession,
            result.ScannedCount,
            result.KeptCount,
            result.RejectedCount);
    }

    private static VolunteerStatisticsResponse ToResponse(VolunteerStatisticsResult result)
    {
        return new VolunteerStatisticsResponse(
            result.GeneratedAt,
            result.MemberSince,
            ToResponse(result.Scan),
            ToResponse(result.Cash));
    }

    private static VolunteerScanStatisticsResponse ToResponse(
        VolunteerScanStatisticsResult result)
    {
        return new VolunteerScanStatisticsResponse(
            result.ScannedCount,
            result.KeptCount,
            result.RejectedCount,
            result.SessionCount,
            result.DurationMinutes,
            result.FirstSessionAt,
            result.MedianTeamKeepRatePercent,
            result.Monthly.Select(month => new VolunteerMonthlyStatisticsResponse(
                month.PeriodStart,
                month.Kept,
                month.Rejected)).ToArray(),
            result.TimeSlots.Select(slot => new VolunteerTimeSlotStatisticsResponse(
                slot.DayOfWeek,
                slot.Slot,
                slot.Count)).ToArray(),
            new VolunteerImpactStatisticsResponse(
                result.Impact.FoundReaderCount,
                result.Impact.NewTitleCount,
                result.Impact.RareCount,
                result.Impact.AlertItemCount,
                result.Impact.FoundReaderIsEstimated),
            result.TopGenres.Select(genre => new VolunteerGenreStatisticsResponse(
                genre.Name,
                genre.Quantity)).ToArray(),
            result.RecentSessions.Select(session => new VolunteerSessionStatisticsResponse(
                session.Id,
                session.StartedAt,
                session.DurationMinutes,
                session.ScannedCount,
                session.KeptRatePercent,
                session.Mode)).ToArray());
    }

    private static VolunteerCashStatisticsResponse ToResponse(
        VolunteerCashStatisticsResult result)
    {
        return new VolunteerCashStatisticsResponse(
            result.GrossSoldQuantity,
            result.SoldQuantity,
            result.SaleMovementCount,
            result.VoidedSaleQuantity,
            result.FairCount,
            result.EstimatedDurationMinutes,
            result.EstimatedCadencePerHour,
            result.MedianTeamCadencePerHour,
            result.FairBreakdown.Select(fair => new VolunteerFairStatisticsResponse(
                fair.Id,
                fair.Name,
                fair.DateStart,
                fair.NetSoldQuantity)).ToArray(),
            new VolunteerPeakStatisticsResponse(
                result.Peak.FairDate,
                result.Peak.LocalHour,
                result.Peak.Quantity),
            result.TopBooks.Select(book => new VolunteerBookStatisticsResponse(
                book.Isbn13,
                book.Title,
                book.Quantity)).ToArray(),
            result.TopGenres.Select(genre => new VolunteerGenreStatisticsResponse(
                genre.Name,
                genre.Quantity)).ToArray(),
            result.EstimatedTriAndCashOverlap,
            result.EstimatedRevenueShare,
            result.RevenueShare is null
                ? null
                : new VolunteerRevenueShareResponse(
                    result.RevenueShare.FairId,
                    result.RevenueShare.FairName,
                    result.RevenueShare.FairDate,
                    result.RevenueShare.FairRevenue,
                    result.RevenueShare.VolunteerSoldQuantity,
                    result.RevenueShare.FairSoldQuantity,
                    result.RevenueShare.EstimatedShare),
            result.DurationIsEstimated,
            result.CadenceIsEstimated,
            result.RevenueShareIsEstimated,
            result.TriAndCashOverlapIsEstimated);
    }

    private static ScanBookResponse ToResponse(ScanBookResult result)
    {
        return new ScanBookResponse(
            result.Isbn13,
            result.Verdict.Verdict.ToString(),
            result.QuantityAvailable,
            result.QuantityAnnounced,
            result.ScanSessionId.Value,
            result.MovementType.ToString(),
            result.AlreadyProcessed,
            result.ClockSuspect,
            result.HeldForManualRequest,
            result.FavoriteCount);
    }

    private static ScanBookRemovalResponse ToResponse(ScanBookRemovalResult result)
    {
        return new ScanBookRemovalResponse(
            result.Isbn13,
            result.QuantityAvailable,
            result.QuantityAnnounced,
            result.ScanSessionId.Value,
            result.AlreadyRemoved);
    }

    private static RegisterSaleResponse ToResponse(RegisterSaleResult result)
    {
        return new RegisterSaleResponse(
            result.Isbn13,
            result.SaleMovementId.Value,
            result.Quantity,
            result.QuantityAvailable,
            result.SalesCount,
            result.AssoEventsId?.Value,
            result.FairMatchStatus.ToString(),
            result.HadNoAvailableStock,
            result.HadUnreleasedAnnouncement,
            result.IsRare,
            result.ClockSuspect,
            result.AlreadyProcessed);
    }

    private static VoidSaleResponse ToResponse(VoidSaleResult result)
    {
        return new VoidSaleResponse(
            result.Isbn13,
            result.OriginalSaleMovementId.Value,
            result.ReversalMovementId.Value,
            result.Quantity,
            result.QuantityAvailable,
            result.SalesCount,
            result.AssoEventsId?.Value,
            result.ClockSuspect,
            result.AlreadyProcessed);
    }

    private static PublicCatalogSearchResponse ToResponse(PublicCatalogSearchResult result)
    {
        return new PublicCatalogSearchResponse(
            result.GeneratedAt,
            result.Books.Select(ToResponse).ToArray(),
            result.TotalCount,
            result.HasMore,
            result.Page,
            result.PageSize,
            result.Genres,
            result.GenreFacets?.Select(facet => new PublicCatalogGenreFacetResponse(
                facet.Name,
                facet.BookCount)).ToArray());
    }

    private static DeadStockResponse ToResponse(DeadStockResult result)
    {
        return new DeadStockResponse(
            new DateTimeOffset(result.GeneratedAt, TimeSpan.Zero),
            result.MinAgeMonths,
            result.MinQuantity,
            result.Books
                .Select(book => new DeadStockBookResponse(
                    book.Isbn13,
                    book.Title,
                    book.Authors,
                    book.Publisher,
                    book.PublicationYear,
                    book.Genre,
                    book.QuantityAvailable,
                    new DateTimeOffset(book.FirstAvailableAt, TimeSpan.Zero)))
            .ToArray());
    }

    private static AddedWatchlistItemResponse ToResponse(AddedWatchlistItemResult result)
    {
        return new AddedWatchlistItemResponse(
            result.Id,
            result.Scope.ToString(),
            result.WorkId,
            result.Isbn13,
            result.RareBookId,
            result.AddedAt);
    }

    private static WatchlistResponse ToResponse(MyWatchlistResult result)
    {
        return new WatchlistResponse(
            result.GeneratedAt,
            result.AlertStatus.ToString(),
            result.BounceCount,
            result.Items.Select(item => new WatchlistItemResponse(
                    item.Id,
                    item.Scope.ToString(),
                    item.WorkId,
                    item.Isbn13,
                    item.RareBookId,
                    item.Title,
                    item.Authors,
                    item.Publisher,
                    item.PublicationYear,
                    item.CoverUrl,
                    item.Book is null ? null : ToResponse(item.Book),
                    item.RareBook is null ? null : ToResponse(item.RareBook),
                    item.AddedAt,
                    item.LastAlertAt))
                .ToArray());
    }

    private static PublicCatalogBookResponse ToResponse(PublicCatalogBookResult result)
    {
        return new PublicCatalogBookResponse(
            result.Isbn13,
            result.Title,
            result.Authors,
            result.Publisher,
            result.PublicationYear,
            result.PhysicalFormat,
            result.Language,
            result.Genre,
            result.WorkId,
            result.CoverUrl,
            result.QuantityAvailable,
            result.QuantityAnnounced,
            result.NextFairAt,
            result.LastAvailableAt,
            result.FirstSeenAt,
            result.UpdatedAt,
            result.IsRare,
            result.CoverSource,
            result.RareBookSlug,
            result.RareBookId,
            result.Summary,
            result.Genres);
    }

    private static SimilarBookResponse ToSimilarBookResponse(SimilarBookResult result)
    {
        var book = ToResponse(result.Book);
        return new SimilarBookResponse(
            book.Isbn13,
            book.Title,
            book.Authors,
            book.Publisher,
            book.PublicationYear,
            book.PhysicalFormat,
            book.Language,
            book.Genre,
            book.WorkId,
            book.CoverUrl,
            book.QuantityAvailable,
            book.QuantityAnnounced,
            book.NextFairAt,
            book.LastAvailableAt,
            book.FirstSeenAt,
            book.UpdatedAt,
            book.IsRare,
            book.CoverSource,
            book.RareBookSlug,
            result.Reason.ToString());
    }

    private static MyRecommendationResponseItem ToFavoriteSuggestionResponse(
        PersonalRecommendation recommendation)
    {
        var book = recommendation.Book;
        return new MyRecommendationResponseItem(
            book.Isbn13,
            book.Title,
            book.Authors,
            book.Publisher,
            book.PublicationYear,
            book.PhysicalFormat,
            book.Language,
            book.Genre,
            book.WorkId,
            book.CoverUrl,
            book.QuantityAvailable,
            book.QuantityAnnounced,
            book.NextFairAt,
            book.LastAvailableAt,
            book.FirstSeenAt,
            book.UpdatedAt,
            book.IsRare,
            book.CoverSource,
            book.RareBookSlug,
            recommendation.Reason.ToString(),
            recommendation.SeedTitle,
            recommendation.Hearts,
            recommendation.OtherContributorCount);
    }

    private static PublicRareBookResponse ToResponse(PublicRareBookResult result)
    {
        return new PublicRareBookResponse(
            result.Id,
            result.Slug,
            result.Isbn13,
            result.Title,
            result.AuthorMention,
            result.Publisher,
            result.PublicationYear,
            result.Price,
            result.Condition,
            result.PublicDescription,
            result.Status,
            result.IsSold,
            result.SoldAt,
            result.Photos.Select(photo => new Vole_Papillon_Damour.Contracts.RareBooks.Responses.RareBookPhotoResponse(
                photo.Id,
                photo.BlobUri,
                photo.BlobName,
                photo.Caption,
                photo.Position,
                photo.ContentType,
                photo.SizeBytes,
                photo.UploadedAt,
                photo.UploadedBy)).ToArray());
    }

    private static PublicBookFairResponse ToResponse(PublicBookFairResult result)
    {
        return new PublicBookFairResponse(
            result.Id,
            result.Name,
            result.DateStart,
            result.DateEnd,
            result.OpenAt,
            result.CloseAt,
            result.RoadNumber,
            result.City,
            result.CityCode,
            result.Road);
    }

    private static bool TryParseAvailability(
        string? value,
        out PublicCatalogAvailabilityFilter availability)
    {
        availability = value?.Trim().ToLowerInvariant() switch
        {
            null or "" or "all" => PublicCatalogAvailabilityFilter.All,
            "available" or "available-now" or "available_now" =>
                PublicCatalogAvailabilityFilter.AvailableNow,
            "next" or "next-fair" or "next_fair" =>
                PublicCatalogAvailabilityFilter.NextBookFair,
            _ => default
        };

        return string.IsNullOrWhiteSpace(value) ||
               value.Trim().ToLowerInvariant() is "all" or "available" or "available-now" or
                   "available_now" or "next" or "next-fair" or "next_fair";
    }

    private static bool TryParseSort(string? value, out PublicCatalogSortOrder sort)
    {
        sort = value?.Trim().ToLowerInvariant() switch
        {
            null or "" or "relevance" => PublicCatalogSortOrder.Relevance,
            "recent" or "recently-added" or "recently_added" =>
                PublicCatalogSortOrder.RecentlyAdded,
            _ => default
        };

        return string.IsNullOrWhiteSpace(value) ||
               value.Trim().ToLowerInvariant() is "relevance" or "recent" or "recently-added" or
                   "recently_added";
    }

    private static string ToSitemapXml(PublicCatalogSitemapResult sitemap)
    {
        var builder = new StringBuilder();
        builder.Append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        builder.Append("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">");

        foreach (var entry in sitemap.Entries)
        {
            builder.Append("<url><loc>https://livres.volepapillondamour.fr");
            builder.Append(System.Security.SecurityElement.Escape(entry.UrlPath));
            builder.Append("</loc><lastmod>");
            builder.Append(entry.LastModified.UtcDateTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
            builder.Append("</lastmod></url>");
        }

        builder.Append("</urlset>");
        return builder.ToString();
    }
}
