using FluentAssertions;
using NSubstitute;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Events.Commands.Events.AddBingoWin;
using Vole_Papillon_Damour.Application.Events.Commands.Events.AddWinPartie;
using Vole_Papillon_Damour.Application.Events.Commands.Events.SetLivePause;
using Vole_Papillon_Damour.Application.Events.Commands.Numeros.AddNumeroToEvent;
using Vole_Papillon_Damour.Application.Events.Commands.RemoveLastNumero;
using Vole_Papillon_Damour.Application.tests.Common;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate.Entities;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.Common.Errors;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Application.tests.Events.Commands;

/// <summary>The pause is shared by every device following the live tableau.</summary>
public class LiveTableauPauseTests
{
    [Fact]
    public async Task SetLivePause_WhenEventDoesNotExist_ReturnsNotFoundAndDoesNotPersist()
    {
        var repository = Substitute.For<IEventRepository>();
        var eventId = AssoEventsId.CreateUnique();
        repository.GetByIdAsync(eventId).Returns(Task.FromResult<AssoEvents?>(null));

        var result = await new SetLivePauseCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new SetLivePauseCommand(eventId, true), CancellationToken.None);

        result.FirstError.Code.Should().Be(Errors.AssoEvent.AssoEventNotFound(eventId).Code);
        await repository.DidNotReceive().UpdateAsync(Arg.Any<AssoEvents>());
    }

    [Fact]
    public async Task SetLivePause_WhenTheValueIsUnchanged_ReturnsTheCurrentStateWithoutWriting()
    {
        var (repository, assoEvent) = CreateRepository(LiveTableauTestData.CreatePartie(0));

        var result = await new SetLivePauseCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new SetLivePauseCommand(assoEvent.Id, false), CancellationToken.None);

        result.Value.LivePaused.Should().BeFalse();
        result.Value.LiveRevision.Should().Be(0);
        await repository.DidNotReceive().UpdateAsync(Arg.Any<AssoEvents>());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task SetLivePause_WhenTheValueChanges_PersistsOneRevision(bool isPaused)
    {
        var (repository, assoEvent) = CreateRepository(LiveTableauTestData.CreatePartie(0));
        assoEvent.SetLivePaused(!isPaused);

        var result = await new SetLivePauseCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new SetLivePauseCommand(assoEvent.Id, isPaused), CancellationToken.None);

        result.Value.LivePaused.Should().Be(isPaused);
        result.Value.LiveRevision.Should().Be(1);
        await repository.Received(1).UpdateAsync(assoEvent);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AddWinPartie_OnTheLastLine_PausesOnlyAPauseAfterPartie(bool pauseAfter)
    {
        var partie = LiveTableauTestData.CreatePartie(0, pauseAfter: pauseAfter);
        partie.AddLiveNumero(42);
        var (repository, assoEvent) = CreateRepository(partie, LiveTableauTestData.CreatePartie(1));

        var result = await new AddWinPartieCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new AddWinPartieCommand(assoEvent.Id), CancellationToken.None);

        result.Value.LivePaused.Should().Be(pauseAfter);
        result.Value.LiveRevision.Should().Be(1);
    }

    [Fact]
    public async Task AddWinPartie_BeforeTheLastLine_DoesNotPause()
    {
        var partie = LiveTableauTestData.CreatePartie(0, lineCount: 2, pauseAfter: true);
        partie.AddLiveNumero(42);
        var (repository, assoEvent) = CreateRepository(partie);

        var result = await new AddWinPartieCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new AddWinPartieCommand(assoEvent.Id), CancellationToken.None);

        result.Value.LivePaused.Should().BeFalse();
    }

    [Fact]
    public async Task AddNumero_WhenAccepted_EndsThePauseInOneRevision()
    {
        var (repository, assoEvent) = CreateRepository(LiveTableauTestData.CreatePartie(0));
        assoEvent.SetLivePaused(true);

        var result = await new AddNumeroToEventCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new AddNumeroToEventCommand(assoEvent.Id, 42), CancellationToken.None);

        result.Value.LivePaused.Should().BeFalse();
        result.Value.LiveRevision.Should().Be(1);
    }

    [Fact]
    public async Task AddNumero_WhenRejected_KeepsThePause()
    {
        var partie = LiveTableauTestData.CreatePartie(0);
        partie.AddLiveNumero(42);
        var (repository, assoEvent) = CreateRepository(partie);
        assoEvent.SetLivePaused(true);

        await new AddNumeroToEventCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new AddNumeroToEventCommand(assoEvent.Id, 42), CancellationToken.None);

        assoEvent.LivePaused.Should().BeTrue();
    }

    [Fact]
    public async Task RemoveLastNumeroAndBingoWin_KeepThePause()
    {
        var partie = LiveTableauTestData.CreatePartie(0);
        partie.AddLiveNumero(42);
        var (repository, assoEvent) = CreateRepository(partie);
        assoEvent.SetLivePaused(true);

        await new RemoveLastNumeroCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new RemoveLastNumeroCommand(assoEvent.Id), CancellationToken.None);
        var result = await new AddBingoWinCommandHandler(repository, TestMapperFactory.Create())
            .Handle(new AddBingoWinCommand(assoEvent.Id, true), CancellationToken.None);

        result.Value.LivePaused.Should().BeTrue();
    }

    private static (IEventRepository Repository, AssoEvents AssoEvent) CreateRepository(params Partie[] parties)
    {
        var assoEvent = LiveTableauTestData.CreateEvent(parties);
        var repository = Substitute.For<IEventRepository>();
        repository.GetByIdAsync(assoEvent.Id).Returns(Task.FromResult<AssoEvents?>(assoEvent));
        repository.UpdateAsync(Arg.Any<AssoEvents>()).Returns(callInfo => Task.FromResult(callInfo.Arg<AssoEvents>()));
        return (repository, assoEvent);
    }
}
