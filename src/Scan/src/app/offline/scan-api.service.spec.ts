import {provideHttpClient, withXhr} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {TimeoutError} from 'rxjs';

import {environment} from '../../environments/environment';
import {ScanApiService} from './scan-api.service';
import {
  ScanCatalogDeltaResponse,
  ScanBookResponse,
  ScanSessionResponse,
  ScanVolunteerStatisticsResponse,
  ScanCatalogLookupResponse,
} from './scan-offline.model';

describe('ScanApiService', () => {
  let service: ScanApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ScanApiService,
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ScanApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('retrieves a public catalog fiche by ISBN', () => {
    let received: {isbn13: string; title: string | null} | undefined;
    service.getPublicCatalogBook('9782070363735').subscribe(value => received = value);

    const request = http.expectOne(`${environment.apiUrl}/catalog/books/9782070363735`);
    expect(request.request.method).toBe('GET');
    request.flush({isbn13: '9782070363735', title: 'Le Petit Prince'});

    expect(received).toEqual({isbn13: '9782070363735', title: 'Le Petit Prince'});
  });

  it('looks up the cash catalog projection for an internal EAN without related editions', () => {
    const response = createScanCatalogLookup();
    let received: typeof response | undefined;
    service.getScanCatalogBook('2000000000015').subscribe(value => received = value);

    const request = http.expectOne(`${environment.apiUrl}/scan/catalog/books/2000000000015`);
    expect(request.request.method).toBe('GET');
    request.flush(response);

    expect(received).toEqual(response);
  });

  it('requests bounded related editions for triage', () => {
    service.getScanCatalogBook('9782070363735', true).subscribe();

    const request = http.expectOne(
      `${environment.apiUrl}/scan/catalog/books/9782070363735?includeRelated=true`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(createScanCatalogLookup());
  });

  it('cancels a scan catalog request after 750 ms', (done: DoneFn) => {
    let request: ReturnType<HttpTestingController['expectOne']> | undefined;
    service.getScanCatalogBook('9782070363735', true).subscribe({
      error: error => {
        expect(error).toEqual(jasmine.any(TimeoutError));
        expect(request?.cancelled).toBeTrue();
        done();
      },
    });

    request = http.expectOne(
      `${environment.apiUrl}/scan/catalog/books/9782070363735?includeRelated=true`,
    );
  });

  it('requests the full catalog when no watermark exists', () => {
    const response = createDelta();
    let received: ScanCatalogDeltaResponse | undefined;
    service.getCatalogDelta(null).subscribe(value => received = value);

    const request = http.expectOne(`${environment.apiUrl}/scan/catalog/delta`);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    expect(received).toEqual(response);
  });

  it('sends the scan gesture to the session endpoint', () => {
    const response = createScanResponse();
    const gesture = {
      isbn: '9782070363735',
      kept: true,
      occurredAt: '2026-09-03T08:00:00.000Z',
      clientGestureId: 'gesture-1',
    };
    service.scanBook('session-1', gesture).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/scan/sessions/session-1/scans`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(gesture);
    request.flush(response);
  });

  it('requests the private volunteer statistics snapshot', () => {
    const response = createStatisticsResponse();
    let received: ScanVolunteerStatisticsResponse | undefined;
    service.getVolunteerStatistics().subscribe(value => received = value);

    const request = http.expectOne(`${environment.apiUrl}/scan/me/statistics`);
    expect(request.request.method).toBe('GET');
    request.flush(response);

    expect(received).toEqual(response);
  });

  it('sends a cash sale to the sale endpoint', () => {
    const sale = {
      isbn: '9782070363735',
      quantity: 1,
      occurredAt: '2026-09-03T08:00:00.000Z',
      clientGestureId: 'sale-1',
      checkoutPassageId: 'passage-1',
    };
    service.registerSale(sale).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/scan/sales`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(sale);
    request.flush({});
  });

  it('sends an ordinary sale correction to the dedicated endpoint', () => {
    const correction = {
      occurredAt: '2026-09-03T08:00:10.000Z',
      clientGestureId: 'void-1',
    };
    service.voidSale('sale-movement-1', correction).subscribe();

    const request = http.expectOne(
      `${environment.apiUrl}/scan/sales/sale-movement-1/void`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(correction);
    request.flush({});
  });

  it('associates a checkout passage from the member credential', () => {
    const association = {
      credential: 'VPDC1.AAAA.BBBB',
      occurredAt: '2026-09-03T08:00:00.000Z',
    };
    service.associatePassage('passage-1', association).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/scan/passages/passage-1/member`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(association);
    request.flush({
      checkoutPassageId: 'passage-1',
      status: 'Associated',
      displayLabel: 'Camille',
      alreadyProcessed: false,
    });
  });

  it('resolves a member card to a display label for cash-desk confirmation', () => {
    service.resolveMemberCard('VPDC1.AAAA.BBBB').subscribe();

    const request = http.expectOne(`${environment.apiUrl}/scan/member-cards/resolve`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({credential: 'VPDC1.AAAA.BBBB'});
    request.flush({displayLabel: 'Camille'});
  });

  it('sends a rare cash sale without any price or ordinary sale fields', () => {
    const sale = {
      occurredAt: '2026-09-03T08:00:00.000Z',
      scanSessionId: 'session-1',
      assoEventsId: null,
      checkoutPassageId: 'passage-1',
    };
    service.markRareBookSold('rare-1', sale).subscribe();

    const request = http.expectOne(environment.apiUrl + '/rare-books/cash/rare-1/sold');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(sale);
    expect(request.request.body.price).toBeUndefined();
    expect(request.request.body.quantity).toBeUndefined();
    request.flush({});
  });

  it('restores a rare cash sale through the dedicated correction endpoint', () => {
    service.restoreRareBookAvailability('rare-1').subscribe();

    const request = http.expectOne(environment.apiUrl + '/rare-books/cash/rare-1/restore');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({});
  });

  it('sends rare-book search, status and paging to the server', () => {
    service.getRareBooksAdmin({search: 'Victor Hugo', status: 'Draft', page: 2, pageSize: 24}).subscribe();

    const request = http.expectOne(
      `${environment.apiUrl}/rare-books/admin?availability=all&search=Victor%20Hugo&status=Draft&page=2&pageSize=24`,
    );
    expect(request.request.method).toBe('GET');
    request.flush({generatedAt: '2026-11-21T10:00:00Z', books: [], totalCount: 0, page: 2, pageSize: 24});
  });

  it('times out when the rare-book admin list never responds', () => {
    jasmine.clock().install();
    try {
      let receivedError: unknown;
      service.getRareBooksAdmin().subscribe({error: error => receivedError = error});

      const request = http.expectOne(
        `${environment.apiUrl}/rare-books/admin?availability=all&page=1&pageSize=24`,
      );
      jasmine.clock().tick(30_000);

      expect(receivedError).toEqual(jasmine.any(TimeoutError));
      expect(request.cancelled).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('opens a session with the local client id for idempotent replay', () => {
    const response = createSessionResponse();
    const openRequest = {
      mode: 'AvailableNow' as const,
      targetAssoEventsId: null,
      clientSessionId: 'session-1',
      startedAt: '2026-09-03T08:00:00.000Z',
    };
    service.openSession(openRequest).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/scan/sessions`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(openRequest);
    request.flush(response);
  });

  it('passes the delta watermark as a query parameter', () => {
    service.getCatalogDelta('2026-09-03T08:00:00.000Z').subscribe();

    const request = http.expectOne(
      `${environment.apiUrl}/scan/catalog/delta?since=2026-09-03T08:00:00.000Z`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(createDelta());
  });

  it('times out when the scan catalog never responds', () => {
    jasmine.clock().install();
    try {
      let receivedError: unknown;
      service.getCatalogDelta(null).subscribe({error: error => receivedError = error});

      const request = http.expectOne(`${environment.apiUrl}/scan/catalog/delta`);
      jasmine.clock().tick(45_000);

      expect(receivedError).toEqual(jasmine.any(TimeoutError));
      expect(request.cancelled).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('retrieves the matching manual requester contact for a scanned ISBN', () => {
    const candidate = {
      requestId: 'request-1',
      firstName: 'Camille',
      lastName: 'DUPONT',
      phone: '0612345678',
    };
    let received: typeof candidate | null | undefined;
    service.getManualRequestCandidate('9782070363735').subscribe(value => received = value);

    const request = http.expectOne(
      `${environment.apiUrl}/scan/manual-requests/candidate?isbn13=9782070363735`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(candidate);

    expect(received).toEqual(candidate);
  });

  it('maps an empty manual request candidate response to null', () => {
    let received: unknown;
    service.getManualRequestCandidate('9782070363735').subscribe(value => received = value);

    const request = http.expectOne(
      `${environment.apiUrl}/scan/manual-requests/candidate?isbn13=9782070363735`,
    );
    request.flush(null, {status: 204, statusText: 'No Content'});

    expect(received).toBeNull();
  });

  function createDelta(): ScanCatalogDeltaResponse {
    return {
      generatedAt: '2026-09-03T08:00:00.000Z',
      nextWatermark: '2026-09-03T08:00:00.000Z',
      nextFair: null,
      books: [],
      rareBooks: [],
      removedRareBookIds: [],
      settings: {
        duplicateThreshold: 5,
        demandSalesThreshold: 1,
        deadStockMinAgeDays: 30,
        deadStockMinQuantity: 1,
        watchlistMaxItems: 100,
        alertCooldownDays: 30,
        sessionIdleTimeoutMinutes: 120,
        alertDelayMinutes: 120,
        updatedAt: '2026-09-03T08:00:00.000Z',
      },
    };
  }

  function createScanCatalogLookup(): ScanCatalogLookupResponse {
    return {
      generatedAt: '2026-09-04T08:00:00.000Z',
      book: null,
      rareBook: null,
      settings: createDelta().settings,
      relatedBooks: [],
    };
  }

  function createScanResponse(): ScanBookResponse {
    return {
      isbn13: '9782070363735',
      verdict: 'FirstCopy',
      heldForManualRequest: false,
      qtyAvailable: 1,
      qtyAnnounced: 0,
      scanSessionId: 'session-1',
      movementType: 'DirectEntry',
      alreadyProcessed: false,
      clockSuspect: false,
    };
  }

  function createSessionResponse(): ScanSessionResponse {
    return {
      scanSessionId: 'session-1',
      volunteerId: 'volunteer-1',
      mode: 'AvailableNow',
      targetAssoEventsId: null,
      startedAt: '2026-09-03T08:00:00.000Z',
      lastScanAt: '2026-09-03T08:00:00.000Z',
      lastSyncAt: '2026-09-03T08:00:00.000Z',
      lateArrivals: false,
      endedAt: null,
      closeReason: null,
      status: 'InProgress',
      reusedExistingSession: false,
      scannedCount: 0,
      keptCount: 0,
      rejectedCount: 0,
    };
  }

  function createStatisticsResponse(): ScanVolunteerStatisticsResponse {
    return {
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
  }
});
