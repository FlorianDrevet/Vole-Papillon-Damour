import {Injectable} from '@angular/core';

import {
  PersistentStorageStatus,
  ScanAssociationSettings,
  ScanAssociationSettingsRecord,
  ScanCatalogBook,
  ScanCatalogRareBook,
  ScanCatalogLookupResponse,
  ScanCatalogSyncState,
  ScanFailureKind,
  ScanLocalStoreError,
  ScanOutboxEntry,
  ScanPassageAssociationEntry,
  ScanRareBook,
  ScanRareBookPhotoQueueEntry,
  ScanRareSaleOutboxEntry,
  ScanSaleOutboxEntry,
  ScanSaleCancellationSummary,
  ScanSaleResponse,
  ScanSaleVoidResponse,
  ScanSetAsideReason,
  ScanSessionCloseRequest,
  ScanSessionCounts,
  ScanSessionSnapshot,
  ScanStoreName,
  ScanVolunteerStatisticsRecord,
  scanDatabaseName,
  scanDatabaseVersion,
  scanStoreNames,
} from './scan-offline.model';
import type {ScanDiagnosticStoreState} from './scan-diagnostic-export';
import {
  forceCatalogResyncForMetadataUpgrade,
  forceCatalogResyncForPhysicalFormatUpgrade,
  migrateLegacyScanOutboxEntry,
  LegacyScanOutboxEntry,
} from './scan-local-store-migration';
import {ScanTelemetryService} from './scan-telemetry.service';
import {mediaCode} from '../media/media-scan.model';
import type {MediaCachePage, MediaEdition, MediaOutboxEntry} from '../media/media-scan.model';
import {createScanClientId} from './scan-client-id';
import {
  projectCatalogBooksForLocalChanges,
  projectCatalogRareBookForLocalChanges,
} from './scan-catalog-projection';

const SALE_SEND_LEASE_MS = 45_000;

@Injectable({providedIn: 'root'})
export class ScanLocalStoreService {
  private databasePromise: Promise<IDBDatabase> | null = null;
  private database: IDBDatabase | null = null;

  constructor(private readonly telemetry: ScanTelemetryService = new ScanTelemetryService()) {}

  async getMediaState<T>(key: string): Promise<T | null> {
    const record = await this.runRequest<{key: string; value: T}>(scanStoreNames.session, 'readonly', store => store.get(key));
    return record?.value ?? null;
  }

  async setMediaState<T>(key: string, value: T): Promise<void> {
    await this.runRequest(scanStoreNames.session, 'readwrite', store => store.put({key, value}));
  }

  async listMediaOutbox(): Promise<MediaOutboxEntry[]> {
    return await this.runRequest<MediaOutboxEntry[]>(scanStoreNames.mediaOutbox, 'readonly', store => store.getAll()) ?? [];
  }

  async putMediaOutbox(entry: MediaOutboxEntry, projection?: MediaEdition): Promise<void> {
    await this.runTransaction([scanStoreNames.mediaOutbox, scanStoreNames.media], 'readwrite', stores => {
      stores[scanStoreNames.mediaOutbox].put(entry);
      if (projection) stores[scanStoreNames.media].put(mediaCacheRecord(projection, entry.ownerId));
    });
  }

  async applyMediaCache(page: MediaCachePage, previous: string | null, ownerId: string): Promise<void> {
    await this.runTransaction([scanStoreNames.media, scanStoreNames.session], 'readwrite', stores => {
      const session = stores[scanStoreNames.session];
      const key = 'media-standard-cache-cursor:' + ownerId;
      const cursor = session.get(key);
      cursor.onsuccess = () => {
        if ((cursor.result?.value ?? null) !== previous) return;
        for (const id of page.removed) stores[scanStoreNames.media].delete(id);
        for (const item of page.items) stores[scanStoreNames.media].put(mediaCacheRecord(item));
        session.put({key, value: page.cursor});
      };
    });
  }

  async acknowledgeMedia(entry: MediaOutboxEntry, editionId: string | null): Promise<void> {
    await this.runTransaction([scanStoreNames.mediaOutbox, scanStoreNames.media, scanStoreNames.session], 'readwrite', stores => {
      stores[scanStoreNames.mediaOutbox].delete(entry.operationId);
      if (entry.request.action !== 1 || !editionId) return;
      stores[scanStoreNames.session].put({key: 'media-map:' + entry.operationId, value: editionId});
      const media = stores[scanStoreNames.media];
      const local = media.get(entry.operationId);
      local.onsuccess = () => {
        if (!local.result) return;
        const reference = 'VPD-M-' + editionId.replace(/-/g, '').toUpperCase();
        if (editionId !== entry.operationId) media.delete(entry.operationId);
        media.put(mediaCacheRecord({...local.result, id: editionId, reference}));
      };
    });
  }

