using MediatR;

namespace Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;

/// <summary>
/// Computes the neighbour lists of the books marked as pending by <see cref="RecomputeBookNeighborsCommand"/>.
/// Without a current generation, it computes the whole catalogue instead.
/// </summary>
public sealed record RecomputeBookNeighborPassCommand : IRequest<BookNeighborPassResult>;

public sealed record BookNeighborPassResult(int Targets, int Neighbors, Guid? GenerationId);
