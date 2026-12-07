import {Injectable, signal} from '@angular/core';
import {SwUpdate} from '@angular/service-worker';
import {environment} from '../environments/environment';

const VERSION_MANIFEST_PATH = '/version.json';
const VERSION_CHECK_TIMEOUT_MS = 10_000;

interface ScanVersionManifest {
  appVersion: string;
}

function isScanVersionManifest(value: unknown): value is ScanVersionManifest {
  return typeof value === 'object'
    && value !== null
    && 'appVersion' in value
    && typeof value.appVersion === 'string';
}

export type ScanUpdateState =
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'error'
  | 'updating'
  | 'unsupported';

@Injectable({providedIn: 'root'})
export class ScanUpdateService {
  readonly appVersion = environment.appVersion;
  readonly state = signal<ScanUpdateState>('checking');

  private checkTask: Promise<void> | null = null;

  constructor(private readonly swUpdate: SwUpdate) {
    if (swUpdate.isEnabled) {
      swUpdate.versionUpdates.subscribe(event => {
        if (event.type === 'VERSION_READY') {
          this.state.set('available');
        } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
          this.state.set('error');
        }
      });
    }

    void this.checkForUpdate();
  }

  checkForUpdate(): Promise<void> {
    if (!this.swUpdate.isEnabled && !environment.production) {
      this.state.set('unsupported');
      return Promise.resolve();
    }

    if (this.checkTask) {
      return this.checkTask;
    }

    this.state.set('checking');
    this.checkTask = this.performUpdateCheck()
      .catch(() => {
        this.state.set('error');
      })
      .finally(() => {
        this.checkTask = null;
      });

    return this.checkTask;
  }

  private performUpdateCheck(): Promise<void> {
    if (!this.swUpdate.isEnabled) {
      return this.checkRemoteVersion();
    }

    return this.swUpdate.checkForUpdate()
      .then(updateAvailable => {
        this.state.set(updateAvailable || this.state() === 'available' ? 'available' : 'up-to-date');
      })
      .catch(() => this.checkRemoteVersion());
  }

  private async checkRemoteVersion(): Promise<void> {
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), VERSION_CHECK_TIMEOUT_MS);

    try {
      const response = await fetch(VERSION_MANIFEST_PATH, {
        cache: 'no-store',
        signal: abortController.signal,
      });
      if (!response.ok) {
        throw new Error(`Version check failed with HTTP ${response.status}.`);
      }

      const manifest: unknown = await response.json();
      if (!isScanVersionManifest(manifest) || manifest.appVersion.length === 0) {
        throw new Error('Version manifest is invalid.');
      }

      const updateAvailable = manifest.appVersion !== this.appVersion || this.state() === 'available';
      this.state.set(updateAvailable ? 'available' : 'up-to-date');
    } finally {
      clearTimeout(timeoutId);
    }
  }

  reloadForUpdate(): void {
    if (this.state() !== 'available' || typeof window === 'undefined') {
      return;
    }

    this.state.set('updating');
    window.location.reload();
  }
}
