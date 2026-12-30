using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public enum MediaScanAction : byte { Create = 1, Keep, Reject, Sale, Void }

public sealed record SubmitMediaScanCommand(
    Guid OperationId, Guid WindowId, DateTime OccurredAt, MediaScanAction Action, UserId Author,
    Guid? EditionId = null, MediaKind? Kind = null, Guid? SessionId = null, Guid? CheckoutPassageId = null,
    Guid? TargetFairId = null, string? Title = null, DvdDetails? Dvd = null, DiscDetails? Disc = null,
    IReadOnlyList<string>? Gtins = null, string? Note = null, Guid? SaleId = null,
    IReadOnlyList<MediaFieldProvenance>? Provenance = null) : IRequest<ErrorOr<MediaScanResult>>;

public sealed record MediaScanResult(Guid? EditionId, int Deducted = 0, int Missing = 0);

public sealed record SubmitStandardMediaScanCommand(Guid FairId, SubmitMediaScanCommand Operation,
    MediaPhysicalCondition? Condition = null, MediaCompleteness? Completeness = null)
    : IRequest<ErrorOr<MediaScanResult>>;

public sealed class SubmitStandardMediaScanCommandHandler(
    Vole_Papillon_Damour.Application.Common.Interfaces.Persistence.IProjectDbContext db,
    Vole_Papillon_Damour.Application.Common.Interfaces.Services.IDateTimeProvider clock)
    : IRequestHandler<SubmitStandardMediaScanCommand, ErrorOr<MediaScanResult>>
{
    public Task<ErrorOr<MediaScanResult>> Handle(SubmitStandardMediaScanCommand command, CancellationToken cancellationToken) =>
        new SubmitMediaScanCommandHandler(db, clock).HandleStandard(command, cancellationToken);
}
