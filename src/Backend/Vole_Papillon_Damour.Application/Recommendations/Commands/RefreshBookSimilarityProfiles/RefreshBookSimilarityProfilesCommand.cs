using MediatR;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RefreshBookSimilarityProfiles;

public sealed record RefreshBookSimilarityProfilesCommand(
    string? Isbn13 = null,
    IReadOnlyCollection<string>? Isbn13s = null)
    : IRequest<RefreshBookSimilarityProfilesResult>;

public sealed record RefreshBookSimilarityProfilesResult(
    int Candidates,
    int Found,
    int NotFound,
    IReadOnlyDictionary<string, string>? Failures = null);
