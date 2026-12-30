import {HttpErrorResponse} from '@angular/common/http';
import {Injectable, Optional} from '@angular/core';
import {firstValueFrom} from 'rxjs';

import {ScanAuthService} from '../auth/scan-auth.service';
import {ScanApiService, ScanRareBookResponse} from './scan-api.service';
import {ScanLocalStoreService} from './scan-local-store.service';
import {
  ScanBookResponse,
  ScanCatalogBook,
  ScanCatalogSyncState,
  ScanFailureKind,
  ScanOutboxEntry,
  ScanRareSaleOutboxEntry,
  ScanSaleOutboxEntry,
  ScanSessionCloseRequest,
  ScanSessionSnapshot,
  ScanSessionResponse,
  ScanSessionCounts,
  ScanRareBook,
} from './scan-offline.model';
import {ScanWorkflowService} from './scan-workflow.service';
import {ScanRareBookService} from '../rare-books/scan-rare-book.service';
import {MediaScanService} from '../media/media-scan.service';

export interface CatalogSyncSummary {
  booksReceived: number;
  booksRemoved: number;
  watermark: string;
}

export interface OutboxSyncSummary {
  sent: number;
  remaining: number;
  stoppedOnError: boolean;
  quarantined?: number;
  orphaned?: number;
  newlyQuarantined: number;
  newlyOrphaned: number;
  reattached?: number;
}

export interface SessionSyncSummary {
  catalog: CatalogSyncSummary | null;
  catalogStatus?: 'synced' | 'skipped' | 'failed' | 'unauthenticated';
  catalogSkipReason?: 'fresh' | 'retry-cooldown' | 'superseded';
  outbox: OutboxSyncSummary;
  closed: boolean;
  sessionCounts?: ScanSessionCounts | null;
}

export interface ScanSyncOptions {
  forceCatalog?: boolean;
  retryIfDue?: boolean;
}

export interface PendingActionsSyncSummary {
  outbox: OutboxSyncSummary;
  closed: boolean;
  sessionCounts: ScanSessionCounts | null;
  unauthenticated: boolean;
}

interface CatalogSyncAttempt {
  catalog: CatalogSyncSummary | null;
  status: 'synced' | 'skipped' | 'failed' | 'unauthenticated';
  skipReason?: 'fresh' | 'retry-cooldown' | 'superseded';
  error?: unknown;
}

const CATALOG_REFRESH_INTERVAL_MS = 5 * 60_000;
const CATALOG_RETRY_COOLDOWN_MS = 60_000;

@Injectable({providedIn: 'root'})
export class ScanSyncService {
  private operation = Promise.resolve();
  private catalogOperation = Promise.resolve();
  private lastCatalogSyncAttemptAt: number | null = null;
  private outboxAckRevision = 0;

  constructor(
    private readonly api: ScanApiService,
    private readonly store: ScanLocalStoreService,
    private readonly workflow: ScanWorkflowService,
    @Optional() private readonly scanAuth: ScanAuthService | null,
    @Optional() private readonly rareBookService: ScanRareBookService | null,
    @Optional() private readonly mediaService: MediaScanService | null = null,
  ) {}

  async syncCatalog(): Promise<CatalogSyncSummary> {
    await this.rareBookService?.syncPending();
    const attempt = await this.requestCatalogSync({forceCatalog: true});
    if (
      (attempt.status === 'synced' || attempt.skipReason === 'superseded') &&
      attempt.catalog
    ) {
      return attempt.catalog;
    }
    throw attempt.error ?? new Error('The catalogue refresh could not be completed.');
  }

  async flushOutbox(): Promise<OutboxSyncSummary> {
    return await this.enqueue(() => this.flushOutboxInternal());
  }

  async syncPendingActions(): Promise<PendingActionsSyncSummary> {
    return await this.enqueue(() => this.syncPendingActionsInternal());
  }

  async syncAll(options: ScanSyncOptions = {}): Promise<SessionSyncSummary> {
    const core = await this.syncPendingActions();

    if (core.unauthenticated) {
      return {
        catalog: null,
        catalogStatus: 'unauthenticated',
        outbox: core.outbox,
        closed: core.closed,
        sessionCounts: core.sessionCounts,
      };
    }

    await this.rareBookService?.syncPending();
    const catalogAttempt = await this.requestCatalogSync(options);
    return {
      catalog: catalogAttempt.catalog,
      catalogStatus: catalogAttempt.status,
      catalogSkipReason: catalogAttempt.skipReason,
      outbox: core.outbox,
      closed: core.closed,
      sessionCounts: core.sessionCounts,
    };
  }