  async searchMediaCache(raw: string, ownerId: string | null): Promise<MediaEdition[]> {
    const search = raw.trim().toLowerCase();
    if (!ownerId || !search || search.length > 100) return [];
    // Older clients saved pending projections without an owner field.
    const pendingOwners = new Map((await this.listMediaOutbox())
      .filter(entry => entry.request.action === 1).map(entry => [entry.operationId, entry.ownerId]));
    const visible = (item: MediaEdition & {localOwnerId?: string}) =>
      !(item.localOwnerId ?? pendingOwners.get(item.id)) || (item.localOwnerId ?? pendingOwners.get(item.id)) === ownerId;
    const result = new Map<string, MediaEdition>();
    await this.runTransaction([scanStoreNames.media], 'readonly', stores => {
      const media = stores[scanStoreNames.media];
      const code = mediaCode(raw);
      if (code) {
        const index = media.index(code.startsWith('VPD-M-') ? 'reference' : 'gtins');
        const request = index.getAll(code, 21);
        request.onsuccess = () => (request.result as (MediaEdition & {localOwnerId?: string})[])
          .filter(visible).forEach(item => result.set(item.id, item));
        return;
      }
      for (const key of ['searchTitle', 'searchArtist', 'searchCatalogueNumber']) {
        const request = media.index(key).openCursor(IDBKeyRange.bound(search, search + '\uffff'));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor || result.size >= 21) return;
          const item = cursor.value as MediaEdition & {localOwnerId?: string};
          if (visible(item)) result.set(item.id, item);
          cursor.continue();
        };
      }
    });
    return [...result.values()].slice(0, 20);
  }

  async requestPersistentStorage(): Promise<PersistentStorageStatus> {
    const available = typeof indexedDB !== 'undefined';
    if (!available) {
      return {available: false, persisted: false, requestAttempted: false};
    }

    await this.getDatabase();

    if (typeof navigator === 'undefined' || !navigator.storage) {
      return {available: true, persisted: false, requestAttempted: false};
    }

    try {
      let persisted = navigator.storage.persisted
        ? await navigator.storage.persisted()
        : false;
      let requestAttempted = false;

      if (!persisted && navigator.storage.persist) {
        requestAttempted = true;
        persisted = await navigator.storage.persist();
      }

      return {available: true, persisted, requestAttempted};
    } catch {
      return {available: true, persisted: false, requestAttempted: true};
    }
  }

  async getCatalogBook(isbn13: string): Promise<ScanCatalogBook | null> {
    const book = await this.runRequest<ScanCatalogBook | undefined>(
      scanStoreNames.catalog,
      'readonly',
      store => store.get(isbn13),
    );
    return book ?? null;
  }

  async getCatalogBooks(): Promise<ScanCatalogBook[]> {
    return await this.runRequest<ScanCatalogBook[]>(
      scanStoreNames.catalog,
      'readonly',
      store => store.getAll(),
    ) ?? [];
  }

  private async getCatalogDiagnosticSummary(): Promise<{
    count: number;
    recent: ScanCatalogBook[];
  }> {
    const books = await this.getCatalogBooks();
    return {
      count: books.length,
      recent: books
        .sort((left, right) =>
          right.updatedAt.localeCompare(left.updatedAt) ||
          right.isbn13.localeCompare(left.isbn13))
        .slice(0, 5),
    };
  }

  async putCatalogBooks(books: readonly ScanCatalogBook[]): Promise<void> {
    if (books.length === 0) {
      return;
    }

    await this.runTransaction(
      [scanStoreNames.catalog],
      'readwrite',
      stores => {
        for (const book of books) {
          stores[scanStoreNames.catalog].put(book);
        }
      },
    );
  }

  async getRareBook(clientId: string): Promise<ScanRareBook | null> {
    return await this.runRequest<ScanRareBook | undefined>(
      scanStoreNames.rareBooks,
      'readonly',
      store => store.get(clientId),
    ) ?? null;
  }

  async getRareBookByServerId(serverId: string): Promise<ScanRareBook | null> {
    const books = await this.listRareBooks();
    return books.find(book => book.serverId === serverId) ?? null;
  }

  async listRareBooks(): Promise<ScanRareBook[]> {
    const books = await this.runRequest<ScanRareBook[]>(
      scanStoreNames.rareBooks,
      'readonly',
      store => store.getAll(),
    ) ?? [];
    return books.sort((left, right) =>
      right.updatedAt.localeCompare(left.updatedAt) ||
      left.clientId.localeCompare(right.clientId));
  }

  async putRareBooks(books: readonly ScanRareBook[]): Promise<void> {
    if (books.length === 0) {
      return;
    }

    await this.runTransaction(
      [scanStoreNames.rareBooks],
      'readwrite',
      stores => {
        for (const book of books) {
          stores[scanStoreNames.rareBooks].put(book);
        }
      },
    );
  }

  async deleteRareBook(clientId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.rareBooks,
      'readwrite',
      store => store.delete(clientId),
    );
  }

  async getRareBookPhotoQueueEntry(queueId: string): Promise<ScanRareBookPhotoQueueEntry | null> {
    return await this.runRequest<ScanRareBookPhotoQueueEntry | undefined>(
      scanStoreNames.rarePhotoQueue,
      'readonly',
      store => store.get(queueId),
    ) ?? null;
  }

  async listRareBookPhotoQueue(): Promise<ScanRareBookPhotoQueueEntry[]> {
    const entries = await this.runRequest<ScanRareBookPhotoQueueEntry[]>(
      scanStoreNames.rarePhotoQueue,
      'readonly',
      store => store.getAll(),
    ) ?? [];
    return entries.sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.queueId.localeCompare(right.queueId));
  }

  async addRareBookPhotoQueueEntry(entry: ScanRareBookPhotoQueueEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.rarePhotoQueue,
      'readwrite',
      store => store.add(entry),
    );
  }

  async putRareBookPhotoQueueEntry(entry: ScanRareBookPhotoQueueEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.rarePhotoQueue,
      'readwrite',
      store => store.put(entry),
    );
  }

  async deleteRareBookPhotoQueueEntry(queueId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.rarePhotoQueue,
      'readwrite',
      store => store.delete(queueId),
    );
  }

  async countRareBookPhotoQueue(): Promise<number> {
    return await this.runRequest<number>(
      scanStoreNames.rarePhotoQueue,
      'readonly',
      store => store.count(),
    ) ?? 0;
  }

  async clearRareBookState(): Promise<void> {
    await this.runTransaction(
      [scanStoreNames.rareBooks, scanStoreNames.rarePhotoQueue, scanStoreNames.rareSales],
      'readwrite',
      stores => {
        stores[scanStoreNames.rareBooks].clear();
        stores[scanStoreNames.rarePhotoQueue].clear();
        stores[scanStoreNames.rareSales].clear();
      },
    );
  }

  async getSettings(): Promise<ScanAssociationSettings | null> {
    const record = await this.runRequest<ScanAssociationSettingsRecord | undefined>(
      scanStoreNames.session,
      'readonly',
      store => store.get('association-settings'),
    );

    if (!record) {
      return null;
    }

    const {key: _key, ...settings} = record;
    return settings;
  }

  async saveSettings(settings: ScanAssociationSettings): Promise<void> {
    const record: ScanAssociationSettingsRecord = {
      key: 'association-settings',
      ...settings,
    };
    await this.putSessionRecord(record);
  }

  async getCatalogSyncState(): Promise<ScanCatalogSyncState | null> {
    return await this.runRequest<ScanCatalogSyncState | undefined>(
      scanStoreNames.session,
      'readonly',
      store => store.get('catalog-sync'),
    ) ?? null;
  }

  async saveCatalogSyncState(state: ScanCatalogSyncState): Promise<void> {
    await this.putSessionRecord(state);
  }

  async getVolunteerStatistics(accountId: string): Promise<ScanVolunteerStatisticsRecord | null> {
    const record = await this.runRequest<ScanVolunteerStatisticsRecord | undefined>(
      scanStoreNames.session,
      'readonly',
      store => store.get('volunteer-statistics'),
    );

    return record?.accountId === accountId ? record : null;
  }

  async saveVolunteerStatistics(
    accountId: string,
    statistics: ScanVolunteerStatisticsRecord['statistics'],
  ): Promise<void> {
    const record: ScanVolunteerStatisticsRecord = {
      key: 'volunteer-statistics',
      accountId,
      fetchedAt: statistics.generatedAt,
      statistics,
    };
    await this.putSessionRecord(record);
  }

  async applyCatalogDelta(
    books: readonly ScanCatalogBook[],
    settings: ScanAssociationSettings,
    syncState: ScanCatalogSyncState,
    removedIsbn13s: readonly string[] = [],
    rareBooks: readonly ScanCatalogRareBook[] = [],
    removedRareBookIds: readonly string[] = [],
  ): Promise<boolean> {
    let applied = false;
    await this.runTransaction(
      [
        scanStoreNames.catalog,
        scanStoreNames.session,
        scanStoreNames.rareBooks,
        scanStoreNames.outbox,
        scanStoreNames.sales,
        scanStoreNames.rareSales,
      ],
      'readwrite',
      stores => {
        const sessionRequest = stores[scanStoreNames.session].get('active-session');
        const syncStateRequest = stores[scanStoreNames.session].get('catalog-sync');
        const outboxRequest = stores[scanStoreNames.outbox].getAll();
        const salesRequest = stores[scanStoreNames.sales].getAll();
        const rareSalesRequest = stores[scanStoreNames.rareSales].getAll();
        const rareBooksRequest = stores[scanStoreNames.rareBooks].getAll();
        let pendingRequests = 6;

        const applyDelta = () => {
          pendingRequests -= 1;
          if (pendingRequests > 0) {
            return;
          }

          const session = sessionRequest.result as ScanSessionSnapshot | undefined;
          const currentSyncState = syncStateRequest.result as ScanCatalogSyncState | undefined;
          if (currentSyncState && isTimestampAfter(currentSyncState.updatedAt, syncState.updatedAt)) {
            return;
          }

          const optimisticEntries = outboxRequest.result as ScanOutboxEntry[];
          const optimisticSales = salesRequest.result as ScanSaleOutboxEntry[];
          const optimisticRareSales = rareSalesRequest.result as ScanRareSaleOutboxEntry[];
          const existingRareBooks = rareBooksRequest.result as ScanRareBook[];
          const localProjection = {
            sessionMode: session?.mode ?? 'AvailableNow',
            outboxEntries: optimisticEntries,
            sales: optimisticSales,
          };

          const projectedBooks = projectCatalogBooksForLocalChanges(books, localProjection);
          for (const book of projectedBooks) {
            stores[scanStoreNames.catalog].put(book);
          }
          for (const isbn13 of removedIsbn13s) {
            stores[scanStoreNames.catalog].delete(isbn13);
          }
          for (const rareBook of rareBooks) {
            stores[scanStoreNames.rareBooks].put(projectCatalogRareBookForLocalChanges(
              rareBook,
              existingRareBooks,
              optimisticRareSales,
            ));
          }
          if (removedRareBookIds.length > 0) {
            const removed = new Set(removedRareBookIds);
            const request = stores[scanStoreNames.rareBooks].openCursor();
            request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) {
                return;
              }

              const rareBook = cursor.value as ScanRareBook;
              const hasUnsentChanges = [
                'PendingCreate',
                'PendingUpdate',
                'Failed',
              ].includes(rareBook.syncStatus);
              const hasUnresolvedSale = optimisticRareSales.some(sale =>
                sale.rareBookId === rareBook.serverId);
              if (
                rareBook.serverId &&
                removed.has(rareBook.serverId) &&
                !hasUnsentChanges &&
                !hasUnresolvedSale
              ) {
                cursor.delete();
              }
              cursor.continue();
            };
          }

          stores[scanStoreNames.session].put({
            key: 'association-settings',
            ...settings,
          } satisfies ScanAssociationSettingsRecord);
          stores[scanStoreNames.session].put(syncState);
          applied = true;
        };

        sessionRequest.onsuccess = applyDelta;
        syncStateRequest.onsuccess = applyDelta;
        outboxRequest.onsuccess = applyDelta;
        salesRequest.onsuccess = applyDelta;
        rareSalesRequest.onsuccess = applyDelta;
        rareBooksRequest.onsuccess = applyDelta;
      },
    );
    return applied;
  }

  async tryApplyOnlineCatalogLookup(
    isbn13: string,
    response: ScanCatalogLookupResponse,
    includeRelatedContext = false,
  ): Promise<'applied' | 'pending-local-changes' | 'newer-local-cache'> {
    const lookupIsbnList = [...new Set([
      isbn13,
      ...(response.book ? [response.book.isbn13] : []),
      ...(includeRelatedContext ? (response.relatedBooks ?? []).map(book => book.isbn13) : []),
    ])];
    const affectedIsbns = new Set(lookupIsbnList);
    let result: 'applied' | 'pending-local-changes' | 'newer-local-cache' = 'applied';

    await this.runTransaction(
      [scanStoreNames.catalog, scanStoreNames.session, scanStoreNames.outbox, scanStoreNames.sales],
      'readwrite',
      stores => {
        const catalog = stores[scanStoreNames.catalog];
        const session = stores[scanStoreNames.session];
        const syncRequest = session.get('catalog-sync');
        const outboxRequest = stores[scanStoreNames.outbox].getAll();
        const salesRequest = stores[scanStoreNames.sales].getAll();
        let pendingRequests = 3;

        const decide = (): void => {
          pendingRequests -= 1;
          if (pendingRequests > 0) {
            return;
          }

          const outboxEntries = outboxRequest.result as ScanOutboxEntry[];
          const saleEntries = salesRequest.result as ScanSaleOutboxEntry[];
          const syncState = syncRequest.result as ScanCatalogSyncState | undefined;
          const mayHaveUnlistedRelatedEffects = includeRelatedContext && response.relatedBooks === null;
          const hasPendingScanEffects = outboxEntries.some(entry =>
            (mayHaveUnlistedRelatedEffects || affectedIsbns.has(entry.isbn13)) &&
            (!['Synced', 'Removed', 'CancelledLocal'].includes(entry.status) || entry.removalRequested === true),
          );
          const hasPendingSaleEffects = saleEntries.some(entry =>
            (mayHaveUnlistedRelatedEffects || affectedIsbns.has(entry.isbn13)) &&
            (entry.status ?? 'Pending') !== 'Synced',
          );
          if (hasPendingScanEffects || hasPendingSaleEffects) {
            result = 'pending-local-changes';
            return;
          }

          const localIsNewer = isTimestampAfter(syncState?.updatedAt, response.generatedAt);
          if (localIsNewer) {
            result = 'newer-local-cache';
            return;
          }

          if (response.book) {
            catalog.put(response.book);
          }
          for (const related of response.relatedBooks ?? []) {
            if (related.isbn13 !== response.book?.isbn13) {
              catalog.put(related);
            }
          }
          session.put({key: 'association-settings', ...response.settings} satisfies ScanAssociationSettingsRecord);
        };

        syncRequest.onsuccess = decide;
        outboxRequest.onsuccess = decide;
        salesRequest.onsuccess = decide;
      },
    );
    return result;
  }

  async mergeRareBookFromCatalogLookup(
    code: string,
    generatedAt: string,
    remoteBook: ScanCatalogRareBook | null,
  ): Promise<{book: ScanRareBook | null; source: 'server' | 'local'}> {
    let result: {book: ScanRareBook | null; source: 'server' | 'local'} = {
      book: null,
      source: 'server',
    };
    await this.runTransaction(
      [scanStoreNames.rareBooks, scanStoreNames.rareSales, scanStoreNames.session],
      'readwrite',
      stores => {
        const rareBooks = stores[scanStoreNames.rareBooks];
        const booksRequest = rareBooks.getAll();
        const salesRequest = stores[scanStoreNames.rareSales].getAll();
        const syncRequest = stores[scanStoreNames.session].get('catalog-sync');
        let pendingRequests = 3;

        const decide = (): void => {
          pendingRequests -= 1;
          if (pendingRequests > 0) {
            return;
          }

          const books = booksRequest.result as ScanRareBook[];
          const sales = salesRequest.result as ScanRareSaleOutboxEntry[];
          const syncState = syncRequest.result as ScanCatalogSyncState | undefined;
          const matches = books.filter(book =>
            book.isbn13 === code || book.internalCode === code ||
            (remoteBook !== null && book.serverId === remoteBook.id),
          );
          const localBook = matches.reduce<ScanRareBook | null>((latest, book) =>
            !latest || isTimestampAfter(book.updatedAt, latest.updatedAt) ? book : latest, null);
          const hasPendingDraft = matches.some(book => book.syncStatus !== 'Synced');
          const matchingServerIds = new Set([
            ...matches.flatMap(book => book.serverId ? [book.serverId] : []),
            ...(remoteBook ? [remoteBook.id] : []),
          ]);
          const hasPendingSale = sales.some(sale =>
          matchingServerIds.has(sale.rareBookId),
          );
          const newerCatalogState = isTimestampAfter(syncState?.updatedAt, generatedAt);
          const newerSyncedRareBook = remoteBook !== null && matches.some(book =>
            book.syncStatus === 'Synced' && isTimestampAfter(book.updatedAt, remoteBook.updatedAt));

          if (hasPendingDraft || hasPendingSale || newerCatalogState || newerSyncedRareBook) {
            result = {book: localBook, source: 'local'};
            return;
          }
          if (!remoteBook) {
            result = {book: null, source: 'server'};
            return;
          }

          const merged = projectCatalogRareBookForLocalChanges(remoteBook, books, sales);
          rareBooks.put(merged);
          result = {book: merged, source: 'server'};
        };

        booksRequest.onsuccess = decide;
        salesRequest.onsuccess = decide;
        syncRequest.onsuccess = decide;
      },
    );
    return result;
  }

  async getSession(): Promise<ScanSessionSnapshot | null> {
    const record = await this.runRequest<RawScanSessionRecord | undefined>(
      scanStoreNames.session,
      'readonly',
      store => store.get('active-session'),
    );
    return record ? normalizeSession(record) : null;
  }

  async saveSession(session: ScanSessionSnapshot): Promise<void> {
    await this.putSessionRecord(session);
  }

  async clearSession(): Promise<void> {
    await this.runRequest(
      scanStoreNames.session,
      'readwrite',
      store => store.delete('active-session'),
    );
  }

  async clearAccountState(): Promise<void> {
    await this.runTransaction(
      [scanStoreNames.outbox, scanStoreNames.sales, scanStoreNames.rareSales,
        scanStoreNames.passageAssociations, scanStoreNames.session],
      'readwrite',
      stores => {
        stores[scanStoreNames.outbox].clear();
        stores[scanStoreNames.sales].clear();
        stores[scanStoreNames.rareSales].clear();
        stores[scanStoreNames.passageAssociations].clear();
        stores[scanStoreNames.session].delete('active-session');
        stores[scanStoreNames.session].delete('volunteer-statistics');

        const request = stores[scanStoreNames.session].openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            return;
          }

          if (typeof cursor.key === 'string' && cursor.key.startsWith('close-request:')) {
            cursor.delete();
          }
          cursor.continue();
        };
      },
    );
  }

  async saveSessionCloseRequest(
    request: Omit<ScanSessionCloseRequest, 'key'>,
  ): Promise<void> {
    await this.putSessionRecord({
      key: sessionCloseRequestKey(request.clientSessionId),
      ...request,
    });
  }

  async listSessionCloseRequests(): Promise<ScanSessionCloseRequest[]> {
    const records = await this.runRequest<RawScanSessionCloseRequest[]>(
      scanStoreNames.session,
      'readonly',
      store => store.getAll(),
    ) ?? [];

    return records
      .filter(record => record.key.startsWith('close-request:'))
      .map(record => normalizeCloseRequest(record))
      .sort((left, right) => left.requestedAt.localeCompare(right.requestedAt));
  }

  async getDiagnosticState(): Promise<ScanDiagnosticStoreState> {
    const session = await this.getSession();
    const [catalog, sessionCounts, closeRequests, outbox, sales, rareSales, passageAssociations] = await Promise.all([
      this.getCatalogDiagnosticSummary(),
      session ? this.getSessionCounts(session.clientSessionId) : Promise.resolve(null),
      this.listSessionCloseRequests(),
      this.listOutboxEntries(),
      this.listSaleOutboxEntries(),
      this.listRareSaleOutboxEntries(),
      this.listPassageAssociations(),
    ]);

    return {
      catalogCount: catalog.count,
      recentCatalog: catalog.recent,
      session,
      sessionCounts,
      closeRequests,
      outbox,
      sales,
      rareSales,
      passageAssociations,
    };
  }

  async deleteSessionCloseRequest(clientSessionId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.session,
      'readwrite',
      store => store.delete(sessionCloseRequestKey(clientSessionId)),
    );
  }

  async replaceSessionAfterRemoteClosure(
    previousClientSessionId: string,
    replacement: ScanSessionSnapshot,
  ): Promise<void> {
    const [entries, closeRequests] = await Promise.all([
      this.listOutboxEntries(),
      this.listSessionCloseRequests(),
    ]);
    // Undecided entries intentionally stay attached to the previous session so
    // ending a session never turns an absent choice into a published gesture.
    const decidedEntries = entries.filter(entry =>
      entry.clientSessionId === previousClientSessionId && isBlockingScanEntry(entry));
    const closeRequest = closeRequests.find(request =>
      request.clientSessionId === previousClientSessionId);

    await this.runTransaction(
      [scanStoreNames.outbox, scanStoreNames.session],
      'readwrite',
      stores => {
        for (const entry of decidedEntries) {
          stores[scanStoreNames.outbox].put({
            ...entry,
            clientSessionId: replacement.clientSessionId,
            attemptCount: 0,
            lastAttemptAt: null,
            lastError: null,
            lastFailureKind: null,
          } satisfies ScanOutboxEntry);
        }

        if (closeRequest) {
          stores[scanStoreNames.session].delete(closeRequest.key);
          stores[scanStoreNames.session].put({
            ...closeRequest,
            key: sessionCloseRequestKey(replacement.clientSessionId),
            clientSessionId: replacement.clientSessionId,
            remoteSessionId: null,
            startedAt: replacement.startedAt,
          } satisfies ScanSessionCloseRequest);
        }

        stores[scanStoreNames.session].put(replacement);
      },
    );
  }

  async clearSessionCloseRequests(): Promise<void> {
    const requests = await this.listSessionCloseRequests();
    for (const request of requests) {
      await this.deleteSessionCloseRequest(request.clientSessionId);
    }
  }

  async addOutboxEntry(entry: ScanOutboxEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.outbox,
      'readwrite',
      store => store.add(entry),
    );
  }

  async addSaleOutboxEntries(
    entries: readonly ScanSaleOutboxEntry[],
    books: readonly ScanCatalogBook[],
  ): Promise<void> {
    if (entries.length === 0) {
      return;
    }

    await this.runTransaction(
      [scanStoreNames.sales, scanStoreNames.catalog],
      'readwrite',
      stores => {
        for (const entry of entries) {
          stores[scanStoreNames.sales].add(entry);
        }
        for (const book of books) {
          stores[scanStoreNames.catalog].put(book);
        }
      },
    );
  }

  async addRareSaleOutboxEntries(
    entries: readonly ScanRareSaleOutboxEntry[],
    books: readonly ScanRareBook[],
  ): Promise<void> {
    if (entries.length === 0) {
      return;
    }

    await this.runTransaction(
      [scanStoreNames.rareSales, scanStoreNames.rareBooks],
      'readwrite',
      stores => {
        for (const entry of entries) {
          stores[scanStoreNames.rareSales].add(entry);
        }
        for (const book of books) {
          stores[scanStoreNames.rareBooks].put(book);
        }
      },
    );
  }

  async getOutboxEntry(clientGestureId: string): Promise<ScanOutboxEntry | null> {
    const entry = await this.runRequest<LegacyScanOutboxEntry | undefined>(
      scanStoreNames.outbox,
      'readonly',
      store => store.get(clientGestureId),
    );
    return entry ? migrateLegacyScanOutboxEntry(entry) : null;
  }

  async listOutboxEntries(): Promise<ScanOutboxEntry[]> {
    const entries = await this.runRequest<LegacyScanOutboxEntry[]>(
      scanStoreNames.outbox,
      'readonly',
      store => store.getAll(),
    ) ?? [];

    return entries.map(entry => migrateLegacyScanOutboxEntry(entry)).sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.clientGestureId.localeCompare(right.clientGestureId));
  }

  async markOutboxSynced(
    clientGestureId: string,
    remoteScanSessionId: string,
  ): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    const updated: ScanOutboxEntry = {
      ...entry,
      status: 'Synced',
      remoteScanSessionId,
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
      lastFailureKind: null,
      setAsideReason: null,
    };
    await this.putOutboxEntry(updated);
    return updated;
  }

  async requestOutboxRemoval(clientGestureId: string): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }
    if (entry.status === 'Removed' || entry.status === 'CancelledLocal' || entry.removalRequested) {
      return entry;
    }
    if (entry.kept === null) {
      throw new Error('Une décision est nécessaire avant de retirer ce scan de la session.');
    }

    const session = await this.getSession();
    if (!session || session.clientSessionId !== entry.clientSessionId || session.closeRequested) {
      throw new Error('Seuls les scans de la session en cours peuvent être retirés.');
    }

    const currentCounts = await this.getSessionCounts(session.clientSessionId);
    const remainingMissedEntries = entry.manualRequestOutcome === 'Missed'
      ? (await this.listOutboxEntries()).some(candidate =>
        candidate.clientGestureId !== entry.clientGestureId &&
        candidate.clientSessionId === entry.clientSessionId &&
        candidate.isbn13 === entry.isbn13 &&
        candidate.manualRequestOutcome === 'Missed' &&
        candidate.status !== 'CancelledLocal' &&
        candidate.status !== 'Removed' &&
        !candidate.removalRequested)
      : true;
    const nextCounts: ScanSessionCounts = {
      ...currentCounts,
      scannedCount: Math.max(0, currentCounts.scannedCount - 1),
      keptCount: Math.max(0, currentCounts.keptCount - (entry.kept ? 1 : 0)),
      rejectedCount: Math.max(0, currentCounts.rejectedCount - (entry.kept ? 0 : 1)),
      heldForManualRequestCount: Math.max(
        0,
        currentCounts.heldForManualRequestCount - (entry.manualRequestOutcome === 'Held' ? 1 : 0),
      ),
      manualRequestMissedIsbns: entry.manualRequestOutcome === 'Missed' && !remainingMissedEntries
        ? currentCounts.manualRequestMissedIsbns.filter(isbn13 => isbn13 !== entry.isbn13)
        : currentCounts.manualRequestMissedIsbns,
    };
    const updated: ScanOutboxEntry = {
      ...entry,
      removalRequested: true,
      removalError: null,
    };

    await this.runTransaction(
      [scanStoreNames.outbox, scanStoreNames.catalog, scanStoreNames.session],
      'readwrite',
      stores => {
        const currentRequest = stores[scanStoreNames.outbox].get(clientGestureId);
        currentRequest.onsuccess = () => {
          const current = currentRequest.result as ScanOutboxEntry | undefined;
          if (!current || current.removalRequested || current.status === 'Removed') {
            return;
          }

          stores[scanStoreNames.outbox].put(updated);
          const sessionRequest = stores[scanStoreNames.session].get('active-session');
          sessionRequest.onsuccess = () => {
            const rawSession = sessionRequest.result as RawScanSessionRecord | undefined;
            if (rawSession && normalizeSession(rawSession).clientSessionId === entry.clientSessionId) {
              stores[scanStoreNames.session].put({...rawSession, counts: nextCounts});
            }
          };

          if (entry.catalogApplied && entry.kept && entry.manualRequestOutcome !== 'Held') {
            const bookRequest = stores[scanStoreNames.catalog].get(entry.isbn13);
            bookRequest.onsuccess = () => {
              const book = bookRequest.result as ScanCatalogBook | undefined;
              if (!book) {
                return;
              }

              stores[scanStoreNames.catalog].put({
                ...book,
                qtyAvailable: Math.max(0, book.qtyAvailable - (session.mode === 'AvailableNow' ? 1 : 0)),
                qtyAnnounced: Math.max(0, book.qtyAnnounced - (session.mode === 'NextFair' ? 1 : 0)),
                updatedAt: new Date().toISOString(),
              });
            };
          }
        };
      },
    );

    return updated;
  }

  async completeOutboxRemoval(clientGestureId: string): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    const updated: ScanOutboxEntry = {
      ...entry,
      status: 'Removed',
      removalRequested: false,
      removalError: null,
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
      lastFailureKind: null,
    };
    await this.putOutboxEntry(updated);
    return updated;
  }

  async rejectOutboxRemoval(
    clientGestureId: string,
    errorMessage: string,
  ): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }
    if (!entry.removalRequested) {
      return entry;
    }

    const session = await this.getSession();
    const currentCounts = session?.clientSessionId === entry.clientSessionId
      ? await this.getSessionCounts(session.clientSessionId)
      : null;
    const updated: ScanOutboxEntry = {
      ...entry,
      removalRequested: false,
      removalError: errorMessage,
      lastError: errorMessage,
      lastFailureKind: 'permanent',
    };
    await this.runTransaction(
      [scanStoreNames.outbox, scanStoreNames.catalog, scanStoreNames.session],
      'readwrite',
      stores => {
        stores[scanStoreNames.outbox].put(updated);
        const sessionRequest = stores[scanStoreNames.session].get('active-session');
        sessionRequest.onsuccess = () => {
          const rawSession = sessionRequest.result as RawScanSessionRecord | undefined;
          if (rawSession && currentCounts &&
              normalizeSession(rawSession).clientSessionId === entry.clientSessionId) {
            stores[scanStoreNames.session].put({
              ...rawSession,
              counts: {
                ...currentCounts,
                scannedCount: currentCounts.scannedCount + 1,
                keptCount: currentCounts.keptCount + (entry.kept ? 1 : 0),
                rejectedCount: currentCounts.rejectedCount + (entry.kept ? 0 : 1),
                heldForManualRequestCount: currentCounts.heldForManualRequestCount +
                  (entry.manualRequestOutcome === 'Held' ? 1 : 0),
                manualRequestMissedIsbns: entry.manualRequestOutcome === 'Missed'
                  ? [...new Set([...currentCounts.manualRequestMissedIsbns, entry.isbn13])]
                  : currentCounts.manualRequestMissedIsbns,
              },
            });
          }
        };

        if (entry.catalogApplied && entry.kept && entry.manualRequestOutcome !== 'Held' && session) {
          const bookRequest = stores[scanStoreNames.catalog].get(entry.isbn13);
          bookRequest.onsuccess = () => {
            const book = bookRequest.result as ScanCatalogBook | undefined;
            if (!book) {
              return;
            }

            stores[scanStoreNames.catalog].put({
              ...book,
              qtyAvailable: book.qtyAvailable + (session.mode === 'AvailableNow' ? 1 : 0),
              qtyAnnounced: book.qtyAnnounced + (session.mode === 'NextFair' ? 1 : 0),
              updatedAt: new Date().toISOString(),
            });
          };
        }
      },
    );
    return updated;
  }

  async deleteSessionScanHistory(clientSessionId: string): Promise<void> {
    const entries = await this.listOutboxEntries();
    const history = entries.filter(entry =>
      entry.clientSessionId === clientSessionId &&
      (entry.status === 'Synced' || entry.status === 'Removed' || entry.status === 'CancelledLocal'));
    for (const entry of history) {
      await this.deleteOutboxEntry(entry.clientGestureId);
    }
  }

  async listSaleOutboxEntries(): Promise<ScanSaleOutboxEntry[]> {
    const entries = await this.runRequest<ScanSaleOutboxEntry[]>(
      scanStoreNames.sales,
      'readonly',
      store => store.getAll(),
    ) ?? [];

    return entries.sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.clientGestureId.localeCompare(right.clientGestureId));
  }

  async listRareSaleOutboxEntries(): Promise<ScanRareSaleOutboxEntry[]> {
    const entries = await this.runRequest<ScanRareSaleOutboxEntry[]>(
      scanStoreNames.rareSales,
      'readonly',
      store => store.getAll(),
    ) ?? [];

    return entries.sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.clientGestureId.localeCompare(right.clientGestureId));
  }

  async putPassageAssociation(entry: ScanPassageAssociationEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.passageAssociations,
      'readwrite',
      store => store.put(entry),
    );
  }

  async listPassageAssociations(): Promise<ScanPassageAssociationEntry[]> {
    const entries = await this.runRequest<ScanPassageAssociationEntry[]>(
      scanStoreNames.passageAssociations,
      'readonly',
      store => store.getAll(),
    ) ?? [];

    return entries.sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.checkoutPassageId.localeCompare(right.checkoutPassageId));
  }

  async markPassageAssociationAttempt(
    checkoutPassageId: string,
    patch: Partial<Pick<ScanPassageAssociationEntry,
      'lastAttemptAt' | 'lastError' | 'lastFailureKind' | 'status'>>,
  ): Promise<ScanPassageAssociationEntry> {
    const entry = await this.runRequest<ScanPassageAssociationEntry | undefined>(
      scanStoreNames.passageAssociations,
      'readonly',
      store => store.get(checkoutPassageId),
    );
    if (!entry) {
      throw new Error(`Unknown passage association: ${checkoutPassageId}`);
    }

    const updated: ScanPassageAssociationEntry = {
      ...entry,
      ...patch,
      attemptCount: entry.attemptCount + 1,
    };
    await this.putPassageAssociation(updated);
    return updated;
  }

  async deletePassageAssociation(checkoutPassageId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.passageAssociations,
      'readwrite',
      store => store.delete(checkoutPassageId),
    );
  }

  async listTransmittableOutboxEntries(): Promise<ScanOutboxEntry[]> {
    const entries = await this.listOutboxEntries();
    return entries.filter(entry =>
      entry.status === 'Kept' || entry.status === 'Rejected' ||
      (entry.status === 'Synced' && entry.removalRequested === true));
  }

  async listSetAsideOutboxEntries(): Promise<ScanOutboxEntry[]> {
    const entries = await this.listOutboxEntries();
    return entries.filter(entry =>
      entry.status === 'NeedsDecision' ||
      entry.status === 'NeedsReattach' ||
      entry.status === 'RejectedByServer');
  }

  async getOutboxCounts(clientSessionId: string): Promise<{
    pendingDecisionCount: number;
    pendingTransmissionCount: number;
  }> {
    const [entries, sales, rareSales, passageAssociations] = await Promise.all([
      this.listOutboxEntries(),
      this.listSaleOutboxEntries(),
      this.listRareSaleOutboxEntries(),
      this.listPassageAssociations(),
    ]);
    return {
      pendingDecisionCount: entries.filter(entry =>
        entry.clientSessionId === clientSessionId &&
        (entry.status === 'Pending' || entry.status === 'NeedsDecision')).length,
      pendingTransmissionCount:
        entries.filter(entry =>
          entry.clientSessionId === clientSessionId &&
          (entry.status === 'Kept' || entry.status === 'Rejected' ||
            (entry.status === 'Synced' && entry.removalRequested === true))).length +
        sales.filter(entry => (entry.status ?? 'Pending') !== 'Quarantined').length +
        rareSales.filter(entry => (entry.status ?? 'Pending') !== 'Quarantined').length +
        passageAssociations.filter(entry => entry.status === 'Pending').length,
    };
  }

  async getSessionCounts(clientSessionId: string): Promise<ScanSessionCounts> {
    const session = await this.getSession();
    if (session?.clientSessionId === clientSessionId && session.counts) {
      return normalizeSessionCounts(session.counts);
    }

    const entries = await this.listOutboxEntries();
    const sessionEntries = entries.filter(entry => entry.clientSessionId === clientSessionId);
    return {
      scannedCount: sessionEntries.filter(entry =>
        entry.status !== 'CancelledLocal' && entry.status !== 'Removed' && !entry.removalRequested).length,
      keptCount: sessionEntries.filter(entry =>
        (entry.status === 'Kept' || entry.status === 'Synced') && entry.kept === true &&
        !entry.removalRequested).length,
      rejectedCount: sessionEntries.filter(entry =>
        (entry.status === 'Rejected' || entry.status === 'Synced') && entry.kept === false &&
        !entry.removalRequested).length,
      heldForManualRequestCount: sessionEntries.filter(entry =>
        entry.manualRequestOutcome === 'Held' && !entry.removalRequested).length,
      manualRequestMissedIsbns: [...new Set(sessionEntries
        .filter(entry => entry.manualRequestOutcome === 'Missed' && !entry.removalRequested)
        .map(entry => entry.isbn13))],
    };
  }

  async recordManualRequestOutcome(
    clientGestureId: string,
    outcome: NonNullable<ScanOutboxEntry['manualRequestOutcome']>,
  ): Promise<void> {
    await this.runTransaction(
      [scanStoreNames.outbox, scanStoreNames.session],
      'readwrite',
      stores => {
        const outbox = stores[scanStoreNames.outbox];
        const sessions = stores[scanStoreNames.session];
        const entryRequest = outbox.get(clientGestureId);
        entryRequest.onsuccess = () => {
          const rawEntry = entryRequest.result as LegacyScanOutboxEntry | undefined;
          if (!rawEntry) {
            return;
          }

          const entry = migrateLegacyScanOutboxEntry(rawEntry);
          if (entry.manualRequestOutcome) {
            return;
          }

          const sessionRequest = sessions.get('active-session');
          sessionRequest.onsuccess = () => {
            outbox.put({...entry, manualRequestOutcome: outcome});

            const rawSession = sessionRequest.result as RawScanSessionRecord | undefined;
            if (!rawSession || normalizeSession(rawSession).clientSessionId !== entry.clientSessionId) {
              return;
            }

            // A removal may have been requested while this scan was syncing.
            // Keep the outcome for later restoration if the server rejects the
            // removal, but do not add it back to the session counters now.
            if (entry.removalRequested) {
              return;
            }

            const currentCounts = normalizeSessionCounts(normalizeSession(rawSession).counts);
            const counts: ScanSessionCounts = outcome === 'Held'
              ? {
                ...currentCounts,
                heldForManualRequestCount: currentCounts.heldForManualRequestCount + 1,
              }
              : {
                ...currentCounts,
                manualRequestMissedIsbns: [...new Set([
                  ...currentCounts.manualRequestMissedIsbns,
                  entry.isbn13,
                ])],
              };
            sessions.put({...rawSession, counts});
          };
        };
      },
    );
  }

  async countBlockingOutboxEntries(): Promise<number> {
    const [entries, sales, rareSales, passageAssociations] = await Promise.all([
      this.listOutboxEntries(),
      this.listSaleOutboxEntries(),
      this.listRareSaleOutboxEntries(),
      this.listPassageAssociations(),
    ]);
    return entries.filter(isBlockingScanEntry).length +
      sales.filter(entry => {
        const status = entry.status ?? 'Pending';
        return status !== 'Quarantined' && status !== 'Synced';
      }).length +
      rareSales.filter(entry => (entry.status ?? 'Pending') !== 'Quarantined').length +
      passageAssociations.filter(entry => entry.status === 'Pending').length;
  }

  async countBlockingOutboxEntriesForSession(clientSessionId: string): Promise<number> {
    const [entries, rareSales] = await Promise.all([
      this.listOutboxEntries(),
      this.listRareSaleOutboxEntries(),
    ]);
    return entries.filter(entry =>
      entry.clientSessionId === clientSessionId && isBlockingScanEntry(entry)).length +
      rareSales.filter(entry =>
        entry.clientSessionId === clientSessionId &&
        (entry.status ?? 'Pending') !== 'Quarantined').length;
  }

  async countQuarantinedOutboxEntries(): Promise<number> {
    const [entries, sales, rareSales, passageAssociations] = await Promise.all([
      this.listOutboxEntries(),
      this.listSaleOutboxEntries(),
      this.listRareSaleOutboxEntries(),
      this.listPassageAssociations(),
    ]);
    return entries.filter(entry => entry.status === 'RejectedByServer').length +
      sales.filter(entry => entry.status === 'Quarantined').length +
      rareSales.filter(entry => entry.status === 'Quarantined').length +
      passageAssociations.filter(entry => entry.status === 'Quarantined').length;
  }

  async orphanPendingOutboxEntriesFromOtherSessions(clientSessionId: string): Promise<number> {
    const entries = await this.listOutboxEntries();
    const orphanedEntries = entries.filter(entry =>
      entry.status === 'Pending' && entry.clientSessionId !== clientSessionId);

    for (const entry of orphanedEntries) {
      await this.putOutboxEntry({
        ...entry,
        status: 'NeedsDecision',
        setAsideReason: 'undecided',
        lastError: 'Livre sans décision provenant d’une session précédente.',
      });
      this.trackGestureSetAside(entry, 'undecided');
    }

    return orphanedEntries.length;
  }

  async setAsidePendingOutboxEntriesForSession(
    clientSessionId: string,
    errorMessage: string,
  ): Promise<number> {
    const entries = (await this.listOutboxEntries()).filter(entry =>
      entry.clientSessionId === clientSessionId && entry.status === 'Pending');
    if (entries.length === 0) {
      return 0;
    }

    await this.runTransaction(
      [scanStoreNames.outbox],
      'readwrite',
      stores => {
        for (const entry of entries) {
          stores[scanStoreNames.outbox].put({
            ...entry,
            status: 'NeedsDecision',
            setAsideReason: 'undecided',
            lastError: errorMessage,
          } satisfies ScanOutboxEntry);
        }
      },
    );
    for (const entry of entries) {
      this.trackGestureSetAside(entry, 'undecided');
    }
    return entries.length;
  }

  async setAsideOutboxEntriesForSession(
    clientSessionId: string,
    errorMessage: string,
  ): Promise<number> {
    const entries = (await this.listOutboxEntries()).filter(entry =>
      entry.clientSessionId === clientSessionId &&
      (entry.status === 'Pending' || entry.status === 'Kept' || entry.status === 'Rejected'));
    if (entries.length === 0) {
      return 0;
    }

    await this.runTransaction(
      [scanStoreNames.outbox],
      'readwrite',
      stores => {
        for (const entry of entries) {
          stores[scanStoreNames.outbox].put({
            ...entry,
            status: 'NeedsReattach',
            setAsideReason: 'other-volunteer',
            lastError: errorMessage,
          } satisfies ScanOutboxEntry);
        }
      },
    );
    for (const entry of entries) {
      this.trackGestureSetAside(entry, 'other-volunteer');
    }
    return entries.length;
  }

  async orphanBlockingOutboxEntriesForSession(
    clientSessionId: string,
    errorMessage: string,
  ): Promise<number> {
    const entries = (await this.listOutboxEntries())
      .filter(entry =>
        entry.clientSessionId === clientSessionId && isBlockingScanEntry(entry));
    if (entries.length === 0) {
      return 0;
    }

    await this.runTransaction(
      [scanStoreNames.outbox],
      'readwrite',
      stores => {
        for (const entry of entries) {
          stores[scanStoreNames.outbox].put({
            ...entry,
            status: 'NeedsReattach',
            setAsideReason: 'other-volunteer',
            lastError: errorMessage,
          } satisfies ScanOutboxEntry);
        }
      },
    );

    for (const entry of entries) {
      this.trackGestureSetAside(entry, 'other-volunteer');
    }

    return entries.length;
  }

  async orphanOutboxEntry(clientGestureId: string, errorMessage: string): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    const updated = {
      ...entry,
      status: 'NeedsReattach' as const,
      setAsideReason: 'no-session' as const,
      lastError: errorMessage,
    };
    await this.putOutboxEntry(updated);
    this.trackGestureSetAside(entry, 'no-session');
    return updated;
  }

  async countOrphanedOutboxEntries(): Promise<number> {
    const entries = await this.listOutboxEntries();
    return entries.filter(entry =>
      entry.status === 'NeedsDecision' || entry.status === 'NeedsReattach').length;
  }

  async quarantineOutboxEntry(
    clientGestureId: string,
    errorMessage: string,
  ): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    const updated = {
      ...entry,
      status: 'RejectedByServer' as const,
      setAsideReason: 'server-refused' as const,
      lastError: errorMessage,
    };
    await this.putOutboxEntry(updated);
    this.trackGestureSetAside(entry, 'server-refused');
    return updated;
  }

  async decideOutboxEntry(
    clientGestureId: string,
    kept: boolean,
    mode: 'AvailableNow' | 'NextFair',
  ): Promise<ScanOutboxEntry> {
    const database = await this.getDatabase();

    return new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction(
          [scanStoreNames.outbox, scanStoreNames.catalog],
          'readwrite',
        );
      } catch (error: unknown) {
        reject(this.handleClosedDatabase(database, error));
        return;
      }
      const outbox = transaction.objectStore(scanStoreNames.outbox);
      const catalog = transaction.objectStore(scanStoreNames.catalog);
      let updatedEntry: ScanOutboxEntry | null = null;
      let settled = false;

      const fail = (error: unknown): void => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };

      const entryRequest = outbox.get(clientGestureId);
      entryRequest.onsuccess = () => {
        const entry = entryRequest.result as ScanOutboxEntry | undefined;
        if (!entry) {
          fail(new Error(`Unknown scan gesture: ${clientGestureId}`));
          return;
        }

        if (entry.status !== 'Pending' && entry.status !== 'NeedsDecision') {
          updatedEntry = entry;
          return;
        }

        updatedEntry = {
          ...entry,
          status: kept ? 'Kept' : 'Rejected',
          kept,
          catalogApplied: entry.catalogApplied,
          setAsideReason: null,
          lastError: null,
        };

        if (!kept || entry.catalogApplied) {
          outbox.put(updatedEntry);
          return;
        }

        const bookRequest = catalog.get(entry.isbn13);
        bookRequest.onsuccess = () => {
          const currentBook = bookRequest.result as ScanCatalogBook | undefined;
          const baseBook: ScanCatalogBook = currentBook ?? {
            isbn13: entry.isbn13,
            title: null,
            authors: null,
            workId: null,
            qtyAvailable: 0,
            qtyAnnounced: 0,
            salesCount: 0,
            isWanted: false,
            isManuallyRequested: false,
            isRare: false,
            updatedAt: entry.occurredAt,
          };
          const nextBook: ScanCatalogBook = {
            ...baseBook,
            qtyAvailable: mode === 'AvailableNow'
              ? baseBook.qtyAvailable + 1
              : baseBook.qtyAvailable,
            qtyAnnounced: mode === 'NextFair'
              ? baseBook.qtyAnnounced + 1
              : baseBook.qtyAnnounced,
            updatedAt: entry.occurredAt,
          };
          updatedEntry = {...updatedEntry!, catalogApplied: true};
          catalog.put(nextBook);
          outbox.put(updatedEntry);
        };
        bookRequest.onerror = () => fail(
          bookRequest.error ?? new Error('Unable to read the local catalog.'),
        );
      };
      entryRequest.onerror = () => fail(
        entryRequest.error ?? new Error('Unable to read the local outbox.'),
      );
      transaction.oncomplete = () => {
        if (!settled && updatedEntry) {
          settled = true;
          resolve(updatedEntry);
        }
      };
      transaction.onerror = () => fail(
        transaction.error ?? new Error('IndexedDB transaction failed.'),
      );
      transaction.onabort = () => fail(
        transaction.error ?? new Error('IndexedDB transaction aborted.'),
      );
    });
  }

  async cancelPendingOutboxEntry(clientGestureId: string): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    if (entry.status !== 'Pending') {
      return entry;
    }

    const updated: ScanOutboxEntry = {
      ...entry,
      status: 'CancelledLocal',
    };
    await this.putOutboxEntry(updated);
    return updated;
  }

  async reattachOutboxEntry(
    clientGestureId: string,
    clientSessionId: string,
  ): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    if (entry.status === 'Pending' || entry.status === 'NeedsDecision') {
      const updated = {...entry, clientSessionId};
      await this.putOutboxEntry(updated);
      return updated;
    }

    if (entry.status !== 'NeedsReattach') {
      return entry;
    }

    const updated: ScanOutboxEntry = {
      ...entry,
      clientSessionId,
      status: entry.kept === true ? 'Kept' : 'Rejected',
      setAsideReason: null,
      lastError: null,
      lastAttemptAt: null,
      lastFailureKind: null,
    };
    await this.putOutboxEntry(updated);
    return updated;
  }

  async retryOutboxEntry(clientGestureId: string): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    if (entry.status !== 'RejectedByServer') {
      return entry;
    }

    const updated: ScanOutboxEntry = {
      ...entry,
      status: entry.kept === true ? 'Kept' : 'Rejected',
      setAsideReason: null,
      lastError: null,
      lastAttemptAt: null,
      lastFailureKind: null,
    };
    await this.putOutboxEntry(updated);
    return updated;
  }

  private trackGestureSetAside(entry: ScanOutboxEntry, setAsideReason: ScanSetAsideReason): void {
    this.telemetry.trackEvent('scan_gesture_set_aside', {
      setAsideReason,
      isbn13: entry.isbn13,
      clientGestureId: entry.clientGestureId,
    });
  }

  async markOutboxAttempt(
    clientGestureId: string,
    attemptedAt: string,
    errorMessage: string | null,
    failureKind: ScanFailureKind | null = null,
  ): Promise<ScanOutboxEntry> {
    const entry = await this.getOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown scan gesture: ${clientGestureId}`);
    }

    const updated: ScanOutboxEntry = {
      ...entry,
      attemptCount: entry.attemptCount + 1,
      lastAttemptAt: attemptedAt,
      lastError: errorMessage,
      lastFailureKind: failureKind,
    };
    await this.putOutboxEntry(updated);
    return updated;
  }

  async markSaleAttempt(
    clientGestureId: string,
    attemptedAt: string,
    errorMessage: string | null,
    failureKind: ScanFailureKind | null = null,
  ): Promise<ScanSaleOutboxEntry> {
    const entry = await this.getSaleOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown sale gesture: ${clientGestureId}`);
    }

    const updated: ScanSaleOutboxEntry = {
      ...entry,
      status: entry.status === 'Sending' && errorMessage ? 'Pending' : entry.status,
      attemptCount: entry.attemptCount + 1,
      lastAttemptAt: attemptedAt,
      lastError: errorMessage,
      lastFailureKind: failureKind,
    };
    await this.putSaleOutboxEntry(updated);
    return updated;
  }

  async beginSaleTransmission(
    clientGestureId: string,
    startedAt: string,
  ): Promise<boolean> {
    let shouldSend = false;
    await this.runTransaction([scanStoreNames.sales], 'readwrite', stores => {
      const request = stores[scanStoreNames.sales].get(clientGestureId);
      request.onsuccess = () => {
        const entry = request.result as ScanSaleOutboxEntry | undefined;
        if (!entry) {
          return;
        }

        const status = entry.status ?? 'Pending';
        if (status === 'Pending') {
          stores[scanStoreNames.sales].put({
            ...entry,
            status: 'Sending',
            lastAttemptAt: startedAt,
            lastError: null,
            lastFailureKind: null,
          });
          shouldSend = true;
        } else if (status === 'Cancelled') {
          shouldSend = true;
        } else if (status === 'Sending') {
          const lastStartedAt = Date.parse(entry.lastAttemptAt ?? '');
          const currentTime = Date.parse(startedAt);
          if (!Number.isFinite(lastStartedAt) || currentTime - lastStartedAt >= SALE_SEND_LEASE_MS) {
            stores[scanStoreNames.sales].put({...entry, lastAttemptAt: startedAt});
            shouldSend = true;
          }
        }
      };
    });

    return shouldSend;
  }

  async completeSaleTransmission(
    clientGestureId: string,
    response: ScanSaleResponse,
    completedAt: string,
  ): Promise<'synced' | 'cancelled' | 'missing'> {
    let outcome: 'synced' | 'cancelled' | 'missing' = 'missing';
    await this.runTransaction([scanStoreNames.sales, scanStoreNames.catalog], 'readwrite', stores => {
      const request = stores[scanStoreNames.sales].get(clientGestureId);
      request.onsuccess = () => {
        const entry = request.result as ScanSaleOutboxEntry | undefined;
        if (!entry) {
          return;
        }

        const wasCancelled = entry.status === 'Cancelled' || entry.status === 'VoidPending';
        stores[scanStoreNames.sales].put({
          ...entry,
          status: wasCancelled ? 'VoidPending' : 'Synced',
          saleMovementId: response.saleMovementId,
          lastAttemptAt: completedAt,
          lastError: null,
          lastFailureKind: null,
        });
        outcome = wasCancelled ? 'cancelled' : 'synced';

        if (!wasCancelled) {
          const salesRequest = stores[scanStoreNames.sales].getAll();
          salesRequest.onsuccess = () => {
            const relatedSales = (salesRequest.result as ScanSaleOutboxEntry[])
              .filter(sale => sale.isbn13 === response.isbn13);
            const projection = projectSaleCounters(
              response.qtyAvailable,
              response.salesCount,
              relatedSales,
            );
            const bookRequest = stores[scanStoreNames.catalog].get(response.isbn13);
            bookRequest.onsuccess = () => {
              const book = bookRequest.result as ScanCatalogBook | undefined;
              if (!book) {
                return;
              }

              stores[scanStoreNames.catalog].put({
                ...book,
                ...projection,
                updatedAt: completedAt,
              });
            };
          };
        }
      };
    });

    return outcome;
  }

  async completeSaleCorrection(
    clientGestureId: string,
    response: ScanSaleVoidResponse,
    completedAt: string,
  ): Promise<boolean> {
    let completed = false;
    await this.runTransaction([scanStoreNames.sales, scanStoreNames.catalog], 'readwrite', stores => {
      const request = stores[scanStoreNames.sales].get(clientGestureId);
      request.onsuccess = () => {
        const entry = request.result as ScanSaleOutboxEntry | undefined;
        if (!entry) {
          return;
        }

        stores[scanStoreNames.sales].delete(clientGestureId);
        const salesRequest = stores[scanStoreNames.sales].getAll();
        salesRequest.onsuccess = () => {
          const relatedSales = (salesRequest.result as ScanSaleOutboxEntry[])
            .filter(sale => sale.isbn13 === response.isbn13);
          const projection = projectSaleCounters(
            response.qtyAvailable,
            response.salesCount,
            relatedSales,
          );
          const bookRequest = stores[scanStoreNames.catalog].get(response.isbn13);
          bookRequest.onsuccess = () => {
            const book = bookRequest.result as ScanCatalogBook | undefined;
            if (book) {
              stores[scanStoreNames.catalog].put({
                ...book,
                ...projection,
                updatedAt: completedAt,
              });
            }
            completed = true;
          };
        };
      };
    });

    return completed;
  }

  async ensureSaleVoidClientGestureId(clientGestureId: string): Promise<string | null> {
    let correctionGestureId: string | null = null;
    await this.runTransaction([scanStoreNames.sales], 'readwrite', stores => {
      const request = stores[scanStoreNames.sales].get(clientGestureId);
      request.onsuccess = () => {
        const entry = request.result as ScanSaleOutboxEntry | undefined;
        if (!entry) {
          return;
        }

        correctionGestureId = entry.voidClientGestureId ?? createScanClientId();
        if (!entry.voidClientGestureId) {
          stores[scanStoreNames.sales].put({
            ...entry,
            voidClientGestureId: correctionGestureId,
          });
        }
      };
    });

    return correctionGestureId;
  }

  async cancelSaleOutboxEntries(
    clientGestureIds: readonly string[],
  ): Promise<ScanSaleCancellationSummary> {
    const requestedIds = new Set(clientGestureIds);
    let localCancelledCount = 0;
    let correctionQueuedCount = 0;
    await this.runTransaction(
      [scanStoreNames.sales, scanStoreNames.catalog],
      'readwrite',
      stores => {
        const request = stores[scanStoreNames.sales].getAll();
        request.onsuccess = () => {
          const entries = (request.result as ScanSaleOutboxEntry[])
            .filter(entry => requestedIds.has(entry.clientGestureId));
          const toRestore: ScanSaleOutboxEntry[] = [];

          for (const entry of entries) {
            const status = entry.status ?? 'Pending';
            if (status === 'Pending') {
              stores[scanStoreNames.sales].delete(entry.clientGestureId);
              localCancelledCount += 1;
              toRestore.push(entry);
            } else if (status === 'Sending') {
              stores[scanStoreNames.sales].put({
                ...entry,
                status: 'Cancelled',
                voidClientGestureId: entry.voidClientGestureId ?? createScanClientId(),
                lastError: null,
                lastFailureKind: null,
              });
              correctionQueuedCount += 1;
              toRestore.push(entry);
            } else if (status === 'Synced') {
              stores[scanStoreNames.sales].put({
                ...entry,
                status: entry.saleMovementId ? 'VoidPending' : 'Cancelled',
                voidClientGestureId: entry.voidClientGestureId ?? createScanClientId(),
                lastError: null,
                lastFailureKind: null,
              });
              correctionQueuedCount += 1;
              toRestore.push(entry);
            }
          }

          const entriesByIsbn = new Map<string, ScanSaleOutboxEntry[]>();
          for (const entry of toRestore) {
            const group = entriesByIsbn.get(entry.isbn13) ?? [];
            group.push(entry);
            entriesByIsbn.set(entry.isbn13, group);
          }

          for (const [isbn13, cancelledEntries] of entriesByIsbn) {
            const bookRequest = stores[scanStoreNames.catalog].get(isbn13);
            bookRequest.onsuccess = () => {
              const book = bookRequest.result as ScanCatalogBook | undefined;
              if (!book) {
                return;
              }

              const cancelledQuantity = cancelledEntries.reduce(
                (sum, entry) => sum + entry.quantity,
                0,
              );

              stores[scanStoreNames.catalog].put({
                ...book,
                qtyAvailable: Math.max(0, book.qtyAvailable + cancelledQuantity),
                salesCount: Math.max(0, book.salesCount - cancelledQuantity),
                updatedAt: new Date().toISOString(),
              });
            };
          }
        };
      },
    );

    return {localCancelledCount, correctionQueuedCount};
  }

  async quarantineSaleOutboxEntry(
    clientGestureId: string,
    errorMessage: string,
  ): Promise<ScanSaleOutboxEntry> {
    const entry = await this.getSaleOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown sale gesture: ${clientGestureId}`);
    }

    const updated: ScanSaleOutboxEntry = {
      ...entry,
      status: 'Quarantined',
      lastError: errorMessage,
    };
    await this.putSaleOutboxEntry(updated);
    return updated;
  }

  async getRareSaleOutboxEntry(clientGestureId: string): Promise<ScanRareSaleOutboxEntry | null> {
    return await this.runRequest<ScanRareSaleOutboxEntry | undefined>(
      scanStoreNames.rareSales,
      'readonly',
      store => store.get(clientGestureId),
    ) ?? null;
  }

  async markRareSaleAttempt(
    clientGestureId: string,
    attemptedAt: string,
    errorMessage: string | null,
    failureKind: ScanFailureKind | null = null,
  ): Promise<ScanRareSaleOutboxEntry> {
    const entry = await this.getRareSaleOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown rare sale gesture: ${clientGestureId}`);
    }

    const updated: ScanRareSaleOutboxEntry = {
      ...entry,
      attemptCount: entry.attemptCount + 1,
      lastAttemptAt: attemptedAt,
      lastError: errorMessage,
      lastFailureKind: failureKind,
    };
    await this.putRareSaleOutboxEntry(updated);
    return updated;
  }

  async quarantineRareSaleOutboxEntry(
    clientGestureId: string,
    errorMessage: string,
  ): Promise<ScanRareSaleOutboxEntry> {
    const entry = await this.getRareSaleOutboxEntry(clientGestureId);
    if (!entry) {
      throw new Error(`Unknown rare sale gesture: ${clientGestureId}`);
    }

    const updated: ScanRareSaleOutboxEntry = {
      ...entry,
      status: 'Quarantined',
      lastError: errorMessage,
    };
    await this.putRareSaleOutboxEntry(updated);
    return updated;
  }

  async getSaleOutboxEntry(clientGestureId: string): Promise<ScanSaleOutboxEntry | null> {
    return await this.runRequest<ScanSaleOutboxEntry | undefined>(
      scanStoreNames.sales,
      'readonly',
      store => store.get(clientGestureId),
    ) ?? null;
  }

  async deleteOutboxEntry(clientGestureId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.outbox,
      'readwrite',
      store => store.delete(clientGestureId),
    );
  }

  async deleteSaleOutboxEntry(clientGestureId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.sales,
      'readwrite',
      store => store.delete(clientGestureId),
    );
  }

  async deleteRareSaleOutboxEntry(clientGestureId: string): Promise<void> {
    await this.runRequest(
      scanStoreNames.rareSales,
      'readwrite',
      store => store.delete(clientGestureId),
    );
  }

  async completeRareSaleOutboxEntry(
    clientGestureId: string,
  ): Promise<'completed' | 'cancelled' | 'missing'> {
    const database = await this.getDatabase();

    return await new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction(scanStoreNames.rareSales, 'readwrite');
      } catch (error: unknown) {
        reject(this.handleClosedDatabase(database, error));
        return;
      }

      const store = transaction.objectStore(scanStoreNames.rareSales);
      let outcome: 'completed' | 'cancelled' | 'missing' = 'missing';
      let settled = false;
      const fail = (error: unknown): void => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };

      const request = store.get(clientGestureId);
      request.onsuccess = () => {
        const entry = request.result as ScanRareSaleOutboxEntry | undefined;
        if (!entry) {
          outcome = 'missing';
        } else if ((entry.status ?? 'Pending') === 'Cancelled') {
          outcome = 'cancelled';
        } else {
          store.delete(clientGestureId);
          outcome = 'completed';
        }
      };
      request.onerror = () => fail(request.error ?? new Error('IndexedDB request failed.'));
      transaction.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(outcome);
        }
      };
      transaction.onerror = () => fail(
        transaction.error ?? new Error('IndexedDB transaction failed.'),
      );
      transaction.onabort = () => fail(
        transaction.error ?? new Error('IndexedDB transaction aborted.'),
      );
    });
  }

  async restoreRareBookAfterPendingSale(
    entry: ScanRareSaleOutboxEntry,
    book: ScanRareBook,
  ): Promise<void> {
    await this.runTransaction(
      [scanStoreNames.rareSales, scanStoreNames.rareBooks],
      'readwrite',
      stores => {
        stores[scanStoreNames.rareSales].put({
          ...entry,
          status: 'Cancelled',
          lastError: null,
          lastFailureKind: null,
        });
        stores[scanStoreNames.rareBooks].put(book);
      },
    );
  }
  private async putSessionRecord(record: object & {key: string}): Promise<void> {
    await this.runRequest(
      scanStoreNames.session,
      'readwrite',
      store => store.put(record),
    );
  }

  private async putOutboxEntry(entry: ScanOutboxEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.outbox,
      'readwrite',
      store => store.put(entry),
    );
  }

  private async putSaleOutboxEntry(entry: ScanSaleOutboxEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.sales,
      'readwrite',
      store => store.put(entry),
    );
  }

  private async putRareSaleOutboxEntry(entry: ScanRareSaleOutboxEntry): Promise<void> {
    await this.runRequest(
      scanStoreNames.rareSales,
      'readwrite',
      store => store.put(entry),
    );
  }

  private getDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) {
      return this.databasePromise;
    }

    const opening = this.openDatabase();
    this.databasePromise = opening;
    void opening.catch(() => {
      if (this.databasePromise === opening) {
        this.databasePromise = null;
      }
    });
    return opening;
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new ScanLocalStoreError(
        'unavailable',
        'Le stockage local est indisponible dans ce navigateur.',
      ));
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(scanDatabaseName, scanDatabaseVersion);
      let settled = false;

      const fail = (error: unknown): void => {
        if (settled) {
          return;
        }

        settled = true;
        reject(error instanceof ScanLocalStoreError
          ? error
          : new ScanLocalStoreError(
            'unavailable',
            'Le stockage local est indisponible dans ce navigateur.',
          ));
      };

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const database = request.result;
        if (!database.objectStoreNames.contains(scanStoreNames.catalog)) {
          database.createObjectStore(scanStoreNames.catalog, {keyPath: 'isbn13'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.outbox)) {
          database.createObjectStore(scanStoreNames.outbox, {keyPath: 'clientGestureId'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.sales)) {
          database.createObjectStore(scanStoreNames.sales, {keyPath: 'clientGestureId'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.session)) {
          database.createObjectStore(scanStoreNames.session, {keyPath: 'key'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.rareBooks)) {
          database.createObjectStore(scanStoreNames.rareBooks, {keyPath: 'clientId'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.rarePhotoQueue)) {
          database.createObjectStore(scanStoreNames.rarePhotoQueue, {keyPath: 'queueId'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.rareSales)) {
          database.createObjectStore(scanStoreNames.rareSales, {keyPath: 'clientGestureId'});
        }
        if (!database.objectStoreNames.contains(scanStoreNames.media)) {
          const media = database.createObjectStore(scanStoreNames.media, {keyPath: 'id'});
          media.createIndex('gtins', 'gtins', {multiEntry: true});
          for (const key of ['reference', 'searchTitle', 'searchArtist', 'searchCatalogueNumber']) media.createIndex(key, key);
        }
        if (!database.objectStoreNames.contains(scanStoreNames.mediaOutbox))
          database.createObjectStore(scanStoreNames.mediaOutbox, {keyPath: 'operationId'});
        if (!database.objectStoreNames.contains(scanStoreNames.passageAssociations)) {
          database.createObjectStore(scanStoreNames.passageAssociations, {keyPath: 'checkoutPassageId'});
        }

        if (request.transaction) {
          forceCatalogResyncForMetadataUpgrade(event.oldVersion, request.transaction);
          forceCatalogResyncForPhysicalFormatUpgrade(event.oldVersion, request.transaction);
        }

        if (event.oldVersion < 3 && database.objectStoreNames.contains(scanStoreNames.outbox)) {
          const outbox = request.transaction?.objectStore(scanStoreNames.outbox);
          if (outbox) {
            const cursorRequest = outbox.openCursor();
            cursorRequest.onsuccess = () => {
              const cursor = cursorRequest.result;
              if (!cursor) {
                return;
              }

              cursor.update(migrateLegacyScanOutboxEntry(cursor.value as LegacyScanOutboxEntry));
              cursor.continue();
            };
          }
        }
      };

      request.onsuccess = () => {
        if (settled) {
          request.result.close();
          return;
        }

        const database = request.result;
        this.database = database;
        database.onversionchange = () => {
          if (this.database === database) {
            this.database = null;
            this.databasePromise = null;
          }
          database.close();
        };
        settled = true;
        resolve(database);
      };
      request.onerror = () => fail(request.error);
      request.onblocked = () => fail(new ScanLocalStoreError(
        'blocked-by-other-instance',
        'La base locale est bloquée par une autre instance. Fermez l’autre onglet puis réessayez.',
      ));
    });
  }

  private async runRequest<T = undefined>(
    storeName: ScanStoreName,
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | undefined> {
    const database = await this.getDatabase();

    return new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction(storeName, mode);
      } catch (error: unknown) {
        reject(this.handleClosedDatabase(database, error));
        return;
      }
      const store = transaction.objectStore(storeName);
      let request: IDBRequest<T>;
      let result: T | undefined;
      let settled = false;

      const fail = (error: unknown): void => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };

      try {
        request = operation(store);
      } catch (error: unknown) {
        fail(error);
        return;
      }

      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => fail(request.error ?? new Error('IndexedDB request failed.'));
      transaction.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      transaction.onerror = () => fail(
        transaction.error ?? new Error('IndexedDB transaction failed.'),
      );
      transaction.onabort = () => fail(
        transaction.error ?? new Error('IndexedDB transaction aborted.'),
      );
    });
  }

  private async runTransaction(
    storeNamesToUse: readonly ScanStoreName[],
    mode: IDBTransactionMode,
    operation: (stores: Record<ScanStoreName, IDBObjectStore>) => void,
  ): Promise<void> {
    const database = await this.getDatabase();

    return new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction([...storeNamesToUse], mode);
      } catch (error: unknown) {
        reject(this.handleClosedDatabase(database, error));
        return;
      }
      const stores = {} as Record<ScanStoreName, IDBObjectStore>;
      for (const storeName of storeNamesToUse) {
        stores[storeName] = transaction.objectStore(storeName);
      }

      let settled = false;
      const fail = (error: unknown): void => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };

      try {
        operation(stores);
      } catch (error: unknown) {
        fail(error);
        return;
      }

      transaction.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      transaction.onerror = () => fail(
        transaction.error ?? new Error('IndexedDB transaction failed.'),
      );
      transaction.onabort = () => fail(
        transaction.error ?? new Error('IndexedDB transaction aborted.'),
      );
    });
  }

  private handleClosedDatabase(database: IDBDatabase, error: unknown): ScanLocalStoreError {
    if (this.database === database) {
      this.database = null;
      this.databasePromise = null;
    }

    try {
      database.close();
    } catch {
      // The connection was already closing or closed.
    }

    const errorName = typeof error === 'object' && error !== null && 'name' in error
      ? (error as {name?: unknown}).name
      : null;
    return errorName === 'InvalidStateError'
      ? new ScanLocalStoreError(
        'closed-by-other-instance',
        'La base locale a été fermée par une autre instance. Fermez l’autre onglet puis réessayez.',
      )
      : new ScanLocalStoreError(
        'unavailable',
        'Le stockage local est indisponible dans ce navigateur.',
      );
  }
}

