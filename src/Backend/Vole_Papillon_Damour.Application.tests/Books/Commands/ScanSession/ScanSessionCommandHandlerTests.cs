using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using Vole_Papillon_Damour.Application.Books.Commands.ScanSession;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Domain.Common.Errors;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.BookMovementAggregate;
using Vole_Papillon_Damour.Domain.BookMovementAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;
using Vole_Papillon_Damour.Domain.ScanSessionAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.UserAggregate.ValueObjects;
using Vole_Papillon_Damour.Application.tests.Books.Commands.ScanBook;

namespace Vole_Papillon_Damour.Application.tests.Books.Commands.ScanSession;

public sealed class ScanSessionCommandHandlerTests
{
    [Fact]
    public async Task Open_WhenVolunteerHasNoActiveSession_CreatesAnInProgressSession()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);
        var volunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002"));

        var result = await handler.Handle(
            new OpenScanSessionCommand(volunteerId, ScanMode.AvailableNow, null),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Mode.Should().Be(ScanMode.AvailableNow);
        result.Value.Status.Should().Be(ScanSessionStatus.InProgress);
        result.Value.ReusedExistingSession.Should().BeFalse();
        result.Value.StartedAt.Should().Be(ScanBookCommandHandlerTests.ReceivedAt);
        var session = await fixture.Context.ScanSessions.SingleAsync();
        session.VolunteerId.Should().Be(volunteerId);
    }

    [Fact]
    public async Task Open_WhenClientProvidesOfflineStart_PreservesTheBoundedClientTimestamp()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);
        var volunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002"));
        var clientStartedAt = ScanBookCommandHandlerTests.ReceivedAt.AddHours(-1);

        var result = await handler.Handle(
            new OpenScanSessionCommand(
                volunteerId,
                ScanMode.AvailableNow,
                null,
                Guid.Parse("00000000-0000-0000-0000-000000000098"),
                clientStartedAt),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.StartedAt.Should().Be(clientStartedAt);
    }

    [Fact]
    public async Task Open_WhenClientSessionIdIsReplayed_ReturnsTheSameSession()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);
        var clientSessionId = Guid.Parse("00000000-0000-0000-0000-000000000099");
        var command = new OpenScanSessionCommand(
            UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002")),
            ScanMode.AvailableNow,
            null,
            clientSessionId);

        var firstResult = await handler.Handle(command, CancellationToken.None);
        var replayResult = await handler.Handle(command, CancellationToken.None);

        firstResult.IsError.Should().BeFalse();
        replayResult.IsError.Should().BeFalse();
        firstResult.Value.ReusedExistingSession.Should().BeFalse();
        replayResult.Value.ReusedExistingSession.Should().BeTrue();
        firstResult.Value.ScanSessionId.Value.Should().Be(clientSessionId);
        replayResult.Value.Should().BeEquivalentTo(
            firstResult.Value,
            options => options.Excluding(result => result.ReusedExistingSession));
        (await fixture.Context.ScanSessions.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Open_WhenVolunteerAlreadyHasAnActiveSession_ReturnsConflict()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var volunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002"));
        await fixture.AddSessionAsync(ScanMode.AvailableNow, volunteerId: volunteerId);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);

        var result = await handler.Handle(
            new OpenScanSessionCommand(volunteerId, ScanMode.NextFair, null),
            CancellationToken.None);

        result.IsError.Should().BeTrue();
        result.FirstError.Code.Should().Be(Errors.Book.ActiveScanSessionExists(volunteerId).Code);
        (await fixture.Context.ScanSessions.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Open_WhenVolunteerResumesMatchingActiveSession_ReturnsTheExistingSession()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var volunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002"));
        var existingSession = await fixture.AddSessionAsync(
            ScanMode.AvailableNow,
            volunteerId: volunteerId);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);

        var result = await handler.Handle(
            new OpenScanSessionCommand(
                volunteerId,
                ScanMode.AvailableNow,
                null,
                Guid.Parse("00000000-0000-0000-0000-000000000099")),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.ScanSessionId.Should().Be(existingSession.Id);
        result.Value.ReusedExistingSession.Should().BeTrue();
        (await fixture.Context.ScanSessions.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Open_WhenAvailableModeTargetsAFair_ReturnsValidationError()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);

        var result = await handler.Handle(
            new OpenScanSessionCommand(
                UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002")),
                ScanMode.AvailableNow,
                AssoEventsId.CreateUnique()),
            CancellationToken.None);

        result.IsError.Should().BeTrue();
        result.FirstError.Code.Should().Be(Errors.Book.TargetFairOnlyForNextFair().Code);
        (await fixture.Context.ScanSessions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Open_WhenNextFairTargetsACancelledFair_RefusesTheTarget()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var cancelledFair = await fixture.AddFairAsync(
            DateTimeOffset.Parse("2026-09-20T00:00:00+02:00"),
            DateTimeOffset.Parse("2026-09-21T00:00:00+02:00"),
            null,
            null);
        cancelledFair.Cancel().Should().BeTrue();
        await fixture.Context.SaveChangesAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var handler = new OpenScanSessionCommandHandler(fixture.Context, clock);

        var result = await handler.Handle(
            new OpenScanSessionCommand(
                UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002")),
                ScanMode.NextFair,
                cancelledFair.Id),
            CancellationToken.None);

        result.IsError.Should().BeTrue();
        result.FirstError.Code.Should().Be("Book.FairCancelled");
        (await fixture.Context.ScanSessions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Close_WhenSessionIsInProgress_StoresTheReasonAndEndTime()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var session = await fixture.AddSessionAsync(ScanMode.AvailableNow);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        var handler = new CloseScanSessionCommandHandler(fixture.Context, clock, alertOutbox);

        var result = await handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.Disconnect, session.VolunteerId),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Status.Should().Be(ScanSessionStatus.Completed);
        result.Value.CloseReason.Should().Be(ScanCloseReason.Disconnect);
        result.Value.EndedAt.Should().Be(ScanBookCommandHandlerTests.ReceivedAt);
        var persisted = await fixture.Context.ScanSessions.SingleAsync();
        persisted.Status.Should().Be(ScanSessionStatus.Completed);
        persisted.EndedAt.Should().Be(ScanBookCommandHandlerTests.ReceivedAt);
        await alertOutbox.Received(1).QueueForSessionAsync(
            session.Id,
            ScanBookCommandHandlerTests.ReceivedAt,
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Close_WhenCompletedSessionContainsAnInternalBookCode_SkipsRecommendationWork()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var session = await fixture.AddSessionAsync(ScanMode.AvailableNow);
        fixture.Context.BookMovements.Add(BookMovement.Create(
            BookMovementId.CreateUnique(),
            BookCode.CreateInternal("2000000000015"),
            BookMovementType.DirectEntry,
            1,
            ScanBookCommandHandlerTests.ReceivedAt,
            ScanBookCommandHandlerTests.ReceivedAt,
            clockSuspect: false,
            scanSessionId: session.Id,
            volunteerId: session.VolunteerId,
            assoEventsId: null,
            note: null,
            clientGestureId: null));
        await fixture.Context.SaveChangesAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        var recommendationQueue = Substitute.For<IBookRecommendationWorkQueue>();
        var handler = new CloseScanSessionCommandHandler(
            fixture.Context,
            clock,
            alertOutbox,
            recommendationQueue);

        var result = await handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.Manual, session.VolunteerId),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.Status.Should().Be(ScanSessionStatus.Completed);
        (await fixture.Context.BookRecommendationJobs.CountAsync()).Should().Be(0);
        await recommendationQueue.DidNotReceive().EnqueueBooksAsync(
            Arg.Any<IReadOnlyCollection<BookRecommendationQueueItem>>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Close_WhenCompletedSessionContainsAnIsbn_QueuesRecommendationWork()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var session = await fixture.AddSessionAsync(ScanMode.AvailableNow);
        BookCode.TryCreate("9782070363735", out var isbnCode).Should().BeTrue();
        fixture.Context.BookMovements.Add(BookMovement.Create(
            BookMovementId.CreateUnique(),
            isbnCode,
            BookMovementType.DirectEntry,
            1,
            ScanBookCommandHandlerTests.ReceivedAt,
            ScanBookCommandHandlerTests.ReceivedAt,
            clockSuspect: false,
            scanSessionId: session.Id,
            volunteerId: session.VolunteerId,
            assoEventsId: null,
            note: null,
            clientGestureId: null));
        await fixture.Context.SaveChangesAsync();
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        var recommendationQueue = Substitute.For<IBookRecommendationWorkQueue>();
        var handler = new CloseScanSessionCommandHandler(
            fixture.Context,
            clock,
            alertOutbox,
            recommendationQueue);

        var result = await handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.Manual, session.VolunteerId),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        var job = await fixture.Context.BookRecommendationJobs.SingleAsync();
        job.Isbn13.Should().Be("9782070363735");
        await recommendationQueue.Received(1).EnqueueBooksAsync(
            Arg.Is<IReadOnlyCollection<BookRecommendationQueueItem>>(items =>
                items.Count == 1 && items.Single().Isbn13 == "9782070363735"),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Close_WhenForcedByAnAdministrator_StoresTheDedicatedReasonAndQueuesAlerts()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var session = await fixture.AddSessionAsync(ScanMode.AvailableNow);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        var handler = new CloseScanSessionCommandHandler(fixture.Context, clock, alertOutbox);

        var result = await handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.AdminForced, session.VolunteerId),
            CancellationToken.None);

        result.IsError.Should().BeFalse();
        result.Value.CloseReason.Should().Be(ScanCloseReason.AdminForced);
        result.Value.Status.Should().Be(ScanSessionStatus.Completed);
        await alertOutbox.Received(1).QueueForSessionAsync(
            session.Id,
            ScanBookCommandHandlerTests.ReceivedAt,
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Close_WhenAnotherVolunteerUsesTheSession_ReturnsNotFoundWithoutClosing()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var ownerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000001"));
        var otherVolunteerId = UserId.Create(Guid.Parse("00000000-0000-0000-0000-000000000002"));
        var session = await fixture.AddSessionAsync(
            ScanMode.AvailableNow,
            volunteerId: ownerId);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        var handler = new CloseScanSessionCommandHandler(fixture.Context, clock, alertOutbox);

        var result = await handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.Manual, otherVolunteerId),
            CancellationToken.None);

        result.IsError.Should().BeTrue();
        result.FirstError.Code.Should().Be(Errors.Book.ScanSessionNotFound(session.Id.Value).Code);
        (await fixture.Context.ScanSessions.SingleAsync()).Status.Should().Be(ScanSessionStatus.InProgress);
        await alertOutbox.DidNotReceive().QueueForSessionAsync(
            Arg.Any<ScanSessionId>(),
            Arg.Any<DateTime>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Close_WhenSessionWasAlreadyClosed_IsIdempotent()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var session = await fixture.AddSessionAsync(ScanMode.AvailableNow);
        var firstClock = Substitute.For<IDateTimeProvider>();
        firstClock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        var handler = new CloseScanSessionCommandHandler(fixture.Context, firstClock, alertOutbox);

        var firstResult = await handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.Manual, session.VolunteerId),
            CancellationToken.None);

        var secondClock = Substitute.For<IDateTimeProvider>();
        secondClock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt.AddMinutes(10));
        var retryHandler = new CloseScanSessionCommandHandler(fixture.Context, secondClock, alertOutbox);
        var retryResult = await retryHandler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.TokenExpired, session.VolunteerId),
            CancellationToken.None);

        firstResult.IsError.Should().BeFalse();
        retryResult.IsError.Should().BeFalse();
        retryResult.Value.EndedAt.Should().Be(ScanBookCommandHandlerTests.ReceivedAt);
        retryResult.Value.CloseReason.Should().Be(ScanCloseReason.Manual);
        (await fixture.Context.ScanSessions.CountAsync()).Should().Be(1);
        await alertOutbox.Received(1).QueueForSessionAsync(
            session.Id,
            ScanBookCommandHandlerTests.ReceivedAt,
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Close_WhenAlertQueueFails_RollsBackTheSessionClose()
    {
        await using var fixture = await ScanBookFixture.CreateAsync();
        var session = await fixture.AddSessionAsync(ScanMode.AvailableNow);
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(ScanBookCommandHandlerTests.ReceivedAt);
        var alertOutbox = Substitute.For<IBookAlertOutbox>();
        alertOutbox.QueueForSessionAsync(
                Arg.Any<ScanSessionId>(),
                Arg.Any<DateTime>(),
                Arg.Any<CancellationToken>())
            .Returns(Task.FromException(
                new InvalidOperationException("alert queue unavailable")));
        var handler = new CloseScanSessionCommandHandler(fixture.Context, clock, alertOutbox);

        var action = () => handler.Handle(
            new CloseScanSessionCommand(session.Id, ScanCloseReason.Manual, session.VolunteerId),
            CancellationToken.None);

        await action.Should().ThrowAsync<InvalidOperationException>();
        var persisted = await fixture.Context.ScanSessions
            .AsNoTracking()
            .SingleAsync();
        persisted.Status.Should().Be(ScanSessionStatus.InProgress);
        persisted.EndedAt.Should().BeNull();
    }
}