  private async syncPendingActionsInternal(): Promise<PendingActionsSyncSummary> {
    const transfer = await this.flushOutboxInternal();
    if (this.mediaService) {
      const sessions = await this.getSessionDescriptors();
      const media = await this.mediaService.flush(async id => {
        const session = sessions.get(id);
        if (!session || this.belongsToDifferentAccount(session)) return null;
        return session.remoteSessionId ?? (await this.openRemoteSession(session)).scanSessionId;
      });
      transfer.sent += media.sent;
      transfer.remaining += media.remaining;
      transfer.stoppedOnError ||= media.remaining > 0;
    }
    if (this.scanAuth?.authState.status === 'unauthenticated') {
      return {
        outbox: transfer,
        closed: false,
        sessionCounts: null,
        unauthenticated: true,
      };
    }

    const localSession = await this.workflow.getSession();
    const sessionCounts = localSession
      ? await this.workflow.getSessionCounts(localSession.clientSessionId)
      : null;
    const closed = await this.closeRequestedSessions();
    return {
      outbox: transfer,
      closed,
      sessionCounts,
      unauthenticated: false,
    };
  }

  private async syncCatalogInternal(): Promise<CatalogSyncSummary & {applied: boolean}> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const snapshot = await this.enqueue(async () => ({
        state: await this.store.getCatalogSyncState(),
        outboxAckRevision: this.outboxAckRevision,
      }));
      const response = await firstValueFrom(
        this.api.getCatalogDelta(snapshot.state?.watermark ?? null),
      );
      const visibleBooks = response.books
        .filter(book => !book.isHidden)
        .map(({isHidden: _isHidden, ...book}) => book);
      const removedIsbn13s = response.books
        .filter(book => book.isHidden)
        .map(book => book.isbn13);
      const syncState: ScanCatalogSyncState = {
        key: 'catalog-sync',
        watermark: response.nextWatermark,
        updatedAt: response.generatedAt,
        refreshedAt: new Date().toISOString(),
        nextFair: response.nextFair,
      };

      const result = await this.enqueue(async () => {
        if (snapshot.outboxAckRevision !== this.outboxAckRevision) {
          return {kind: 'acknowledged-during-request' as const, applied: false};
        }

        const applied = await this.store.applyCatalogDelta(
          visibleBooks,
          response.settings,
          syncState,
          removedIsbn13s,
          response.rareBooks ?? [],
          response.removedRareBookIds ?? [],
        );
        if (applied) {
          await this.workflow.recordSync(new Date(response.generatedAt));
        }
        return {kind: 'applied' as const, applied};
      });

      if (result.kind === 'acknowledged-during-request' && attempt === 0) {
        continue;
      }

