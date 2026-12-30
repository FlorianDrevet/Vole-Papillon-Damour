import {HttpClient, HttpErrorResponse, HttpParams} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {firstValueFrom, timeout} from 'rxjs';
import {environment} from '../../environments/environment';
import {ScanAuthService} from '../auth/scan-auth.service';
import {createScanClientId} from '../offline/scan-client-id';
import {ScanLocalStoreService} from '../offline/scan-local-store.service';
import {
  MediaNoticeResult, MediaKind, MediaCachePage, MediaEdition, MediaOutboxEntry, MediaPage, MediaFair, MediaScanAction,
  MediaScanRequest, orderMediaOutbox,
} from './media-scan.model';

@Injectable({providedIn: 'root'})
export class MediaScanService {
  private readonly url = environment.apiUrl;
  private sending: Promise<{sent: number; remaining: number}> | null = null;
  private readonly lastCacheRefresh = new Map<string, number>();
  private readonly fairRequests = new Map<string, Promise<MediaPage<MediaFair>>>();
  private readonly fairFreshUntil = new Map<string, number>();

  constructor(private readonly http: HttpClient, private readonly store: ScanLocalStoreService,
    private readonly auth: ScanAuthService) {}

  get ownerId(): string | null { return this.auth.authState.account?.homeAccountId ?? null; }

  async fairs(openOnly = false, fairId?: string, page = 1): Promise<MediaPage<MediaFair>> {
    const owner = this.ownerId;
    const empty = {items: [], page, pageSize: 60, hasMore: false};
    if (!owner) return empty;
    const key = `media-standard-fairs:${owner}:${openOnly}:${fairId ?? 'all'}:${page}`;
    const cached = await this.store.getMediaState<MediaPage<MediaFair>>(key);
    if (cached && Date.now() < (this.fairFreshUntil.get(key) ?? 0)) return cached;
    const existing = this.fairRequests.get(key);
    if (existing) return existing;
    const request = (async () => {
      try {
        const params: Record<string, string | number | boolean> = {page, pageSize: 60, openOnly};
        if (fairId) params['fairId'] = fairId;
        const response = await firstValueFrom(this.http.get<MediaPage<MediaFair>>(this.url + '/scan/media/fairs',
          {params}).pipe(timeout(5000)));
        if (this.ownerId !== owner) return empty;
        await this.store.setMediaState(key, response);
        this.fairFreshUntil.set(key, Date.now() + 30_000);
        return response;
      } catch { return cached ?? empty; }
    })().finally(() => this.fairRequests.delete(key));
    this.fairRequests.set(key, request);
    return request;
  }

  async selectedFair(): Promise<string | null> {
    return this.ownerId ? await this.store.getMediaState<string>('media-fair:' + this.ownerId) : null;
  }

  async selectFair(id: string): Promise<void> {
    if (!this.ownerId) throw new Error('Connectez-vous avant de sélectionner une bourse.');
    await this.store.setMediaState('media-fair:' + this.ownerId, id);
  }

  async refreshCache(): Promise<void> {
    const owner = this.ownerId;
    if (!owner || Date.now() - (this.lastCacheRefresh.get(owner) ?? 0) < 60_000) return;
    const key = 'media-standard-cache-cursor:' + owner;
    let cursor = await this.store.getMediaState<string>(key);
    for (let page = 0; page < 10; page++) {
      const params = new HttpParams().set('pageSize', 100);
      const response = await firstValueFrom(this.http.get<MediaCachePage>(this.url + '/scan/media/standard/cache',
        {params: cursor ? params.set('cursor', cursor) : params}).pipe(timeout(10000)));
      if (this.ownerId !== owner) return;
      await this.store.applyMediaCache(response, cursor, owner);
      const current = await this.store.getMediaState<string>(key);
      if (current === cursor && response.hasMore) return;
      cursor = current;
      if (!response.hasMore) { this.lastCacheRefresh.set(owner, Date.now()); return; }
    }
  }

  searchLocal(query: string): Promise<MediaEdition[]> { return this.store.searchMediaCache(query, this.ownerId); }