function sessionCloseRequestKey(clientSessionId: string): string {
  return `close-request:${clientSessionId}`;
}

function isBlockingScanEntry(entry: ScanOutboxEntry): boolean {
  return entry.status === 'Kept' || entry.status === 'Rejected' ||
    (entry.status === 'Synced' && entry.removalRequested === true);
}

interface RawScanSessionRecord {
  key: 'active-session';
  clientSessionId?: string;
  remoteSessionId?: string | null;
  scanSessionId?: string;
  volunteerId?: string | null;
  mode: ScanSessionSnapshot['mode'];
  targetAssoEventsId: string | null;
  startedAt: string;
  lastScanAt: string;
  lastSyncAt: string;
  counts?: Partial<ScanSessionCounts>;
  closeRequested?: boolean;
  closeReason?: ScanSessionSnapshot['closeReason'] | null;
}

interface RawScanSessionCloseRequest {
  key: string;
  clientSessionId?: string;
  remoteSessionId?: string | null;
  scanSessionId?: string;
  volunteerId?: string | null;
  mode: ScanSessionCloseRequest['mode'];
  targetAssoEventsId: string | null;
  closeReason: ScanSessionCloseRequest['closeReason'];
  requestedAt: string;
  startedAt?: string;
}

function normalizeSession(record: RawScanSessionRecord): ScanSessionSnapshot {
  const clientSessionId = record.clientSessionId ?? record.scanSessionId;
  if (!clientSessionId) {
    throw new Error('The local scan session has no client session identifier.');
  }

  return {
    key: 'active-session',
    clientSessionId,
    remoteSessionId: record.remoteSessionId ?? null,
    volunteerId: record.volunteerId ?? null,
    mode: record.mode,
    targetAssoEventsId: record.targetAssoEventsId,
    startedAt: record.startedAt,
    lastScanAt: record.lastScanAt,
    lastSyncAt: record.lastSyncAt,
    ...(record.counts ? {counts: normalizeSessionCounts(record.counts)} : {}),
    closeRequested: record.closeRequested ?? false,
    closeReason: record.closeReason ?? null,
  };
}