      return {
        booksReceived: result.applied ? visibleBooks.length : 0,
        booksRemoved: result.applied ? removedIsbn13s.length : 0,
        watermark: response.nextWatermark,
        applied: result.applied,
      };
    }

    throw new Error('The catalogue changed while refreshing and could not be retried.');
  }

  private async requestCatalogSync(options: ScanSyncOptions): Promise<CatalogSyncAttempt> {
    const refresh = async (): Promise<CatalogSyncAttempt> => {
      try {
        const state = await this.store.getCatalogSyncState();
        const now = Date.now();
        const skipReason = this.catalogSkipReason(
          state?.refreshedAt ?? state?.updatedAt ?? null,
          options,
          now,
        );
        if (skipReason) {
          return {catalog: null, status: 'skipped', skipReason} as const;
        }

        this.lastCatalogSyncAttemptAt = now;
        const catalog = await this.syncCatalogInternal();
        return catalog.applied
          ? {catalog, status: 'synced'} as const
          : {catalog, status: 'skipped', skipReason: 'superseded'} as const;
      } catch (error: unknown) {
        const status = this.handleServerAuthorizationFailure(error)
          ? 'unauthenticated'
          : 'failed';
        return {catalog: null, status, error} as const;
      }
    };
    const next = this.catalogOperation.then(refresh);
    this.catalogOperation = next.then(() => undefined, () => undefined);
    return await next;
  }

  private catalogSkipReason(
    updatedAt: string | null,
    options: ScanSyncOptions,
    now: number,
  ): 'fresh' | 'retry-cooldown' | null {
    if (options.forceCatalog) {
      return null;
    }

    const updatedAtMs = updatedAt === null ? Number.NaN : Date.parse(updatedAt);
    const ageMs = now - updatedAtMs;
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < CATALOG_REFRESH_INTERVAL_MS) {
      return 'fresh';
    }

    if (
      options.retryIfDue !== true &&
      this.lastCatalogSyncAttemptAt !== null &&
      now - this.lastCatalogSyncAttemptAt < CATALOG_RETRY_COOLDOWN_MS
    ) {
      return 'retry-cooldown';
    }

    return null;
  }

  private async flushOutboxInternal(): Promise<OutboxSyncSummary> {
    await this.bindActiveSessionToCurrentAccount();
    const reattached = await this.workflow.reattachNeedsReattachToCurrentSession();
    const entries = await this.store.listTransmittableOutboxEntries();
    const sales = (await this.store.listSaleOutboxEntries())
      .filter(entry => [
        'Pending',
        'Sending',
        'Cancelled',
        'VoidPending',
      ].includes(entry.status ?? 'Pending'));
    const rareSales = (await this.store.listRareSaleOutboxEntries())
      .filter(entry => {
        const status = entry.status ?? 'Pending';
        return status === 'Pending' || status === 'Cancelled';
      });
    const associations = (await this.store.listPassageAssociations())
      .filter(entry => entry.status === 'Pending');
    if (entries.length === 0 && sales.length === 0 && rareSales.length === 0 && associations.length === 0) {
      return await this.createOutboxSummary(0, false, reattached);
    }

    let sent = 0;
    let stoppedOnError = false;
    let quarantined = 0;
    let orphaned = 0;
    let authorizationFailed = false;

    const sessions = await this.getSessionDescriptors();
    const entriesBySession = groupEntriesBySession(entries);

    for (const [scanSessionId, sessionEntries] of entriesBySession) {
      if (authorizationFailed) {
        break;
      }

        const session = sessions.get(scanSessionId);
      if (!session) {
        for (const entry of sessionEntries) {
          await this.store.orphanOutboxEntry(
            entry.clientGestureId,
            'Livre décidé sans session locale correspondante ; publication suspendue.',
          );
          orphaned += 1;
        }
        continue;
      }

      if (this.belongsToDifferentAccount(session)) {
        stoppedOnError = true;
        continue;
      }

      let readyEntries = sessionEntries.filter(entry => isRetryDue(entry));
      let remoteSession: ScanSessionResponse;

      try {
        if (readyEntries.length === 0 && !session.closeRequested) {
          continue;
        }

        remoteSession = await this.openRemoteSession(session);
        if (isClosedRemoteSession(remoteSession)) {
          remoteSession = await this.recoverClosedRemoteSession(
            session.clientSessionId,
          );
          readyEntries = sessionEntries;
        } else if (readyEntries.length === 0) {
          continue;
        }
      } catch (error: unknown) {
        stoppedOnError = true;
        authorizationFailed = this.handleServerAuthorizationFailure(error);
        continue;
      }

      for (const entry of readyEntries) {
        if (entry.status === 'Synced') {
          const outcome = await this.removeSyncedSessionScan(
            entry,
            entry.remoteScanSessionId ?? remoteSession.scanSessionId,
          );
          if (outcome === 'removed') {
            sent += 1;
          } else {
            stoppedOnError = true;
          }
          if (outcome === 'authorization') {
            authorizationFailed = true;
            break;
          }
          continue;
        }

        let response: ScanBookResponse | null = null;
        let transmissionError: unknown = null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            response = await firstValueFrom(this.api.scanBook(
              remoteSession.scanSessionId,
              {
                isbn: entry.isbn13,
                kept: entry.kept === true,
                occurredAt: entry.occurredAt,
                clientGestureId: entry.clientGestureId,
              },
            ));
            break;
          } catch (error: unknown) {
            transmissionError = error;
            if (attempt > 0 || !isClosedScanSessionError(error)) {
              break;
            }

            try {
              // The server may close an idle session while its decided gestures
              // are still safely stored in the browser. A new client id avoids
              // replaying the same closed server record from the open endpoint.
              remoteSession = await this.recoverClosedRemoteSession(
                session.clientSessionId,
              );
            } catch (recoveryError: unknown) {
              transmissionError = recoveryError;
              break;
            }
          }
        }

        if (response) {
          await this.store.markOutboxAttempt(
            entry.clientGestureId,
            new Date().toISOString(),
            null,
            null,
          );
          const manualRequestOutcome = response.heldForManualRequest
            ? 'Held'
            : entry.verdict === 'ManualRequest' && entry.kept === true
              ? 'Missed'
              : null;
          if (manualRequestOutcome) {
            await this.store.recordManualRequestOutcome(
              entry.clientGestureId,
              manualRequestOutcome,
            );
          }
          const latestEntry = await this.store.getOutboxEntry(entry.clientGestureId);
          await this.applyServerProjection(
            entry.isbn13,
            entry.isRare,
            response,
            latestEntry?.removalRequested ? session.mode : null,
          );
          const syncedEntry = await this.store.markOutboxSynced(
            entry.clientGestureId,
            response.scanSessionId,
          );
          sent += 1;
          if (syncedEntry.removalRequested) {
            const outcome = await this.removeSyncedSessionScan(
              syncedEntry,
              response.scanSessionId,
            );
            if (outcome === 'removed') {
              sent += 1;
            } else {
              stoppedOnError = true;
            }
            if (outcome === 'authorization') {
              authorizationFailed = true;
              break;
            }
          }
        } else {
          stoppedOnError = true;
          const failureKind = classifyFailure(transmissionError);
          const attempted = await this.store.markOutboxAttempt(
            entry.clientGestureId,
            new Date().toISOString(),
            describeError(transmissionError),
            failureKind,
          );

          if (failureKind === 'authorization') {
            authorizationFailed = this.handleServerAuthorizationFailure(transmissionError);
            break;
          }

          if (
            failureKind === 'permanent' &&
            attempted.attemptCount >= MAX_PERMANENT_ATTEMPTS
          ) {
            await this.store.quarantineOutboxEntry(
              entry.clientGestureId,
              describeError(transmissionError),
            );
            quarantined += 1;
          }
        }
      }
    }

    if (!authorizationFailed) {
      for (const sale of sales.filter(entry => isRetryDue(entry))) {
        if ((sale.status ?? 'Pending') === 'VoidPending') {
          const correction = await this.transmitSaleCorrection(sale);
          if (correction === 'sent') {
            sent += 1;
          } else {
            stoppedOnError = true;
            authorizationFailed = correction === 'authorization';
            if (authorizationFailed) {
              break;
            }
          }
          continue;
        }

        const startedAt = new Date().toISOString();
        if (!await this.store.beginSaleTransmission(sale.clientGestureId, startedAt)) {
          continue;
        }

        try {
          const response = await firstValueFrom(this.api.registerSale({
            isbn: sale.isbn13,
            quantity: sale.quantity,
            occurredAt: sale.occurredAt,
            clientGestureId: sale.clientGestureId,
            ...(sale.checkoutPassageId ? {checkoutPassageId: sale.checkoutPassageId} : {}),
          }));
          const completion = await this.store.completeSaleTransmission(
            sale.clientGestureId,
            response,
            new Date().toISOString(),
          );
          if (completion === 'missing') {
            stoppedOnError = true;
            continue;
          }

          if (completion === 'cancelled') {
            const current = await this.store.getSaleOutboxEntry(sale.clientGestureId);
            const correction = current
              ? await this.transmitSaleCorrection(current)
              : 'sent';
            if (correction === 'sent') {
              sent += 1;
            } else {
              stoppedOnError = true;
              authorizationFailed = correction === 'authorization';
              if (authorizationFailed) {
                break;
              }
            }
          } else {
            sent += 1;
          }
        } catch (error: unknown) {
          stoppedOnError = true;
          const failureKind = classifyFailure(error);
          const attempted = await this.store.markSaleAttempt(
            sale.clientGestureId,
            new Date().toISOString(),
            describeError(error),
            failureKind,
          );

          if (failureKind === 'authorization') {
            authorizationFailed = this.handleServerAuthorizationFailure(error);
            break;
          }

          if (
            failureKind === 'permanent' &&
            attempted.attemptCount >= MAX_PERMANENT_ATTEMPTS
          ) {
            await this.store.quarantineSaleOutboxEntry(
              sale.clientGestureId,
              describeError(error),
            );
            quarantined += 1;
          }
        }
      }
    }

    if (!authorizationFailed) {
      for (const sale of rareSales.filter(entry => isRetryDue(entry))) {
        try {
          if ((sale.status ?? 'Pending') === 'Cancelled') {
            const response = await firstValueFrom(
              this.api.restoreRareBookAvailability(sale.rareBookId),
            );
            const localBook = await this.store.getRareBookByServerId(sale.rareBookId);
            if (localBook) {
              await this.store.putRareBooks([toLocalRareBookAfterSale(response, localBook)]);
            }
            await this.store.deleteRareSaleOutboxEntry(sale.clientGestureId);
            sent += 1;
            continue;
          }

          const response = await firstValueFrom(this.api.markRareBookSold(
            sale.rareBookId,
            {
              occurredAt: sale.occurredAt,
              scanSessionId: sale.scanSessionId,
              assoEventsId: sale.assoEventsId,
              ...(sale.checkoutPassageId ? {checkoutPassageId: sale.checkoutPassageId} : {}),
            },
          ));
          await this.store.markRareSaleAttempt(
            sale.clientGestureId,
            new Date().toISOString(),
            null,
            null,
          );
          const localBook = await this.store.getRareBookByServerId(sale.rareBookId);
          if (localBook) {
            await this.store.putRareBooks([toLocalRareBookAfterSale(response, localBook)]);
          }
          const completion = await this.store.completeRareSaleOutboxEntry(sale.clientGestureId);
          if (completion === 'cancelled') {
            const restoredResponse = await firstValueFrom(
              this.api.restoreRareBookAvailability(sale.rareBookId),
            );
            const soldBook = await this.store.getRareBookByServerId(sale.rareBookId);
            if (soldBook) {
              await this.store.putRareBooks([toLocalRareBookAfterSale(restoredResponse, soldBook)]);
            }
            await this.store.deleteRareSaleOutboxEntry(sale.clientGestureId);
          }
          sent += 1;
        } catch (error: unknown) {
          stoppedOnError = true;
          const failureKind = classifyFailure(error);
          const attempted = await this.store.markRareSaleAttempt(
            sale.clientGestureId,
            new Date().toISOString(),
            describeError(error),
            failureKind,
          );

          if (failureKind === 'authorization') {
            authorizationFailed = this.handleServerAuthorizationFailure(error);
            break;
          }

          if (
            failureKind === 'permanent' &&
            attempted.attemptCount >= MAX_PERMANENT_ATTEMPTS
          ) {
            await this.store.quarantineRareSaleOutboxEntry(
              sale.clientGestureId,
              describeError(error),
            );
            quarantined += 1;
          }
        }
      }
    }

    for (const association of associations.filter(entry => isRetryDue(entry))) {
      try {
        const response = await firstValueFrom(this.api.associatePassage(
          association.checkoutPassageId,
          {
            credential: association.credential.value,
            occurredAt: association.occurredAt,
          },
        ));
        if (
          response.checkoutPassageId !== association.checkoutPassageId ||
          !['Associated', 'Accepted', 'Unresolved'].includes(response.status)
        ) {
          throw new Error('Invalid passage association response.');
        }

        await this.store.deletePassageAssociation(association.checkoutPassageId);
        sent += 1;
      } catch (error: unknown) {
        stoppedOnError = true;
        const status = getHttpStatus(error);
        const failureKind = classifyFailure(error);
        const isConflict = status === 409;
        const nextStatus = isConflict || (
          failureKind === 'permanent' && association.attemptCount + 1 >= MAX_PERMANENT_ATTEMPTS
        ) ? 'Quarantined' as const : 'Pending' as const;
        await this.store.markPassageAssociationAttempt(
          association.checkoutPassageId,
          {
            lastAttemptAt: new Date().toISOString(),
            lastError: status === null ? 'Network request failed.' : `HTTP ${status}`,
            lastFailureKind: isConflict ? 'permanent' : failureKind,
            status: nextStatus,
          },
        );
        if (nextStatus === 'Quarantined') {
          quarantined += 1;
        }
        if (failureKind === 'authorization' && this.handleServerAuthorizationFailure(error)) {
          break;
        }
      }
    }

    if (sent > 0) {
      this.outboxAckRevision += 1;
    }
    await this.workflow.recordSync();
    const summary = await this.createOutboxSummary(sent, stoppedOnError);
    return {
      ...summary,
      newlyQuarantined: quarantined,
      newlyOrphaned: orphaned,
      reattached,
    };
  }

  private async closeRequestedSessions(): Promise<boolean> {
    await this.bindActiveSessionToCurrentAccount();
    const activeSession = await this.workflow.getSession();
    const requests = await this.store.listSessionCloseRequests();
    const sessions = new Map<string, LocalSessionDescriptor>();

    if (activeSession?.closeRequested) {
      this.addSessionDescriptor(sessions, activeSession);
    }
    for (const request of requests) {
      this.addSessionDescriptor(sessions, request);
    }

    let activeSessionClosed = false;
    for (const session of sessions.values()) {
      if (this.belongsToDifferentAccount(session)) {
        continue;
      }

      await this.store.setAsidePendingOutboxEntriesForSession(
        session.clientSessionId,
        'Livre sans décision mis de côté avant la clôture de la session.',
      );
      if (await this.store.countBlockingOutboxEntriesForSession(session.clientSessionId) > 0 ||
          await this.mediaService?.hasBlockingSession(session.clientSessionId)) {
        continue;
      }

      try {
        const openedSession = await firstValueFrom(this.api.openSession({
          mode: session.mode,
          targetAssoEventsId: session.targetAssoEventsId,
          clientSessionId: session.clientSessionId,
          startedAt: session.startedAt,
        }));
        if (isClosedRemoteSession(openedSession)) {
          activeSessionClosed = await this.clearLocallyClosedSession(
            session,
            activeSession,
          ) || activeSessionClosed;
          continue;
        }

        const closedSession = await firstValueFrom(this.api.closeSession(
          openedSession.scanSessionId,
          {closeReason: session.closeReason},
        ));
        this.outboxAckRevision += 1;
        await this.store.deleteSessionCloseRequest(session.clientSessionId);

        if (activeSession?.clientSessionId === session.clientSessionId) {
          await this.workflow.mergeRemoteSession(closedSession);
          await this.workflow.clearSession();
          await this.workflow.deleteSessionScanHistory(session.clientSessionId);
          activeSessionClosed = true;
        } else {
          await this.workflow.deleteSessionScanHistory(session.clientSessionId);
        }
      } catch (error: unknown) {
        if (isClosedScanSessionError(error)) {
          activeSessionClosed = await this.clearLocallyClosedSession(
            session,
            activeSession,
          ) || activeSessionClosed;
          continue;
        }

        if (this.handleServerAuthorizationFailure(error)) {
          break;
        }
      }
    }

    return activeSessionClosed;
  }

  private async getSessionDescriptors(): Promise<Map<string, LocalSessionDescriptor>> {
    const sessions = new Map<string, LocalSessionDescriptor>();
    const activeSession = await this.workflow.getSession();
    if (activeSession) {
      this.addSessionDescriptor(sessions, activeSession);
    }

    for (const request of await this.store.listSessionCloseRequests()) {
      this.addSessionDescriptor(sessions, request);
    }

    return sessions;
  }

  private async openRemoteSession(session: LocalSessionDescriptor): Promise<ScanSessionResponse> {
    const remoteSession = await firstValueFrom(this.api.openSession({
      mode: session.mode,
      targetAssoEventsId: session.targetAssoEventsId,
      clientSessionId: session.clientSessionId,
      startedAt: session.startedAt,
    }));
    await this.workflow.mergeRemoteSession(remoteSession);
    return remoteSession;
  }

  private async recoverClosedRemoteSession(
    clientSessionId: string,
  ): Promise<ScanSessionResponse> {
    const recoveredSession = await this.workflow.recoverClosedSession(clientSessionId);
    if (!recoveredSession) {
      throw new Error(
        'La session locale n’est plus disponible pour reprendre la synchronisation.',
      );
    }

    return await this.openRemoteSession(toSessionDescriptor(recoveredSession));
  }

  private async clearLocallyClosedSession(
    session: LocalSessionDescriptor,
    activeSession: ScanSessionSnapshot | null,
  ): Promise<boolean> {
    this.outboxAckRevision += 1;
    await this.store.deleteSessionCloseRequest(session.clientSessionId);
    if (activeSession?.clientSessionId !== session.clientSessionId) {
      return false;
    }

    await this.workflow.clearSession();
    await this.workflow.deleteSessionScanHistory(session.clientSessionId);
    return true;
  }

  private async removeSyncedSessionScan(
    entry: ScanOutboxEntry,
    fallbackScanSessionId: string,
  ): Promise<'removed' | 'failed' | 'authorization'> {
    try {
      const response = await firstValueFrom(this.api.removeScan(
        entry.remoteScanSessionId ?? fallbackScanSessionId,
        entry.clientGestureId,
      ));
      await this.applyServerProjection(entry.isbn13, entry.isRare, response);
      await this.store.completeOutboxRemoval(entry.clientGestureId);
      return 'removed';
    } catch (error: unknown) {
      const failureKind = classifyFailure(error);
      if (failureKind === 'permanent') {
        await this.workflow.rejectSessionScanRemoval(
          entry.clientGestureId,
          describeError(error),
        );
      } else {
        await this.store.markOutboxAttempt(
          entry.clientGestureId,
          new Date().toISOString(),
          describeError(error),
          failureKind,
        );
      }

      return failureKind === 'authorization' && this.handleServerAuthorizationFailure(error)
        ? 'authorization'
        : 'failed';
    }
  }

  private addSessionDescriptor(
    sessions: Map<string, LocalSessionDescriptor>,
    session: ScanSessionSnapshot | ScanSessionCloseRequest,
  ): void {
    const descriptor = toSessionDescriptor(session);
    const existing = sessions.get(descriptor.clientSessionId);
    sessions.set(descriptor.clientSessionId, {
      ...descriptor,
      volunteerId: existing?.volunteerId ?? descriptor.volunteerId,
      closeRequested: existing?.closeRequested || descriptor.closeRequested,
    });
  }

  private async createOutboxSummary(
    sent: number,
    stoppedOnError: boolean,
    reattached = 0,
  ): Promise<OutboxSyncSummary> {
    return {
      sent,
      remaining: await this.store.countBlockingOutboxEntries(),
      stoppedOnError,
      quarantined: await this.store.countQuarantinedOutboxEntries(),
      orphaned: await this.store.countOrphanedOutboxEntries(),
      newlyQuarantined: 0,
      newlyOrphaned: 0,
      reattached,
    };
  }

  private async bindActiveSessionToCurrentAccount(): Promise<void> {
    const volunteerId = this.scanAuth?.authState.account?.homeAccountId;
    if (!volunteerId) {
      return;
    }

    const session = await this.workflow.getSession();
    if (session?.volunteerId === null) {
      await this.workflow.bindSessionToVolunteer(volunteerId);
    }
  }

  private belongsToDifferentAccount(session: LocalSessionDescriptor): boolean {
    if (!this.scanAuth || !this.scanAuth.authState.account) {
      return false;
    }

    const volunteerId = this.scanAuth?.authState.account?.homeAccountId;
    return session.volunteerId !== volunteerId;
  }

  private handleServerAuthorizationFailure(error: unknown): boolean {
    if (!isAuthorizationFailure(error)) {
      return false;
    }

    this.scanAuth?.handleServerAuthorizationFailure();
    return true;
  }

  private async transmitSaleCorrection(
    sale: ScanSaleOutboxEntry,
  ): Promise<'sent' | 'failed' | 'authorization'> {
    const correctionGestureId = await this.store.ensureSaleVoidClientGestureId(
      sale.clientGestureId,
    );
    if (!correctionGestureId) {
      return 'sent';
    }

    try {
      if (!sale.saleMovementId) {
        throw new Error('The sale correction is missing its server movement identifier.');
      }

      const response = await firstValueFrom(this.api.voidSale(
        sale.saleMovementId,
        {
          occurredAt: new Date().toISOString(),
          clientGestureId: correctionGestureId,
        },
      ));
      await this.store.completeSaleCorrection(
        sale.clientGestureId,
        response,
        new Date().toISOString(),
      );
      return 'sent';
    } catch (error: unknown) {
      const failureKind = classifyFailure(error);
      const attempted = await this.store.markSaleAttempt(
        sale.clientGestureId,
        new Date().toISOString(),
        describeError(error),
        failureKind,
      );

      if (failureKind === 'authorization') {
        this.handleServerAuthorizationFailure(error);
        return 'authorization';
      }

      if (
        failureKind === 'permanent' &&
        attempted.attemptCount >= MAX_PERMANENT_ATTEMPTS
      ) {
        await this.store.quarantineSaleOutboxEntry(
          sale.clientGestureId,
          describeError(error),
        );
      }

      return 'failed';
    }
  }

  private async applyServerProjection(
    isbn13: string,
    isRare: boolean,
    response: {
      isbn13: string;
      qtyAvailable: number;
      qtyAnnounced?: number;
      salesCount?: number;
      heldForManualRequest?: boolean;
    },
    pendingRemovalMode: ScanSessionSnapshot['mode'] | null = null,
  ): Promise<void> {
    const current = await this.store.getCatalogBook(response.isbn13)
      ?? await this.store.getCatalogBook(isbn13);
    const book: ScanCatalogBook = {
      isbn13: response.isbn13,
      title: current?.title ?? null,
      authors: current?.authors ?? null,
      workId: current?.workId ?? null,
      workKey: current?.workKey ?? null,
      publisher: current?.publisher ?? null,
      publicationYear: current?.publicationYear ?? null,
      physicalFormat: current?.physicalFormat ?? null,
      coverUrl: current?.coverUrl ?? null,
      otherIsbns: current?.otherIsbns,
      qtyAvailable: Math.max(0, response.qtyAvailable - (
        pendingRemovalMode === 'AvailableNow' && !response.heldForManualRequest ? 1 : 0)),
      qtyAnnounced: Math.max(0, (response.qtyAnnounced ?? current?.qtyAnnounced ?? 0) - (
        pendingRemovalMode === 'NextFair' && !response.heldForManualRequest ? 1 : 0)),
      salesCount: response.salesCount ?? current?.salesCount ?? 0,
      isWanted: current?.isWanted ?? false,
      favoriteCount: current?.favoriteCount ?? 0,
      isManuallyRequested: current?.isManuallyRequested ?? false,
      isRare: current?.isRare ?? isRare,
      updatedAt: new Date().toISOString(),
    };
    await this.store.putCatalogBooks([book]);
  }

  private async enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.operation.then(work, work);
    this.operation = next.then(() => undefined, () => undefined);
    return await next;
  }
}

