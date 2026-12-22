using Vole_Papillon_Damour.Domain.Common;
using Vole_Papillon_Damour.Domain.Common.Models;
using Vole_Papillon_Damour.Domain.RecommendationAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.RecommendationAggregate;

/// <summary>Persistent state and retry checkpoint for one book's recommendation work.</summary>
public sealed class BookRecommendationJob : Entity<string>
{
    public string Isbn13
    {
        get => Id;
        private set => Id = value;
    }

    public BookRecommendationJobStatus Status { get; private set; } = BookRecommendationJobStatus.Pending;
    public BookRecommendationJobStage Stage { get; private set; } = BookRecommendationJobStage.Notice;
    public int AttemptCount { get; private set; }
    public int RequestVersion { get; private set; }
    public int Revision { get; private set; }
    public DateTime RequestedAt { get; private set; }
    public DateTime? StartedAt { get; private set; }
    public DateTime? CompletedAt { get; private set; }
    public string? LastError { get; private set; }

    private BookRecommendationJob(string isbn13) : base(isbn13)
    {
    }

    private BookRecommendationJob()
    {
    }

    public static BookRecommendationJob Create(string isbn13)
    {
        if (!Isbn13Check.IsCanonical(isbn13))
        {
            throw new ArgumentException("A canonical ISBN-13 is required.", nameof(isbn13));
        }

        return new BookRecommendationJob(isbn13);
    }

    /// <summary>Moves an eligible job back to the queue and returns whether it should be published.</summary>
    public bool Request(DateTime requestedAt, bool force = false)
    {
        requestedAt = DomainTime.RequireUtc(requestedAt, nameof(requestedAt));
        if (!force && Status is (BookRecommendationJobStatus.InProgress or
            BookRecommendationJobStatus.Ready or
            BookRecommendationJobStatus.Failed or
            BookRecommendationJobStatus.NoNotice))
        {
            return false;
        }

        RequestVersion = checked(RequestVersion + 1);
        RequestedAt = requestedAt;
        CompletedAt = null;
        LastError = null;
        if (force)
        {
            Stage = BookRecommendationJobStage.Notice;
        }

        if (Status != BookRecommendationJobStatus.InProgress)
        {
            Status = BookRecommendationJobStatus.Pending;
        }

        Touch();
        return true;
    }

    public bool TryStart(int requestVersion, DateTime startedAt)
    {
        startedAt = DomainTime.RequireUtc(startedAt, nameof(startedAt));
        if (requestVersion != RequestVersion ||
            Status is not (BookRecommendationJobStatus.Pending or BookRecommendationJobStatus.InProgress))
        {
            return false;
        }

        Status = BookRecommendationJobStatus.InProgress;
        AttemptCount = checked(AttemptCount + 1);
        StartedAt = startedAt;
        CompletedAt = null;
        LastError = null;
        Touch();
        return true;
    }

    /// <summary>
    /// Handles an in-progress job whose run started before the lease expired (its Worker stopped
    /// mid-run): it goes back to the queue with a new version, so a late completion from the stopped
    /// run is ignored. Once every attempt has stopped this way, the job is failed instead, so a book
    /// that keeps crashing its Worker cannot be retried forever.
    /// </summary>
    public LeaseExpiryOutcome ReleaseExpiredLease(DateTime now, TimeSpan lease, int maxAttempts)
    {
        now = DomainTime.RequireUtc(now, nameof(now));
        if (lease <= TimeSpan.Zero)
        {
            throw new ArgumentOutOfRangeException(nameof(lease), "A lease must be positive.");
        }

        if (maxAttempts < 1)
        {
            throw new ArgumentOutOfRangeException(nameof(maxAttempts));
        }

        if (Status != BookRecommendationJobStatus.InProgress ||
            StartedAt is null ||
            StartedAt.Value > now - lease)
        {
            return LeaseExpiryOutcome.NotExpired;
        }

        if (AttemptCount >= maxAttempts)
        {
            Status = BookRecommendationJobStatus.Failed;
            CompletedAt = now;
            LastError = "Le calcul a été interrompu à chaque tentative et n’a pas été relancé.";
            Touch();
            return LeaseExpiryOutcome.GaveUp;
        }

        LastError = "Le calcul a été interrompu avant la fin et relancé automatiquement.";
        Requeue(now);
        return LeaseExpiryOutcome.Requeued;
    }

    /// <summary>Requeues a failed job that still has attempts left. The caller decides when it is due.</summary>
    public bool RequeueFailed(DateTime now, int maxAttempts)
    {
        now = DomainTime.RequireUtc(now, nameof(now));
        if (maxAttempts < 1)
        {
            throw new ArgumentOutOfRangeException(nameof(maxAttempts));
        }

        if (Status != BookRecommendationJobStatus.Failed || AttemptCount >= maxAttempts)
        {
            return false;
        }

        Requeue(now);
        return true;
    }

    private void Requeue(DateTime now)
    {
        RequestVersion = checked(RequestVersion + 1);
        RequestedAt = now;
        Status = BookRecommendationJobStatus.Pending;
        CompletedAt = null;
        Touch();
    }

    public void AdvanceTo(BookRecommendationJobStage stage)
    {
        if (Status != BookRecommendationJobStatus.InProgress)
        {
            throw new InvalidOperationException("Only an in-progress recommendation job can advance stages.");
        }

        if ((byte)stage < (byte)Stage)
        {
            throw new ArgumentOutOfRangeException(nameof(stage), "Recommendation stages cannot move backwards.");
        }

        if (Stage == stage)
        {
            return;
        }

        Stage = stage;
        Touch();
    }

    public void Complete(
        int requestVersion,
        BookRecommendationJobStatus status,
        DateTime completedAt)
    {
        completedAt = DomainTime.RequireUtc(completedAt, nameof(completedAt));
        if (status is not (BookRecommendationJobStatus.Ready or BookRecommendationJobStatus.NoNotice))
        {
            throw new ArgumentOutOfRangeException(nameof(status), "A recommendation job can complete only as ready or without a notice.");
        }

        if (Status != BookRecommendationJobStatus.InProgress)
        {
            throw new InvalidOperationException("Only an in-progress recommendation job can complete.");
        }

        if (requestVersion < RequestVersion)
        {
            Status = BookRecommendationJobStatus.Pending;
            Stage = BookRecommendationJobStage.Notice;
            LastError = null;
            Touch();
            return;
        }

        Status = status;
        CompletedAt = completedAt;
        LastError = null;
        Touch();
    }

    public void Fail(
        int requestVersion,
        BookRecommendationJobStage stage,
        string error,
        DateTime failedAt)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(error);
        failedAt = DomainTime.RequireUtc(failedAt, nameof(failedAt));
        if (Status != BookRecommendationJobStatus.InProgress)
        {
            throw new InvalidOperationException("Only an in-progress recommendation job can fail.");
        }

        if (requestVersion < RequestVersion)
        {
            Status = BookRecommendationJobStatus.Pending;
            Stage = BookRecommendationJobStage.Notice;
            LastError = null;
            Touch();
            return;
        }

        Stage = stage;
        Status = BookRecommendationJobStatus.Failed;
        CompletedAt = failedAt;
        LastError = error.Length <= 2000 ? error : error[..2000];
        Touch();
    }

    private void Touch() => Revision = checked(Revision + 1);
}
