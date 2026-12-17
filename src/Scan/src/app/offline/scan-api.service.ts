import {HttpClient, HttpParams} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {Observable, map, timeout} from 'rxjs';

import {environment} from '../../environments/environment';
import {
  ScanBookResponse,
  ScanBookRemovalResponse,
  ScanCatalogDeltaResponse,
  ScanSaleResponse,
  ScanSaleVoidRequest,
  ScanSaleVoidResponse,
  ScanSessionResponse,
  ScanManualRequestCandidate,
  ScanVolunteerStatisticsResponse,
  ScanPublicCatalogBook,
  ScanCatalogLookupResponse,
  DiscardBookCopyResponse,
  ScanRareBook,
} from './scan-offline.model';

const RARE_BOOKS_ADMIN_REQUEST_TIMEOUT_MS = 30_000;
const SCAN_CATALOG_REQUEST_TIMEOUT_MS = 45_000;
const CATALOG_BOOK_LOOKUP_TIMEOUT_MS = 15_000;
const SCAN_CATALOG_BOOK_LOOKUP_TIMEOUT_MS = 750;
const SCAN_BOOK_DISCARD_TIMEOUT_MS = 30_000;
const SCAN_CASH_REQUEST_TIMEOUT_MS = 30_000;

export interface OpenScanSessionRequest {
  mode: 'AvailableNow' | 'NextFair';
  targetAssoEventsId: string | null;
  clientSessionId: string;
  startedAt: string;
}
export interface ScanBookRequest {
  isbn: string;
  kept: boolean;
  occurredAt: string;
  clientGestureId: string;
}

export interface RegisterSaleRequest {
  isbn: string;
  quantity: number;
  occurredAt: string;
  clientGestureId: string;
  checkoutPassageId?: string | null;
}

export interface AssociateCheckoutPassageRequest {
  credential: string;
  occurredAt: string;
}

export interface ScanPassageAssociationResponse {
  checkoutPassageId: string;
  status: 'Associated' | 'Accepted' | 'Unresolved';
  displayLabel: string | null;
  alreadyProcessed: boolean;
}

export interface ResolveMemberCardResponse {
  displayLabel: string;
}

export interface MarkRareBookSoldRequest {
  occurredAt: string;
  scanSessionId: string | null;
  assoEventsId: string | null;
  checkoutPassageId?: string | null;
}

export interface CloseScanSessionRequest {
  closeReason: 'Manual' | 'Inactivity' | 'Disconnect' | 'TokenExpired';
}

export type ScanRareBookCreateRequest = Omit<ScanRareBook, 'clientId' | 'serverId' | 'clientGestureId' | 'status' |
  'isSold' | 'thumbnail' | 'updatedAt' | 'rowVersion' | 'syncStatus' | 'lastError'> & {
  clientGestureId: string;
};

export interface ScanRareBookUpdateRequest extends Omit<ScanRareBookCreateRequest, 'clientGestureId'> {
  rowVersion: string;
}

