using Vole_Papillon_Damour.Domain.Common;
using Vole_Papillon_Damour.Domain.Common.Models;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public sealed class MediaMovement : Entity<Guid>
{
    public MediaKind Kind { get; private set; }
    public Guid? EditionId { get; private set; }
    public MediaMovementType Type { get; private set; }
    public int Quantity { get; private set; }
    public int? RequestedQuantity { get; private set; }
    public UserId Author { get; private set; } = null!;
    public DateTime OccurredAt { get; private set; }
    public string? Note { get; private set; }
    public ScanSessionId? ScanSessionId { get; private set; }
    public AssoEventsId? FairId { get; private set; }
    public Guid? CheckoutPassageId { get; private set; }
    public Guid? RelatedMovementId { get; private set; }

    private MediaMovement() { }

    public static MediaMovement Create(
        Guid id, MediaKind kind, Guid? editionId, MediaMovementType type, int quantity,
        UserId author, DateTime at, string? note = null, int? requestedQuantity = null,
        ScanSessionId? sessionId = null, AssoEventsId? fairId = null, Guid? checkoutPassageId = null,
        Guid? relatedMovementId = null)
    {
        ArgumentNullException.ThrowIfNull(author);
        var normalizedNote = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (id == Guid.Empty || author.Value == Guid.Empty || editionId == Guid.Empty ||
            checkoutPassageId == Guid.Empty || relatedMovementId == Guid.Empty ||
            !Enum.IsDefined(kind) || !Enum.IsDefined(type) || normalizedNote?.Length > 500)
            throw new ArgumentException("Invalid media movement.");

        var valid = type switch
        {
            MediaMovementType.Entry => editionId.HasValue && quantity > 0 && requestedQuantity is null && relatedMovementId is null,
            MediaMovementType.Withdrawal => editionId.HasValue && quantity < 0 && normalizedNote is not null &&
                requestedQuantity is null && relatedMovementId is null,
            MediaMovementType.Correction => editionId.HasValue && normalizedNote is not null &&
                requestedQuantity is >= 0 && relatedMovementId is null,
            MediaMovementType.Sale => fairId is not null && checkoutPassageId.HasValue &&
                requestedQuantity is > 0 && quantity <= 0 && (long)quantity >= -requestedQuantity.Value &&
                (editionId.HasValue || (quantity == 0 && normalizedNote is not null)) && relatedMovementId is null,
            MediaMovementType.Reconciliation => editionId.HasValue && quantity < 0 && relatedMovementId.HasValue &&
                requestedQuantity is null,
            MediaMovementType.Rejection => editionId.HasValue && quantity > 0 && sessionId is not null &&
                requestedQuantity is null && relatedMovementId is null,
            MediaMovementType.Prepared => editionId.HasValue && quantity > 0 && sessionId is not null &&
                fairId is not null && requestedQuantity is null,
            MediaMovementType.Released => editionId.HasValue && quantity > 0 && fairId is not null &&
                requestedQuantity is null && relatedMovementId is not null,
            MediaMovementType.PreparationCancelled => editionId.HasValue && quantity > 0 && fairId is not null &&
                requestedQuantity is null && relatedMovementId is not null && normalizedNote is not null,
            MediaMovementType.Reversal => quantity >= 0 && (editionId.HasValue || quantity == 0) &&
                relatedMovementId.HasValue && normalizedNote is not null && requestedQuantity is null,
            _ => false
        };
        if (!valid) throw new ArgumentException("The movement does not match its type.");

        return new MediaMovement
        {
            Id = id, Kind = kind, EditionId = editionId, Type = type, Quantity = quantity,
            RequestedQuantity = requestedQuantity, Author = author, OccurredAt = DomainTime.RequireUtc(at, nameof(at)),
            Note = normalizedNote, ScanSessionId = sessionId, FairId = fairId,
            CheckoutPassageId = checkoutPassageId, RelatedMovementId = relatedMovementId
        };
    }
}
