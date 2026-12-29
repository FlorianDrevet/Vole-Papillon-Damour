using System.Security.Claims;
using ErrorOr;
using MediatR;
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
            endpoints.MapPost("/scan/media/lookup", async (
                LookupMediaCodeRequest request, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new LookupMediaCodeQuery(request.Code), cancellationToken);
                return Respond(result, page => Results.Ok(ToPage(page, ToResponse)));
            }).WithName("LookupMediaCode").RequireAuthorization("ScanVolunteer");

            endpoints.MapGet("/administration/media", async (
                string? search, MediaKind? kind, int? page, int? pageSize, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var result = await mediator.Send(new SearchMediaCatalogQuery(search, kind, page ?? 1, pageSize ?? 25), cancellationToken);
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
                CreateMediaEditionRequest request, ClaimsPrincipal principal, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (GetAuthor(principal) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new CreateMediaEditionCommand(
                    request.Id, request.Title, request.Dvd, request.Disc, request.Gtins ?? [], author, request.Provenance), cancellationToken);
                return Respond(result, id => Results.Created($"/administration/media/{id}", id));
            }).WithName("CreateAdminMedia").RequireAuthorization("Administration");

            endpoints.MapPut("/administration/media/{id:guid}", async (
                Guid id, UpdateMediaEditionRequest request, ClaimsPrincipal principal, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (GetAuthor(principal) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new UpdateMediaEditionCommand(
                    id, request.Title, request.Dvd, request.Disc, request.Gtins ?? [], author, request.Provenance), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("UpdateAdminMedia").RequireAuthorization("Administration");

            endpoints.MapPut("/administration/media/{id:guid}/publication", async (
                Guid id, MediaPublicationRequest request, ClaimsPrincipal principal, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (GetAuthor(principal) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new SetMediaPublicationCommand(id, request.Published, author), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("SetAdminMediaPublication").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media/{id:guid}/stock", async (
                Guid id, ChangeMediaStockRequest request, ClaimsPrincipal principal, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (GetAuthor(principal) is not { } author) return Results.Unauthorized();
                if (request.FairId == Guid.Empty) return Results.BadRequest();
                var fairId = request.FairId is { } fair ? AssoEventsId.Create(fair) : null;
                var result = await mediator.Send(new ChangeMediaStockCommand(
                    request.OperationId, id, request.Type, request.Quantity, request.Note, author, FairId: fairId), cancellationToken);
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
                Guid id, ReconcileMediaSaleRequest request, ClaimsPrincipal principal, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (GetAuthor(principal) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new ReconcileMediaSaleCommand(
                    request.OperationId, id, request.EditionId, request.Note, author), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("ResolveAdminMediaDiscrepancy").RequireAuthorization("Administration");

            endpoints.MapPost("/administration/media/sales/{id:guid}/void", async (
                Guid id, VoidMediaSaleRequest request, ClaimsPrincipal principal, IMediator mediator, CancellationToken cancellationToken) =>
            {
                if (GetAuthor(principal) is not { } author) return Results.Unauthorized();
                var result = await mediator.Send(new VoidMediaSaleCommand(request.OperationId, id, request.Note, author), cancellationToken);
                return Respond(result, _ => Results.NoContent());
            }).WithName("VoidAdminMediaSale").RequireAuthorization("Administration");
        });

    private static UserId? GetAuthor(ClaimsPrincipal principal)
    {
        var claim = principal.FindFirst("oid")?.Value
            ?? principal.FindFirst("http://schemas.microsoft.com/identity/claims/objectidentifier")?.Value;
        return Guid.TryParse(claim, out var id) && id != Guid.Empty ? UserId.Create(id) : null;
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
        m.Note, m.SessionId, m.FairId, m.CheckoutPassageId, m.RelatedMovementId);

    private static MediaDiscrepancyResponse ToResponse(MediaDiscrepancyView d) => new(
        d.SaleMovementId, d.Kind, d.EditionId, d.ResolvedEditionId, d.OriginalQuantity,
        d.RemainingQuantity, d.Status, d.FairId, d.CheckoutPassageId, d.Note, d.OccurredAt);
}
