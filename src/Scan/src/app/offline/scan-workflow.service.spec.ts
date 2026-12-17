import {TestBed} from '@angular/core/testing';

import {ScanLocalStoreService} from './scan-local-store.service';
import {
  ScanAssociationSettings,
  ScanCatalogBook,
  ScanCatalogLookupResponse,
} from './scan-offline.model';
import {ScanVerdictService} from './scan-verdict.service';
import {ScanWorkflowService} from './scan-workflow.service';
import {clearScanCatalogForTest} from './scan-test.utils';

describe('ScanWorkflowService', () => {
  let service: ScanWorkflowService;
  let store: ScanLocalStoreService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        ScanLocalStoreService,
        ScanVerdictService,
        ScanWorkflowService,
      ],
    });
    service = TestBed.inject(ScanWorkflowService);
    store = TestBed.inject(ScanLocalStoreService);
    await clearScanCatalogForTest(store);
    await store.clearSession();
    await store.clearSessionCloseRequests();

    for (const entry of await store.listOutboxEntries()) {
      await store.deleteOutboxEntry(entry.clientGestureId);
    }
    for (const entry of await store.listSaleOutboxEntries()) {
      await store.deleteSaleOutboxEntry(entry.clientGestureId);
    }
  });

  it('can retry persistent storage without creating a local session', async () => {
    const status = {available: true, persisted: true, requestAttempted: true};
    spyOn(store, 'requestPersistentStorage').and.resolveTo(status);

    expect(await service.requestPersistentStorage()).toEqual(status);
    expect(store.requestPersistentStorage).toHaveBeenCalledOnceWith();
    expect(await store.getSession()).toBeNull();
  });

  it('does not create a local session while initializing the scanner', async () => {
    const status = {available: true, persisted: true, requestAttempted: true};
    spyOn(store, 'requestPersistentStorage').and.resolveTo(status);

    expect(await service.initialize()).toEqual(status);
    expect(await store.getSession()).toBeNull();
  });

  it('restarts a legacy empty session when the volunteer chooses its mode', async () => {
    const legacyTimestamp = '2026-09-01T08:00:00.000Z';
    await store.saveSession({
      key: 'active-session',
      clientSessionId: 'legacy-session',
      remoteSessionId: null,
      volunteerId: null,
      mode: 'AvailableNow',
      targetAssoEventsId: null,
      startedAt: legacyTimestamp,
      lastScanAt: legacyTimestamp,
      lastSyncAt: legacyTimestamp,
      closeRequested: false,
      closeReason: null,
    });

    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-09-17T10:00:00.000Z'));
    try {
      const session = await service.setSessionMode('NextFair');

      expect(session.mode).toBe('NextFair');
      expect(session.startedAt).toBe('2026-09-17T10:00:00.000Z');
      expect(session.lastScanAt).toBe('2026-09-17T10:00:00.000Z');
      expect(session.lastSyncAt).toBe('2026-09-17T10:00:00.000Z');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('creates a durable pending gesture with an immediate local verdict', async () => {
    await store.saveSettings(createSettings(2, 10));
    await store.putCatalogBooks([createBook({qtyAvailable: 1})]);

    const result = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );

    expect(result.entry.status).toBe('Pending');
    expect(result.entry.clientSessionId).not.toBe('');
    expect(result.verdict.verdict).toBe('FirstCopy');
    expect((await store.listOutboxEntries()).length).toBe(1);
    expect((await store.getSession())?.lastScanAt).toBe('2026-09-03T08:01:00.000Z');
  });

  it('uses a fresh complete server projection without loading the local catalog', async () => {
    const book = createBook({workId: 'work-1', qtyAvailable: 1});
    const related = createBook({
      isbn13: '9782070612758',
      workId: 'work-1',
      publisher: 'Gallimard',
      publicationYear: 1998,
      qtyAvailable: 1,
    });
    const projection = createOnlineLookup({
      book,
      relatedBooks: [related],
      settings: createSettings(2, 1),
    });
    const readCatalog = spyOn(store, 'getCatalogBooks').and.callThrough();

    const result = await service.recordScan(
      book.isbn13,
      new Date('2026-09-04T08:01:00.000Z'),
      projection,
    );

    expect(result.catalogSource).toBe('server');
    expect(result.relatedEditionsComplete).toBeTrue();
    expect(result.catalogBook).toEqual(book);
    expect(result.verdict.otherEditions.map(edition => edition.isbn13)).toEqual([related.isbn13]);
    expect(readCatalog).not.toHaveBeenCalled();
  });

  it('keeps a confirmed server absence distinct from a stale local book', async () => {
    const stale = createBook({
      title: 'Ancienne fiche',
      qtyAvailable: 4,
      // Metadata retrieval is a local timestamp, not proof the server catalog is newer.
      updatedAt: '2026-09-05T08:00:00.000Z',
    });
    await store.putCatalogBooks([stale]);
    const projection = createOnlineLookup({book: null, relatedBooks: []});

    const result = await service.recordScan(
      stale.isbn13,
      new Date('2026-09-04T08:01:00.000Z'),
      projection,
    );

    expect(result.catalogSource).toBe('server');
    expect(result.catalogBook).toBeNull();
    expect(result.verdict.isKnown).toBeFalse();
    expect((await store.getCatalogBook(stale.isbn13))?.title).toBe(stale.title);
  });

  it('adds a confirmed absent ISBN when the volunteer chooses to keep it', async () => {
    const projection = createOnlineLookup({book: null, relatedBooks: []});

    const result = await service.recordScan(
      '9782070363735',
      new Date('2026-09-04T08:01:00.000Z'),
      projection,
    );
    await service.decide(result.entry.clientGestureId, true);

    expect(result.catalogSource).toBe('server');
    expect((await store.getCatalogBook('9782070363735'))?.qtyAvailable).toBe(1);
  });

  it('falls back to local triage when auto-keeping a pending scan creates local catalog effects', async () => {
    await store.saveSettings(createSettings(1, 1));
    const cached = createBook({qtyAvailable: 0});
    await store.putCatalogBooks([cached]);
    await service.recordScan(cached.isbn13, new Date('2026-09-04T08:00:00.000Z'));
    const projection = createOnlineLookup({
      book: createBook({qtyAvailable: 50}),
      relatedBooks: [],
    });

    const result = await service.recordScan(
      cached.isbn13,
      new Date('2026-09-04T08:01:00.000Z'),
      projection,
    );

    expect(result.catalogSource).toBe('local');
    expect(result.catalogBook?.qtyAvailable).toBe(1);
    expect(result.verdict.verdict).toBe('TooMany');
  });

  it('applies an online cash lookup only when no local catalog mutation is pending', async () => {
    const cached = createBook({qtyAvailable: 2});
    await store.putCatalogBooks([cached]);
    const projection = createOnlineLookup({book: createBook({qtyAvailable: 7})});

    expect(await service.applyOnlineCatalogLookup(cached.isbn13, projection)).toBe('applied');
    expect((await store.getCatalogBook(cached.isbn13))?.qtyAvailable).toBe(7);

    await service.recordCashSales([cached.isbn13], new Date('2026-09-04T08:00:00.000Z'));
    const newerLookup = createOnlineLookup({book: createBook({qtyAvailable: 9})});

    expect(await service.applyOnlineCatalogLookup(cached.isbn13, newerLookup)).toBe('pending-local-changes');
    expect((await store.getCatalogBook(cached.isbn13))?.qtyAvailable).toBe(6);
  });

  it('uses the server sync timestamp rather than the browser refresh timestamp for online freshness', async () => {
    await store.saveCatalogSyncState({
      key: 'catalog-sync',
      watermark: 'watermark-1',
      updatedAt: '2026-09-03T08:00:00.000Z',
      refreshedAt: '2026-09-06T08:00:00.000Z',
      nextFair: null,
    });
    const projection = createOnlineLookup({book: createBook({qtyAvailable: 7})});

    expect(await service.applyOnlineCatalogLookup('9782070363735', projection)).toBe('applied');
    expect((await store.getCatalogBook('9782070363735'))?.qtyAvailable).toBe(7);
  });

  it('uses strongly linked local editions in the scan verdict while retaining their details', async () => {
    await store.saveSettings(createSettings(3, 10));
    await store.putCatalogBooks([
      createBook({qtyAvailable: 1, workId: 'openlibrary-work-1'}),
      createBook({
        isbn13: '9782070612758',
        qtyAvailable: 1,
        qtyAnnounced: 1,
        workId: 'openlibrary-work-1',
        publisher: 'Gallimard',
        publicationYear: 1998,
      }),
    ]);

    const result = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );

    expect(result.verdict.verdict).toBe('TooMany');
    expect(result.verdict.totalKnownQuantity).toBe(3);
    expect(result.verdict.otherEditions).toEqual([{
      isbn13: '9782070612758',
      publisher: 'Gallimard',
      publicationYear: 1998,
      physicalFormat: null,
      quantity: 2,
      strong: true,
    }]);
  });

  it('keeps requester contact details out of local scan records', async () => {
    await store.putCatalogBooks([createBook({isManuallyRequested: true})]);
    const candidate = {
      requestId: 'request-1',
      firstName: 'Camille',
      lastName: 'DUPONT',
      phone: '0612345678',
    };

    const result = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );
    const storedRecords = JSON.stringify({
      catalog: await store.getCatalogBook('9782070363735'),
      outbox: await store.listOutboxEntries(),
    });

    expect(result.verdict.verdict).toBe('ManualRequest');
    expect(storedRecords).not.toContain(candidate.firstName);
    expect(storedRecords).not.toContain(candidate.lastName);
    expect(storedRecords).not.toContain(candidate.phone);
    expect(storedRecords).not.toMatch(/"(phone|firstName|lastName)"/i);
  });

  it('automatically keeps the previous pending scan when the next book is scanned', async () => {
    await store.saveSettings(createSettings(10, 10));

    const first = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );
    const second = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:02:00.000Z'),
    );

    expect((await store.getOutboxEntry(first.entry.clientGestureId))?.status).toBe('Kept');
    expect(second.verdict.totalKnownQuantity).toBe(1);
    expect((await store.getCatalogBook('9782070363735'))?.qtyAvailable).toBe(1);
  });

  it('marks a repeated ISBN in the same session as an immediate repeat', async () => {
    const first = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );
    const second = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:04.000Z'),
    );

    expect((first as LocalScanResultWithRepeat).isImmediateRepeat).toBeFalse();
    expect((second as LocalScanResultWithRepeat).isImmediateRepeat).toBeTrue();
  });

  it('does not flag the same ISBN after the immediate repeat window', async () => {
    await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );
    const second = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:05.000Z'),
    );

    expect((second as LocalScanResultWithRepeat).isImmediateRepeat).toBeFalse();
  });

  it('creates a clean local session after the previous one is cleared', async () => {
    const previous = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );
    await service.clearSession();

    const next = await service.setSessionMode('AvailableNow');

    expect(next.clientSessionId).not.toBe(previous.entry.clientSessionId);
    expect(await service.getSessionCounts(next.clientSessionId)).toEqual({
      scannedCount: 0,
      keptCount: 0,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    });
  });

  it('keeps or rejects the current gesture explicitly without deleting it', async () => {
    const kept = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:01:00.000Z'),
    );
    await service.decide(kept.entry.clientGestureId, true);

    const rejected = await service.recordScan(
      '9780306406157',
      new Date('2026-09-03T08:02:00.000Z'),
    );
    await service.decide(rejected.entry.clientGestureId, false);

    expect((await store.getOutboxEntry(kept.entry.clientGestureId))?.status).toBe('Kept');
    expect((await store.getOutboxEntry(rejected.entry.clientGestureId))?.status).toBe('Rejected');
    expect((await store.getCatalogBook('9782070363735'))?.qtyAvailable).toBe(1);
    expect(await store.getCatalogBook('9780306406157')).toBeNull();
  });

  it('caches metadata without erasing locally known quantities', async () => {
    await store.putCatalogBooks([createBook({qtyAvailable: 3, title: null})]);

    await service.cacheMetadata({
      isbn13: '9782070363735',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1946,
      coverUrl: null,
      source: 'BnF',
      workId: 'work-1',
      workKey: 'PETIT-PRINCE|SAINT-EXUPERY',
      retrievedAt: '2026-09-03T08:03:00.000Z',
    });

    const book = await store.getCatalogBook('9782070363735');
    expect(book?.title).toBe('Le Petit Prince');
    expect(book?.workId).toBe('work-1');
    expect(book?.workKey).toBe('PETIT-PRINCE|SAINT-EXUPERY');
    expect(book?.qtyAvailable).toBe(3);
  });

  it('restores the latest pending decision after reopening the scanner', async () => {
    await store.putCatalogBooks([createBook({title: 'Livre à reprendre'})]);
    const scan = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:04:00.000Z'),
    );

    const restored = await service.getLatestPendingResult();

    expect(restored?.entry.clientGestureId).toBe(scan.entry.clientGestureId);
    expect(restored?.catalogBook?.title).toBe('Livre à reprendre');
    expect(restored?.verdict.verdict).toBe('FirstCopy');
  });

  it('changes the local session mode without dropping its counters', async () => {
    await store.saveSettings(createSettings(10, 10));
    const scan = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:05:00.000Z'),
    );
    await service.decide(scan.entry.clientGestureId, true);

    const updated = await service.setSessionMode('NextFair');

    expect(updated.mode).toBe('NextFair');
    expect(await service.getSessionCounts(updated.clientSessionId)).toEqual({
      scannedCount: 1,
      keptCount: 1,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    });
  });

  it('persists a manual close request until the server confirms the session close', async () => {
    const scan = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:05:00.000Z'),
    );
    await service.decide(scan.entry.clientGestureId, true);

    const requested = await service.requestClose('Manual');

    expect(requested.closeRequested).toBeTrue();
    expect(requested.closeReason).toBe('Manual');
    expect((await service.getSession())?.closeRequested).toBeTrue();
    expect(await store.listSessionCloseRequests()).toEqual([
      jasmine.objectContaining({
        clientSessionId: requested.clientSessionId,
        mode: requested.mode,
        closeReason: 'Manual',
      }),
    ]);
  });

  it('creates a replacement local session and moves decided gestures when the remote session is closed', async () => {
    const scan = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:05:00.000Z'),
    );
    await service.decide(scan.entry.clientGestureId, true);
    const requested = await service.requestClose('Manual');
    await store.markOutboxAttempt(
      scan.entry.clientGestureId,
      '2026-09-03T08:06:00.000Z',
      'A previous session was already closed.',
      'transient',
    );

    const recovered = await service.recoverClosedSession(requested.clientSessionId);

    expect(recovered).not.toBeNull();
    expect(recovered!.clientSessionId).not.toBe(requested.clientSessionId);
    expect(recovered).toEqual(jasmine.objectContaining({
      remoteSessionId: null,
      closeRequested: true,
      closeReason: 'Manual',
      counts: {
        scannedCount: 1,
        keptCount: 1,
        rejectedCount: 0,
        heldForManualRequestCount: 0,
        manualRequestMissedIsbns: [],
      },
    }));
    expect((await store.getOutboxEntry(scan.entry.clientGestureId))?.clientSessionId)
      .toBe(recovered!.clientSessionId);
    expect((await store.getOutboxEntry(scan.entry.clientGestureId))?.attemptCount).toBe(0);
    expect(await store.listSessionCloseRequests()).toEqual([
      jasmine.objectContaining({
        clientSessionId: recovered!.clientSessionId,
        remoteSessionId: null,
        closeReason: 'Manual',
      }),
    ]);
  });

  it('opens a new local session while the previous close request is still pending', async () => {
    const first = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:05:00.000Z'),
    );
    await service.decide(first.entry.clientGestureId, true);
    await service.requestClose('Manual');

    const next = await service.setSessionMode('NextFair');

    expect(next.clientSessionId).not.toBe(first.entry.clientSessionId);
    expect(next.mode).toBe('NextFair');
    expect(next.closeRequested).toBeFalse();
    expect((await service.getSession())?.clientSessionId).toBe(next.clientSessionId);
    expect(await store.listSessionCloseRequests()).toEqual([
      jasmine.objectContaining({
        clientSessionId: first.entry.clientSessionId,
        mode: 'AvailableNow',
        closeReason: 'Manual',
      }),
    ]);
  });

  it('does not auto-keep or publish a pending gesture from a previous session', async () => {
    const first = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:05:00.000Z'),
    );
    await service.requestClose('Manual');
    const next = await service.setSessionMode('NextFair');

    const second = await service.recordScan(
      '9783140464079',
      new Date('2026-09-03T08:06:00.000Z'),
    );

    expect((await service.getSession())?.clientSessionId).toBe(next.clientSessionId);
    expect((await store.getOutboxEntry(first.entry.clientGestureId))?.status).toBe('NeedsDecision');
    expect(second.entry.status).toBe('Pending');
    expect(await service.getSessionCounts(next.clientSessionId)).toEqual({
      scannedCount: 1,
      keptCount: 0,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    });
  });

  it('applies an explicit decision after the pending entry is moved to another session', async () => {
    const first = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:05:00.000Z'),
    );
    await service.requestClose('Manual');
    const next = await service.setSessionMode('NextFair');

    const decided = await service.decide(first.entry.clientGestureId, true);

    expect(decided.status).toBe('Kept');
    expect(decided.kept).toBeTrue();
    expect(decided.clientSessionId).toBe(next.clientSessionId);
  });

  it('reads one cached cash book by ISBN without materializing the catalog', async () => {
    await store.putCatalogBooks([
      createBook({title: 'Livre à consulter', qtyAvailable: 2}),
      createBook({isbn13: '9783140464079', title: 'Autre livre'}),
    ]);
    const fullCatalogRead = spyOn(store, 'getCatalogBooks').and.throwError(
      'Cash lookup must not load the complete local catalog.',
    );

    const result = await service.getCatalogBook('9782070363735');

    expect(result).toEqual(jasmine.objectContaining({
      isbn13: '9782070363735',
      title: 'Livre à consulter',
    }));
    expect(fullCatalogRead).not.toHaveBeenCalled();
    expect(await store.listOutboxEntries()).toHaveSize(0);
  });

  it('records a cash sale durably and decrements the local quantity immediately', async () => {
    await store.putCatalogBooks([createBook({qtyAvailable: 1, salesCount: 2})]);
    const entries = await service.recordCashSales(
      ['9782070363735'],
      new Date('2026-09-03T08:06:00.000Z'),
    );

    expect(entries).toHaveSize(1);
    expect((await store.getCatalogBook('9782070363735'))).toEqual(jasmine.objectContaining({
      qtyAvailable: 0,
      salesCount: 3,
    }));
    expect(await store.listSaleOutboxEntries()).toHaveSize(1);
  });

  it('attaches the checkout passage to each cash sale outbox entry', async () => {
    const entries = await service.recordCashSales(
      ['9782070363735', '9783140464079'],
      new Date('2026-09-03T08:06:00.000Z'),
      'passage-1',
    );

    expect(entries.map(entry => entry.checkoutPassageId)).toEqual(['passage-1', 'passage-1']);
    expect(await store.listSaleOutboxEntries()).toEqual(jasmine.arrayContaining(entries));
  });

  it('deletes a pending cash sale when it is explicitly cancelled', async () => {
    await store.putCatalogBooks([createBook({qtyAvailable: 1, salesCount: 2})]);
    const entries = await service.recordCashSales(
      ['9782070363735'],
      new Date('2026-09-03T08:06:00.000Z'),
    );

    const deleted = await service.deleteSaleOutboxEntry(entries[0].clientGestureId);

    expect(deleted).toBeTrue();
    expect(await store.getSaleOutboxEntry(entries[0].clientGestureId)).toBeNull();
    expect(await store.getCatalogBook('9782070363735')).toEqual(jasmine.objectContaining({
      qtyAvailable: 1,
      salesCount: 2,
    }));
    expect(await service.deleteSaleOutboxEntry(entries[0].clientGestureId)).toBeFalse();
  });

  it('clears the previous volunteer state while preserving the local catalog', async () => {
    await store.putCatalogBooks([createBook({title: 'Livre partagé'})]);
    const scan = await service.recordScan(
      '9782070363735',
      new Date('2026-09-03T08:06:00.000Z'),
    );
    await service.decide(scan.entry.clientGestureId, true);
    await service.recordCashSales(
      ['9782070363735'],
      new Date('2026-09-03T08:07:00.000Z'),
    );

    await service.clearAccountState();

    expect(await store.getSession()).toBeNull();
    expect(await store.listOutboxEntries()).toEqual([]);
    expect(await store.listSaleOutboxEntries()).toEqual([]);
    expect(await store.getCatalogBook('9782070363735')).toEqual(
      jasmine.objectContaining({title: 'Livre partagé'}),
    );
  });

  it('reports whether a cash sale is still pending before transmission', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-09-03T08:06:15.000Z'));
    try {
      const entries = await service.recordCashSales(
        ['9782070363735'],
        new Date('2026-09-03T08:06:00.000Z'),
      );

      expect(await service.hasPendingSaleOutboxEntry(entries[0].clientGestureId)).toBeTrue();
      await service.deleteSaleOutboxEntry(entries[0].clientGestureId);
      expect(await service.hasPendingSaleOutboxEntry(entries[0].clientGestureId)).toBeFalse();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  function createBook(overrides: Partial<ScanCatalogBook> = {}): ScanCatalogBook {
    return {
      isbn13: '9782070363735',
      title: null,
      authors: null,
      workId: null,
      qtyAvailable: 0,
      qtyAnnounced: 0,
      salesCount: 0,
      isWanted: false,
      isRare: false,
      updatedAt: '2026-09-03T08:00:00.000Z',
      ...overrides,
    };
  }

  function createSettings(
    duplicateThreshold: number,
    demandSalesThreshold: number,
  ): ScanAssociationSettings {
    return {
      duplicateThreshold,
      demandSalesThreshold,
      deadStockMinAgeDays: 30,
      deadStockMinQuantity: 1,
      watchlistMaxItems: 100,
      alertCooldownDays: 30,
      sessionIdleTimeoutMinutes: 120,
      alertDelayMinutes: 120,
      updatedAt: '2026-09-03T08:00:00.000Z',
    };
  }

  function createOnlineLookup(
    overrides: Partial<ScanCatalogLookupResponse> = {},
  ): ScanCatalogLookupResponse {
    return {
      generatedAt: '2026-09-04T08:00:00.000Z',
      book: createBook(),
      rareBook: null,
      settings: createSettings(5, 1),
      relatedBooks: [],
      ...overrides,
    };
  }

  type LocalScanResultWithRepeat = Awaited<ReturnType<ScanWorkflowService['recordScan']>> & {
    isImmediateRepeat: boolean;
  };
});
