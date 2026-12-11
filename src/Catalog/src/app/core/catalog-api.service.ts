import {isPlatformServer} from '@angular/common';
import {HttpClient, HttpParams} from '@angular/common/http';
import {Inject, Injectable, PLATFORM_ID} from '@angular/core';
import {Observable, map, timeout} from 'rxjs';

import {environment} from '../../environments/environment';
import {
  CatalogAnonymousFavoriteResponse,
  CatalogBook,
  CatalogFavoriteSuggestionsResponse,
  CatalogIsbndbEditionSearchResponse,
  CatalogPublicEventResponse,
  CatalogReferenceSearchResponse,
  CatalogFair,
  CatalogRareBookDetail,
  CatalogRareBookFilters,
  CatalogRareBookPage,
  CatalogSearchParams,
  CatalogSearchResponse,
  CatalogSimilarBooksResponse,
  CatalogWorkResponse,
} from './catalog.models';

export const CATALOG_SSR_REQUEST_TIMEOUT_MS = 6_000;

@Injectable({providedIn: 'root'})
export class CatalogApiService {
  private readonly apiUrl = environment.apiUrl.replace(/\/$/, '');

  constructor(
    private readonly http: HttpClient,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {}

  declareAnonymousFavorite(isbn13: string): Observable<CatalogAnonymousFavoriteResponse> {
    return this.http.post<CatalogAnonymousFavoriteResponse>(
      `${this.apiUrl}/catalog/favorites/declarations`,
      {isbn13},
    );
  }

  withdrawAnonymousFavorite(isbn13: string): Observable<CatalogAnonymousFavoriteResponse> {
    return this.http.delete<CatalogAnonymousFavoriteResponse>(
      `${this.apiUrl}/catalog/favorites/declarations/${encodeURIComponent(isbn13)}`,
    );
  }

  getFavoriteSuggestions(
    isbn13s: readonly string[],
    minimumHearts: number,
  ): Observable<CatalogFavoriteSuggestionsResponse> {
    return this.http.post<CatalogFavoriteSuggestionsResponse>(
      `${this.apiUrl}/catalog/favorites/suggestions`,
      {isbn13s, minimumHearts},
    );
  }

  search(params: CatalogSearchParams = {}): Observable<CatalogSearchResponse> {
    let httpParams = new HttpParams();
    if (params.query?.trim()) {
      httpParams = httpParams.set('q', params.query.trim());
    }
    if (params.genre?.trim()) {
      httpParams = httpParams.set('genre', params.genre.trim());
    }
    if (params.availability && params.availability !== 'all') {
      httpParams = httpParams.set('availability', params.availability);
    }
    if (params.rareOnly) {
      httpParams = httpParams.set('rare', 'true');
    }
    if (params.includeExhausted) {
      httpParams = httpParams.set('includeExhausted', 'true');
    }
    if (params.includeTotalCount) {
      httpParams = httpParams.set('includeTotalCount', 'true');
    }
    if (params.sort && params.sort !== 'relevance') {
      httpParams = httpParams.set('sort', params.sort);
    }
    if (params.page !== undefined) {
      httpParams = httpParams.set('page', params.page);
    }
    if (params.pageSize !== undefined) {
      httpParams = httpParams.set('pageSize', params.pageSize);
    }

    return this.http.get<CatalogSearchResponse>(`${this.apiUrl}/catalog/search`, {
      params: httpParams,
    });
  }

  getBook(isbn13: string): Observable<CatalogBook> {
    return this.withSsrTimeout(this.http.get<CatalogBook>(
      `${this.apiUrl}/catalog/books/${encodeURIComponent(isbn13)}`,
    ));
  }

  getSimilarBooks(isbn13: string): Observable<CatalogSimilarBooksResponse> {
    return this.withSsrTimeout(this.http.get<CatalogSimilarBooksResponse>(
      `${this.apiUrl}/catalog/books/${encodeURIComponent(isbn13)}/similar`,
    ));
  }

  getUpcomingFairs(): Observable<CatalogFair[]> {
    return this.http.get<CatalogPublicEventResponse[]>(`${this.apiUrl}/asso-events`).pipe(
      map(events => events
        .filter(event => event.eventType.toLowerCase() === 'books')
        .map(event => this.mapPublicEventToFair(event))),
    );
  }

  private mapPublicEventToFair(event: CatalogPublicEventResponse): CatalogFair {
    return {
      id: event.id,
      name: event.name,
      dateStart: event.dateStart,
      dateEnd: event.dateEnd,
      openAt: event.hourOpenDoors
        ? this.combineDateAndWallClock(event.dateStart, event.hourOpenDoors)
        : event.dateStart,
      closeAt: event.hourCloseDoors
        ? this.combineDateAndWallClock(event.dateEnd ?? event.dateStart, event.hourCloseDoors)
        : event.dateEnd,
      roadNumber: event.roadNumber,
      city: event.city,
      cityCode: event.cityCode,
      road: event.road,
    };
  }

  /** The event API stores opening/closing values as UTC wall-clock components. */
  private combineDateAndWallClock(dateValue: string, wallClockValue: string): string {
    const date = new Date(dateValue);
    const wallClock = new Date(wallClockValue);
    return new Date(Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      wallClock.getUTCHours(),
      wallClock.getUTCMinutes(),
      wallClock.getUTCSeconds(),
      wallClock.getUTCMilliseconds(),
    )).toISOString();
  }

