namespace Vole_Papillon_Damour.Infrastructure.Services.Recommendations;

public sealed class RecommendationOptions
{
    public const string SectionName = "Recommendations";

    internal static float[] DefaultHeartThresholds => [0.50f, 0.58f, 0.66f, 0.74f, 0.82f];

    public bool Enabled { get; set; }
    /// <summary>Requeues stopped or failed recommendation work from the hourly sweep. Keep off until the compact recomputation is deployed and measured.</summary>
    public bool RecoveryEnabled { get; set; }
    public string? Endpoint { get; set; }
    public string? EmbeddingDeploymentName { get; set; } = "text-embedding-3-small";
    public int Dimensions { get; set; } = 512;
    public int NeighborsPerBook { get; set; } = 30;
    public int ProfileBatchSize { get; set; } = 200;
    /// <summary>Change this value when the deployed embedding model version changes.</summary>
    public string EmbeddingModelVersion { get; set; } = "text-embedding-3-small-v1";
    public float SimilarMinScore { get; set; } = 0.50f;
    public int SimilarMaxCount { get; set; } = 20;
    public int SimilarMinCount { get; set; } = 1;
    public int PersonalMaxCount { get; set; } = 8;
    public int PersonalMinCount { get; set; } = 3;
    public float[] HeartThresholds { get; set; } = DefaultHeartThresholds;
    public int DefaultMinimumHearts { get; set; } = 3;
}
