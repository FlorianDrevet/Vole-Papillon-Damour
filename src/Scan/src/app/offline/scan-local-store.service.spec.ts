import {TestBed} from '@angular/core/testing';
import {
  ScanCatalogBook,
  ScanOutboxEntry,
  ScanOutboxStatus,
  ScanSessionCounts,
  ScanSessionSnapshot,
  ScanRareBook,
  ScanRareSaleOutboxEntry,
  ScanPassageAssociationEntry,
  ScanSaleOutboxEntry,
  ScanSaleResponse,
  ScanSaleVoidResponse,
  ScanVolunteerStatisticsRecord,
  scanDatabaseName,
  scanDatabaseVersion,
  scanStoreNames,
} from './scan-offline.model';
import {ScanLocalStoreService} from './scan-local-store.service';
import {clearScanCatalogForTest} from './scan-test.utils';
import {ScanTelemetryService} from './scan-telemetry.service';
import {MediaEdition, MediaKind, MediaScanAction} from '../media/media-scan.model';

describe('ScanLocalStoreService', () => {
  let service: ScanLocalStoreService;
  let telemetry: jasmine.SpyObj<ScanTelemetryService>;

  beforeEach(async () => {
    telemetry = jasmine.createSpyObj<ScanTelemetryService>('ScanTelemetryService', ['trackEvent']);
    TestBed.configureTestingModule({
      providers: [
        ScanLocalStoreService,
        {provide: ScanTelemetryService, useValue: telemetry},
      ],
    });
    service = TestBed.inject(ScanLocalStoreService);
    await clearScanCatalogForTest(service);
    await service.clearRareBookState();
    await service.clearSession();
    await service.clearSessionCloseRequests();

    for (const entry of await service.listOutboxEntries()) {
      await service.deleteOutboxEntry(entry.clientGestureId);
    }
    for (const entry of await service.listSaleOutboxEntries()) {
      await service.deleteSaleOutboxEntry(entry.clientGestureId);
    }
    for (const entry of await service.listPassageAssociations()) {
      await service.deletePassageAssociation(entry.checkoutPassageId);
    }
  });

  it('keeps unsynced media private to its owner and separates cache cursors', async () => {
    const id = crypto.randomUUID();
    const owner = 'owner-' + id;
    const other = 'other-' + id;
    const edition: MediaEdition = {id, reference: 'VPD-M-' + id.replace(/-/g, '').toUpperCase(),
      kind: MediaKind.Dvd, title: 'Private ' + id, releaseYear: null, artist: null, label: null,
      catalogueNumber: null, speed: null, diameter: null, material: null, discCount: 1, publication: 0, quantity: 0};
    const entry = {operationId: id, ownerId: owner, queuedAt: new Date().toISOString(), status: 'pending' as const,
      request: {operationId: id, occurredAt: new Date().toISOString(), action: MediaScanAction.Create}};
    await service.putMediaOutbox(entry, edition);
    expect(await service.searchMediaCache(edition.title, owner)).toEqual([jasmine.objectContaining({id})]);
    expect(await service.searchMediaCache(edition.title, other)).toEqual([]);
    await service.applyMediaCache({items: [edition], removed: [], cursor: '0000000000000001', hasMore: false}, null, owner);
    expect(await service.searchMediaCache(edition.title, other)).toEqual([]);
    expect(await service.getMediaState('media-standard-cache-cursor:' + other)).toBeNull();
    await service.acknowledgeMedia(entry, null);
    await service.applyMediaCache({items: [], removed: [id], cursor: '0000000000000002', hasMore: false}, '0000000000000001', owner);
  });

  it('round-trips session and catalog synchronization state', async () => {
    const session = {
      key: 'active-session' as const,
      clientSessionId: 'session-1',
      remoteSessionId: null,
      volunteerId: 'volunteer-1',
      mode: 'AvailableNow' as const,
      targetAssoEventsId: null,
      startedAt: '2026-09-03T08:00:00.000Z',
      lastScanAt: '2026-09-03T08:01:00.000Z',
      lastSyncAt: '2026-09-03T08:00:00.000Z',
      closeRequested: false,
      closeReason: null,
    };

    await service.saveSession(session);
    await service.saveCatalogSyncState({
      key: 'catalog-sync',
      watermark: '2026-09-03T08:00:00.000Z',
      updatedAt: '2026-09-03T08:00:00.000Z',
      nextFair: null,
    });

    expect(await service.getSession()).toEqual(session);
    expect(await service.getCatalogSyncState()).toEqual({
      key: 'catalog-sync',
      watermark: '2026-09-03T08:00:00.000Z',
      updatedAt: '2026-09-03T08:00:00.000Z',
      nextFair: null,
    });
  });

  it('treats missing manual request counters in an older session as zero', async () => {
    const session: ScanSessionSnapshot = {
      key: 'active-session',
      clientSessionId: 'legacy-session',
      remoteSessionId: null,
      volunteerId: null,
      mode: 'AvailableNow',
      targetAssoEventsId: null,
      startedAt: '2026-09-03T08:00:00.000Z',
      lastScanAt: '2026-09-03T08:01:00.000Z',
      lastSyncAt: '2026-09-03T08:00:00.000Z',
      counts: {scannedCount: 2, keptCount: 1, rejectedCount: 1} as ScanSessionCounts,
    };
    await service.saveSession(session);

    expect(await service.getSessionCounts(session.clientSessionId)).toEqual({
      scannedCount: 2,
      keptCount: 1,
      rejectedCount: 1,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    });
  });

  it('stores manual request outcomes and avoids counting a replay twice', async () => {
    await service.saveSession({
      key: 'active-session',
      clientSessionId: 'session-1',
      remoteSessionId: null,
      volunteerId: null,
      mode: 'AvailableNow',
      targetAssoEventsId: null,
      startedAt: '2026-09-03T08:00:00.000Z',
      lastScanAt: '2026-09-03T08:01:00.000Z',
      lastSyncAt: '2026-09-03T08:00:00.000Z',
      counts: {
        scannedCount: 2,
        keptCount: 2,
        rejectedCount: 0,
        heldForManualRequestCount: 0,
        manualRequestMissedIsbns: [],
      },
    });
    const held = {...createOutboxEntry('gesture-held', undefined, 'Kept'), verdict: 'ManualRequest' as const};
    const missed = {
      ...createOutboxEntry('gesture-missed', undefined, 'Kept'),
      isbn13: '9783140464079',
      verdict: 'ManualRequest' as const,
    };
    await service.addOutboxEntry(held);
    await service.addOutboxEntry(missed);

    await service.recordManualRequestOutcome(held.clientGestureId, 'Held');
    await service.recordManualRequestOutcome(held.clientGestureId, 'Held');
    await service.recordManualRequestOutcome(missed.clientGestureId, 'Missed');

    expect((await service.getOutboxEntry(held.clientGestureId))?.manualRequestOutcome).toBe('Held');
    expect((await service.getOutboxEntry(missed.clientGestureId))?.manualRequestOutcome).toBe('Missed');
    expect(await service.getSessionCounts('session-1')).toEqual({
      scannedCount: 2,
      keptCount: 2,
      rejectedCount: 0,
      heldForManualRequestCount: 1,
      manualRequestMissedIsbns: ['9783140464079'],
    });
  });

  it('round-trips statistics for one account and does not expose another account cache', async () => {
    const statistics: ScanVolunteerStatisticsRecord['statistics'] = {
      generatedAt: '2026-09-11T12:00:00.000Z',
      memberSince: null,
      scan: {
        scannedCount: 0,
        keptCount: 0,
        rejectedCount: 0,
        sessionCount: 0,
        durationMinutes: 0,
        firstSessionAt: null,
        medianTeamKeepRatePercent: null,
        monthly: [],
        timeSlots: [],
        impact: {
          foundReaderCount: 0,
          newTitleCount: 0,
          rareCount: 0,
          alertItemCount: 0,
          foundReaderIsEstimated: true,
        },
        topGenres: [],
        recentSessions: [],
      },
      cash: {
        grossSoldQuantity: 0,
        soldQuantity: 0,
        saleMovementCount: 0,
        voidedSaleQuantity: 0,
        fairCount: 0,
        estimatedDurationMinutes: 0,
        estimatedCadencePerHour: null,
        medianTeamCadencePerHour: null,
        fairBreakdown: [],
        peak: {fairDate: null, localHour: null, quantity: 0},
        topBooks: [],
        topGenres: [],
        estimatedTriAndCashOverlap: 0,
        estimatedRevenueShare: null,
        revenueShare: null,
        durationIsEstimated: true,
        cadenceIsEstimated: true,
        revenueShareIsEstimated: true,
        triAndCashOverlapIsEstimated: true,
      },
    };

    await service.saveVolunteerStatistics('account-a', statistics);

    expect((await service.getVolunteerStatistics('account-a'))?.statistics).toEqual(statistics);
    expect(await service.getVolunteerStatistics('account-b')).toBeNull();

    await service.clearAccountState();
    expect(await service.getVolunteerStatistics('account-a')).toBeNull();
  });

  it('orders the outbox by creation time and filters transmittable decisions', async () => {
    const entries = [
      createOutboxEntry('gesture-2', '2026-09-03T08:02:00.000Z', 'Kept'),
      createOutboxEntry('gesture-1', '2026-09-03T08:01:00.000Z', 'Pending'),
      createOutboxEntry('gesture-3', '2026-09-03T08:03:00.000Z', 'Rejected'),
      createOutboxEntry('gesture-4', '2026-09-03T08:04:00.000Z', 'CancelledLocal'),
    ];

    for (const entry of entries) {
      await service.addOutboxEntry(entry);
    }

    expect((await service.listOutboxEntries()).map(entry => entry.clientGestureId))
      .toEqual(['gesture-1', 'gesture-2', 'gesture-3', 'gesture-4']);
    expect((await service.listTransmittableOutboxEntries()).map(entry => entry.clientGestureId))
      .toEqual(['gesture-2', 'gesture-3']);
    expect(await service.getOutboxCounts('session-1')).toEqual({
      pendingDecisionCount: 1,
      pendingTransmissionCount: 2,
    });
  });

  it('separates pending decisions from entries waiting for transmission', async () => {
    for (const entry of [
      createOutboxEntry('pending', '2026-09-03T08:01:00.000Z', 'Pending'),
      createOutboxEntry('kept', '2026-09-03T08:02:00.000Z', 'Kept'),
      createOutboxEntry('rejected', '2026-09-03T08:03:00.000Z', 'Rejected'),
      createOutboxEntry('orphaned', '2026-09-03T08:04:00.000Z', 'NeedsReattach'),
      createOutboxEntry('quarantined', '2026-09-03T08:05:00.000Z', 'RejectedByServer'),
    ]) {
      await service.addOutboxEntry(entry);
    }
    await service.addSaleOutboxEntries(
      [
        createSaleOutboxEntry('sale-pending'),
        createSaleOutboxEntry('sale-quarantined', 'Quarantined'),
      ],
      [],
    );

    expect(await service.getOutboxCounts('session-1')).toEqual({
      pendingDecisionCount: 1,
      pendingTransmissionCount: 3,
    });
  });

  it('tracks every gesture moved to the set-aside states without account identity', async () => {
    await service.addOutboxEntry({
      ...createOutboxEntry('old-pending'),
      clientSessionId: 'old-session',
    });
    await service.addOutboxEntry(createOutboxEntry('closing-pending'));
    await service.addOutboxEntry(createOutboxEntry('account-switch-rejected', '2026-09-03T08:03:00.000Z', 'Rejected'));
    await service.addOutboxEntry({
      ...createOutboxEntry('missing-session', '2026-09-03T08:05:00.000Z', 'Kept'),
      clientSessionId: 'other-session',
    });
    await service.addOutboxEntry({
      ...createOutboxEntry('server-refused', '2026-09-03T08:06:00.000Z', 'Rejected'),
      clientSessionId: 'other-session',
    });

    await service.orphanPendingOutboxEntriesFromOtherSessions('session-1');
    await service.setAsidePendingOutboxEntriesForSession('session-1', 'pending before close');
    await service.setAsideOutboxEntriesForSession('session-1', 'account switch');
    await service.addOutboxEntry(createOutboxEntry('account-switch-kept', '2026-09-03T08:07:00.000Z', 'Kept'));
    await service.orphanBlockingOutboxEntriesForSession('session-1', 'account switch');
    await service.orphanOutboxEntry('missing-session', 'missing local session');
    await service.quarantineOutboxEntry('server-refused', 'server refused');

    expect(telemetry.trackEvent).toHaveBeenCalledTimes(6);
    expect(telemetry.trackEvent).toHaveBeenCalledWith('scan_gesture_set_aside', {
      setAsideReason: 'undecided',
      isbn13: '9782070363735',
      clientGestureId: 'old-pending',
    });
    expect(telemetry.trackEvent).toHaveBeenCalledWith('scan_gesture_set_aside', {
      setAsideReason: 'undecided',
      isbn13: '9782070363735',
      clientGestureId: 'closing-pending',
    });
    expect(telemetry.trackEvent).toHaveBeenCalledWith('scan_gesture_set_aside', {
      setAsideReason: 'other-volunteer',
      isbn13: '9782070363735',
      clientGestureId: 'account-switch-rejected',
    });
    expect(telemetry.trackEvent).toHaveBeenCalledWith('scan_gesture_set_aside', {
      setAsideReason: 'other-volunteer',
      isbn13: '9782070363735',
      clientGestureId: 'account-switch-kept',
    });
    expect(telemetry.trackEvent).toHaveBeenCalledWith('scan_gesture_set_aside', {
      setAsideReason: 'no-session',
      isbn13: '9782070363735',
      clientGestureId: 'missing-session',
    });
    expect(telemetry.trackEvent).toHaveBeenCalledWith('scan_gesture_set_aside', {
      setAsideReason: 'server-refused',
      isbn13: '9782070363735',
      clientGestureId: 'server-refused',
    });
    for (const [, properties] of telemetry.trackEvent.calls.allArgs()) {
      expect(properties).not.toEqual(jasmine.objectContaining({volunteerId: jasmine.any(String)}));
      expect(properties).not.toEqual(jasmine.objectContaining({homeAccountId: jasmine.any(String)}));
    }
  });

  it('updates an outbox decision without losing the durable gesture', async () => {
    const entry = createOutboxEntry();
    await service.addOutboxEntry(entry);

    await service.decideOutboxEntry(entry.clientGestureId, false, 'AvailableNow');

    const updated = await service.getOutboxEntry(entry.clientGestureId);
    expect(updated?.status).toBe('Rejected');
    expect(updated?.clientGestureId).toBe(entry.clientGestureId);
  });

  it('stores a cash sale and its optimistic catalog projection atomically', async () => {
    const entry = createSaleOutboxEntry();
    const book = {...createCatalogBook(), qtyAvailable: 1, salesCount: 4};

    await service.addSaleOutboxEntries([entry], [{...book, qtyAvailable: 0, salesCount: 5}]);

    expect(await service.getSaleOutboxEntry(entry.clientGestureId)).toEqual(entry);
    expect(await service.getCatalogBook(book.isbn13)).toEqual(
      jasmine.objectContaining({qtyAvailable: 0, salesCount: 5}),
    );
    expect(await service.getOutboxCounts('session-1')).toEqual({
      pendingDecisionCount: 0,
      pendingTransmissionCount: 1,
    });
  });

  it('restores the original local stock when a pending cash sale is cancelled', async () => {
    const entry = {
      ...createSaleOutboxEntry(),
    };
    const book = {...createCatalogBook(), qtyAvailable: 0, salesCount: 5};
    await service.addSaleOutboxEntries([entry], [book]);

    const result = await service.cancelSaleOutboxEntries([entry.clientGestureId]);

    expect(result.localCancelledCount).toBe(1);
    expect(await service.getSaleOutboxEntry(entry.clientGestureId)).toBeNull();
    expect(await service.getCatalogBook(book.isbn13)).toEqual(
      jasmine.objectContaining({qtyAvailable: 1, salesCount: 4}),
    );
  });

  it('preserves other pending sales when one local sale is cancelled', async () => {
    const first = {
      ...createSaleOutboxEntry('sale-1'),
    };
    const second = {
      ...createSaleOutboxEntry('sale-2'),
    };
    const book = {...createCatalogBook(), qtyAvailable: 0, salesCount: 2};
    await service.addSaleOutboxEntries([first, second], [book]);

    await service.cancelSaleOutboxEntries([first.clientGestureId]);

    expect(await service.getCatalogBook(book.isbn13)).toEqual(
      jasmine.objectContaining({qtyAvailable: 1, salesCount: 1}),
    );
  });

  it('keeps remaining local sales applied when one sale transmission completes', async () => {
    const first = {
      ...createSaleOutboxEntry('sale-1'),
      status: 'Sending' as const,
    };
    const second = {
      ...createSaleOutboxEntry('sale-2'),
    };
    const book = {...createCatalogBook(), qtyAvailable: 0, salesCount: 2};
    await service.addSaleOutboxEntries([first, second], [book]);

    await service.completeSaleTransmission(
      first.clientGestureId,
      createSaleResponse({qtyAvailable: 1, salesCount: 1}),
      '2026-09-03T08:02:00.000Z',
    );

    expect(await service.getCatalogBook(book.isbn13)).toEqual(
      jasmine.objectContaining({qtyAvailable: 0, salesCount: 2}),
    );
  });

  it('keeps other pending void corrections applied when a void response arrives', async () => {
    const first = {
      ...createSaleOutboxEntry('sale-1'),
      status: 'VoidPending' as const,
      saleMovementId: 'movement-1',
      voidClientGestureId: 'void-1',
    };
    const second = {
      ...createSaleOutboxEntry('sale-2'),
      status: 'VoidPending' as const,
      saleMovementId: 'movement-2',
      voidClientGestureId: 'void-2',
    };
    const book = {...createCatalogBook(), qtyAvailable: 2, salesCount: 0};
    await service.addSaleOutboxEntries([first, second], [book]);

    await service.completeSaleCorrection(
      first.clientGestureId,
      createSaleVoidResponse({qtyAvailable: 1, salesCount: 1}),
      '2026-09-03T08:02:00.000Z',
    );

    expect(await service.getSaleOutboxEntry(first.clientGestureId)).toBeNull();
    expect(await service.getCatalogBook(book.isbn13)).toEqual(
      jasmine.objectContaining({qtyAvailable: 2, salesCount: 0}),
    );
  });

  it('queues a traced correction when a sale is already in flight or on the server', async () => {
    const entry = {
      ...createSaleOutboxEntry(),
      status: 'Sending' as const,
      saleMovementId: null,
    };
    const book = {...createCatalogBook(), qtyAvailable: 0, salesCount: 5};
    await service.addSaleOutboxEntries([entry], [book]);

    const result = await service.cancelSaleOutboxEntries([entry.clientGestureId]);

    expect(result.correctionQueuedCount).toBe(1);
    expect(await service.getSaleOutboxEntry(entry.clientGestureId)).toEqual(
      jasmine.objectContaining({status: 'Cancelled'}),
    );
    expect(await service.getCatalogBook(book.isbn13)).toEqual(
      jasmine.objectContaining({qtyAvailable: 1, salesCount: 4}),
    );
  });

  it('stores a rare cash sale without a price and its optimistic availability atomically', async () => {
    const entry = createRareSaleOutboxEntry();
    const rareBook = createRareBook();

    await service.addRareSaleOutboxEntries([entry], [{...rareBook, isSold: true, updatedAt: entry.occurredAt}]);

    expect(await service.getRareSaleOutboxEntry(entry.clientGestureId)).toEqual(entry);
    expect(await service.getRareBook(rareBook.clientId)).toEqual(
      jasmine.objectContaining({isSold: true, updatedAt: entry.occurredAt}),
    );
    expect(entry).not.toEqual(jasmine.objectContaining({price: jasmine.anything()}));
    expect(await service.countBlockingOutboxEntries()).toBe(1);
  });

  it('tracks rare cash attempts and clears rare cash state with the account outbox', async () => {
    const entry = createRareSaleOutboxEntry();
    await service.addRareSaleOutboxEntries([entry], []);

    const attempted = await service.markRareSaleAttempt(
      entry.clientGestureId,
      '2026-09-03T08:02:00.000Z',
      'offline',
      'transient',
    );
    expect(attempted.attemptCount).toBe(1);
    expect(attempted.lastFailureKind).toBe('transient');

    const quarantined = await service.quarantineRareSaleOutboxEntry(
      entry.clientGestureId,
      'permanent',
    );
    expect(quarantined.status).toBe('Quarantined');
    expect(await service.countQuarantinedOutboxEntries()).toBe(1);

    await service.clearAccountState();
    expect(await service.listRareSaleOutboxEntries()).toEqual([]);
  });

  it('persists passage associations, records attempts and counts quarantines', async () => {
    const entry = createPassageAssociation();
    await service.putPassageAssociation(entry);
    expect(await service.countBlockingOutboxEntries()).toBe(1);
    expect(await service.getOutboxCounts('session-1')).toEqual({
      pendingDecisionCount: 0,
      pendingTransmissionCount: 1,
    });

    const attempted = await service.markPassageAssociationAttempt(entry.checkoutPassageId, {
      lastAttemptAt: '2026-09-03T08:02:00.000Z',
      lastError: 'HTTP 409',
      lastFailureKind: 'permanent',
      status: 'Quarantined',
    });

    expect(attempted).toEqual(jasmine.objectContaining({
      checkoutPassageId: entry.checkoutPassageId,
      credential: entry.credential,
      status: 'Quarantined',
      attemptCount: 1,
    }));
    expect(await service.listPassageAssociations()).toEqual([attempted]);
    expect(await service.countQuarantinedOutboxEntries()).toBe(1);

    await service.deletePassageAssociation(entry.checkoutPassageId);
    expect(await service.listPassageAssociations()).toEqual([]);
  });

  it('upgrades a v5 database while keeping its sales and adding the association store', async () => {
    const serviceState = service as unknown as {
      databasePromise: Promise<IDBDatabase> | null;
      database: IDBDatabase | null;
    };
    (await serviceState.databasePromise)?.close();
    serviceState.databasePromise = null;
    serviceState.database = null;
    await deleteDatabase();

    const v5Request = indexedDB.open(scanDatabaseName, 5);
    v5Request.onupgradeneeded = () => {
      const database = v5Request.result;
      database.createObjectStore(scanStoreNames.catalog, {keyPath: 'isbn13'});
      database.createObjectStore(scanStoreNames.outbox, {keyPath: 'clientGestureId'});
      database.createObjectStore(scanStoreNames.sales, {keyPath: 'clientGestureId'});
      database.createObjectStore(scanStoreNames.session, {keyPath: 'key'});
      database.createObjectStore(scanStoreNames.rareBooks, {keyPath: 'clientId'});
      database.createObjectStore(scanStoreNames.rarePhotoQueue, {keyPath: 'queueId'});
      database.createObjectStore(scanStoreNames.rareSales, {keyPath: 'clientGestureId'});
    };
    const v5Database = await requestResult<IDBDatabase>(v5Request);
    const sale = createSaleOutboxEntry('v5-sale');
    await new Promise<void>((resolve, reject) => {
      const transaction = v5Database.transaction(scanStoreNames.sales, 'readwrite');
      transaction.objectStore(scanStoreNames.sales).put(sale);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    v5Database.close();

    const upgradedService = new ScanLocalStoreService();
    expect(await upgradedService.listSaleOutboxEntries()).toEqual([sale]);
    const upgradedDatabase = await (upgradedService as unknown as {
      databasePromise: Promise<IDBDatabase>;
    }).databasePromise;
    expect(upgradedDatabase.version).toBe(scanDatabaseVersion);
    expect(upgradedDatabase.objectStoreNames.contains(scanStoreNames.passageAssociations)).toBeTrue();
    upgradedDatabase.close();
  });

  it('clears account-owned state without removing the catalog synchronization state', async () => {
    const book = createCatalogBook();
    const syncState = {
      key: 'catalog-sync' as const,
      watermark: 'watermark',
      updatedAt: '2026-09-03T08:00:00.000Z',
      nextFair: null,
    };
    const session = {
      key: 'active-session' as const,
      clientSessionId: 'session-1',
      remoteSessionId: null,
      volunteerId: 'volunteer-1',
      mode: 'AvailableNow' as const,
      targetAssoEventsId: null,
      startedAt: '2026-09-03T08:00:00.000Z',
      lastScanAt: '2026-09-03T08:01:00.000Z',
      lastSyncAt: '2026-09-03T08:00:00.000Z',
    };

    await service.putCatalogBooks([book]);
    await service.saveCatalogSyncState(syncState);
    await service.saveSession(session);
    await service.saveSessionCloseRequest({
      clientSessionId: session.clientSessionId,
      remoteSessionId: session.remoteSessionId,
      mode: session.mode,
      targetAssoEventsId: null,
      closeReason: 'Manual',
      requestedAt: '2026-09-03T08:02:00.000Z',
    });
    await service.addOutboxEntry(createOutboxEntry('gesture-1', undefined, 'Kept'));
    await service.addSaleOutboxEntries([createSaleOutboxEntry()], []);
    await service.putPassageAssociation(createPassageAssociation());

    await service.clearAccountState();

    expect(await service.getSession()).toBeNull();
    expect(await service.listSessionCloseRequests()).toEqual([]);
    expect(await service.listOutboxEntries()).toEqual([]);
    expect(await service.listSaleOutboxEntries()).toEqual([]);
    expect(await service.listPassageAssociations()).toEqual([]);
    expect(await service.getCatalogBook(book.isbn13)).toEqual(book);
    expect(await service.getCatalogSyncState()).toEqual(syncState);
  });

  it('reports whether persistent storage is available without touching data stores', async () => {
    const status = await service.requestPersistentStorage();

    expect(status.available).toBeTrue();
    expect(typeof status.persisted).toBe('boolean');
  });

  it('reopens IndexedDB after another instance closes the current connection', async () => {
    const database = await (service as unknown as {
      databasePromise: Promise<IDBDatabase>;
    }).databasePromise;
    const open = spyOn(indexedDB, 'open').and.callThrough();

    database.onversionchange?.(new Event('versionchange') as unknown as IDBVersionChangeEvent);

    await service.getCatalogBooks();

    expect(open).toHaveBeenCalledOnceWith('vpd-scan', scanDatabaseVersion);
  });

  it('can retry opening IndexedDB after an upgrade was blocked by another instance', async () => {
    const realOpen = indexedDB.open.bind(indexedDB);
    let blocked = true;
    const open = spyOn(indexedDB, 'open').and.callFake((name, version) => {
      if (!blocked) {
        return realOpen(name, version);
      }

      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => request.onblocked?.(new Event('blocked') as unknown as IDBVersionChangeEvent));
      return request;
    });
    const freshService = new ScanLocalStoreService();
    let firstError: unknown;

    try {
      await freshService.getCatalogBooks();
      fail('The blocked IndexedDB open should be reported.');
    } catch (error: unknown) {
      firstError = error;
    }

    expect((firstError as {name?: string}).name).toBe('ScanLocalStoreError');
    expect((firstError as {reason?: string}).reason).toBe('blocked-by-other-instance');

    blocked = false;
    await freshService.getCatalogBooks();

    expect(open).toHaveBeenCalledTimes(2);
  });

  function createCatalogBook(): ScanCatalogBook {
    return {
      isbn13: '9782070363735',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      workId: null,
      qtyAvailable: 2,
      qtyAnnounced: 1,
      salesCount: 3,
      isWanted: false,
      isRare: false,
      updatedAt: '2026-09-03T08:00:00.000Z',
    };
  }

  function createOutboxEntry(
    clientGestureId = 'gesture-1',
    createdAt = '2026-09-03T08:01:00.000Z',
    status: ScanOutboxStatus = 'Pending',
  ): ScanOutboxEntry {
    return {
      clientGestureId,
      clientSessionId: 'session-1',
      isbn13: '9782070363735',
      occurredAt: createdAt,
      createdAt,
      status,
      kept: status === 'Kept' ? true : status === 'Rejected' ? false : null,
      catalogApplied: false,
      verdict: 'FirstCopy',
      quantityAvailable: 0,
      quantityAnnounced: 0,
      salesCount: 0,
      isRare: false,
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
    };
  }

  function createSaleOutboxEntry(
    clientGestureId = 'sale-1',
    status?: 'Pending' | 'Quarantined',
  ): ScanSaleOutboxEntry {
    return {
      clientGestureId,
      isbn13: '9782070363735',
      quantity: 1,
      status,
      occurredAt: '2026-09-03T08:01:00.000Z',
      createdAt: '2026-09-03T08:01:00.000Z',
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
    };
  }

  function createSaleResponse(overrides: Partial<ScanSaleResponse> = {}): ScanSaleResponse {
    return {
      isbn13: '9782070363735',
      saleMovementId: 'movement-1',
      quantity: 1,
      qtyAvailable: 0,
      salesCount: 1,
      assoEventsId: null,
      fairMatchStatus: 'None',
      hadNoAvailableStock: false,
      hadUnreleasedAnnouncement: false,
      isRare: false,
      clockSuspect: false,
      alreadyProcessed: false,
      ...overrides,
    };
  }

  function createSaleVoidResponse(
    overrides: Partial<ScanSaleVoidResponse> = {},
  ): ScanSaleVoidResponse {
    return {
      isbn13: '9782070363735',
      originalSaleMovementId: 'movement-1',
      reversalMovementId: 'reversal-1',
      quantity: 1,
      qtyAvailable: 0,
      salesCount: 0,
      assoEventsId: null,
      clockSuspect: false,
      alreadyProcessed: false,
      ...overrides,
    };
  }

  function createPassageAssociation(): ScanPassageAssociationEntry {
    return {
      checkoutPassageId: 'passage-1',
      credential: {kind: 'qr', value: 'VPDC1.AAAA.BBBB'},
      occurredAt: '2026-09-03T08:01:00.000Z',
      createdAt: '2026-09-03T08:01:01.000Z',
      status: 'Pending',
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
    };
  }

  function requestResult<T>(request: IDBOpenDBRequest): Promise<T> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
    });
  }

  function deleteDatabase(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(scanDatabaseName);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('The scan database deletion was blocked.'));
    });
  }

  function createRareBook(): ScanRareBook {
    return {
      clientId: 'rare-client-1',
      serverId: 'rare-server-1',
      clientGestureId: 'rare-create-1',
      isbn13: '9782070363735',
      title: 'Le Petit Prince, édition ancienne',
      authorMention: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1946,
      price: 60,
      condition: 'Très bon état',
      publicDescription: null,
      status: 'Published',
      isSold: false,
      thumbnail: null,
      updatedAt: '2026-09-03T08:00:00.000Z',
      rowVersion: 'AAAA',
      syncStatus: 'Synced',
      lastError: null,
    };
  }

  function createRareSaleOutboxEntry(
    clientGestureId = 'rare-sale-1',
  ): ScanRareSaleOutboxEntry {
    return {
      clientGestureId,
      clientSessionId: 'session-1',
      rareBookId: 'rare-server-1',
      occurredAt: '2026-09-03T08:01:00.000Z',
      createdAt: '2026-09-03T08:01:00.000Z',
      scanSessionId: 'remote-session-1',
      assoEventsId: null,
      status: 'Pending',
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
    };
  }
});
