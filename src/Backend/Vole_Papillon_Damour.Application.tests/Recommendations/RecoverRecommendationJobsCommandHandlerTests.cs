using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Recommendations.Commands.RecoverRecommendationJobs;
using Vole_Papillon_Damour.Application.tests.Books.Commands.ScanBook;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Application.tests.Recommendations;

public sealed class RecoverRecommendationJobsCommandHandlerTests
{
    private const string StuckIsbn = "9782070363735";
    private const string FailedIsbn = "9782742793099";
    private const string ExhaustedIsbn = "9782070408504";
    private const string RecentIsbn = "9782070360024";
    private static readonly DateTime Now = new(2026, 12, 22, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Handle_RequeuesStoppedRunsAndFailedJobsWithAttemptsLeft_AndReportsExhaustedOnes()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        foreach (var isbn in new[] { StuckIsbn, FailedIsbn, ExhaustedIsbn, RecentIsbn })
        {
            await fixture.AddBookAsync(isbn, quantityAvailable: 0);
        }

        // Stopped mid-run: started 3 hours ago, never completed.
        var stuck = BookRecommendationJob.Create(StuckIsbn);
        stuck.Request(Now.AddHours(-3));
        stuck.TryStart(1, Now.AddHours(-3));
        // Failed two hours ago with attempts left.
        var failed = BookRecommendationJob.Create(FailedIsbn);
        failed.Request(Now.AddHours(-4));
        failed.TryStart(1, Now.AddHours(-4));
        failed.Fail(1, BookRecommendationJobStage.Embedding, "Timeout.", Now.AddHours(-2));
        // Failed after using every attempt: reported, not retried.
        var exhausted = BookRecommendationJob.Create(ExhaustedIsbn);
        exhausted.Request(Now.AddHours(-5));
        for (var attempt = 1; attempt <= 5; attempt++)
        {
            exhausted.TryStart(attempt, Now.AddHours(-5));
            exhausted.Fail(attempt, BookRecommendationJobStage.Embedding, "Erreur.", Now.AddHours(-5));
            if (attempt < 5)
            {
                exhausted.Request(Now.AddHours(-5), force: true);
            }
        }
        // Started 10 minutes ago: still running, must not be touched.
        var recent = BookRecommendationJob.Create(RecentIsbn);
        recent.Request(Now.AddMinutes(-10));
        recent.TryStart(1, Now.AddMinutes(-10));

        fixture.Context.BookRecommendationJobs.AddRange(stuck, failed, exhausted, recent);
        await fixture.Context.SaveChangesAsync();

        var queue = Substitute.For<IBookRecommendationWorkQueue>();
        var handler = CreateHandler(fixture.Context, queue, enabled: true, recoveryEnabled: true);

        var result = await handler.Handle(new RecoverRecommendationJobsCommand(), CancellationToken.None);

        result.Should().Be(new RecoverRecommendationJobsResult(
            Released: 1,
            RequeuedFailed: 1,
            RepublishedPending: 0,
            Stuck: 0,
            Exhausted: 1));
        var persisted = await fixture.Context.BookRecommendationJobs.ToDictionaryAsync(job => job.Isbn13);
        persisted[StuckIsbn].Status.Should().Be(BookRecommendationJobStatus.Pending);
        persisted[StuckIsbn].RequestVersion.Should().Be(2);
        persisted[FailedIsbn].Status.Should().Be(BookRecommendationJobStatus.Pending);
        persisted[FailedIsbn].RequestVersion.Should().Be(2);
        persisted[ExhaustedIsbn].Status.Should().Be(BookRecommendationJobStatus.Failed);
        persisted[RecentIsbn].Status.Should().Be(BookRecommendationJobStatus.InProgress);
        await queue.Received(1).EnqueueBooksAsync(
            Arg.Is<IReadOnlyCollection<BookRecommendationQueueItem>>(items =>
                items.Count == 2 &&
                items.Contains(new BookRecommendationQueueItem(StuckIsbn, 2)) &&
                items.Contains(new BookRecommendationQueueItem(FailedIsbn, 2))),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WhenRecommendationsAreDisabled_DoesNothing()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        await fixture.AddBookAsync(StuckIsbn, quantityAvailable: 0);
        var stuck = BookRecommendationJob.Create(StuckIsbn);
        stuck.Request(Now.AddHours(-3));
        stuck.TryStart(1, Now.AddHours(-3));
        fixture.Context.BookRecommendationJobs.Add(stuck);
        await fixture.Context.SaveChangesAsync();

        var queue = Substitute.For<IBookRecommendationWorkQueue>();
        var handler = CreateHandler(fixture.Context, queue, enabled: false, recoveryEnabled: true);

        var result = await handler.Handle(new RecoverRecommendationJobsCommand(), CancellationToken.None);

        result.Should().Be(new RecoverRecommendationJobsResult(0, 0, 0, 0, 0));
        await queue.DidNotReceiveWithAnyArgs().EnqueueBooksAsync(default!, default);
    }

    [Fact]
    public async Task Handle_WhenRecoveryIsOff_ReportsStuckWorkWithoutChangingIt()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        await fixture.AddBookAsync(StuckIsbn, quantityAvailable: 0);
        var stuck = BookRecommendationJob.Create(StuckIsbn);
        stuck.Request(Now.AddHours(-30));
        stuck.TryStart(1, Now.AddHours(-30));
        fixture.Context.BookRecommendationJobs.Add(stuck);
        await fixture.Context.SaveChangesAsync();

        var queue = Substitute.For<IBookRecommendationWorkQueue>();
        var handler = CreateHandler(fixture.Context, queue, enabled: true, recoveryEnabled: false);

        var result = await handler.Handle(new RecoverRecommendationJobsCommand(), CancellationToken.None);

        result.Should().Be(new RecoverRecommendationJobsResult(0, 0, 0, Stuck: 1, Exhausted: 0));
        var persisted = await fixture.Context.BookRecommendationJobs.SingleAsync();
        persisted.Status.Should().Be(BookRecommendationJobStatus.InProgress);
        persisted.RequestVersion.Should().Be(1);
        await queue.DidNotReceiveWithAnyArgs().EnqueueBooksAsync(default!, default);
    }

    private static RecoverRecommendationJobsCommandHandler CreateHandler(
        IProjectDbContext context,
        IBookRecommendationWorkQueue queue,
        bool enabled,
        bool recoveryEnabled)
    {
        var settings = Substitute.For<IRecommendationSettings>();
        settings.Enabled.Returns(enabled);
        settings.RecoveryEnabled.Returns(recoveryEnabled);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(Now);
        return new RecoverRecommendationJobsCommandHandler(context, settings, queue, clock);
    }
}