function projectSaleCounters(
  qtyAvailable: number,
  salesCount: number,
  sales: readonly ScanSaleOutboxEntry[],
): Pick<ScanCatalogBook, 'qtyAvailable' | 'salesCount'> {
  const pendingQuantity = sales
    .filter(sale => ['Pending', 'Sending'].includes(sale.status ?? 'Pending'))
    .reduce((total, sale) => total + sale.quantity, 0);
  const voidPendingQuantity = sales
    .filter(sale => sale.status === 'Cancelled' || sale.status === 'VoidPending')
    .reduce((total, sale) => total + sale.quantity, 0);

  return {
    qtyAvailable: Math.max(0, qtyAvailable - pendingQuantity + voidPendingQuantity),
    salesCount: Math.max(0, salesCount + pendingQuantity - voidPendingQuantity),
  };
}

function normalizeSessionCounts(counts?: Partial<ScanSessionCounts> | null): ScanSessionCounts {
  return {
    scannedCount: counts?.scannedCount ?? 0,
    keptCount: counts?.keptCount ?? 0,
    rejectedCount: counts?.rejectedCount ?? 0,
    heldForManualRequestCount: counts?.heldForManualRequestCount ?? 0,
    manualRequestMissedIsbns: [...(counts?.manualRequestMissedIsbns ?? [])],
  };
}

