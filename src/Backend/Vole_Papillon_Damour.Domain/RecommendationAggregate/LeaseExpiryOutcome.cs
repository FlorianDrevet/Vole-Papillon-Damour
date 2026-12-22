namespace Vole_Papillon_Damour.Domain.RecommendationAggregate;

public enum LeaseExpiryOutcome
{
    /// <summary>The run is still within its lease, or the job is not in progress.</summary>
    NotExpired,

    /// <summary>The stopped run was released to the queue for another attempt.</summary>
    Requeued,

    /// <summary>Every attempt stopped before finishing, so the job is marked failed and not retried.</summary>
    GaveUp,
}
