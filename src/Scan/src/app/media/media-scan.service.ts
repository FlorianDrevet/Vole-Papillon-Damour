import {HttpClient, HttpErrorResponse, HttpParams} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {firstValueFrom, timeout} from 'rxjs';
import {environment} from '../../environments/environment';
import {ScanAuthService} from '../auth/scan-auth.service';
import {createScanClientId} from '../offline/scan-client-id';
import {ScanLocalStoreService} from '../offline/scan-local-store.service';
import {
  MediaNoticeResult, MediaKind, MediaCachePage, MediaEdition, MediaOutboxEntry, MediaPage, MediaPilotFair, MediaScanAction,
  MediaScanRequest, orderMediaOutbox,
} from './media-scan.model';

@Injectable({providedIn: 'root'})
export class MediaScanService {
  private readonly url = environment.apiUrl;
  private sending: Promise<{sent: number; remaining: number}> | null = null;
  private lastCacheRefresh = 0;

  constructor(private readonly http: HttpClient, private readonly store: ScanLocalStoreService,
    private readonly auth: ScanAuthService) {}

  get ownerId(): string | null { return this.auth.authState.account?.homeAccountId ?? null; }

  async fairs(): Promise<MediaPilotFair[]> {
    try {
      const fairs: MediaPilotFair[] = [];
      for (let page = 1; page <= 4; page++) {
        const response = await firstValueFrom(this.http.get<MediaPage<MediaPilotFair>>(this.url + '/scan/media/pilots',
          {params: {page, pageSize: 60}}).pipe(timeout(5000)));
        fairs.push(...response.items);
        if (!response.hasMore) break;
      }
      await this.store.setMediaState('media-pilot-fairs', fairs);
      return fairs;
    } catch {
      return await this.store.getMediaState<MediaPilotFair[]>('media-pilot-fairs') ?? [];
    }
  }

  async selectedFair(): Promise<string | null> {
    return this.ownerId ? await this.store.getMediaState<string>('media-fair:' + this.ownerId) : null;
  }

  async selectFair(id: string): Promise<void> {
    if (!this.ownerId) throw new Error('Connectez-vous avant de sélectionner une bourse.');
    await this.store.setMediaState('media-fair:' + this.ownerId, id);
  }

  async refreshCache(windowId: string): Promise<void> {
    if (Date.now() - this.lastCacheRefresh < 60_000) return;
    let cursor = await this.store.getMediaState<string>('media-cache-cursor');
    for (let page = 0; page < 10; page++) {
      const params = new HttpParams().set('windowId', windowId).set('pageSize', 100);
      const response = await firstValueFrom(this.http.get<MediaCachePage>(this.url + '/scan/media/cache',
        {params: cursor ? params.set('cursor', cursor) : params}).pipe(timeout(10000)));
      await this.store.applyMediaCache(response, cursor);
      const current = await this.store.getMediaState<string>('media-cache-cursor');
      if (current === cursor && response.hasMore) return;
      cursor = current;
      if (!response.hasMore) { this.lastCacheRefresh = Date.now(); return; }
    }
  }

  searchLocal(query: string): Promise<MediaEdition[]> { return this.store.searchMediaCache(query); }

  async search(windowId: string, query: string, page = 1): Promise<MediaPage<MediaEdition>> {
    return await firstValueFrom(this.http.get<MediaPage<MediaEdition>>(this.url + '/scan/media/catalog',
      {params: {windowId, search: query, page, pageSize: 25}}).pipe(timeout(5000)));
  }

  async notices(windowId: string, kind: MediaKind, code: string, catalogueNumber: string, title: string, artist: string): Promise<MediaNoticeResult> {
    return await firstValueFrom(this.http.post<MediaNoticeResult>(this.url + '/scan/media/notices', {
      windowId, kind, code: code || null, catalogueNumber: code ? null : catalogueNumber || null,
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
        const result = await firstValueFrom(this.http.post<{editionId: string | null}>(this.url + '/scan/media/operations',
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