interface LocalSessionDescriptor {
  clientSessionId: string;
  remoteSessionId: string | null;
  volunteerId: string | null;
  mode: 'AvailableNow' | 'NextFair';
  targetAssoEventsId: string | null;
  closeReason: 'Manual' | 'Inactivity' | 'Disconnect' | 'TokenExpired';
  closeRequested: boolean;
  startedAt: string;
}

// Keep the client retry budget aligned with the backend's alert outbox policy.
const MAX_PERMANENT_ATTEMPTS = 5;
const RETRY_BACKOFF_BASE_MS = 60_000;
const RETRY_BACKOFF_MAX_MS = 15 * 60_000;

function toSessionDescriptor(
  session: ScanSessionSnapshot | ScanSessionCloseRequest,
): LocalSessionDescriptor {
  const startedAt = 'requestedAt' in session
    ? session.startedAt ?? session.requestedAt
    : session.startedAt;

  return {
    clientSessionId: session.clientSessionId,
    remoteSessionId: session.remoteSessionId ?? null,
    volunteerId: session.volunteerId ?? null,
    mode: session.mode,
    targetAssoEventsId: session.targetAssoEventsId,
    closeReason: session.closeReason ?? 'Manual',
    closeRequested: 'closeRequested' in session ? session.closeRequested === true : true,
    startedAt,
  };
}

