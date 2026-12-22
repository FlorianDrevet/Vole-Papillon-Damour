using FluentAssertions;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Domain.tests.RecommendationAggregateTests;

public sealed class BookRecommendationJobRecoveryTests
{
    private const string Isbn13 = "9782742793099";
    private const int MaxAttempts = 5;
    private static readonly DateTime Requested = new(2026, 12, 20, 10, 0, 0, DateTimeKind.Utc);
    private static readonly TimeSpan Lease = TimeSpan.FromMinutes(60);

    [Fact]
    public void ReleaseExpiredLease_WhenRunOutlivedItsLease_RequeuesWithNewVersion()
    {
        var job = StartedJob(startedAt: Requested);
        var now = Requested.AddMinutes(61);

        var outcome = job.ReleaseExpiredLease(now, Lease, MaxAttempts);

        outcome.Should().Be(LeaseExpiryOutcome.Requeued);
        job.Status.Should().Be(BookRecommendationJobStatus.Pending);
        job.RequestVersion.Should().Be(2);
        job.RequestedAt.Should().Be(now);
        job.LastError.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public void ReleaseExpiredLease_WhenRunIsStillWithinItsLease_LeavesJobInProgress()
    {
        var job = StartedJob(startedAt: Requested);

        var outcome = job.ReleaseExpiredLease(Requested.AddMinutes(30), Lease, MaxAttempts);

        outcome.Should().Be(LeaseExpiryOutcome.NotExpired);
        job.Status.Should().Be(BookRecommendationJobStatus.InProgress);
        job.RequestVersion.Should().Be(1);
    }

    [Fact]
    public void ReleaseExpiredLease_AfterEveryAttemptStopped_FailsInsteadOfRequeueing()
    {
        var job = StartedJob(startedAt: Requested);

        var outcome = job.ReleaseExpiredLease(Requested.AddMinutes(61), Lease, maxAttempts: 1);

        outcome.Should().Be(LeaseExpiryOutcome.GaveUp);
        job.Status.Should().Be(BookRecommendationJobStatus.Failed);
        job.CompletedAt.Should().Be(Requested.AddMinutes(61));
        job.RequestVersion.Should().Be(1);
    }

    [Fact]
    public void ReleaseExpiredLease_ThenRecoveredRun_StartsWithTheNewVersion()
    {
        var job = StartedJob(startedAt: Requested);
        job.ReleaseExpiredLease(Requested.AddMinutes(61), Lease, MaxAttempts);

        job.TryStart(requestVersion: 1, startedAt: Requested.AddMinutes(62)).Should().BeFalse();
        job.TryStart(requestVersion: 2, startedAt: Requested.AddMinutes(62)).Should().BeTrue();
        job.Status.Should().Be(BookRecommendationJobStatus.InProgress);
        job.AttemptCount.Should().Be(2);
    }

    [Fact]
    public void RequeueFailed_WithAttemptsLeft_RequeuesAndKeepsLastError()
    {
        var job = StartedJob(startedAt: Requested);
        job.Fail(1, BookRecommendationJobStage.Embedding, "Timeout du fournisseur.", Requested.AddMinutes(5));
        var now = Requested.AddHours(2);

        var requeued = job.RequeueFailed(now, MaxAttempts);

        requeued.Should().BeTrue();
        job.Status.Should().Be(BookRecommendationJobStatus.Pending);
        job.RequestVersion.Should().Be(2);
        job.RequestedAt.Should().Be(now);
        job.LastError.Should().Be("Timeout du fournisseur.");
    }

    [Fact]
    public void RequeueFailed_AfterAllAttempts_DoesNothing()
    {
        var job = StartedJob(startedAt: Requested);
        job.Fail(1, BookRecommendationJobStage.Embedding, "Erreur.", Requested.AddMinutes(5));

        var requeued = job.RequeueFailed(Requested.AddHours(2), maxAttempts: 1);

        requeued.Should().BeFalse();
        job.Status.Should().Be(BookRecommendationJobStatus.Failed);
        job.RequestVersion.Should().Be(1);
    }

    [Fact]
    public void RequeueFailed_OnPendingJob_DoesNothing()
    {
        var job = BookRecommendationJob.Create(Isbn13);
        job.Request(Requested);

        job.RequeueFailed(Requested.AddHours(2), MaxAttempts).Should().BeFalse();
        job.Status.Should().Be(BookRecommendationJobStatus.Pending);
    }

    private static BookRecommendationJob StartedJob(DateTime startedAt)
    {
        var job = BookRecommendationJob.Create(Isbn13);
        job.Request(Requested);
        job.TryStart(1, startedAt);
        return job;
    }
}