function isTimestampAfter(value: string | null | undefined, reference: string): boolean {
  if (!value) {
    return false;
  }
  const timestamp = Date.parse(value);
  const referenceTimestamp = Date.parse(reference);
  return Number.isFinite(timestamp) && Number.isFinite(referenceTimestamp) &&
    timestamp > referenceTimestamp;
}

function normalizeCloseRequest(record: RawScanSessionCloseRequest): ScanSessionCloseRequest {
  const clientSessionId = record.clientSessionId ?? record.scanSessionId;
  if (!clientSessionId) {
    throw new Error('The local close request has no client session identifier.');
  }

  return {
    key: record.key,
    clientSessionId,
    remoteSessionId: record.remoteSessionId ?? null,
    volunteerId: record.volunteerId ?? null,
    mode: record.mode,
    targetAssoEventsId: record.targetAssoEventsId,
    closeReason: record.closeReason,
    requestedAt: record.requestedAt,
    startedAt: record.startedAt,
  };
}

function mediaCacheRecord(item: MediaEdition, localOwnerId?: string) {
  return {...item, localOwnerId, gtins: item.gtins ?? [], searchTitle: item.title.toLowerCase(),
    searchArtist: (item.artist ?? '').toLowerCase(), searchCatalogueNumber: (item.catalogueNumber ?? '').toLowerCase()};
}
