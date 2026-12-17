import {HttpErrorResponse} from '@angular/common/http';
import {ChangeDetectionStrategy, Component, ElementRef, Inject, OnDestroy, Optional, ViewChild, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {firstValueFrom} from 'rxjs';

import {ScanAuthService} from '../auth/scan-auth.service';
import {ScanApiService} from '../offline/scan-api.service';
import {createScanClientId} from '../offline/scan-client-id';
import {ScanPublicCatalogBook} from '../offline/scan-offline.model';
import {CameraScannerHandle, CameraScannerService} from './camera-scanner.service';
import {normalizeIsbn} from './isbn.util';
import {LABEL_PRINTER, LabelPrinter} from '../label-printer/label-printer';

type BookLookupState = 'idle' | 'invalid' | 'loading' | 'found' | 'not-found' | 'unavailable';

@Component({
  selector: 'app-book-lookup-page',
  templateUrl: './book-lookup-page.component.html',
  styleUrl: './book-lookup-page.component.scss',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookLookupPageComponent implements OnDestroy {
  @ViewChild('cameraContainer', {static: true})
  private readonly cameraContainer!: ElementRef<HTMLElement>;

  readonly isbn = signal('');
  readonly lookupState = signal<BookLookupState>('idle');
  readonly book = signal<ScanPublicCatalogBook | null>(null);
  readonly nextFairLabel = signal<string | null>(null);
  readonly cameraActive = signal(false);
  readonly cameraStarting = signal(false);
  readonly cameraError = signal<string | null>(null);
  readonly cameraFeedback = signal<'ignored-code' | 'recognized-isbn' | null>(null);
  readonly reprintBusy = signal(false);
  readonly reprintStatus = signal<string | null>(null);
  readonly reprintStatusIsError = signal(false);
  readonly discardConfirmationOpen = signal(false);
  readonly discardBusy = signal(false);
  readonly discardStatus = signal<string | null>(null);
  readonly discardStatusIsError = signal(false);

  private cameraHandle: CameraScannerHandle | null = null;
  private cameraStartToken = 0;
  private cameraResumePending = false;
  private lookupVersion = 0;
  private destroyed = false;
  private readonly discardGestureIds = new Map<string, string>();

  constructor(
    private readonly scanApi: ScanApiService,
    private readonly cameraScanner: CameraScannerService,
    private readonly router: Router,
    private readonly auth: ScanAuthService,
    @Optional() @Inject(LABEL_PRINTER) private readonly printer: LabelPrinter | null = null,
  ) {}

  get canReprintLabel(): boolean {
    return this.auth.canSort || this.auth.canManageRareBooks;
  }

  get canDiscardBook(): boolean {
    return this.auth.canSort;
  }

  get hasDiscardableCopy(): boolean {
    return (this.book()?.quantityAvailable ?? 0) > 0;
  }

  returnHome(): void {
    void this.router.navigateByUrl('/accueil');
  }

  async reprintLabel(): Promise<void> {
    const book = this.book();
    if (!book || !this.canReprintLabel || this.reprintBusy() || this.discardBusy()) {
      return;
    }

    const printer = this.printer;
    if (!printer || printer.status() !== 'connected') {
      void this.router.navigateByUrl(`/etiquette?isbn=${encodeURIComponent(book.isbn13)}`);
      return;
    }

    this.reprintBusy.set(true);
    this.reprintStatusIsError.set(false);
    this.reprintStatus.set('Impression de l’étiquette…');

    try {
      await printer.print({code: book.isbn13, price: null, copies: 1});
      this.reprintStatus.set('Étiquette réimprimée.');
    } catch (error) {
      this.reprintStatus.set(error instanceof Error ? error.message : 'Impression impossible.');
      this.reprintStatusIsError.set(true);
    } finally {
      this.reprintBusy.set(false);
    }
  }

  requestDiscard(): void {
    if (!this.book() || !this.canDiscardBook || !this.hasDiscardableCopy || this.discardBusy()) {
      return;
    }

    this.discardStatus.set(null);
    this.discardStatusIsError.set(false);
    this.discardConfirmationOpen.set(true);
  }

  cancelDiscard(): void {
    if (this.discardBusy()) {
      return;
    }

    this.discardConfirmationOpen.set(false);
  }

  async confirmDiscard(): Promise<void> {
    const book = this.book();
    if (!book || !this.canDiscardBook || book.quantityAvailable <= 0 || this.discardBusy()) {
      return;
    }

    const clientGestureId = this.getDiscardGestureId(book.isbn13);
    this.discardBusy.set(true);
    this.discardStatusIsError.set(false);
    this.discardStatus.set('Retrait d’un exemplaire du stock…');

    try {
      const result = await firstValueFrom(this.scanApi.discardBookCopy(book.isbn13, clientGestureId));
      if (this.destroyed) {
        return;
      }

      this.book.update(current => current?.isbn13 === book.isbn13
        ? {...current, quantityAvailable: result.quantityAvailable}
        : current);
      this.clearDiscardGestureId(book.isbn13);
      this.discardConfirmationOpen.set(false);
      this.discardStatus.set(result.alreadyProcessed
        ? `Ce retrait était déjà enregistré. Stock actuel : ${result.quantityAvailable} exemplaire${result.quantityAvailable > 1 ? 's' : ''}.`
        : `Exemplaire jeté. Stock restant : ${result.quantityAvailable} exemplaire${result.quantityAvailable > 1 ? 's' : ''}. Cette sortie n’est pas comptée comme une vente.`);
    } catch (error: unknown) {
      if (this.destroyed) {
        return;
      }

      this.discardStatusIsError.set(true);
      this.discardStatus.set(error instanceof HttpErrorResponse && error.status === 409
        ? 'Le retrait a été refusé. Recherchez à nouveau le livre pour vérifier le stock, puis réessayez.'
        : 'Impossible de confirmer le retrait. Le stock affiché n’a pas été actualisé ; réessayez pour vérifier le résultat.');
    } finally {
      if (!this.destroyed) {
        this.discardBusy.set(false);
      }
    }
  }

  onIsbnChanged(value: string): void {
    if (this.discardBusy()) {
      return;
    }

    this.isbn.set(value);
    this.lookupVersion += 1;
    this.lookupState.set('idle');
    this.book.set(null);
    this.nextFairLabel.set(null);
    this.cameraError.set(null);
    this.cameraFeedback.set(null);
    this.reprintStatus.set(null);
    this.reprintStatusIsError.set(false);
    this.discardConfirmationOpen.set(false);
    this.discardStatus.set(null);
    this.discardStatusIsError.set(false);
  }

  async search(rawValue = this.isbn(), fromCamera = false): Promise<void> {
    if (this.discardBusy()) {
      return;
    }

    if (!fromCamera) {
      this.cameraFeedback.set(null);
    }

    const isbn13 = normalizeIsbn(rawValue);
    const lookupVersion = ++this.lookupVersion;
    this.book.set(null);
    this.nextFairLabel.set(null);
    this.cameraError.set(null);
    this.discardConfirmationOpen.set(false);
    this.discardStatus.set(null);
    this.discardStatusIsError.set(false);

    if (!isbn13) {
      this.lookupState.set('invalid');
      await this.stopCamera();
      return;
    }

    this.isbn.set(isbn13);
    this.lookupState.set('loading');
    await this.stopCamera();

    try {
      const book = await firstValueFrom(this.scanApi.getPublicCatalogBook(isbn13));
      if (this.destroyed || lookupVersion !== this.lookupVersion) {
        return;
      }

      this.book.set(book);
      this.nextFairLabel.set(book.nextFairAt ? formatFairDate(book.nextFairAt) : null);
      this.lookupState.set('found');
      this.cameraFeedback.set(null);
    } catch (error: unknown) {
      if (this.destroyed || lookupVersion !== this.lookupVersion) {
        return;
      }

      this.lookupState.set(error instanceof HttpErrorResponse && error.status === 404
        ? 'not-found'
        : 'unavailable');
      this.cameraFeedback.set(null);
    }
  }

  async startCamera(): Promise<void> {
    if (this.cameraStarting() || this.cameraActive() || this.lookupState() === 'loading' || this.discardBusy()) {
      return;
    }

    this.cameraError.set(null);
    this.cameraFeedback.set(null);
    this.cameraActive.set(true);
    this.cameraStarting.set(true);
    this.cameraResumePending = false;
    const startToken = ++this.cameraStartToken;

    try {
      const handle = await this.cameraScanner.start(
        this.cameraContainer.nativeElement,
        rawValue => {
          if (startToken === this.cameraStartToken && !this.destroyed) {
            this.handleCameraDetection(rawValue);
          }
        },
        error => {
          if (startToken !== this.cameraStartToken || this.destroyed) {
            return;
          }

          this.cameraError.set(error.message);
          this.cameraStarting.set(false);
          void this.stopCamera();
        },
      );
      if (startToken !== this.cameraStartToken || this.destroyed) {
        await handle.stop();
        return;
      }

      this.cameraHandle = handle;
      this.cameraStarting.set(false);
      if (!this.cameraActive()) {
        await this.stopCamera();
      } else if (this.cameraResumePending) {
        this.cameraResumePending = false;
        handle.resume();
      }
    } catch (error: unknown) {
      if (startToken !== this.cameraStartToken || this.destroyed) {
        return;
      }

      this.cameraError.set(error instanceof Error
        ? error.message
        : 'La caméra ne peut pas être ouverte.');
      this.cameraStarting.set(false);
      this.cameraResumePending = false;
      await this.stopCamera();
    }
  }

  async closeCamera(): Promise<void> {
    this.cameraError.set(null);
    this.cameraFeedback.set(null);
    await this.stopCamera();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.lookupVersion += 1;
    void this.stopCamera();
  }

  private async stopCamera(): Promise<void> {
    this.cameraStartToken += 1;
    this.cameraResumePending = false;
    const handle = this.cameraHandle;
    this.cameraHandle = null;
    this.cameraActive.set(false);
    this.cameraStarting.set(false);
    await handle?.stop();
  }

  private handleCameraDetection(rawValue: string): void {
    const isbn13 = normalizeIsbn(rawValue);
    if (!isbn13) {
      this.cameraFeedback.set('ignored-code');
      if (this.cameraHandle) {
        this.cameraHandle.resume();
      } else {
        this.cameraResumePending = true;
      }
      return;
    }

    this.cameraFeedback.set('recognized-isbn');
    void this.search(isbn13, true);
  }

  private getDiscardGestureId(isbn13: string): string {
    const cached = this.discardGestureIds.get(isbn13);
    if (cached) {
      return cached;
    }

    const storageKey = `vpd-scan-discard:${isbn13}`;
    try {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        this.discardGestureIds.set(isbn13, stored);
        return stored;
      }
    } catch {
      // The in-memory key still protects retries when browser storage is unavailable.
    }

    const created = createScanClientId();
    this.discardGestureIds.set(isbn13, created);
    try {
      sessionStorage.setItem(storageKey, created);
    } catch {
      // Retain the idempotency key in memory for this page session.
    }
    return created;
  }

  private clearDiscardGestureId(isbn13: string): void {
    this.discardGestureIds.delete(isbn13);
    try {
      sessionStorage.removeItem(`vpd-scan-discard:${isbn13}`);
    } catch {
      // No storage cleanup is needed when storage is unavailable.
    }
  }
}

function formatFairDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'date à préciser';
  }

  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  }).format(date);
}
