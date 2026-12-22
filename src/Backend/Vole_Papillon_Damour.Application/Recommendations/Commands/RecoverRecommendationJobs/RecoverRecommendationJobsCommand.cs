using MediatR;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecoverRecommendationJobs;

/// <summary>Hourly sweep that requeues recommendation work lost to a stopped Worker or a dropped message.</summary>
public sealed record RecoverRecommendationJobsCommand : IRequest<RecoverRecommendationJobsResult>;

/// <param name="Released">In-progress jobs whose lease expired and that were requeued.</param>
/// <param name="RequeuedFailed">Failed jobs with attempts left that were requeued.</param>
/// <param name="RepublishedPending">Pending jobs queued long ago that were published again.</param>
/// <param name="Stuck">Pending or in-progress jobs requested more than 24 hours ago.</param>
/// <param name="Exhausted">Failed jobs that used every attempt and need a person.</param>
public sealed record RecoverRecommendationJobsResult(
    int Released,
    int RequeuedFailed,
    int RepublishedPending,
    int Stuck,
    int Exhausted);
