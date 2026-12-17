import {HttpErrorResponse} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {firstValueFrom} from 'rxjs';

import {ScanApiService} from './scan-api.service';
import {ScanCatalogLookupResponse} from './scan-offline.model';

const TRANSIENT_FAILURE_COOLDOWN_MS = 15_000;

export type ScanCatalogLookupAttempt =
  | {kind: 'success'; response: ScanCatalogLookupResponse}
  | {kind: 'authorization'}
  | {kind: 'unavailable'; reason: 'offline' | 'cooldown' | 'transient'};

@Injectable({providedIn: 'root'})
export class ScanCatalogLookupService {
  private cooldownUntil = 0;

  constructor(private readonly api: ScanApiService) {}

  async lookup(
    code: string,
    browserOnline: boolean,
    includeRelated = false,
  ): Promise<ScanCatalogLookupAttempt> {
    if (!browserOnline) {
      return {kind: 'unavailable', reason: 'offline'};
    }
    if (Date.now() < this.cooldownUntil) {
      return {kind: 'unavailable', reason: 'cooldown'};
    }

    try {
      const response = await firstValueFrom(this.api.getScanCatalogBook(code, includeRelated));
      this.cooldownUntil = 0;
      return {kind: 'success', response};
    } catch (error: unknown) {
      const status = error instanceof HttpErrorResponse ? error.status : getHttpStatus(error);
      if (status === 401 || status === 403) {
        return {kind: 'authorization'};
      }

      // A 404 may mean a rolling deployment still serves the older API revision.
      this.cooldownUntil = Date.now() + TRANSIENT_FAILURE_COOLDOWN_MS;
      return {kind: 'unavailable', reason: 'transient'};
    }
  }

  notifyOnline(): void {
    this.cooldownUntil = 0;
  }
}

function getHttpStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return null;
  }

  const status = (error as {status?: unknown}).status;
  return typeof status === 'number' ? status : null;
}