function groupEntriesBySession(
  entries: readonly ScanOutboxEntry[],
): Map<string, ScanOutboxEntry[]> {
  const grouped = new Map<string, ScanOutboxEntry[]>();
  for (const entry of entries) {
    const sessionEntries = grouped.get(entry.clientSessionId) ?? [];
    sessionEntries.push(entry);
    grouped.set(entry.clientSessionId, sessionEntries);
  }
  return grouped;
}

function isRetryDue(entry: {
  attemptCount: number;
  lastAttemptAt: string | null;
  lastFailureKind?: ScanFailureKind | null;
}): boolean {
  if (!entry.lastAttemptAt || entry.lastFailureKind !== 'transient') {
    return true;
  }

  const lastAttemptAt = Date.parse(entry.lastAttemptAt);
  if (!Number.isFinite(lastAttemptAt)) {
    return true;
  }

  const backoff = Math.min(
    RETRY_BACKOFF_MAX_MS,
    RETRY_BACKOFF_BASE_MS * 2 ** Math.max(0, entry.attemptCount - 1),
  );
  return Date.now() - lastAttemptAt >= backoff;
}

function classifyFailure(error: unknown): ScanFailureKind {
  const status = getHttpStatus(error);
  if (status === 401 || status === 403) {
    return 'authorization';
  }
  if (status === 400 || status === 422) {
    return 'permanent';
  }
  return 'transient';
}

