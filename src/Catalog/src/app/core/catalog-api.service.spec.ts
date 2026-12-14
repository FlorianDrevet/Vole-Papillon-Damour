import {provideHttpClient, withXhr} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {PLATFORM_ID} from '@angular/core';
import {TestBed} from '@angular/core/testing';

import {environment} from '../../environments/environment';
import {CATALOG_SSR_REQUEST_TIMEOUT_MS, CatalogApiService} from './catalog-api.service';
import {
  CatalogRareBookDetail,
  CatalogRareBookFilters,
  CatalogRareBookPage,
  CatalogSearchResponse,
  CatalogSimilarBooksResponse,
} from './catalog.models';

describe('CatalogApiService', () => {
  let service: CatalogApiService;
  let http: HttpTestingController;
  let ignoreCancelledRequests = false;

  function configureService(platformId: 'browser' | 'server'): void {
    TestBed.configureTestingModule({
      providers: [
        CatalogApiService,
        {provide: PLATFORM_ID, useValue: platformId},
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CatalogApiService);
    http = TestBed.inject(HttpTestingController);
  }

  beforeEach(() => {
    ignoreCancelledRequests = false;
    configureService('browser');
  });

  afterEach(() => http.verify({ignoreCancelled: ignoreCancelledRequests}));

  it('cancels stalled public detail requests after the SSR deadline', () => {
    jasmine.clock().install();
    try {
      TestBed.resetTestingModule();
      configureService('server');
      ignoreCancelledRequests = true;
      const errors: unknown[] = [];

      service.getBook('9782070363735').subscribe({error: error => errors.push(error)});
      service.getSimilarBooks('9782070363735').subscribe({error: error => errors.push(error)});
      service.getWork('OL1W').subscribe({error: error => errors.push(error)});

      const requests = [
        http.expectOne(`${environment.apiUrl}/catalog/books/9782070363735`),
        http.expectOne(`${environment.apiUrl}/catalog/books/9782070363735/similar`),
        http.expectOne(`${environment.apiUrl}/catalog/works/OL1W`),
      ];
      jasmine.clock().tick(CATALOG_SSR_REQUEST_TIMEOUT_MS);

      expect(errors.length).toBe(3);
      expect(requests.every(request => request.cancelled)).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('keeps browser detail requests open beyond the SSR deadline', () => {
    jasmine.clock().install();
    try {
      let failed = false;
      service.getBook('9782070363735').subscribe({error: () => failed = true});

      const request = http.expectOne(`${environment.apiUrl}/catalog/books/9782070363735`);
      jasmine.clock().tick(CATALOG_SSR_REQUEST_TIMEOUT_MS + 1);

      expect(failed).toBeFalse();
      expect(request.cancelled).toBeFalse();
      request.flush({});
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('builds a typed search request with the public filters', () => {
    const response: CatalogSearchResponse = {
      generatedAt: '2026-09-04T12:00:00Z',
      books: [],
      totalCount: 0,
      hasMore: false,
      page: 2,
      pageSize: 12,
      genres: ['Romans'],
    };

    service.search({
      query: 'écume',
      genre: 'Romans',
      availability: 'available',
      rareOnly: true,
      includeExhausted: true,
      sort: 'recent',
      page: 2,
      pageSize: 12,
    }).subscribe(result => expect(result).toEqual(response));

    const request = http.expectOne(request => request.url === `${environment.apiUrl}/catalog/search`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('q')).toBe('écume');
    expect(request.request.params.get('genre')).toBe('Romans');
    expect(request.request.params.get('availability')).toBe('available');
    expect(request.request.params.get('rare')).toBe('true');
    expect(request.request.params.get('includeExhausted')).toBe('true');
    expect(request.request.params.get('sort')).toBe('recent');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('12');
    request.flush(response);
  });

  it('does not send empty optional filters', () => {
    service.search().subscribe();

    const request = http.expectOne(request => request.url === `${environment.apiUrl}/catalog/search`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({
      generatedAt: '2026-09-04T12:00:00Z',
      books: [],
      totalCount: 0,
      hasMore: false,
      page: 1,
      pageSize: 24,
      genres: [],
    } satisfies CatalogSearchResponse);
  });

  it('keeps external bibliographic references separate from the local catalogue', () => {
    service.searchReferences('saint-exupéry', 2, 20).subscribe(result => {
      expect(result.query).toBe('saint-exupéry');
      expect(result.items[0].source).toBe('OpenLibrary');
    });

    const request = http.expectOne(request => request.url === `${environment.apiUrl}/catalog/reference/search`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('q')).toBe('saint-exupéry');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('20');
    request.flush({
      generatedAt: '2026-09-04T12:00:00Z',
      query: 'saint-exupéry',
      items: [{
        isbn13: '9782070612758',
        workId: 'OL42W',
        title: 'Le Petit Prince',
        authors: 'Antoine de Saint-Exupéry',
        publisher: 'Gallimard',
        publicationYear: 1999,
        coverUrl: 'https://covers.openlibrary.org/isbn/9782070612758-M.jpg',
        source: 'OpenLibrary',
      }],
      page: 2,
      pageSize: 20,
    });
  });

  it('requests similar books for the requested catalogue edition', () => {
    const response = {
      books: [{
        isbn13: '9782070612758',
        title: 'Le Petit Prince',
        authors: 'Antoine de Saint-Exupéry',
        publisher: 'Gallimard',
        publicationYear: 1999,
        physicalFormat: 'Poche',
        language: 'fr',
        genre: 'Jeunesse',
        workId: 'work-1',
        coverUrl: null,
        quantityAvailable: 1,
        quantityAnnounced: 0,
        nextFairAt: null,
        lastAvailableAt: '2026-09-10T10:00:00Z',
        firstSeenAt: '2026-09-10T10:00:00Z',
        updatedAt: '2026-09-10T10:00:00Z',
        isRare: false,
        reason: 'SameAuthor',
      }],
    } satisfies CatalogSimilarBooksResponse;

    service.getSimilarBooks('9782070408504').subscribe(result => expect(result).toEqual(response));

    const request = http.expectOne(
      `${environment.apiUrl}/catalog/books/9782070408504/similar`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(response);
  });

  it('declares and withdraws an anonymous favorite without an account token', () => {
    const isbn13 = '9782070612758';
    service.declareAnonymousFavorite(isbn13).subscribe(result => {
      expect(result).toEqual({isbn13, count: 2});
    });
    const declaration = http.expectOne(`${environment.apiUrl}/catalog/favorites/declarations`);
    expect(declaration.request.method).toBe('POST');
    expect(declaration.request.body).toEqual({isbn13});
    expect(declaration.request.headers.has('Authorization')).toBeFalse();
    declaration.flush({isbn13, count: 2});

    service.withdrawAnonymousFavorite(isbn13).subscribe(result => {
      expect(result).toEqual({isbn13, count: 1});
    });
    const withdrawal = http.expectOne(
      `${environment.apiUrl}/catalog/favorites/declarations/${isbn13}`,
    );
    expect(withdrawal.request.method).toBe('DELETE');
    expect(withdrawal.request.headers.has('Authorization')).toBeFalse();
    withdrawal.flush({isbn13, count: 1});
  });

  it('requests suggestions from a typed favorite ISBN list and threshold', () => {
    service.getFavoriteSuggestions(['9782070612758', '9782070408504'], 3).subscribe(result => {
      expect(result.minimumHearts).toBe(3);
      expect(result.items).toEqual([]);
    });

    const request = http.expectOne(`${environment.apiUrl}/catalog/favorites/suggestions`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      isbn13s: ['9782070612758', '9782070408504'],
      minimumHearts: 3,
    });
    request.flush({status: 'Enabled', minimumHearts: 3, items: [], seeds: []});
  });

  it('maps the public upcoming event collection and keeps only book fairs', () => {
    service.getUpcomingFairs().subscribe(result => {
      expect(result).toEqual([{
        id: 'fair-1',
        name: 'Bourse de printemps',
        dateStart: '2027-03-14T00:00:00Z',
        dateEnd: '2027-03-15T00:00:00Z',
        openAt: '2027-03-14T09:30:00.000Z',
        closeAt: '2027-03-15T18:00:00.000Z',
        roadNumber: 46,
        city: 'Saint-Just-Saint-Rambert',
        cityCode: 42170,
        road: 'route de Saint-Marcellin',
      }, {
        id: 'fair-2',
        name: 'Bourse d’automne',
        dateStart: '2027-10-09T00:00:00Z',
        dateEnd: '2027-10-10T00:00:00Z',
        openAt: '2027-10-09T09:30:00.000Z',
        closeAt: '2027-10-10T18:00:00.000Z',
        roadNumber: 46,
        city: 'Saint-Just-Saint-Rambert',
        cityCode: 42170,
        road: 'route de Saint-Marcellin',
      }]);
    });

    const request = http.expectOne(request => request.url === `${environment.apiUrl}/asso-events`);
    expect(request.request.method).toBe('GET');
    request.flush([
      {
        id: 'fair-1',
        name: 'Bourse de printemps',
        eventType: 'Books',
        dateStart: '2027-03-14T00:00:00Z',
        dateEnd: '2027-03-15T00:00:00Z',
        hourOpenDoors: '2026-10-05T09:30:00Z',
        hourCloseDoors: '2026-10-05T18:00:00Z',
        roadNumber: 46,
        city: 'Saint-Just-Saint-Rambert',
        cityCode: 42170,
        road: 'route de Saint-Marcellin',
      },
      {
        id: 'bingo-1',
        name: 'Grand loto',
        eventType: 'Bingo',
        dateStart: '2027-05-01T00:00:00Z',
        dateEnd: null,
        hourOpenDoors: '2027-05-01T14:00:00Z',
        hourCloseDoors: '2027-05-01T18:00:00Z',
        roadNumber: 46,
        city: 'Saint-Just-Saint-Rambert',
        cityCode: 42170,
        road: 'route de Saint-Marcellin',
      },
      {
        id: 'fair-2',
        name: 'Bourse d’automne',
        eventType: 'Books',
        dateStart: '2027-10-09T00:00:00Z',
        dateEnd: '2027-10-10T00:00:00Z',
        hourOpenDoors: '2027-10-09T09:30:00Z',
        hourCloseDoors: '2027-10-10T18:00:00Z',
        roadNumber: 46,
        city: 'Saint-Just-Saint-Rambert',
        cityCode: 42170,
        road: 'route de Saint-Marcellin',
      },
    ]);
  });

  it('does not expose the removed legacy next-fair request', () => {
    expect((service as unknown as {getNextFair?: unknown}).getNextFair).toBeUndefined();
  });

  it('builds dedicated public rare-book list and detail requests', () => {
    const page = {
      generatedAt: '2026-09-17T10:00:00Z',
      books: [],
      totalCount: 0,
      page: 1,
      pageSize: 24,
    } satisfies CatalogRareBookPage;
    const legacyShelfFilters = {
      search: 'atlas',
      shelf: 'Illustrés',
      includeSold: false,
      sort: 'price-desc',
      page: 2,
      pageSize: 12,
    } as unknown as CatalogRareBookFilters;
    service.getPublicRareBooks(legacyShelfFilters).subscribe(result => expect(result).toEqual(page));
    const listRequest = http.expectOne(request => request.url === `${environment.apiUrl}/catalog/rare-books`);
    expect(listRequest.request.params.get('search')).toBe('atlas');
    expect(listRequest.request.params.has('shelf')).toBeFalse();
    expect(listRequest.request.params.get('includeSold')).toBe('false');
    expect(listRequest.request.params.get('sort')).toBe('price-desc');
    expect(listRequest.request.params.get('page')).toBe('2');
    expect(listRequest.request.params.get('pageSize')).toBe('12');
    listRequest.flush(page);

    const detail = {rareBook: {} as unknown as CatalogRareBookDetail['rareBook'], relatedBooks: []} as CatalogRareBookDetail;
    const rareBookId = 'e56118db-233a-4bb2-931d-4d2c50d98901';
    service.getPublicRareBook(rareBookId).subscribe(result => expect(result).toEqual(detail));
    const detailRequest = http.expectOne(
      request => request.url === `${environment.apiUrl}/catalog/rare-books/${rareBookId}`,
    );
    expect(detailRequest.request.method).toBe('GET');
    detailRequest.flush(detail);
  });
});
