using System.Security.Claims;
using ErrorOr;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vole_Papillon_Damour.Api.Common;
using Vole_Papillon_Damour.Application.Common.Services;
using Vole_Papillon_Damour.Api.Errors;
using Vole_Papillon_Damour.Application.MediaCatalog.Commands;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Contracts.MediaCatalog;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Api.Controllers;

public static class MediaCatalogController
{
    public static IApplicationBuilder UseMediaCatalogController(this IApplicationBuilder builder) =>
        builder.UseEndpoints(endpoints =>
        {
            endpoints.MapGet("/scan/media/fairs", async (
                int? page, int? pageSize, bool? openOnly, Guid? fairId, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new ListMediaFairsQuery(page ?? 1, pageSize ?? 25, true, openOnly ?? false, fairId), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, item => item)));
            }).WithName("ListMediaFairs").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/administration/media/fairs", async (
                int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new ListMediaFairsQuery(page ?? 1, pageSize ?? 25), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, item => item)));
            }).WithName("ListAdminMediaFairs").RequireAuthorization("Administration");

            endpoints.MapGet("/administration/media/preparations", async (
                Guid? fairId, MediaKind? kind, int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaMovementsQuery(null, fairId, null, kind,
                    page ?? 1, pageSize ?? 25, true), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, ToResponse)));
            }).WithName("ListMediaPreparations").RequireAuthorization("Administration");

            endpoints.MapGet("/scan/media/standard/cache", async (
                string? cursor, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaCacheQuery(Guid.Empty, cursor, pageSize ?? 100, true), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("GetStandardMediaCache").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/scan/media/standard/catalog", async (
                string? search, MediaKind? kind, int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchMediaCatalogQuery(search, kind, page ?? 1, pageSize ?? 25), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, ToResponse)));
            }).WithName("SearchStandardMedia").RequireAuthorization("ScanVolunteer");

            endpoints.MapPost("/scan/media/standard/notices", async (
                MediaNoticeRequest request, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchMediaNoticesQuery(Guid.Empty,
                    new MediaNoticeInput(request.Kind, request.Code, request.CatalogueNumber, request.Title, request.Artist), true), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("SearchStandardMediaNotices").RequireAuthorization("Tri");

            endpoints.MapPost("/scan/media/standard/operations", async (
                StandardMediaScanRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService,
                IAuthorizationService authorization, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var policy = request.Action is MediaScanAction.Create or MediaScanAction.Keep or MediaScanAction.Reject
                    ? "Tri" : "Caisse";
                if (!(await authorization.AuthorizeAsync(principal, null, policy)).Succeeded) return Results.Forbid();
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var operation = new SubmitMediaScanCommand(request.OperationId, Guid.Empty, request.OccurredAt, request.Action,
                    author, request.EditionId, request.Kind, request.SessionId, request.CheckoutPassageId, request.TargetFairId,
                    request.Title, request.Dvd, request.Disc, request.Gtins, request.Note, request.SaleId, request.Provenance);
                var result = await mediator.Send(new SubmitStandardMediaScanCommand(request.FairId, operation, request.Condition, request.Completeness), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("SubmitStandardMediaOperation").RequireAuthorization("ScanVolunteer");

            endpoints.MapPost("/administration/media/preparations/{id:guid}/release", async (
                Guid id, ReleaseMediaRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new ReleasePreparedMediaCommand(request.OperationId, id, author), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("ReleasePreparedMedia").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media/preparations/{id:guid}/change", async (
                Guid id, ChangePreparationRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new ChangePreparedMediaCommand(request.OperationId, id,
                    request.DestinationFairId, request.NewPreparationId, request.Note, author), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("ChangePreparedMedia").RequireAuthorization("Administration");

            endpoints.MapGet("/scan/media/pilots", async (
                int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new ListMediaPilotFairsQuery(true, page ?? 1, pageSize ?? 25), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, item => item)));
            }).WithName("ListScanMediaPilots").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/administration/media/pilots", async (
                int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new ListMediaPilotFairsQuery(false, page ?? 1, pageSize ?? 25), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, item => item)));
            }).WithName("ListAdminMediaPilots").RequireAuthorization("Administration");

            endpoints.MapGet("/scan/media/pilot", async (
                Guid fairId, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaPilotQuery(fairId), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("GetScanMediaPilot").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/scan/media/cache", async (
                Guid windowId, string? cursor, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaCacheQuery(windowId, cursor, pageSize ?? 100), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("GetScanMediaCache").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/scan/media/catalog", async (
                Guid windowId, string? search, MediaKind? kind, int? page, int? pageSize,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                var access = await mediator.Send(new GetMediaPilotWindowQuery(windowId), cancellationToken);
                if (access.IsError) return access.Errors.Result();
                var result = await mediator.Send(new SearchMediaCatalogQuery(search, kind, page ?? 1, pageSize ?? 25), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, ToResponse)));
            }).WithName("SearchScanMedia").RequireAuthorization("ScanVolunteer");

            endpoints.MapPost("/scan/media/notices", async (
                MediaNoticeRequest request, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchMediaNoticesQuery(request.WindowId,
                    new MediaNoticeInput(request.Kind, request.Code, request.CatalogueNumber, request.Title, request.Artist)), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("SearchScanMediaNotices").RequireAuthorization("Tri");

            endpoints.MapPost("/scan/media/operations", async (
                MediaScanRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IAuthorizationService authorization,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                var policy = request.Action is MediaScanAction.Create or MediaScanAction.Keep or MediaScanAction.Reject
                    ? "Tri" : "Caisse";
                if (!(await authorization.AuthorizeAsync(principal, null, policy)).Succeeded) return Results.Forbid();
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new SubmitMediaScanCommand(request.OperationId, request.WindowId,
                    request.OccurredAt, request.Action, author, request.EditionId, request.Kind, request.SessionId,
                    request.CheckoutPassageId, request.TargetFairId, request.Title, request.Dvd, request.Disc,
                    request.Gtins, request.Note, request.SaleId, request.Provenance), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("SubmitScanMediaOperation").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/administration/media/pilots/{fairId:guid}", async (
                Guid fairId, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaPilotQuery(fairId), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("GetAdminMediaPilot").RequireAuthorization("Administration");

            endpoints.MapPut("/administration/media/pilots/{fairId:guid}", async (
                Guid fairId, MediaPilotRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new SetMediaPilotCommand(fairId, request.InternalEnabled,
                    request.NoticesEnabled, request.PublicEnabled, author), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("SetAdminMediaPilot").RequireAuthorization("Administration");

            endpoints.MapGet("/catalog/items", async (
                string? search, CatalogItemKind? kind, bool? includeExhausted, DiscSpeed? speed, string? sort, string? cursor, int? pageSize,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchPublicCatalogItemsQuery(search, kind, includeExhausted ?? false, speed, sort, cursor, pageSize ?? 25), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("SearchPublicCatalogItems").AllowAnonymous();

            endpoints.MapGet("/catalog/media", async (
                string? search, MediaKind? kind, bool? includeExhausted, int? page, int? pageSize, DiscSpeed? speed,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchPublicMediaQuery(search, kind, includeExhausted ?? false,
                    page ?? 1, pageSize ?? 25, speed), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, item => item)));
            }).WithName("SearchPublicMedia").AllowAnonymous();

            endpoints.MapGet("/catalog/media/{id:guid}", async (
                Guid id, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetPublicMediaQuery(id), cancellationToken);
                return Respond(result, Results.Ok);
            }).WithName("GetPublicMedia").AllowAnonymous();

            endpoints.MapPost("/scan/media/lookup", async (
                LookupMediaCodeRequest request, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new LookupMediaCodeQuery(request.Code), cancellationToken);
                return Respond(result, page => Results.Ok(ToPage(page, ToResponse)));
            }).WithName("LookupMediaCode").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/administration/media", async (
                string? search, MediaKind? kind, Guid? fairId, int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchMediaCatalogQuery(search, kind, page ?? 1, pageSize ?? 25, fairId), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, ToResponse)));
            }).WithName("SearchAdminMedia").RequireAuthorization("Administration");

            endpoints.MapGet("/administration/media/{id:guid}", async (
                Guid id, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaEditionQuery(id), cancellationToken);
                return Respond(result, detail => Results.Ok(new MediaEditionDetailsResponse(
                    ToResponse(detail.Summary), detail.Dvd, detail.Disc, detail.Gtins, detail.Provenance)));
            }).WithName("GetAdminMedia").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media", async (
                CreateMediaEditionRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new CreateMediaEditionCommand(
                    request.Id, request.Title, request.Dvd, request.Disc, request.Gtins ?? [], author, request.Provenance), cancellationToken);
                return Respond(result, id => Results.Created($"/administration/media/{id}", id));
            }).WithName("CreateAdminMedia").RequireAuthorization("Administration");

            endpoints.MapPut("/administration/media/{id:guid}", async (
                Guid id, UpdateMediaEditionRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new UpdateMediaEditionCommand(
                    id, request.Title, request.Dvd, request.Disc, request.Gtins ?? [], author, request.Provenance), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("UpdateAdminMedia").RequireAuthorization("Administration");

            endpoints.MapPut("/administration/media/{id:guid}/publication", async (
                Guid id, MediaPublicationRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new SetMediaPublicationCommand(id, request.Published, author), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("SetAdminMediaPublication").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media/{id:guid}/stock", async (
                Guid id, ChangeMediaStockRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                if (request.FairId == Guid.Empty) return Results.BadRequest();
                var fairId = request.FairId is { } fair ? AssoEventsId.Create(fair) : null;
                var result = await mediator.Send(new ChangeMediaStockCommand(
                    request.OperationId, id, request.Type, request.Quantity, request.Note, author, FairId: fairId, ExpectedQuantity: request.ExpectedQuantity), cancellationToken);
                return Respond(result, change => Results.Ok(new MediaStockChangeResponse(change.MovementId, change.Delta)));
            }).WithName("ChangeAdminMediaStock").RequireAuthorization("Administration");

            endpoints.MapGet("/administration/media/movements", async (
                Guid? editionId, Guid? fairId, Guid? sessionId, MediaKind? kind, int? page, int? pageSize,
                IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaMovementsQuery(
                    editionId, fairId, sessionId, kind, page ?? 1, pageSize ?? 25), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, ToResponse)));
            }).WithName("GetAdminMediaMovements").RequireAuthorization("Administration");

            endpoints.MapGet("/administration/media/discrepancies", async (
                Guid? fairId, MediaDiscrepancyStatus? status, MediaKind? kind, int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new GetMediaDiscrepanciesQuery(fairId, status, page ?? 1, pageSize ?? 25, kind), cancellationToken);
                return Respond(result, value => Results.Ok(ToPage(value, ToResponse)));
            }).WithName("GetAdminMediaDiscrepancies").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media/discrepancies/{id:guid}/resolve", async (
                Guid id, ReconcileMediaSaleRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new ReconcileMediaSaleCommand(
                    request.OperationId, id, request.EditionId, request.Note, author), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("ResolveAdminMediaDiscrepancy").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media/sales/{id:guid}/void", async (
                Guid id, VoidMediaSaleRequest request, ClaimsPrincipal principal, [FromServices] MemberIdentityService identityService, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (await GetAuthorAsync(principal, identityService, cancellationToken) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new VoidMediaSaleCommand(request.OperationId, id, request.Note, author), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("VoidAdminMediaSale").RequireAuthorization("Administration");
        });

    private static async Task<UserId?> GetAuthorAsync(
        ClaimsPrincipal principal, MemberIdentityService identityService, CancellationToken cancellationToken)
    {
        if (!MemberIdentityClaims.TryGetMemberIdentity(principal, out var identity)) return null;
        var user = await identityService.EnsureAsync(identity.ExternalId, identity.Email, cancellationToken);
        return user.Id;
    }

    private static IResult Respond<T>(ErrorOr<T> result, Func<T, IResult> success) =>
        result.Match(success, errors => errors.Result());

    private static MediaPageResponse<TResponse> ToPage<T, TResponse>(MediaPage<T> page, Func<T, TResponse> map) =>
        new(page.Items.Select(map).ToArray(), page.Page, page.PageSize, page.HasMore);

    private static MediaEditionResponse ToResponse(MediaEditionSummary e) => new(
        e.Id, e.Reference, e.Kind, e.Title, e.ReleaseYear, e.Artist, e.Label, e.CatalogueNumber,
        e.Speed, e.Diameter, e.Material, e.DiscCount, e.Publication, e.Quantity);

    private static MediaMovementResponse ToResponse(MediaMovementView m) => new(
        m.Id, m.Kind, m.EditionId, m.Type, m.Quantity, m.RequestedQuantity, m.AuthorId, m.OccurredAt,
        m.Note, m.SessionId, m.FairId, m.CheckoutPassageId, m.RelatedMovementId, m.EditionTitle, m.FairName);

    private static MediaDiscrepancyResponse ToResponse(MediaDiscrepancyView d) => new(
        d.SaleMovementId, d.Kind, d.EditionId, d.ResolvedEditionId, d.OriginalQuantity,
        d.RemainingQuantity, d.Status, d.FairId, d.CheckoutPassageId, d.Note, d.OccurredAt);
}