export interface ScanRareBookPhotoResponse {
  id: string;
  blobUri: string;
  blobName: string;
  caption: string | null;
  position: number;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface ScanRareBookResponse {
  internalCode?: string | null;
  id: string;
  slug: string;
  isbn13: string | null;
  title: string;
  authorMention: string | null;
  publisher: string | null;
  publicationYear: number | null;
  price: number;
  condition: string;
  publicDescription: string | null;
  status: 'Draft' | 'Published';
  isSold: boolean;
  soldAt: string | null;
  soldAtFairId: string | null;
  soldInSessionId: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  rowVersion: string;
  photos: ScanRareBookPhotoResponse[];
}

export interface ScanRareBookPageResponse {
  generatedAt: string;
  books: ScanRareBookResponse[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface ScanRareBookAdminListRequest {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

@Injectable({providedIn: 'root'})
export class ScanApiService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  getCatalogDelta(since: string | null): Observable<ScanCatalogDeltaResponse> {
    let params = new HttpParams();
    if (since) {
      params = params.set('since', since);
    }

    return this.http.get<ScanCatalogDeltaResponse>(
      `${this.baseUrl}/scan/catalog/delta`,
      {params},
    ).pipe(timeout({first: SCAN_CATALOG_REQUEST_TIMEOUT_MS}));
  }

  getScanCatalogBook(code: string, includeRelated = false): Observable<ScanCatalogLookupResponse> {
    let params = new HttpParams();
    if (includeRelated) {
      params = params.set('includeRelated', 'true');
    }

    return this.http.get<ScanCatalogLookupResponse>(
      `${this.baseUrl}/scan/catalog/books/${encodeURIComponent(code)}`,
      {params},
    ).pipe(timeout({first: SCAN_CATALOG_BOOK_LOOKUP_TIMEOUT_MS}));
  }

  getPublicCatalogBook(isbn13: string): Observable<ScanPublicCatalogBook> {
    return this.http.get<ScanPublicCatalogBook>(
      `${this.baseUrl}/catalog/books/${encodeURIComponent(isbn13)}`,
    ).pipe(timeout({first: CATALOG_BOOK_LOOKUP_TIMEOUT_MS}));
  }

  discardBookCopy(isbn13: string, clientGestureId: string): Observable<DiscardBookCopyResponse> {
    return this.http.post<DiscardBookCopyResponse>(
      `${this.baseUrl}/scan/books/${encodeURIComponent(isbn13)}/discard`,
      {clientGestureId},
    ).pipe(timeout({first: SCAN_BOOK_DISCARD_TIMEOUT_MS}));
  }

  getManualRequestCandidate(isbn13: string): Observable<ScanManualRequestCandidate | null> {
    const params = new HttpParams().set('isbn13', isbn13);
    return this.http.get<ScanManualRequestCandidate>(
      `${this.baseUrl}/scan/manual-requests/candidate`,
      {params, observe: 'response'},
    ).pipe(map(response => response.body));
  }

  getVolunteerStatistics(): Observable<ScanVolunteerStatisticsResponse> {
    return this.http.get<ScanVolunteerStatisticsResponse>(
      `${this.baseUrl}/scan/me/statistics`,
    );
  }

  openSession(request: OpenScanSessionRequest): Observable<ScanSessionResponse> {
    return this.http.post<ScanSessionResponse>(
      `${this.baseUrl}/scan/sessions`,
      request,
    );
  }

  scanBook(sessionId: string, request: ScanBookRequest): Observable<ScanBookResponse> {
    return this.http.post<ScanBookResponse>(
      `${this.baseUrl}/scan/sessions/${encodeURIComponent(sessionId)}/scans`,
      request,
    );
  }

  removeScan(
    sessionId: string,
    clientGestureId: string,
  ): Observable<ScanBookRemovalResponse> {
    return this.http.post<ScanBookRemovalResponse>(
      `${this.baseUrl}/scan/sessions/${encodeURIComponent(sessionId)}/scans/${encodeURIComponent(clientGestureId)}/remove`,
      null,
    );
  }

  registerSale(request: RegisterSaleRequest): Observable<ScanSaleResponse> {
    return this.http.post<ScanSaleResponse>(
      `${this.baseUrl}/scan/sales`,
      request,
    ).pipe(timeout({first: SCAN_CASH_REQUEST_TIMEOUT_MS}));
  }

  voidSale(
    saleMovementId: string,
    request: ScanSaleVoidRequest,
  ): Observable<ScanSaleVoidResponse> {
    return this.http.post<ScanSaleVoidResponse>(
      `${this.baseUrl}/scan/sales/${encodeURIComponent(saleMovementId)}/void`,
      request,
    ).pipe(timeout({first: SCAN_CASH_REQUEST_TIMEOUT_MS}));
  }

  associatePassage(
    checkoutPassageId: string,
    request: AssociateCheckoutPassageRequest,
  ): Observable<ScanPassageAssociationResponse> {
    return this.http.put<ScanPassageAssociationResponse>(
      `${this.baseUrl}/scan/passages/${encodeURIComponent(checkoutPassageId)}/member`,
      request,
    );
  }

  resolveMemberCard(credential: string): Observable<ResolveMemberCardResponse> {
    return this.http.post<ResolveMemberCardResponse>(
      `${this.baseUrl}/scan/member-cards/resolve`,
      {credential},
    );
  }

  markRareBookSold(
    id: string,
    request: MarkRareBookSoldRequest,
  ): Observable<ScanRareBookResponse> {
    return this.http.post<ScanRareBookResponse>(
      `${this.baseUrl}/rare-books/cash/${encodeURIComponent(id)}/sold`,
      request,
    );
  }

  restoreRareBookAvailability(id: string): Observable<ScanRareBookResponse> {
    return this.http.post<ScanRareBookResponse>(
      `${this.baseUrl}/rare-books/cash/${encodeURIComponent(id)}/restore`,
      null,
    );
  }

  closeSession(sessionId: string, request: CloseScanSessionRequest): Observable<ScanSessionResponse> {
    return this.http.post<ScanSessionResponse>(
      `${this.baseUrl}/scan/sessions/${encodeURIComponent(sessionId)}/close`,
      request,
    );
  }

  createRareBook(request: ScanRareBookCreateRequest): Observable<ScanRareBookResponse> {
    return this.http.post<ScanRareBookResponse>(
      `${this.baseUrl}/rare-books/admin`,
      request,
    );
  }

  updateRareBook(
    id: string,
    request: ScanRareBookUpdateRequest,
  ): Observable<ScanRareBookResponse> {
    return this.http.put<ScanRareBookResponse>(
      `${this.baseUrl}/rare-books/admin/${encodeURIComponent(id)}`,
      request,
    );
  }

  getRareBooksAdmin(request: ScanRareBookAdminListRequest = {}): Observable<ScanRareBookPageResponse> {
    let params = new HttpParams().set('availability', 'all');
    if (request.search?.trim()) {
      params = params.set('search', request.search.trim());
    }
    if (request.status) {
      params = params.set('status', request.status);
    }
    params = params
      .set('page', request.page ?? 1)
      .set('pageSize', request.pageSize ?? 24);

    return this.http.get<ScanRareBookPageResponse>(
      `${this.baseUrl}/rare-books/admin`,
      {params},
    ).pipe(timeout({first: RARE_BOOKS_ADMIN_REQUEST_TIMEOUT_MS}));
  }

  addRareBookPhoto(
    id: string,
    file: Blob,
    caption: string | null,
    fileName = 'photo.jpg',
  ): Observable<ScanRareBookResponse> {
    const formData = new FormData();
    formData.append('file', file, fileName);
    if (caption !== null) {
      formData.append('caption', caption);
    }
    return this.http.post<ScanRareBookResponse>(
      `${this.baseUrl}/rare-books/admin/${encodeURIComponent(id)}/photos`,
      formData,
    );
  }
}
