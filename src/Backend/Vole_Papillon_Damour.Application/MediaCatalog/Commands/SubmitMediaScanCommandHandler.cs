using System.Security.Cryptography;
using System.Text.Json;
using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.MediaCatalog.Commands;

public sealed class SubmitMediaScanCommandHandler(IProjectDbContext db, IDateTimeProvider clock)
    : IRequestHandler<SubmitMediaScanCommand, ErrorOr<MediaScanResult>>
{
    public async Task<ErrorOr<MediaScanResult>> Handle(SubmitMediaScanCommand command, CancellationToken cancellationToken)
        => await HandleCore(command, null, cancellationToken);

    public async Task<ErrorOr<MediaScanResult>> HandleStandard(SubmitStandardMediaScanCommand command, CancellationToken cancellationToken)
        => await HandleCore(command.Operation, command.FairId, cancellationToken, command.Condition, command.Completeness);

    private async Task<ErrorOr<MediaScanResult>> HandleCore(
        SubmitMediaScanCommand command, Guid? fairId, CancellationToken cancellationToken,
        MediaPhysicalCondition? condition = null, MediaCompleteness? completeness = null)
    {
        if (command.OperationId == Guid.Empty || (fairId is null && command.WindowId == Guid.Empty) ||
            (fairId.HasValue && (fairId == Guid.Empty || command.WindowId != Guid.Empty)) ||
            command.OccurredAt.Kind != DateTimeKind.Utc || !Enum.IsDefined(command.Action) ||
            !MediaWrites.ValidAuthor(command.Author))
            return MediaWrites.Invalid("Le geste ou son auteur sont invalides.");

        var fingerprint = Convert.ToHexString(SHA256.HashData(fairId is { } standardFair
            ? JsonSerializer.SerializeToUtf8Bytes(new SubmitStandardMediaScanCommand(standardFair, command, condition, completeness))
            : JsonSerializer.SerializeToUtf8Bytes(command)));
        var receipt = await db.MediaScanReceipts.AsNoTracking().SingleOrDefaultAsync(r => r.Id == command.OperationId, cancellationToken);
        if (receipt is not null) return Replay(receipt, fingerprint);

        try
        {
            var result = await ApplyAsync(command, fairId, fingerprint, cancellationToken, condition, completeness);
            if (command.Action == MediaScanAction.Sale && result.IsError && result.Errors.Any(e => e.Code == "Media.Conflict"))
            {
                db.ChangeTracker.Clear();
                result = await ApplyAsync(command, fairId, fingerprint, cancellationToken, condition, completeness);
            }
            return result;
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return MediaWrites.Conflict();
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            receipt = await db.MediaScanReceipts.AsNoTracking().SingleOrDefaultAsync(r => r.Id == command.OperationId, cancellationToken);
            if (receipt is not null) return Replay(receipt, fingerprint);
            throw;
        }
    }

    private async Task<ErrorOr<MediaScanResult>> ApplyAsync(
        SubmitMediaScanCommand command, Guid? standardFairId, string fingerprint, CancellationToken cancellationToken,
        MediaPhysicalCondition? condition, MediaCompleteness? completeness)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var window = standardFairId is null
            ? await db.MediaPilotWindows.AsNoTracking().SingleOrDefaultAsync(w => w.Id == command.WindowId, cancellationToken)
            : null;
        if ((standardFairId is null && (window is null || (command.Action != MediaScanAction.Void && !window.Includes(command.OccurredAt)))) ||
            command.OccurredAt > clock.UtcNow.AddMinutes(2))
            return Error.Forbidden("Media.PilotClosed", "Ce geste est hors de la période du pilote.");
        var fair = standardFairId is { } id ? AssoEventsId.Create(id) : window!.FairId;
        if (standardFairId.HasValue)
        {
            var eventFair = await db.AssoEvents.AsNoTracking().SingleOrDefaultAsync(f => f.Id == fair && !f.IsCancelled &&
                f.EventsType == new EventsType(EventsType.EventsTypeEnum.Books), cancellationToken);
            if (eventFair is null || (command.Action == MediaScanAction.Sale && !BookFairResolver.IsOpen(eventFair, command.OccurredAt)))
                return Error.Forbidden("Media.Fair", "Cette bourse ne permet pas ce geste.");
        }

        if (command.Action != MediaScanAction.Create && command.Provenance is { Count: > 0 }) return MediaWrites.Invalid("Sources inattendues.");
        if (standardFairId.HasValue && (command.Action == MediaScanAction.Keep
                ? condition is null || !Enum.IsDefined(condition.Value) || completeness != MediaCompleteness.Complete
                : condition.HasValue || completeness.HasValue))
            return MediaWrites.Invalid("Vérifiez l’état et la complétude de l’exemplaire.");
        if (standardFairId.HasValue && command.Action == MediaScanAction.Reject &&
            (string.IsNullOrWhiteSpace(command.Note) || command.Note.Trim().Length > 500))
            return MediaWrites.Invalid("Un motif de retrait est requis.");
        ErrorOr<MediaScanResult> result = command.Action switch
        {
            MediaScanAction.Create => await CreateAsync(command, cancellationToken),
            MediaScanAction.Keep or MediaScanAction.Reject => await SortAsync(command, fair, standardFairId.HasValue, cancellationToken, condition, completeness),
            MediaScanAction.Sale => await SellAsync(command, fair, cancellationToken),
            MediaScanAction.Void => await VoidAsync(command, fair, window, cancellationToken),
            _ => MediaWrites.Invalid("Le geste est invalide.")
        };
        if (result.IsError) return result.Errors;

        var value = result.Value;
        db.MediaScanReceipts.Add(MediaScanReceipt.Create(command.OperationId, standardFairId.HasValue ? null : command.WindowId, fingerprint,
            value.EditionId, value.Deducted, value.Missing));
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return value;
    }

    private async Task<ErrorOr<MediaScanResult>> CreateAsync(SubmitMediaScanCommand command, CancellationToken cancellationToken)
    {
        if (command.EditionId is not null || command.Kind is not null || command.SessionId is not null ||
            command.CheckoutPassageId is not null || command.TargetFairId is not null || command.SaleId is not null ||
            (command.Dvd is null) == (command.Disc is null) || !MediaWrites.TryGtins(command.Gtins ?? [], out var codes))
            return MediaWrites.Invalid("La fiche à créer est invalide.");

        if (codes.Length > 0)
        {
            var ids = await db.MediaIdentifiers.AsNoTracking().Where(i => codes.Contains(i.Gtin))
                .Select(i => i.EditionId).Distinct().Take(2).ToListAsync(cancellationToken);
            if (ids.Count > 1) return MediaWrites.Conflict();
            if (ids.Count == 1)
            {
                var existing = await db.MediaEditions.AsNoTracking().SingleAsync(e => e.Id == ids[0], cancellationToken);
                if (!SamePhysicalEdition(existing, command)) return MediaWrites.Conflict();
                return new MediaScanResult(existing.Id);
            }
        }

        var create = new CreateMediaEditionCommandHandler(db, clock);
        var created = await create.Handle(new(command.OperationId, command.Title ?? "", command.Dvd, command.Disc,
            codes, command.Author, command.Provenance), cancellationToken);
        return created.IsError ? created.Errors : new MediaScanResult(created.Value);
    }

    private static bool SamePhysicalEdition(MediaEdition edition, SubmitMediaScanCommand command)
    {
        static bool Same(string? a, string? b) => string.Equals(a?.Trim(), b?.Trim(), StringComparison.OrdinalIgnoreCase);
        if (!Same(edition.Title, command.Title)) return false;
        if (command.Dvd is { } dvd)
            return edition.Kind == MediaKind.Dvd && dvd.ReleaseYear.HasValue && dvd.DiscCount.HasValue &&
                !string.IsNullOrWhiteSpace(dvd.Distributor) && edition.ReleaseYear == dvd.ReleaseYear &&
                edition.DiscCount == dvd.DiscCount && Same(edition.Distributor, dvd.Distributor) &&
                Same(edition.Region, dvd.Region) && Same(edition.Languages, dvd.Languages) && Same(edition.Subtitles, dvd.Subtitles);
        var disc = command.Disc!;
        return edition.Kind == MediaKind.Disc && !string.IsNullOrWhiteSpace(disc.CatalogueNumber) &&
            !string.IsNullOrWhiteSpace(disc.Label) && disc.Speed != DiscSpeed.Unknown && disc.Diameter != DiscDiameter.Unknown &&
            disc.Material != DiscMaterial.Unknown && edition.Speed == disc.Speed && edition.Diameter == disc.Diameter &&
            edition.Material == disc.Material && edition.OtherRpm == disc.OtherRpm &&
            edition.OtherDiameterMm == disc.OtherDiameterMm && Same(edition.OtherMaterial, disc.OtherMaterial) &&
            Same(edition.Artist, disc.Artist) && Same(edition.Label, disc.Label) && Same(edition.CatalogueNumber, disc.CatalogueNumber) &&
            edition.ReleaseYear == disc.ReleaseYear && edition.DiscCount == disc.DiscCount && Same(edition.Country, disc.Country) &&
            Same(edition.EditionType, disc.EditionType) && Same(edition.Colour, disc.Colour) && Same(edition.OtherTitle, disc.OtherTitle);
    }

    private async Task<ErrorOr<MediaScanResult>> SortAsync(
        SubmitMediaScanCommand command, AssoEventsId fair, bool standard, CancellationToken cancellationToken,
        MediaPhysicalCondition? condition, MediaCompleteness? completeness)
    {
        if (command.EditionId is not { } editionId || editionId == Guid.Empty || command.Kind is not { } kind ||
            !Enum.IsDefined(kind) || command.TargetFairId is not null || command.SessionId is not { } sessionId || sessionId == Guid.Empty ||
            command.CheckoutPassageId is not null || command.SaleId is not null)
            return MediaWrites.Invalid("Une fiche et une session de tri sont requises.");

        var session = await db.ScanSessions.SingleOrDefaultAsync(s => s.Id == ScanSessionId.Create(sessionId), cancellationToken);
        if (session is null || session.VolunteerId != command.Author || command.OccurredAt < session.StartedAt ||
            session.Status == ScanSessionStatus.Resumed ||
            (session.Status == ScanSessionStatus.Completed && (session.EndedAt is null || command.OccurredAt > session.EndedAt)))
            return Error.Forbidden("Media.Session", "Cette session ne permet pas ce geste.");

        var edition = await db.MediaEditions.AsNoTracking().SingleOrDefaultAsync(e => e.Id == editionId, cancellationToken);
        if (edition is null || edition.Kind != kind) return MediaWrites.Missing();
        if (session.Mode == ScanMode.NextFair && !standard)
            return MediaWrites.Invalid("Mettez cet article de côté pour le prochain tri en « Disponible maintenant ».");
        if (standard && session.Mode == ScanMode.NextFair && session.TargetAssoEventsId is { } target && target != fair)
            return MediaWrites.Invalid("La bourse ne correspond pas à la session de préparation.");
        var kept = command.Action == MediaScanAction.Keep;
        var type = kept ? session.Mode == ScanMode.NextFair ? MediaMovementType.Prepared : MediaMovementType.Entry
            : MediaMovementType.Rejection;
        if (type == MediaMovementType.Entry)
        {
            var stock = await db.MediaStocks.SingleOrDefaultAsync(s => s.EditionId == editionId, cancellationToken);
            if (stock is null) return MediaWrites.Missing();
            try { stock.ApplyDelta(1); } catch (InvalidOperationException) { return MediaWrites.Conflict(); }
        }
        session.RecordDelayedScan(kept, command.OccurredAt, clock.UtcNow);
        var note = standard ? kept ? $"État : {ConditionLabel(condition)} · Complétude : complet" : command.Note : null;
        db.MediaMovements.Add(MediaMovement.Create(command.OperationId, kind, editionId, type, 1, command.Author,
            command.OccurredAt, note, sessionId: session.Id, fairId: fair));
        return new MediaScanResult(editionId);
    }

    private static string ConditionLabel(MediaPhysicalCondition? condition) => condition switch
    {
        MediaPhysicalCondition.Good => "bon",
        MediaPhysicalCondition.Worn => "usé",
        MediaPhysicalCondition.Damaged => "abîmé",
        _ => "inconnu"
    };

    private async Task<ErrorOr<MediaScanResult>> SellAsync(
        SubmitMediaScanCommand command, AssoEventsId fair, CancellationToken cancellationToken)
    {
        if (command.Kind is not { } kind || !Enum.IsDefined(kind) || command.CheckoutPassageId is not { } passage ||
            passage == Guid.Empty || command.SessionId is not null || command.SaleId is not null)
            return MediaWrites.Invalid("Le support et le passage de caisse sont requis.");
        var sell = new RecordMediaSaleCommandHandler(db, clock);
        var result = await sell.Handle(new(command.OperationId, kind, command.EditionId, 1, true, command.Note,
            command.Author, fair, passage, command.OccurredAt), cancellationToken);
        return result.IsError ? result.Errors : new MediaScanResult(command.EditionId, result.Value.Deducted, result.Value.Missing);
    }

    private async Task<ErrorOr<MediaScanResult>> VoidAsync(
        SubmitMediaScanCommand command, AssoEventsId fair, MediaPilotWindow? window, CancellationToken cancellationToken)
    {
        if (command.SaleId is not { } saleId || saleId == Guid.Empty || string.IsNullOrWhiteSpace(command.Note))
            return MediaWrites.Invalid("Une vente et un motif sont requis.");
        var sale = await db.MediaMovements.AsNoTracking().SingleOrDefaultAsync(m => m.Id == saleId, cancellationToken);
        if (sale is null || sale.Type != MediaMovementType.Sale || sale.Author != command.Author || sale.FairId != fair ||
            (window is not null && !window.Includes(sale.OccurredAt)) ||
            command.OccurredAt < sale.OccurredAt || command.OccurredAt > sale.OccurredAt.AddSeconds(30))
            return Error.Forbidden("Media.Sale", "Cette vente ne peut pas être annulée depuis ce poste.");
        var result = await new VoidMediaSaleCommandHandler(db, clock)
            .Handle(new(command.OperationId, saleId, command.Note, command.Author), cancellationToken);
        return result.IsError ? result.Errors : new MediaScanResult(sale.EditionId);
    }

    private static ErrorOr<MediaScanResult> Replay(MediaScanReceipt receipt, string fingerprint) =>
        receipt.Fingerprint == fingerprint
            ? new MediaScanResult(receipt.EditionId, receipt.Deducted, receipt.Missing)
            : MediaWrites.Conflict();
}
