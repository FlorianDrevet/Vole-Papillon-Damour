using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecoverRecommendationJobs;

/// <summary>
/// Finds recommendation jobs that stopped moving and puts them back in the queue. Every rule here is
/// bounded: a run touches at most <see cref="MaxJobsPerRun"/> jobs and a failed job is tried at most
/// <see cref="MaxAttempts"/> times, so the sweep never turns into a hidden load on the Worker.
/// </summary>
public sealed class RecoverRecommendationJobsCommandHandler(
    IProjectDbContext dbContext,
    IRecommendationSettings settings,
    IBookRecommendationWorkQueue workQueue,
    IDateTimeProvider dateTimeProvider)
    : IRequestHandler<RecoverRecommendationJobsCommand, RecoverRecommendationJobsResult>
{
    /// <summary>Longer than the slowest observed run (about 10 minutes), so a live run is never taken over.</summary>
    public static readonly TimeSpan InProgressLease = TimeSpan.FromMinutes(60);

    /// <summary>A pending job this old was most likely lost in the queue (or waits for metadata).</summary>
    public static readonly TimeSpan PendingGrace = TimeSpan.FromHours(2);

    /// <summary>Time a failed job waits before it is tried again.</summary>
    public static readonly TimeSpan FailedBackoff = TimeSpan.FromHours(1);

    /// <summary>Age after which a job that has not finished is reported as stuck.</summary>
    public static readonly TimeSpan StuckAfter = TimeSpan.FromHours(24);

    public const int MaxAttempts = 5;
    public const int MaxJobsPerRun = 2000;

    public async Task<RecoverRecommendationJobsResult> Handle(
        RecoverRecommendationJobsCommand request,
        CancellationToken cancellationToken)
    {
        if (!settings.Enabled)
        {
            return new RecoverRecommendationJobsResult(0, 0, 0, 0, 0);
        }

        var now = dateTimeProvider.UtcNow;
        var leaseExpiredBefore = now - InProgressLease;
        var pendingBefore = now - PendingGrace;
        var failedBefore = now - FailedBackoff;

        // With recovery off, the sweep only reports: it never publishes work or changes a job.
        var candidates = new List<BookRecommendationJob>();
        if (settings.RecoveryEnabled)
        {
            candidates = await dbContext.BookRecommendationJobs
                .Where(job =>
                    (job.Status == BookRecommendationJobStatus.InProgress &&
                     job.StartedAt != null && job.StartedAt < leaseExpiredBefore) ||
                    (job.Status == BookRecommendationJobStatus.Pending && job.RequestedAt < pendingBefore) ||
                    (job.Status == BookRecommendationJobStatus.Failed &&
                     job.AttemptCount < MaxAttempts && job.CompletedAt != null && job.CompletedAt < failedBefore))
                .OrderBy(job => job.RequestedAt)
                .Take(MaxJobsPerRun)
                .ToListAsync(cancellationToken);
        }

        var released = 0;
        var givenUp = 0;
        var requeuedFailed = 0;
        var republishedPending = 0;
        var queueItems = new List<BookRecommendationQueueItem>();
        foreach (var job in candidates)
        {
            if (job.Status == BookRecommendationJobStatus.InProgress)
            {
                var outcome = job.ReleaseExpiredLease(now, InProgressLease, MaxAttempts);
                if (outcome == LeaseExpiryOutcome.GaveUp)
                {
                    givenUp++;
                    continue;
                }

                if (outcome == LeaseExpiryOutcome.NotExpired)
                {
                    continue;
                }

                released++;
            }
            else if (job.Status == BookRecommendationJobStatus.Failed)
            {
                if (!job.RequeueFailed(now, MaxAttempts))
                {
                    continue;
                }

                requeuedFailed++;
            }
            else if (job.Status == BookRecommendationJobStatus.Pending)
            {
                // Pending keeps its original RequestedAt so that the stuck count below stays honest.
                republishedPending++;
            }
            else
            {
                continue;
            }

            queueItems.Add(new BookRecommendationQueueItem(job.Isbn13, job.RequestVersion));
        }

        if (released + requeuedFailed + givenUp > 0)
        {
            // Save before publishing: if publishing fails, the requeued jobs are already Pending with a
            // fresh RequestedAt and are picked up again after the grace period.
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        if (queueItems.Count > 0)
        {
            await workQueue.EnqueueBooksAsync(queueItems, cancellationToken);
        }

        var stuckBefore = now - StuckAfter;
        var stuck = await dbContext.BookRecommendationJobs.CountAsync(
            job => (job.Status == BookRecommendationJobStatus.Pending ||
                    job.Status == BookRecommendationJobStatus.InProgress) &&
                   job.RequestedAt < stuckBefore,
            cancellationToken);
        var exhausted = await dbContext.BookRecommendationJobs.CountAsync(
            job => job.Status == BookRecommendationJobStatus.Failed && job.AttemptCount >= MaxAttempts,
            cancellationToken);

        return new RecoverRecommendationJobsResult(released, requeuedFailed, republishedPending, stuck, exhausted);
    }
}
