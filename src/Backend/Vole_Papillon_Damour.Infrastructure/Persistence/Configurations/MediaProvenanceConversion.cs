using System.Text.Json;
using Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

namespace Vole_Papillon_Damour.Infrastructure.Persistence.Configurations;

internal static class MediaProvenanceConversion
{
    internal static string Serialize(IReadOnlyList<MediaFieldProvenance> sources) => JsonSerializer.Serialize(sources);

    internal static IReadOnlyList<MediaFieldProvenance> Deserialize(string json) =>
        JsonSerializer.Deserialize<MediaFieldProvenance[]>(json) ?? Array.Empty<MediaFieldProvenance>();
}