function isAuthorizationFailure(error: unknown): boolean {
  return classifyFailure(error) === 'authorization';
}

function isClosedScanSessionError(error: unknown): boolean {
  if (getHttpStatus(error) !== 409) {
    return false;
  }

  const body = error instanceof HttpErrorResponse ? error.error : error;
  if (typeof body !== 'object' || body === null) {
    return typeof body === 'string' && body.includes('Scan session is already closed');
  }

  const code = (body as {code?: unknown}).code;
  if (code === 'Book.ScanSessionClosed') {
    return true;
  }

  const detail = (body as {detail?: unknown}).detail;
  return typeof detail === 'string' && detail.includes('Scan session is already closed');
}

function isClosedRemoteSession(session: Pick<ScanSessionResponse, 'status'>): boolean {
  return session.status !== 'InProgress';
}

function getHttpStatus(error: unknown): number | null {
  if (error instanceof HttpErrorResponse) {
    return error.status;
  }

  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as {status?: unknown}).status;
    return typeof status === 'number' ? status : null;
  }

  return null;
}

function describeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    return error.message || `HTTP ${error.status}`;
  }
  return error instanceof Error ? error.message : 'Network request failed.';
}

function toLocalRareBookAfterSale(
  response: ScanRareBookResponse,
  existing: ScanRareBook,
): ScanRareBook {
  return {
    ...existing,
    serverId: response.id,
    isbn13: response.isbn13,
    title: response.title,
    authorMention: response.authorMention,
    publisher: response.publisher,
    publicationYear: response.publicationYear,
    price: response.price,
    condition: response.condition,
    publicDescription: response.publicDescription,
    status: response.status,
    isSold: response.isSold,
    thumbnail: response.photos?.find(photo => photo.position === 0)?.blobUri ?? existing.thumbnail,
    updatedAt: response.updatedAt,
    rowVersion: response.rowVersion,
    syncStatus: 'Synced',
    lastError: null,
  };
}
