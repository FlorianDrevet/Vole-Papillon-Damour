namespace Vole_Papillon_Damour.Domain.MediaCatalogAggregate;

public enum MediaMovementType : byte
{
    Entry = 1, Withdrawal, Correction, Sale, Reconciliation, Reversal, Rejection, Prepared, Released, PreparationCancelled
}
