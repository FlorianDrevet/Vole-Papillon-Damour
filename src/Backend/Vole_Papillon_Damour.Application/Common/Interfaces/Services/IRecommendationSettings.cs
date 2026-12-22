namespace Vole_Papillon_Damour.Application.Common.Interfaces.Services;

public interface IRecommendationSettings
{
    bool Enabled { get; }
    /// <summary>Lets the hourly recovery sweep requeue lost work. Off until the recomputation is measured.</summary>
    bool RecoveryEnabled { get; }
    int NeighborsPerBook { get; }
    int ProfileBatchSize { get; }
    string EmbeddingModelVersion { get; }
    float SimilarMinScore { get; }
    int SimilarMaxCount { get; }
    int SimilarMinCount { get; }
    int PersonalMaxCount { get; }
    int PersonalMinCount { get; }
    IReadOnlyList<float> HeartThresholds { get; }
    int DefaultMinimumHearts { get; }
}
