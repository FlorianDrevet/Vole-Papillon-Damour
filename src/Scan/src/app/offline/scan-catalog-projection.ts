import {
  ScanCatalogBook,
  ScanCatalogRareBook,
  ScanOutboxEntry,
  ScanRareBook,
  ScanRareSaleOutboxEntry,
  ScanSaleOutboxEntry,
} from './scan-offline.model';

export interface ScanCatalogLocalProjection {
  sessionMode: 'AvailableNow' | 'NextFair';
  outboxEntries: readonly ScanOutboxEntry[];
  sales: readonly ScanSaleOutboxEntry[];
}

export function projectCatalogBooksForLocalChanges(
  books: readonly ScanCatalogBook[],
  local: ScanCatalogLocalProjection,
): ScanCatalogBook[] {
  const effectsByIsbn = new Map<string, CatalogLocalEffects>();
  const effectsFor = (isbn13: string): CatalogLocalEffects => {
    let effects = effectsByIsbn.get(isbn13);
    if (!effects) {
      effects = {keptCount: 0, saleQuantity: 0, voidQuantity: 0};
      effectsByIsbn.set(isbn13, effects);
    }
    return effects;
  };

  for (const entry of local.outboxEntries) {
    if (entry.status === 'Kept' && !entry.removalRequested && entry.catalogApplied) {
      effectsFor(entry.isbn13).keptCount += 1;
    }
  }
  for (const entry of local.sales) {
    const effects = effectsFor(entry.isbn13);
    if ([undefined, 'Pending', 'Sending'].includes(entry.status)) {
      effects.saleQuantity += entry.quantity;
    } else if (entry.status === 'Cancelled' || entry.status === 'VoidPending') {
      effects.voidQuantity += entry.quantity;
    }
  }

  return books.map(book => {
    const effects = effectsByIsbn.get(book.isbn13) ?? {
      keptCount: 0,
      saleQuantity: 0,
      voidQuantity: 0,
    };
    return {
      ...book,
      qtyAvailable: Math.max(0, book.qtyAvailable + (
        local.sessionMode === 'AvailableNow' ? effects.keptCount : 0) - effects.saleQuantity + effects.voidQuantity),
      qtyAnnounced: book.qtyAnnounced + (
        local.sessionMode === 'NextFair' ? effects.keptCount : 0),
      salesCount: Math.max(0, book.salesCount + effects.saleQuantity - effects.voidQuantity),
    };
  });
}

interface CatalogLocalEffects {
  keptCount: number;
  saleQuantity: number;
  voidQuantity: number;
}

export function projectCatalogRareBookForLocalChanges(
  book: ScanCatalogRareBook,
  existingBooks: readonly ScanRareBook[],
  optimisticRareSales: readonly ScanRareSaleOutboxEntry[],
): ScanRareBook {
  const existing = existingBooks.find(candidate => candidate.serverId === book.id);
  if (existing && [
    'PendingCreate',
    'PendingUpdate',
    'Failed',
  ].includes(existing.syncStatus)) {
    return {
      ...existing,
      internalCode: book.internalCode ?? existing.internalCode ?? null,
    };
  }
  const matchingSales = optimisticRareSales.filter(candidate =>
    candidate.rareBookId === book.id);
  const hasUnresolvedSale = matchingSales.some(candidate =>
    (candidate.status ?? 'Pending') !== 'Cancelled');
  const hasPendingRestore = matchingSales.some(candidate =>
    candidate.status === 'Cancelled');

  return {
    clientId: existing?.clientId ?? book.id,
    serverId: book.id,
    clientGestureId: existing?.clientGestureId ?? book.id,
    isbn13: book.isbn13,
    internalCode: book.internalCode ?? existing?.internalCode ?? null,
    title: book.title,
    authorMention: book.authorMention,
    publisher: existing?.publisher ?? null,
    publicationYear: existing?.publicationYear ?? null,
    price: book.price,
    condition: book.condition,
    publicDescription: book.shortDescription,
    status: existing?.status ?? 'Published',
    isSold: hasUnresolvedSale ? true : hasPendingRestore ? false : !book.isAvailable,
    thumbnail: book.thumbnail,
    updatedAt: book.updatedAt,
    rowVersion: existing?.rowVersion ?? null,
    syncStatus: 'Synced',
    lastError: null,
  };
}
