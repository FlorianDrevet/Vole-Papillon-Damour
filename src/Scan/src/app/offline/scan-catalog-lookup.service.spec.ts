import {HttpErrorResponse} from '@angular/common/http';
import {TestBed} from '@angular/core/testing';
import {of, throwError} from 'rxjs';

import {ScanApiService} from './scan-api.service';
import {ScanCatalogLookupService} from './scan-catalog-lookup.service';
import {ScanCatalogLookupResponse} from './scan-offline.model';

describe('ScanCatalogLookupService', () => {
  let service: ScanCatalogLookupService;
  let api: jasmine.SpyObj<ScanApiService>;

  beforeEach(() => {
    api = jasmine.createSpyObj<ScanApiService>('ScanApiService', ['getScanCatalogBook']);
    TestBed.configureTestingModule({
      providers: [
        ScanCatalogLookupService,
        {provide: ScanApiService, useValue: api},
      ],
    });
    service = TestBed.inject(ScanCatalogLookupService);
  });

  it('skips the network while the browser is offline', async () => {
    const result = await service.lookup('9782070363735', false);

    expect(result).toEqual({kind: 'unavailable', reason: 'offline'});
    expect(api.getScanCatalogBook).not.toHaveBeenCalled();
  });

  it('treats a successful absence as an authoritative online result', async () => {
    const response = createLookup({book: null, rareBook: null});
    api.getScanCatalogBook.and.returnValue(of(response));

    const result = await service.lookup('9782070363735', true);

    expect(result).toEqual({kind: 'success', response});
    expect(api.getScanCatalogBook).toHaveBeenCalledOnceWith('9782070363735', false);
  });

  it('backs off after a transient failure and retries successfully after the cooldown', async () => {
    let now = 1_000;
    spyOn(Date, 'now').and.callFake(() => now);
    api.getScanCatalogBook.and.returnValue(throwError(() => new HttpErrorResponse({status: 503})));

    expect(await service.lookup('9782070363735', true)).toEqual({
      kind: 'unavailable',
      reason: 'transient',
    });
    expect(await service.lookup('9782070363735', true)).toEqual({
      kind: 'unavailable',
      reason: 'cooldown',
    });
    expect(api.getScanCatalogBook).toHaveBeenCalledOnceWith('9782070363735', false);

    now += 15_000;
    const response = createLookup();
    api.getScanCatalogBook.and.returnValue(of(response));

    expect(await service.lookup('9782070363735', true)).toEqual({kind: 'success', response});
    expect(api.getScanCatalogBook).toHaveBeenCalledTimes(2);
  });

  it('clears the cooldown after a browser reconnect', async () => {
    api.getScanCatalogBook.and.returnValue(throwError(() => new HttpErrorResponse({status: 0})));
    await service.lookup('9782070363735', true);
    service.notifyOnline();

    const response = createLookup();
    api.getScanCatalogBook.and.returnValue(of(response));

    expect(await service.lookup('9782070363735', true)).toEqual({kind: 'success', response});
    expect(api.getScanCatalogBook).toHaveBeenCalledTimes(2);
  });

  it('keeps authorization failures distinct and does not apply the transient cooldown', async () => {
    api.getScanCatalogBook.and.returnValue(throwError(() => new HttpErrorResponse({status: 401})));

    expect(await service.lookup('9782070363735', true)).toEqual({kind: 'authorization'});
    const response = createLookup();
    api.getScanCatalogBook.and.returnValue(of(response));
    expect(await service.lookup('9782070363735', true)).toEqual({kind: 'success', response});
    expect(api.getScanCatalogBook).toHaveBeenCalledTimes(2);
  });

  function createLookup(overrides: Partial<ScanCatalogLookupResponse> = {}): ScanCatalogLookupResponse {
    return {
      generatedAt: '2026-09-04T08:00:00.000Z',
      book: {
        isbn13: '9782070363735',
        title: 'Le Petit Prince',
        authors: 'Antoine de Saint-Exupéry',
        workId: 'work-1',
        workKey: null,
        publisher: 'Gallimard',
        publicationYear: 1943,
        physicalFormat: 'Poche',
        coverUrl: null,
        otherIsbns: [],
        qtyAvailable: 1,
        qtyAnnounced: 0,
        salesCount: 0,
        isWanted: false,
        favoriteCount: 0,
        isManuallyRequested: false,
        isRare: false,
        updatedAt: '2026-09-04T07:59:00.000Z',
      },
      rareBook: null,
      settings: {
        duplicateThreshold: 5,
        demandSalesThreshold: 1,
        deadStockMinAgeDays: 180,
        deadStockMinQuantity: 3,
        watchlistMaxItems: 20,
        alertCooldownDays: 30,
        sessionIdleTimeoutMinutes: 45,
        alertDelayMinutes: 120,
        updatedAt: '2026-09-04T07:00:00.000Z',
      },
      relatedBooks: [],
      ...overrides,
    };
  }
});
