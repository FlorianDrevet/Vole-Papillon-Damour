using MediatR;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Vole_Papillon_Damour.Application.Recommendations.Commands.RecoverRecommendationJobs;

namespace Vole_Papillon_Damour.Worker;

public sealed class RecommendationsRecoveryFunction(
    IServiceScopeFactory scopeFactory,
    ILogger<RecommendationsRecoveryFunction> logger)
{
    /// <summary>Runs at minute 30 so it does not overlap with the hourly Sweep at minute 0.</summary>
    [Function("RecommendationsRecovery")]
    public async Task Run(
        [TimerTrigger("0 30 * * * *")] TimerInfo timer,
        CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var sender = scope.ServiceProvider.GetRequiredService<ISender>();
        var result = await sender.Send(new RecoverRecommendationJobsCommand(), cancellationToken);

        logger.LogInformation(
            "Recommendation recovery completed. Released: {Released}, RequeuedFailed: {RequeuedFailed}, " +
            "RepublishedPending: {RepublishedPending}, Stuck: {Stuck}, Exhausted: {Exhausted}",
            result.Released,
            result.RequeuedFailed,
            result.RepublishedPending,
            result.Stuck,
            result.Exhausted);

        if (result.Stuck > 0 || result.Exhausted > 0)
        {
            logger.LogWarning(
                "Book recommendations need attention. Stuck for more than 24 hours: {Stuck}, failed after all attempts: {Exhausted}",
                result.Stuck,
                result.Exhausted);
        }
    }
}
