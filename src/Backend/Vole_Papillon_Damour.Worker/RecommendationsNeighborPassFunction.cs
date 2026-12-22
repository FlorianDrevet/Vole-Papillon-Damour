using MediatR;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;

namespace Vole_Papillon_Damour.Worker;

/// <summary>
/// Computes the neighbour lists of the books embedded since the last pass. Runs at minutes 15 and 45, between the
/// hourly Sweep and the recovery, and does nothing when no book is pending.
/// </summary>
public sealed class RecommendationsNeighborPassFunction(
    IServiceScopeFactory scopeFactory,
    ILogger<RecommendationsNeighborPassFunction> logger)
{
    [Function("RecommendationsNeighborPass")]
    public async Task Run(
        [TimerTrigger("0 15,45 * * * *")] TimerInfo timer,
        CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var sender = scope.ServiceProvider.GetRequiredService<ISender>();
        var result = await sender.Send(new RecomputeBookNeighborPassCommand(), cancellationToken);

        logger.LogInformation(
            "Recommendation neighbour pass completed. Targets: {Targets}, Neighbours: {Neighbors}, Generation: {GenerationId}",
            result.Targets,
            result.Neighbors,
            result.GenerationId);
    }
}