public sealed record MediaPilotRequest(bool InternalEnabled, bool NoticesEnabled, bool PublicEnabled);
public sealed record MediaScanRequest(
    Guid OperationId, Guid WindowId, DateTime OccurredAt, MediaScanAction Action,
    Guid? EditionId = null, MediaKind? Kind = null, Guid? SessionId = null, Guid? CheckoutPassageId = null,
    Guid? TargetFairId = null, string? Title = null, DvdDetails? Dvd = null, DiscDetails? Disc = null,
    string[]? Gtins = null, string? Note = null, Guid? SaleId = null, IReadOnlyList<MediaFieldProvenance>? Provenance = null);
public sealed record MediaNoticeRequest(Guid WindowId, MediaKind Kind, string? Code, string? CatalogueNumber, string? Title, string? Artist);
public sealed record ReleaseMediaRequest(Guid OperationId);
public sealed record ChangePreparationRequest(Guid OperationId, Guid? DestinationFairId, Guid? NewPreparationId, string Note);
public sealed record StandardMediaScanRequest(
    Guid OperationId, Guid FairId, DateTime OccurredAt, MediaScanAction Action,
    Guid? EditionId = null, MediaKind? Kind = null, Guid? SessionId = null, Guid? CheckoutPassageId = null,
    Guid? TargetFairId = null, string? Title = null, DvdDetails? Dvd = null, DiscDetails? Disc = null,
    string[]? Gtins = null, string? Note = null, Guid? SaleId = null, IReadOnlyList<MediaFieldProvenance>? Provenance = null,
    MediaPhysicalCondition? Condition = null, MediaCompleteness? Completeness = null);