  async search(query: string, page = 1): Promise<MediaPage<MediaEdition>> {
    return await firstValueFrom(this.http.get<MediaPage<MediaEdition>>(this.url + '/scan/media/standard/catalog',
      {params: {search: query, page, pageSize: 25}}).pipe(timeout(5000)));
  }

  async notices(kind: MediaKind, code: string, catalogueNumber: string, title: string, artist: string): Promise<MediaNoticeResult> {
    return await firstValueFrom(this.http.post<MediaNoticeResult>(this.url + '/scan/media/standard/notices', {
      windowId: '00000000-0000-0000-0000-000000000000', kind, code: code || null, catalogueNumber: code ? null : catalogueNumber || null,
      title: code || catalogueNumber ? null : title || null, artist: code || catalogueNumber ? null : artist || null,
    }).pipe(timeout(2500)));
  }

  async queue(request: Omit<MediaScanRequest, 'operationId' | 'occurredAt'>, clientSessionId?: string,
    projection?: MediaEdition, operationId = createScanClientId()): Promise<string> {
    const ownerId = this.ownerId;
    if (!ownerId) throw new Error('Reconnectez-vous avant d’enregistrer un geste.');
    const occurredAt = new Date().toISOString();
    await this.store.putMediaOutbox({
      operationId, ownerId, clientSessionId, queuedAt: occurredAt, status: 'pending',
      request: {...request, operationId, occurredAt},
    }, projection);
    return operationId;
  }

  async pending(): Promise<MediaOutboxEntry[]> {
    return (await this.store.listMediaOutbox()).filter(e => e.ownerId === this.ownerId);
  }

  async hasBlockingSession(id: string): Promise<boolean> {
    return (await this.store.listMediaOutbox()).some(e => e.clientSessionId === id);
  }

  async retry(id: string): Promise<void> {
    const entry = (await this.pending()).find(e => e.operationId === id);
    if (entry) await this.store.putMediaOutbox({...entry, status: 'pending', error: undefined});
  }

  flush(resolveSession: (id: string) => Promise<string | null>): Promise<{sent: number; remaining: number}> {
    if (this.sending) return this.sending;
    this.sending = this.flushCore(resolveSession).finally(() => { this.sending = null; });
    return this.sending;
  }

  private async flushCore(resolveSession: (id: string) => Promise<string | null>): Promise<{sent: number; remaining: number}> {
    let sent = 0;
    const entries = orderMediaOutbox(await this.pending());
    const failed = new Set(entries.filter(e => e.status === 'rejected' || e.status === 'blocked').map(e => e.operationId));
    for (const original of entries) {
      if (failed.has(original.operationId)) continue;
      let entry = original;
      try {
        const request = {...entry.request};
        if (entry.clientSessionId && !request.sessionId) {
          const sessionId = await resolveSession(entry.clientSessionId);
          if (!sessionId) continue;
          request.sessionId = sessionId;
        }
        if (request.editionId) {
          if (failed.has(request.editionId)) continue;
          request.editionId = await this.store.getMediaState<string>('media-map:' + request.editionId) ?? request.editionId;
        }
        entry = {...entry, request, status: 'sending', error: undefined};
        await this.store.putMediaOutbox(entry);
        const path = request.fairId ? '/scan/media/standard/operations' : '/scan/media/operations';
        const result = await firstValueFrom(this.http.post<{editionId: string | null}>(this.url + path,
          request).pipe(timeout(15000)));
        await this.store.acknowledgeMedia(entry, result.editionId);
        sent++;
      } catch (error: unknown) {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        const permanent = status === 400 || status === 404 || status === 409;
        const blocked = status === 401 || status === 403;
        await this.store.putMediaOutbox({...entry, status: permanent ? 'rejected' : blocked ? 'blocked' : 'pending',
          error: permanent || blocked ? 'Geste à vérifier dans la reprise. Le serveur a refusé la transmission.' : undefined});
        if (permanent || blocked) failed.add(entry.operationId);
        if (!permanent) break;
      }
    }
    return {sent, remaining: (await this.pending()).length};
  }
}