  getWork(workId: string): Observable<CatalogWorkResponse> {
    return this.withSsrTimeout(this.http.get<CatalogWorkResponse>(
      `${this.apiUrl}/catalog/works/${encodeURIComponent(workId)}`,
    ));
  }

  private withSsrTimeout<T>(request: Observable<T>): Observable<T> {
    return isPlatformServer(this.platformId)
      ? request.pipe(timeout({first: CATALOG_SSR_REQUEST_TIMEOUT_MS}))
      : request;
  }

  searchReferences(
    query: string,
    page = 1,
    pageSize = 20,
  ): Observable<CatalogReferenceSearchResponse> {
    const httpParams = new HttpParams()
      .set('q', query.trim())
      .set('page', page)
      .set('pageSize', pageSize);

    return this.http.get<CatalogReferenceSearchResponse>(
      `${this.apiUrl}/catalog/reference/search`,
      {params: httpParams},
    );
  }

  searchIsbndbEditions(query: string): Observable<CatalogIsbndbEditionSearchResponse> {
    const params = new HttpParams().set('q', query.trim());
    return this.http.get<CatalogIsbndbEditionSearchResponse>(
      `${this.apiUrl}/catalog/reference/isbndb`,
      {params},
    );
  }

  getPublicRareBooks(filters: CatalogRareBookFilters = {}): Observable<CatalogRareBookPage> {
    let httpParams = new HttpParams();
    if (filters.search?.trim()) {
      httpParams = httpParams.set('search', filters.search.trim());
    }
    if (filters.includeSold !== undefined) {
      httpParams = httpParams.set('includeSold', filters.includeSold);
    }
    if (filters.sort) {
      httpParams = httpParams.set('sort', filters.sort);
    }
    if (filters.page !== undefined) {
      httpParams = httpParams.set('page', filters.page);
    }
    if (filters.pageSize !== undefined) {
      httpParams = httpParams.set('pageSize', filters.pageSize);
    }

    return this.http.get<CatalogRareBookPage>(`${this.apiUrl}/catalog/rare-books`, {
      params: httpParams,
    });
  }

  getPublicRareBook(identifier: string): Observable<CatalogRareBookDetail> {
    return this.http.get<CatalogRareBookDetail>(
      `${this.apiUrl}/catalog/rare-books/${encodeURIComponent(identifier)}`,
    );
  }
}
