import {HttpErrorResponse} from '@angular/common/http';
import {
  AfterViewChecked,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  DoCheck,
  ElementRef,
  HostListener,
  Inject,
  Input,
  OnDestroy,
  OnInit,
  Optional,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import {Router} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {firstValueFrom} from 'rxjs';

import {ScanAuthService} from '../auth/scan-auth.service';
import {
  LocalScanMode,
  LocalScanResult,
  PersistentStorageStatus,
  ScanAssociationSettings,
  ScanCatalogBook,
  ScanCatalogLookupResponse,
  ScanManualRequestCandidate,
  ScanLocalStoreError,
  ScanNextBookFair,
  ScanRareBook,
  ScanSessionClosePendingError,
  ScanSessionCounts,
  ScanSessionHistoryItem,
  ScanSessionSnapshot,
} from '../offline/scan-offline.model';
import {
  PendingActionsSyncSummary,
  ScanSyncOptions,
  ScanSyncService,
} from '../offline/scan-sync.service';
import {ScanStatusService} from '../offline/scan-status.service';
import {ScanCatalogLookupService} from '../offline/scan-catalog-lookup.service';
import {ScanWorkflowService} from '../offline/scan-workflow.service';
import {createScanClientId} from '../offline/scan-client-id';
import {
  ScanPassageAssociationService,
  ScanPassageAssociationState,
} from '../offline/scan-passage-association.service';
import {
  ScanManualRequestLookup,
  ScanManualRequestService,
} from '../offline/scan-manual-request.service';
import {
  ScanRareCashService,
  ScanRareSaleReference,
} from '../offline/scan-rare-cash.service';
import {ScanTelemetryService} from '../offline/scan-telemetry.service';
import {ScanConfirmationRequest, ScanConfirmationService} from '../scan-confirmation.service';
import {BookPhoto} from './book-photo.model';
import {BookPhotoService} from './book-photo.service';
import {BookMetadata} from './book-metadata.model';
import {BookMetadataService} from './book-metadata.service';
import {CameraScannerHandle, CameraScannerService} from './camera-scanner.service';
import {normalizeBookCode, normalizeIsbn} from './isbn.util';
import {isInternalCode} from '../label-printer/ean13';
import {LABEL_PRINTER, LabelPrinter} from '../label-printer/label-printer';
import {ScanSessionSummaryService} from '../scan-session-summary.service';
import {parseMemberCredential} from '../offline/scan-member-card';
import {MediaCashSelection} from '../media/media-scan-panel.component';
import {MediaScanService} from '../media/media-scan.service';
import {MediaKind, MediaScanAction, mediaCode} from '../media/media-scan.model';

export type ScanScreen =
  | 'home'
  | 'session-mode'
  | 'tri'
  | 'session-books'
  | 'manual'
  | 'session-end'
  | 'cash'
  | 'reprise';

type ScanDestination = 'tri' | 'cash';

/**
 * `critical` needs a human decision before the data can be trusted, `warning`
 * degrades what the app can do, and `info` resolves on its own. All details
 * are available from the compact status modal.
 */
export type ScanAlertLevel = 'critical' | 'warning' | 'info';

export interface ScanAlert {
  id: string;
  level: ScanAlertLevel;
  message: string;
}
type ManualKey = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '0' | 'X' | 'clear' | 'backspace';

interface CashScanItem {
  id: string;
  isbn13: string | null;
  rareBookId?: string | null;
  price?: number | null;
  thumbnail?: string | null;
  title: string | null;
  authors: string | null;
  publisher: string | null;
  publicationYear: number | null;
  isRare: boolean;
  media?: {kind: MediaKind; windowId: string; note?: string};
  quantityAvailable: number;
  quantityAnnounced: number;
  catalogSnapshot?: {book: ScanCatalogBook | null; generatedAt: string};
}

interface ScanSessionBookGroup {
  isbn13: string;
  book: ScanSessionHistoryItem['book'];
  entries: ScanSessionHistoryItem[];
  latest: ScanSessionHistoryItem;
}

const ACCOUNT_SWITCH_PROMPT = "Des gestes d'une session précédente sont présents sur cet appareil. Les reprendre sous votre compte, ou les mettre de côté pour un responsable ?";
const STORAGE_PERSISTENCE_WARNING = 'Données hors ligne non protégées : ce navigateur peut les supprimer.';
const STORAGE_PERSISTENCE_UNAVAILABLE_DESCRIPTION = 'Ce navigateur ne fournit pas IndexedDB. Le tri hors ligne n’est pas disponible sur cet appareil.';
const STORAGE_PERSISTENCE_DESCRIPTION = 'Données hors ligne non protégées : ce navigateur peut les supprimer. Cela concerne les données conservées uniquement sur cet appareil (scans en attente et catalogue local). Ce n’est pas une erreur de synchronisation : les données déjà envoyées au serveur restent disponibles. Vous pouvez demander au navigateur de protéger ce stockage ou synchroniser régulièrement.';
const STORAGE_PERSISTENCE_REJECTED_FEEDBACK = 'Le navigateur n’a pas accepté la demande. Synchronisez régulièrement pour éviter de perdre les données conservées uniquement sur cet appareil.';
const STORAGE_PERSISTENCE_ERROR_FEEDBACK = 'La demande de protection n’a pas pu être vérifiée. Synchronisez régulièrement pour éviter de perdre les données conservées uniquement sur cet appareil.';

@Component({
  selector: 'app-scanner',
  templateUrl: './scanner.component.html',
  styleUrl: './scanner.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ScannerComponent implements OnInit, DoCheck, AfterViewChecked, OnDestroy {
  private static readonly maximumNotFoundBookPhotos = 5;
  private static readonly maximumBookPhotoSizeBytes = 8 * 1024 * 1024;
  private static readonly openLibraryCoverUrlTemplate =
    'https://covers.openlibrary.org/b/isbn/{isbn13}-L.jpg?default=false';

  @ViewChild('cameraContainer', {static: true})
  private readonly cameraContainer!: ElementRef<HTMLElement>;

  // The preview is a single fixed element shared by every screen, so it is
  // aligned on the placeholder the active screen reserves for it. Status strips
  // then push the preview down and shrink it instead of hiding behind it.
  @ViewChild('cameraSlot')
  private readonly cameraSlot?: ElementRef<HTMLElement>;

  readonly manualKeys: readonly ManualKey[] = [
    '1', '2', '3',
    '4', '5', '6',
    '7', '8', '9',
    'X', '0', 'clear',
    'backspace',
  ];

  isbnInput = '';
  manualIsbn = '';
  manualError: string | null = null;
  metadata: BookMetadata | null = null;
  metadataLookupState: 'idle' | 'loading' | 'found' | 'not-found' | 'unavailable' = 'idle';
  notFoundBookPhotos: BookPhoto[] = [];
  bookPhotosLoading = false;
  bookPhotoUploading = false;
  bookPhotoError: string | null = null;
  coverUrl: string | null = null;
  errorMessage: string | null = null;
  cameraCaptureStatus: 'recognized' | null = null;
  labelPrintStatus: string | null = null;
  labelPrintStatusIsError = false;
  labelPrintBusy = false;
  cameraError: string | null = null;
  storageAlert: ScanAlert | null = null;
  syncAlert: ScanAlert | null = null;
  priorityAlerts: readonly ScanAlert[] = [];
  infoAlerts: readonly ScanAlert[] = [];
  logoutError: string | null = null;
  cashMessage: string | null = null;
  isLoading = false;
  cameraActive = false;
  localScan: LocalScanResult | null = null;
  manualRequestLookup: ScanManualRequestLookup = {state: 'none'};
  cashItems: CashScanItem[] = [];
  availableRareBooks: ScanRareBook[] = [];
  rareCashResults: ScanRareBook[] = [];
  rareCashSearch = '';
  rareCashPickerOpen = false;
  selectedRareBook: ScanRareBook | null = null;
  pendingDecisionCount = 0;
  pendingTransmissionCount = 0;
  setAsideCount = 0;
  isOnline = typeof navigator === 'undefined' || navigator.onLine;
  persistenceStatus: PersistentStorageStatus | null = null;
  session: ScanSessionSnapshot | null = null;
  sessionCounts: ScanSessionCounts = emptySessionCounts();
  sessionScanHistory: ScanSessionHistoryItem[] = [];
  sessionBookGroups: ScanSessionBookGroup[] = [];
  completedSession: ScanSessionSnapshot | null = null;
  completedSessionCounts: ScanSessionCounts = emptySessionCounts();
  manualRequestMissedTitles = new Map<string, string>();
  sessionDurationLabel = '0 min de tri';
  authAvailable = false;
  isAuthenticated = false;
  accountName: string | null = null;
  accountSwitchPrompt: string | null = null;
  accountSwitchBusy = false;
  storagePersistenceBusy = false;
  storagePersistenceFeedback: string | null = null;
  statusModalOpen = false;
  syncStatus: 'idle' | 'syncing' | 'success' | 'error' = 'idle';
  catalogSyncStatus: 'idle' | 'syncing' | 'synced' | 'skipped' | 'failed' | 'unauthenticated' = 'idle';
  catalogSyncSkipReason: 'fresh' | 'retry-cooldown' | 'superseded' | null = null;
  sessionCloseError: string | null = null;
  authDegraded = false;
  cameraFocusStatus: 'idle' | 'refocusing' | 'requested' | 'unavailable' = 'idle';
  catalogLookupMessage: string | null = null;
  private currentScreen: ScanScreen = 'tri';
  private routeDriven = false;
  selectedMode: LocalScanMode = 'AvailableNow';
  manualReturnScreen: ScanDestination = 'tri';
  manualAssociationCode = false;
  nextFair: ScanNextBookFair | null = null;
  associationSettings: ScanAssociationSettings | null = null;

  private cameraHandle: CameraScannerHandle | null = null;
  private lookupVersion = 0;
  private scannerBuffer = '';
  private lastScannerKeyAt = 0;
  private localModeReady = false;
  private canSynchronize = true;
  private syncPromise: Promise<void> | null = null;
  private pendingActionsSyncPromise: Promise<PendingActionsSyncSummary> | null = null;
  private pendingSyncOptions: ScanSyncOptions | null = null;
  private lastValidatedSaleIds: string[] = [];
  private lastValidatedRareSales: ScanRareSaleReference[] = [];
  private lastValidatedMediaSales: {id: string; windowId: string; at: number}[] = [];
  mediaPanel: {destination: 'tri' | 'cash'; raw: string} | null = null;
  private sessionEnding = false;
  private sessionEnded = false;
  private sessionCloseCompleted = false;
  private syncTimer: number | null = null;
  private cameraStartToken = 0;
  private cameraStartPending = false;
  private cameraResumePending = false;
  private cameraTelemetryStartedAt: number | null = null;
  private cameraTelemetryDestination: ScanDestination | null = null;
  private firstCameraDecodeAt: number | null = null;
  private acceptedCameraDecodeCount = 0;
  private rejectedCameraDecodeCount = 0;
  private bookPhotoActionVersion = 0;
  private accountSwitchAccountId: string | null = null;
  private cameraFrame: string | null = null;
  private cameraSlotElement: HTMLElement | null = null;
  private cameraClipAncestors: readonly HTMLElement[] = [];
  private pendingScreenNavigation: Promise<boolean> | null = null;

  constructor(
    private readonly metadataService: BookMetadataService,
    private readonly cameraScanner: CameraScannerService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly destroyRef: DestroyRef,
    @Optional() private readonly scanWorkflow: ScanWorkflowService | null,
    @Optional() private readonly scanAuth: ScanAuthService | null,
    @Optional() private readonly scanSync: ScanSyncService | null,
    @Optional() private readonly scanStatus: ScanStatusService | null = null,
    @Optional() private readonly router: Router | null = null,
    @Optional() private readonly confirmation: ScanConfirmationService | null = null,
    @Optional() private readonly sessionSummary: ScanSessionSummaryService | null = null,
    @Optional() private readonly scanRareCash: ScanRareCashService | null = null,
    @Optional() private readonly scanPassageAssociation: ScanPassageAssociationService | null = null,
    @Optional() private readonly scanManualRequest: ScanManualRequestService | null = null,
    @Optional() private readonly scanTelemetry: ScanTelemetryService | null = null,
    @Optional() private readonly bookPhotoService: BookPhotoService | null = null,
    @Optional() @Inject(LABEL_PRINTER) private readonly labelPrinter: LabelPrinter | null = null,
    @Optional() private readonly scanCatalogLookup: ScanCatalogLookupService | null = null,
    @Optional() private readonly mediaService: MediaScanService | null = null,
  ) {
    // The isolated component tests do not provide the local workflow. Keeping
    // them on the scan surface preserves the old direct-lookup test harness;
    // the real PWA opens on the mode-selection home screen.
    this.currentScreen = scanWorkflow === null ? 'tri' : 'home';
  }

  @Input()
  set routeScreen(value: ScanScreen | null | undefined) {
    if (!value) {
      return;
    }

    this.routeDriven = true;
    this.currentScreen = value;
    if (!this.isCameraDestinationActive()) {
      this.stopCamera();
    } else if (this.localModeReady) {
      this.startCameraIfNeeded();
    }
    if (value === 'session-end') {
      this.restoreCompletedSummary();
    }
  }

  get screen(): ScanScreen {
    return this.currentScreen;
  }

  set screen(value: ScanScreen) {
    this.currentScreen = value;
    const route = this.routeForScreen(value);
    if (!this.router || !this.routeDriven || !route || this.router.url.split('?')[0] === route) {
      return;
    }

    const navigation = this.router.navigateByUrl(route);
    this.pendingScreenNavigation = navigation;
    void navigation.catch(() => undefined);
  }

  ngOnInit(): void {
    this.authAvailable = this.scanAuth !== null;
    if (this.scanAuth) {
      this.scanAuth.authState$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(authState => {
          this.isAuthenticated = authState.status === 'authorized' || authState.status === 'degraded';
          this.authDegraded = authState.status === 'degraded';
          this.canSynchronize = authState.status === 'authorized';
          this.accountName = this.scanAuth?.displayName ?? null;
          if (authState.account?.homeAccountId && this.localModeReady) {
            void this.bindCurrentAccountToSession().catch(() => {
              this.setStorageError('warning', 'La session locale n’a pas pu être associée à ce compte.');
              this.refreshView();
            });
          } else {
            this.trySync();
          }
          this.refreshView();
        });
    }

    if (this.scanWorkflow) {
      void this.initializeLocalMode();
    }

    if (typeof window !== 'undefined') {
      this.syncTimer = window.setInterval(() => this.trySync(), 60_000);
    }
  }

  get displayName(): string {
    return this.accountName ?? 'Bénévole';
  }

  get canSort(): boolean {
    return !this.authAvailable || this.scanAuth === null || this.scanAuth.canSort;
  }

  get canSell(): boolean {
    return !this.authAvailable || this.scanAuth === null || this.scanAuth.canSell;
  }

  get canManageRareBooks(): boolean {
    return !this.authAvailable || this.scanAuth === null || this.scanAuth.canManageRareBooks;
  }

  get activeMode(): LocalScanMode {
    return this.screen === 'session-end' && this.completedSession
      ? this.completedSession.mode
      : this.session?.mode ?? this.selectedMode;
  }

  get activeModeLabel(): string {
    return this.activeMode === 'AvailableNow'
      ? 'Disponibles maintenant'
      : 'Prochaine bourse';
  }

  get activeModeDescription(): string {
    return this.activeMode === 'AvailableNow'
      ? 'Mis en vente tout de suite'
      : `Annoncés en ligne pour ${this.nextFairLongLabel}`;
  }

  get nextFairShortLabel(): string {
    return this.nextFair ? formatFairDate(this.nextFair.dateStart) : 'date à préciser';
  }

  get nextFairLongLabel(): string {
    return this.nextFair
      ? `la bourse du ${formatFairDate(this.nextFair.dateStart)}`
      : 'la prochaine bourse';
  }

  get correctionWindowLabel(): string {
    return formatDuration(this.associationSettings?.alertDelayMinutes ?? 120);
  }

  get sessionScannedCount(): number {
    return this.screen === 'session-end' && this.completedSession
      ? this.completedSessionCounts.scannedCount
      : this.session?.counts?.scannedCount ?? this.sessionCounts.scannedCount;
  }

  get sessionKeptCount(): number {
    return this.screen === 'session-end' && this.completedSession
      ? this.completedSessionCounts.keptCount
      : this.session?.counts?.keptCount ?? this.sessionCounts.keptCount;
  }

  get sessionRejectedCount(): number {
    return this.screen === 'session-end' && this.completedSession
      ? this.completedSessionCounts.rejectedCount
      : this.session?.counts?.rejectedCount ?? this.sessionCounts.rejectedCount;
  }

  get manualRequestHoldSummary(): string | null {
    const count = this.screen === 'session-end' && this.completedSession
      ? this.completedSessionCounts.heldForManualRequestCount
      : this.sessionCounts.heldForManualRequestCount;
    return count > 0
      ? `${count} livres mis de côté pour des demandes manuelles. La présidente les retrouve dans l’administration.`
      : null;
  }

  manualRequestMissedMessage(isbn13: string): string {
    const title = this.manualRequestMissedTitles.get(isbn13) || isbn13;
    return `${title} n'est plus attendu : la demande a été servie par un autre poste. Remettez-le avec les livres gardés.`;
  }

  get manualDigitCount(): number {
    return this.manualAssociationCode
      ? this.manualIsbn.length
      : this.manualIsbn.replace(/[^0-9Xx]/g, '').length;
  }

  get cashAssociationState(): ScanPassageAssociationState {
    return this.scanPassageAssociation?.state() ?? {kind: 'anonymous'};
  }

  get cashClientLabel(): string {
    const state = this.cashAssociationState;
    switch (state.kind) {
      case 'associated':
        return state.displayLabel;
      case 'pending-offline':
        return 'Compte en attente';
      case 'resolving':
        return 'Lecture de la carte…';
      default:
        return 'Anonyme';
    }
  }

  get cashAssociationFeedback(): string | null {
    switch (this.cashAssociationState.kind) {
      case 'resolving':
        return 'Scannez la carte du client ou saisissez son code.';
      case 'pending-offline':
        return 'Carte conservée sur cet appareil, en attente du réseau.';
      case 'not-recognised':
        return 'Carte non reconnue. Réessayez ou saisissez un code.';
      default:
        return null;
    }
  }

  get scanProgressLabel(): string {
    return this.cameraCaptureStatus === 'recognized' ? 'Code reconnu' : 'Recherche en cours';
  }

  get scanProgressDetail(): string {
    return this.cameraCaptureStatus === 'recognized' && this.isbnInput
      ? `Code ${this.isbnInput} reconnu · Recherche du livre…`
      : 'Recherche du livre…';
  }

  get isAwaitingCashMemberCredential(): boolean {
    return this.cashAssociationState.kind === 'resolving' ||
      this.cashAssociationState.kind === 'not-recognised';
  }

  get storageError(): string | null {
    return this.storageAlert?.message ?? null;
  }

  get syncError(): string | null {
    return this.syncAlert?.message ?? null;
  }

  get syncToast(): string | null {
    const message = this.scanStatus?.message();
    return message?.level === 'success' ? message.text : null;
  }

  get storageCapabilityAlert(): ScanAlert | null {
    // A lasting fact about the browser, unlike storageAlert which only
    // describes the last gesture.
    if (!this.persistenceStatus) {
      return null;
    }

    if (!this.persistenceStatus.available) {
      return {
        id: 'storage-capability',
        level: 'critical',
        message: 'Ce navigateur ne fournit pas IndexedDB : le tri hors ligne est indisponible.',
      };
    }

    if (!this.persistenceStatus.persisted) {
      return {
        id: 'storage-capability',
        level: 'warning',
        message: STORAGE_PERSISTENCE_WARNING,
      };
    }

    return null;
  }

  get visibleStorageCapabilityAlert(): ScanAlert | null {
    const alert = this.storageCapabilityAlert;
    const isPreScanChoiceScreen = this.screen === 'home' || this.screen === 'session-mode';
    return alert?.level === 'warning' && isPreScanChoiceScreen ? null : alert;
  }

  get hasAlerts(): boolean {
    return this.priorityAlerts.length > 0 || this.infoAlerts.length > 0;
  }

  get actionablePendingDecisionCount(): number {
    const currentScanNeedsDecision = this.localScan?.entry.status === 'Pending' ? 1 : 0;
    return Math.max(0, this.pendingDecisionCount - currentScanNeedsDecision);
  }

  get hasActionableStatus(): boolean {
    // A pending transmission is handled automatically; expose it only when
    // the surrounding offline or synchronization state needs attention.
    return !this.isOnline
      || this.authDegraded
      || this.accountSwitchPrompt !== null
      || this.syncStatus === 'error'
      || this.actionablePendingDecisionCount > 0
      || this.setAsideCount > 0
      || this.visibleStorageCapabilityAlert !== null
      || this.storageAlert !== null
      || this.syncAlert !== null;
  }

  get shouldShowStatusStrip(): boolean {
    return this.hasActionableStatus
      && !(this.isStorageOnlyStatus && this.visibleStorageCapabilityAlert?.level === 'warning');
  }

  get isStorageOnlyStatus(): boolean {
    return this.visibleStorageCapabilityAlert !== null
      && this.accountSwitchPrompt === null
      && !this.authDegraded
      && this.isOnline
      && this.syncStatus !== 'error'
      && this.storageAlert === null
      && this.syncAlert === null
      && this.actionablePendingDecisionCount === 0
      && this.pendingTransmissionCount === 0
      && this.setAsideCount === 0;
  }

  get statusSummary(): string {
    const pendingCount = this.pendingDecisionCount + this.pendingTransmissionCount + this.setAsideCount;
    if (this.accountSwitchPrompt) {
      return 'Une session précédente attend votre choix.';
    }

    if (!this.isOnline) {
      return pendingCount > 0
        ? `${this.bookCountLabel(pendingCount)} ${pendingCount > 1 ? 'restent' : 'reste'} sur cet appareil.`
        : 'La synchronisation reprendra dès la reconnexion.';
    }

    if (this.authDegraded) {
      return 'Reconnectez-vous pour reprendre la synchronisation.';
    }

    if (this.syncStatus === 'error') {
      return this.syncAlert?.message ?? 'La dernière synchronisation doit être vérifiée.';
    }

    if (this.actionablePendingDecisionCount > 0) {
      const count = this.actionablePendingDecisionCount;
      return `${this.bookCountLabel(count)} attend${count > 1 ? 'ent' : ''} une décision.`;
    }

    if (this.setAsideCount > 0) {
      return `${this.bookCountLabel(this.setAsideCount)} attend${this.setAsideCount > 1 ? 'ent' : ''} une reprise.`;
    }

    if (this.pendingTransmissionCount > 0) {
      const count = this.pendingTransmissionCount;
      return `${count} opération${count > 1 ? 's' : ''} enregistrée${count > 1 ? 's' : ''} attend${count > 1 ? 'ent' : ''} la synchronisation.`;
    }

    return this.priorityAlerts.find(alert => alert.id !== 'storage-capability' || alert.level === 'critical')?.message
      ?? this.storageAlert?.message
      ?? 'Vérifiez les actions en attente.';
  }

  get statusModalDescription(): string {
    if (this.accountSwitchPrompt) {
      return this.accountSwitchPrompt;
    }

    if (!this.isOnline) {
      return 'Hors connexion : les gestes restent sur cet appareil et seront synchronisés automatiquement dès que la connexion reviendra.';
    }

    if (this.authDegraded) {
      return 'Le compte est reconnu sur cet appareil, mais la session serveur doit être rétablie.';
    }

    if (this.isStorageOnlyStatus) {
      return this.visibleStorageCapabilityAlert?.level === 'critical'
        ? STORAGE_PERSISTENCE_UNAVAILABLE_DESCRIPTION
        : STORAGE_PERSISTENCE_DESCRIPTION;
    }

    return this.statusSummary;
  }

  get statusModalTitle(): string {
    return this.isStorageOnlyStatus ? 'Données hors ligne' : 'Synchronisation';
  }

  get statusDetails(): readonly ScanAlert[] {
    const summary = this.statusSummary;
    return [...this.priorityAlerts, ...this.infoAlerts]
      .filter(alert => alert.message !== summary)
      .filter(alert => !(this.isStorageOnlyStatus && alert.id === 'storage-capability'));
  }

  get canRequestPersistentStorage(): boolean {
    return this.scanWorkflow !== null
      && this.visibleStorageCapabilityAlert?.level === 'warning'
      && !this.storagePersistenceBusy;
  }

  get canRetrySyncFromStatus(): boolean {
    return this.scanSync !== null
      && this.localModeReady
      && this.isAuthenticated
      && this.canSynchronize
      && this.isOnline
      && this.accountSwitchPrompt === null
      && this.syncStatus !== 'syncing'
      && (this.syncStatus === 'error'
        || this.actionablePendingDecisionCount > 0
        || this.pendingTransmissionCount > 0
        || this.session?.closeRequested === true);
  }

  get canLeaveSession(): boolean {
    return this.sessionScannedCount === 0
      && this.localScan === null
      && this.pendingDecisionCount === 0;
  }

  get canCancelLastSale(): boolean {
    return this.lastValidatedSaleIds.length > 0 || this.lastValidatedRareSales.length > 0 || this.lastValidatedMediaSales.some(s => Date.now() - s.at <= 30_000);
  }

  get activeBook(): ScanCatalogBook | null {
    return this.localScan?.catalogBook ?? null;
  }

  private rebuildSessionBookGroups(): void {
    const groups = new Map<string, ScanSessionBookGroup>();
    for (const item of this.sessionScanHistory) {
      const existing = groups.get(item.entry.isbn13);
      if (existing) {
        existing.entries.push(item);
        existing.latest = item;
        existing.book = item.book ?? existing.book;
      } else {
        groups.set(item.entry.isbn13, {
          isbn13: item.entry.isbn13,
          book: item.book,
          entries: [item],
          latest: item,
        });
      }
    }

    this.sessionBookGroups = [...groups.values()].sort((left, right) =>
      right.latest.entry.createdAt.localeCompare(left.latest.entry.createdAt));
  }

  get latestSessionBookGroup(): ScanSessionBookGroup | null {
    return this.sessionBookGroups[0] ?? null;
  }

  isAdditionalSessionCopy(group: ScanSessionBookGroup): boolean {
    const entry = group.latest.entry;
    return entry.verdict === 'FirstCopy' &&
      entry.quantityAvailable + entry.quantityAnnounced > 0;
  }

  sessionBookTitle(group: ScanSessionBookGroup): string {
    return group.book?.title?.trim() || 'Titre non renseigné';
  }

  sessionBookAuthors(group: ScanSessionBookGroup): string {
    return group.book?.authors?.trim() || 'Auteur non renseigné';
  }

  sessionBookCover(group: ScanSessionBookGroup): string | null {
    return group.book?.coverUrl || ScannerComponent.openLibraryCoverUrlTemplate
      .replace('{isbn13}', encodeURIComponent(group.isbn13))
      .replace('-L.jpg', '-M.jpg');
  }

  onSessionBookCoverError(event: Event): void {
    const image = event.currentTarget as HTMLImageElement | null;
    if (image) {
      image.hidden = true;
    }
  }

  get activeVerdict(): LocalScanResult['verdict'] | null {
    return this.localScan?.verdict ?? null;
  }

  get activeFavoriteCount(): number {
    return this.activeVerdict?.favoriteCount ?? 0;
  }

  get isImmediateRepeatScan(): boolean {
    return this.localScan?.isImmediateRepeat === true;
  }

  get isAdditionalEdition(): boolean {
    const verdict = this.activeVerdict;
    return !this.isImmediateRepeatScan &&
      this.activeVerdictKey === 'FirstCopy' &&
      verdict?.isKnown === true &&
      verdict.totalKnownQuantity > 0;
  }

  get hasOtherEditions(): boolean {
    return (this.activeVerdict?.otherEditions.length ?? 0) > 0;
  }

  get isFirstCopyWithOtherEdition(): boolean {
    return !this.isImmediateRepeatScan &&
      this.activeVerdictKey === 'FirstCopy' &&
      !this.isAdditionalEdition &&
      this.hasOtherEditions;
  }

  get newFormatNotice(): {scannedFormat: string; existingFormat: string} | null {
    const scannedFormat = this.activeBook?.physicalFormat?.trim()
      || this.metadata?.physicalFormat?.trim();
    if (!scannedFormat) {
      return null;
    }

    const scannedFormatKey = normalizePhysicalFormat(scannedFormat);
    const existingFormat = this.activeVerdict?.otherEditions.find(edition => {
      const format = edition.physicalFormat?.trim();
      return edition.strong && Boolean(format) && normalizePhysicalFormat(format) !== scannedFormatKey;
    })?.physicalFormat?.trim();

    return existingFormat ? {scannedFormat, existingFormat} : null;
  }

  get activeTitle(): string {
    return this.metadata?.title
      ?? this.activeBook?.title
      ?? (this.isLoading || this.metadataLookupState === 'loading' ? 'Notice en attente…' : '');
  }

  get activeAuthors(): string | null {
    return this.metadata?.authors ?? this.activeBook?.authors ?? null;
  }

  get activePublisher(): string | null {
    return this.metadata?.publisher ?? null;
  }

  get activePublicationYear(): number | null {
    return this.metadata?.publicationYear ?? null;
  }

  get activeIsbn(): string {
    return this.metadata?.isbn13 ?? this.activeBook?.isbn13 ?? this.isbnInput;
  }

  get canAddNotFoundBookPhoto(): boolean {
    return this.metadataLookupState === 'not-found' &&
      this.isOnline &&
      !this.bookPhotosLoading &&
      !this.bookPhotoUploading &&
      this.notFoundBookPhotos.length < ScannerComponent.maximumNotFoundBookPhotos;
  }

  openNotFoundPhotoCapture(input: HTMLInputElement): void {
    if (this.canAddNotFoundBookPhoto) {
      input.click();
    }
  }

  async addNotFoundPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.metadataLookupState !== 'not-found') {
      return;
    }

    const isbn13 = normalizeBookCode(this.activeIsbn);
    if (!isbn13) {
      this.bookPhotoError = 'Impossible d’associer la photo à un ISBN valide.';
      this.refreshView();
      return;
    }

    if (!this.isOnline) {
      this.bookPhotoError = 'Une connexion est nécessaire pour enregistrer cette photo.';
      this.refreshView();
      return;
    }

    if (this.notFoundBookPhotos.length >= ScannerComponent.maximumNotFoundBookPhotos) {
      this.bookPhotoError = 'Un ISBN sans notice accepte au plus cinq photos.';
      this.refreshView();
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      this.bookPhotoError = 'Choisissez une photo JPEG, PNG ou WebP.';
      this.refreshView();
      return;
    }

    if (file.size <= 0 || file.size > ScannerComponent.maximumBookPhotoSizeBytes) {
      this.bookPhotoError = 'La photo doit peser au plus 8 Mo.';
      this.refreshView();
      return;
    }

    if (!this.bookPhotoService) {
      this.bookPhotoError = 'Le service de photos est indisponible.';
      this.refreshView();
      return;
    }

    const lookupVersion = this.lookupVersion;
    const actionVersion = ++this.bookPhotoActionVersion;
    this.bookPhotoUploading = true;
    this.bookPhotoError = null;
    this.refreshView();

    try {
      const photo = await firstValueFrom(this.bookPhotoService.uploadPhoto(isbn13, file));
      if (lookupVersion !== this.lookupVersion || actionVersion !== this.bookPhotoActionVersion) {
        return;
      }

      this.notFoundBookPhotos = [...this.notFoundBookPhotos, photo]
        .sort((left, right) => left.position - right.position);
    } catch {
      if (lookupVersion === this.lookupVersion && actionVersion === this.bookPhotoActionVersion) {
        this.bookPhotoError = 'La photo n’a pas pu être enregistrée. Réessayez.';
      }
    } finally {
      if (lookupVersion === this.lookupVersion && actionVersion === this.bookPhotoActionVersion) {
        this.bookPhotoUploading = false;
        this.refreshView();
      }
    }
  }

  // ISBN-13 réimprimable depuis le résultat (RG-175) : aucun mouvement n'est créé.
  get reprintableIsbn(): string | null {
    return normalizeBookCode(this.activeIsbn);
  }

  get canReprintIsbnLabel(): boolean {
    return this.canSort && this.reprintableIsbn !== null;
  }

  async reprintIsbnLabel(): Promise<void> {
    const isbn = this.reprintableIsbn;
    if (isbn === null || !this.router || this.labelPrintBusy) {
      return;
    }

    const query = isInternalCode(isbn) ? `code=${encodeURIComponent(isbn)}` : `isbn=${encodeURIComponent(isbn)}`;

    if (this.labelPrinter?.status() === 'connected') {
      this.labelPrintBusy = true;
      this.labelPrintStatus = 'Impression de l’étiquette…';
      this.labelPrintStatusIsError = false;
      this.refreshView();

      try {
        await this.labelPrinter.print({code: isbn, price: null, copies: 1});
        this.labelPrintStatus = 'Étiquette ISBN réimprimée.';
      } catch (error) {
        this.labelPrintStatus = error instanceof Error ? error.message : 'Impression impossible.';
        this.labelPrintStatusIsError = true;
      } finally {
        this.labelPrintBusy = false;
        this.refreshView();
      }
      return;
    }

    this.stopCamera();
    void this.router.navigateByUrl(`/etiquette?${query}`);
  }

  get activeVerdictKey(): 'ManualRequest' | 'TooMany' | 'Wanted' | 'Selling' | 'FirstCopy' | 'Rare' {
    if (this.activeVerdict?.verdict === 'ManualRequest' || this.manualRequestLookup.state === 'found') {
      return 'ManualRequest';
    }

    if (this.activeVerdict?.isRare) {
      return 'Rare';
    }

    switch (this.activeVerdict?.verdict) {
      case 'Wanted':
        return 'Wanted';
      case 'Selling':
        return 'Selling';
      case 'TooMany':
        return 'TooMany';
      default:
        return 'FirstCopy';
    }
  }

  get isManualRequestVerdict(): boolean {
    return this.activeVerdict?.verdict === 'ManualRequest' || this.manualRequestLookup.state === 'found';
  }

  get manualRequestCandidate(): ScanManualRequestCandidate | null {
    return this.manualRequestLookup.state === 'found'
      ? this.manualRequestLookup.candidate
      : null;
  }

  formatManualRequestPhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    const groups = digits.match(/\d{1,2}/g);
    const prefix = phone.trim().startsWith('+') ? '+' : '';
    return groups ? `${prefix}${groups.join(' ')}` : phone;
  }

  manualRequestPhoneLink(phone: string): string {
    return `tel:${phone.replace(/[^\d+]/g, '')}`;
  }

  get verdictTitle(): string {
    if (this.isImmediateRepeatScan) {
      return 'Déjà scanné à l’instant';
    }

    if (this.isFirstCopyWithOtherEdition) {
      return 'Autre édition déjà à la bourse aux livres';
    }

    switch (this.activeVerdictKey) {
      case 'ManualRequest':
        return 'À mettre de côté';
      case 'Rare':
        return 'Bac « livres rares »';
      case 'Wanted':
        return 'À garder';
      case 'Selling':
        return 'À garder';
      case 'TooMany':
        return 'Inutile d’en garder';
      default:
        return this.isAdditionalEdition
          ? 'Édition supplémentaire'
          : 'Premier exemplaire';
    }
  }

  get verdictSummary(): string {
    const verdict = this.activeVerdict;
    if (!verdict) {
      return this.activeVerdictKey === 'ManualRequest' ? 'Demande manuelle' : '';
    }

    if (this.isImmediateRepeatScan) {
      return 'Ce livre a déjà été scanné à l’instant. Vérifiez le doublon avant de continuer.';
    }

    if (this.isFirstCopyWithOtherEdition) {
      return verdict.otherEditions.some(edition => edition.strong)
        ? 'Des exemplaires d’une autre édition de cette œuvre sont déjà référencés.'
        : 'Une édition proche a été trouvée ; la correspondance reste à vérifier.';
    }

    switch (this.activeVerdictKey) {
      case 'ManualRequest':
        return 'Demande manuelle';
      case 'Rare':
        return 'Signalé par un responsable';
      case 'Wanted':
        return `${verdict.activeRequesterCount} personne${verdict.activeRequesterCount > 1 ? 's' : ''} le recherche${verdict.activeRequesterCount > 1 ? 'nt' : ''}`;
      case 'Selling':
        return `${verdict.salesCount} vente${verdict.salesCount > 1 ? 's' : ''} déjà enregistrée${verdict.salesCount > 1 ? 's' : ''}`;
      case 'TooMany':
        if (verdict.otherEditions.some(edition => edition.strong)) {
          return `Déjà ${verdict.totalKnownQuantity} exemplaires de cette œuvre · toutes éditions`;
        }
        return `Déjà ${verdict.totalKnownQuantity} exemplaire${verdict.totalKnownQuantity > 1 ? 's' : ''} · ${this.availableQuantity} disponibles + ${this.announcedQuantity} annoncés`;
      default:
        return verdict.isKnown
          ? verdict.totalKnownQuantity > 0
            ? `Déjà ${verdict.totalKnownQuantity} exemplaire${verdict.totalKnownQuantity > 1 ? 's' : ''} dans la copie locale`
            : 'Aucun exemplaire disponible dans la copie locale'
          : 'Ce titre n’est pas encore au catalogue';
    }
  }

  get availableQuantity(): number {
    return this.activeBook?.qtyAvailable ?? 0;
  }

  get announcedQuantity(): number {
    return this.activeBook?.qtyAnnounced ?? 0;
  }

  get salesQuantity(): number {
    return this.activeBook?.salesCount ?? this.activeVerdict?.salesCount ?? 0;
  }

  get requesterQuantity(): number {
    return this.activeVerdict?.activeRequesterCount ?? 0;
  }

  get offlineFreshnessLabel(): string {
    if (!this.session?.lastSyncAt) {
      return 'd’après les données locales non synchronisées';
    }

    const date = new Date(this.session.lastSyncAt);
    if (Number.isNaN(date.getTime())) {
      return 'd’après les données locales';
    }

    return `d’après les données locales du ${new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)}`;
  }

  get publicEffectLabel(): string {
    return this.activeMode === 'NextFair'
      ? `Annoncés en ligne pour ${this.nextFairLongLabel}`
      : 'Disponibles à la vente immédiatement';
  }

  get cameraFocusAriaLabel(): string {
    switch (this.cameraFocusStatus) {
      case 'refocusing':
        return 'Mise au point de la caméra en cours';
      case 'requested':
        return 'Mise au point demandée. Touchez à nouveau pour recommencer.';
      case 'unavailable':
        return 'La mise au point est gérée automatiquement par la caméra.';
      default:
        return 'Aperçu de la caméra. Touchez l’écran pour refaire la mise au point.';
    }
  }

  openMedia(destination: 'tri' | 'cash', raw = ''): void {
    if (!this.mediaService) return;
    this.stopCamera();
    this.mediaPanel = {destination, raw};
    this.refreshView();
  }

  closeMedia(): void {
    this.mediaPanel = null;
    this.refreshView();
    this.startCameraIfNeeded(true);
    this.trySync();
  }

  addMediaToCash(selection: MediaCashSelection): void {
    const edition = selection.edition;
    this.cashItems = [...this.cashItems, {
      id: createScanClientId(), isbn13: edition?.id ?? null, title: edition?.title ?? selection.note ?? 'Article non identifié',
      authors: edition?.artist ?? null, publisher: null, publicationYear: edition?.releaseYear ?? null,
      isRare: false, quantityAvailable: edition?.quantity ?? 0, quantityAnnounced: 0,
      media: {kind: selection.kind, windowId: selection.windowId, note: selection.note},
    }];
    this.cashMessage = null;
    this.refreshView();
  }

  async lookup(rawInput: string, destination: ScanDestination = this.destinationForScreen()): Promise<void> {
    if (destination === 'tri' && this.accountSwitchPrompt) {
      return;
    }

    if (
      destination === 'cash' &&
      this.isAwaitingCashMemberCredential &&
      parseMemberCredential(rawInput) !== null &&
      this.scanPassageAssociation
    ) {
      await this.scanPassageAssociation.submitCredential(rawInput);
      this.refreshView();
      return;
    }

    const normalizedIsbn = normalizeBookCode(rawInput);
    if (this.mediaService && !normalizedIsbn && mediaCode(rawInput) && (destination === 'tri' || destination === 'cash')) {
      this.openMedia(destination, rawInput);
      return;
    }
    const lookupVersion = ++this.lookupVersion;
    this.labelPrintStatus = null;
    this.labelPrintStatusIsError = false;
    this.resetLookupState(false);

    if (!normalizedIsbn) {
      this.isLoading = false;
      this.errorMessage = 'Saisissez un ISBN-10, un ISBN-13 ou un code interne valide.';
      this.refreshView();
      return;
    }

    this.isbnInput = normalizedIsbn;
    this.isLoading = true;
    this.refreshView();

    // Keep bibliographic lookup parallel with the bounded catalog request, but
    // only while the current auth state permits protected Scan traffic.
    const internalCode = destination === 'tri' && isInternalCode(normalizedIsbn);
    const metadataPromise = destination === 'tri' && !internalCode && this.isOnline && this.canSynchronize
      ? firstValueFrom(this.metadataService.getMetadata(normalizedIsbn))
      : null;
    if (metadataPromise) {
      this.metadataLookupState = 'loading';
      void this.resolveTriageMetadata(metadataPromise, lookupVersion);
    }

    const lookupStartedAt = performance.now();
    const lookupAttempt = this.scanCatalogLookup
      ? await this.scanCatalogLookup.lookup(
        normalizedIsbn,
        this.isOnline && this.canSynchronize,
        destination === 'tri',
      )
      : {kind: 'unavailable' as const, reason: 'offline' as const};
    if (lookupVersion !== this.lookupVersion) {
      return;
    }
    if (lookupAttempt.kind === 'authorization') {
      this.scanAuth?.handleServerAuthorizationFailure();
      this.lookupVersion += 1;
      if (this.metadataLookupState === 'loading') {
        this.metadataLookupState = 'idle';
      }
      this.isLoading = false;
      this.errorMessage = 'Reconnectez-vous pour poursuivre le scan.';
      this.refreshView();
      return;
    }
    const onlineResponse: ScanCatalogLookupResponse | null = lookupAttempt.kind === 'success'
      ? lookupAttempt.response
      : null;

    if (destination === 'cash') {
      let source: 'server' | 'local' = 'local';
      let fallbackReason: 'unavailable' | 'pending-local-changes' | 'newer-local-cache' = 'unavailable';
      let localPromise: Promise<ScanCatalogBook | null>;
      let rarePromise: Promise<ScanRareBook | null>;
      if (onlineResponse && this.scanWorkflow) {
        let applyResult: 'applied' | 'pending-local-changes' | 'newer-local-cache';
        try {
          applyResult = await this.scanWorkflow.applyOnlineCatalogLookup(normalizedIsbn, onlineResponse);
        } catch (error: unknown) {
          localPromise = Promise.reject(error);
          rarePromise = Promise.resolve(null);
          await this.lookupCashBook(
            normalizedIsbn,
            localPromise,
            rarePromise,
            'local',
            null,
            lookupVersion,
            lookupStartedAt,
            performance.now(),
          );
          return;
        }
        if (lookupVersion !== this.lookupVersion) {
          return;
        }
        if (applyResult === 'applied') {
          source = 'server';
          localPromise = Promise.resolve(onlineResponse.book);
          rarePromise = this.scanRareCash
            ? this.scanRareCash.mergeCatalogLookup(
              normalizedIsbn,
              onlineResponse.generatedAt,
              onlineResponse.rareBook,
            )
            : Promise.resolve(null);
          this.catalogLookupMessage = onlineResponse.book === null
            ? 'Vérification en ligne : ce code est absent du catalogue.'
            : null;
        } else {
          fallbackReason = applyResult;
          localPromise = this.scanWorkflow.getCatalogBook(normalizedIsbn);
          rarePromise = this.scanRareCash
            ? this.scanRareCash.findByIsbn(normalizedIsbn)
            : Promise.resolve(null);
        }
      } else {
        localPromise = this.scanWorkflow
          ? this.scanWorkflow.getCatalogBook(normalizedIsbn)
          : Promise.resolve(null);
        rarePromise = this.scanRareCash
          ? this.scanRareCash.findByIsbn(normalizedIsbn)
          : Promise.resolve(null);
      }
      if (source === 'local' && this.isOnline) {
        await this.setLocalCatalogFallbackMessage(lookupVersion, onlineResponse
          ? fallbackReason
          : lookupAttempt.kind === 'unavailable' ? lookupAttempt.reason : 'unavailable');
      }
      const localLookupStartedAt = performance.now();
      await this.lookupCashBook(
        normalizedIsbn,
        localPromise,
        rarePromise,
        source,
        onlineResponse,
        lookupVersion,
        lookupStartedAt,
        localLookupStartedAt,
        onlineResponse?.rareBook?.isAvailable === false,
      );
      return;
    }

    // Un code interne n'a pas de notice bibliographique externe (RG-172) : pas de demande.
    if (destination === 'tri' && !internalCode) {
      this.startManualRequestLookup(normalizedIsbn, lookupVersion);
    }

    const localPromise = this.scanWorkflow
      ? this.scanWorkflow.recordScan(normalizedIsbn, new Date(), onlineResponse ?? undefined)
      : Promise.resolve(null);
    const [localOutcome] = await Promise.allSettled([localPromise]);
    if (lookupVersion !== this.lookupVersion) {
      return;
    }

    if (localOutcome.status === 'fulfilled') {
      this.localScan = localOutcome.value as LocalScanResult | null;
      this.isLoading = false;
      if (onlineResponse?.book === null && this.localScan?.catalogSource === 'server') {
        this.catalogLookupMessage = 'Vérification en ligne : ce code est absent du catalogue.';
      } else if (this.localScan?.catalogSource === 'local' && this.isOnline) {
        await this.setLocalCatalogFallbackMessage(lookupVersion,
          this.localScan.catalogFallbackReason ?? (onlineResponse ? 'pending-local-changes' :
            lookupAttempt.kind === 'unavailable' ? lookupAttempt.reason : 'unavailable'));
      }
      if (lookupVersion !== this.lookupVersion) {
        return;
      }
      this.refreshView();
      if (this.localScan) {
        await this.refreshLocalState();
        if (lookupVersion !== this.lookupVersion) {
          return;
        }
        if (!this.localScan.relatedEditionsComplete) {
          await this.refreshTriageOtherEditions(lookupVersion);
        }
        this.trySync();
      }
    } else {
      this.setStorageError('critical', this.isSessionClosePendingError(localOutcome.reason)
        ? 'La session attend sa clôture. Ouvrez une nouvelle session avant de scanner.'
        : this.describeStorageError(
          localOutcome.reason,
          'Le geste n’a pas pu être conservé localement. Vérifiez le stockage du navigateur.',
        ));
      this.isLoading = false;
      this.refreshView();
    }
  }

  private async lookupCashBook(
    isbn13: string,
    localPromise: Promise<ScanCatalogBook | null>,
    rarePromise: Promise<ScanRareBook | null>,
    source: 'server' | 'local',
    onlineResponse: ScanCatalogLookupResponse | null,
    lookupVersion: number,
    lookupStartedAt: number,
    localLookupStartedAt: number,
    serverRareUnavailable = false,
  ): Promise<void> {
    let localLookupMs = 0;
    const measuredLocalPromise = localPromise.finally(() => {
      localLookupMs = performance.now() - localLookupStartedAt;
    });

    const rareLookupStartedAt = performance.now();
    let rareLookupMs = 0;
    const measuredRarePromise = rarePromise.finally(() => {
      rareLookupMs = performance.now() - rareLookupStartedAt;
    });

    const [localOutcome, rareOutcome] = await Promise.allSettled([
      measuredLocalPromise,
      measuredRarePromise,
    ]);

    if (lookupVersion !== this.lookupVersion) {
      this.trackCashLookup('superseded', lookupStartedAt, localLookupMs, rareLookupMs, 'unknown', 'unknown', source);
      return;
    }

    if (localOutcome.status === 'rejected') {
      this.setStorageError('critical', this.describeStorageError(
        localOutcome.reason,
        'La lecture du catalogue local a échoué. Aucune ligne de caisse n’a été créée.',
      ));
      this.isLoading = false;
      this.refreshView();
      this.trackCashLookup('catalog_error', lookupStartedAt, localLookupMs, rareLookupMs, 'error', 'unknown', source);
      return;
    }

    const catalogBook = localOutcome.value;
    const catalogResult = catalogBook ? 'found' : 'not_found';

    if (rareOutcome.status === 'rejected') {
      this.setStorageError(
        'warning',
        'La fiche rare associée n’a pas pu être vérifiée. Aucune ligne de caisse n’a été créée.',
      );
      this.isLoading = false;
      this.refreshView();
      this.trackCashLookup('rare_lookup_error', lookupStartedAt, localLookupMs, rareLookupMs, catalogResult, 'error', source);
      return;
    }

    if (serverRareUnavailable) {
      this.cashMessage = 'Ce livre rare n’est plus disponible.';
      this.isLoading = false;
      this.refreshView();
      this.trackCashLookup('rare_unavailable', lookupStartedAt, localLookupMs, rareLookupMs, catalogResult, 'found', source);
      return;
    }

    const rareBook = rareOutcome.value;
    let result = 'book_added';
    let itemToEnrich: CashScanItem | null = null;
    const rareResult = this.scanRareCash ? (rareBook ? 'found' : 'not_found') : 'unavailable';
    if (rareBook) {
      if (
        rareBook.serverId &&
        rareBook.status === 'Published' &&
        !rareBook.isSold &&
        !this.cashItems.some(item => item.rareBookId === rareBook.serverId)
      ) {
        this.cashItems = [...this.cashItems, this.createRareCashItem(rareBook)];
        result = 'rare_added';
      } else if (rareBook.serverId && this.cashItems.some(item => item.rareBookId === rareBook.serverId)) {
        this.cashMessage = 'Ce livre rare est déjà dans la vente.';
        result = 'already_in_sale';
      } else {
        this.cashMessage = 'Ce livre rare n’est plus disponible.';
        result = 'rare_unavailable';
      }
    } else {
      itemToEnrich = this.createCashItem(
        isbn13,
        catalogBook,
        source === 'server' && onlineResponse
          ? {book: onlineResponse.book, generatedAt: onlineResponse.generatedAt}
          : undefined,
      );
      this.cashItems = [...this.cashItems, itemToEnrich];
    }

    this.isLoading = false;
    this.refreshView();
    this.trackCashLookup(result, lookupStartedAt, localLookupMs, rareLookupMs, catalogResult, rareResult, source);

    if (itemToEnrich) {
      void this.resolveCashItemMetadata(isbn13, itemToEnrich.id);
    }
  }

  private trackCashLookup(
    result: string,
    lookupStartedAt: number,
    localLookupMs: number,
    rareLookupMs: number,
    catalogResult: string,
    rareResult: string,
    source: 'server' | 'local',
  ): void {
    this.trackScanEvent('scan_cash_lookup', {
      result,
      catalogResult,
      rareResult,
      source: source === 'server' ? 'online' : 'local',
      online: String(this.isOnline),
      totalMs: String(Math.round(performance.now() - lookupStartedAt)),
      localLookupMs: String(Math.round(localLookupMs)),
      rareLookupMs: String(Math.round(rareLookupMs)),
    });
  }

  private trackScanEvent(name: string, properties: Record<string, string>): void {
    try {
      this.scanTelemetry?.trackEvent(name, properties);
    } catch {
      // A telemetry failure must not interrupt the cashier workflow.
    }
  }

  private async setLocalCatalogFallbackMessage(
    lookupVersion: number,
    reason: string,
  ): Promise<void> {
    if (!this.isOnline) {
      return;
    }

    let synchronizedAt: string | null = null;
    try {
      synchronizedAt = (await this.scanWorkflow?.getCatalogSyncState())?.updatedAt ?? null;
    } catch {
      // The fallback notice must never prevent an offline scan gesture.
    }
    if (lookupVersion !== this.lookupVersion || !this.isOnline) {
      return;
    }

    if (reason === 'pending-local-changes') {
      this.catalogLookupMessage = 'Opérations locales en attente : copie du catalogue utilisée.';
      return;
    }
    if (reason === 'newer-local-cache') {
      this.catalogLookupMessage = 'Une copie locale plus récente a été utilisée.';
      return;
    }

    if (!synchronizedAt) {
      this.catalogLookupMessage = 'API indisponible : aucun catalogue n’a encore été synchronisé sur cet appareil.';
      return;
    }
    const date = new Date(synchronizedAt);
    const label = Number.isNaN(date.getTime())
      ? 'une synchronisation locale'
      : new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    this.catalogLookupMessage = `Catalogue local utilisé · synchronisé le ${label}.`;
  }

  private async resolveCashItemMetadata(isbn13: string, itemId: string): Promise<void> {
    const startedAt = performance.now();
    let metadataMs = 0;
    let cacheMs = 0;
    let result = 'failed';
    let cacheResult = 'skipped';

    try {
      const metadata = await firstValueFrom(this.metadataService.getMetadata(isbn13));
      metadataMs = performance.now() - startedAt;
      result = 'found';

      const currentItem = this.cashItems.find(item => item.id === itemId);
      if (currentItem) {
        this.cashItems = this.cashItems.map(item => item.id === itemId
          ? {
            ...item,
            title: metadata.title ?? item.title,
            authors: metadata.authors ?? item.authors,
            publisher: metadata.publisher ?? item.publisher,
            publicationYear: metadata.publicationYear ?? item.publicationYear,
          }
          : item);
        this.refreshView();
      }

      if (this.scanWorkflow) {
        const cacheStartedAt = performance.now();
        try {
          await this.scanWorkflow.cacheMetadata(metadata);
          cacheResult = 'stored';
        } catch {
          cacheResult = 'failed';
        } finally {
          cacheMs = performance.now() - cacheStartedAt;
        }
      }
    } catch (error) {
      metadataMs = performance.now() - startedAt;
      result = error instanceof HttpErrorResponse && error.status === 404 ? 'not_found' : 'failed';
      const currentItem = this.cashItems.find(item => item.id === itemId);
      if (result === 'not_found' && currentItem?.title === `ISBN ${isbn13}`) {
        this.cashItems = this.cashItems.map(item => item.id === itemId ? {...item, title: null} : item);
        this.refreshView();
      }
    }

    this.trackScanEvent('scan_cash_metadata', {
      result,
      cacheResult,
      metadataMs: String(Math.round(metadataMs)),
      cacheMs: String(Math.round(cacheMs)),
      totalMs: String(Math.round(performance.now() - startedAt)),
    });
  }

  startSorting(): void {
    if (this.accountSwitchPrompt || (this.authAvailable && !this.canSort)) {
      return;
    }

    this.stopCamera();
    if (this.sessionEnded) {
      this.session = null;
      this.sessionCounts = emptySessionCounts();
      this.completedSession = null;
      this.completedSessionCounts = emptySessionCounts();
      this.manualRequestMissedTitles.clear();
      this.sessionEnded = false;
      this.sessionCloseCompleted = false;
      this.sessionSummary?.clear();
    }

    if (this.session && this.sessionCounts.scannedCount > 0) {
      this.screen = 'tri';
    } else {
      this.screen = 'session-mode';
    }
    this.refreshView();
    this.startCameraIfNeeded();
  }

  openSessionBooks(): void {
    this.stopCamera();
    this.screen = 'session-books';
    this.refreshView();
  }

  returnToSessionScan(): void {
    this.stopCamera();
    this.screen = 'tri';
    this.refreshView();
    this.startCameraIfNeeded(true);
  }

  async removeSessionBook(group: ScanSessionBookGroup): Promise<void> {
    if (!this.scanWorkflow || !this.session) {
      return;
    }

    const item = group.latest;
    const entry = item.entry;
    const resumeCamera = this.screen === 'tri';
    this.stopCamera();
    const confirmed = await this.confirmAction({
      title: 'Retirer ce scan de la session ?',
      message: 'Le décompte de la session et les effets de ce scan seront corrigés. La fiche bibliographique du livre restera au catalogue. Un seul scan sera retiré.',
      confirmLabel: 'Retirer ce scan',
      cancelLabel: 'Conserver',
      book: {
        title: this.sessionBookTitle(group),
        authors: item.book?.authors ?? null,
        publisher: item.book?.publisher ?? null,
        publicationYear: item.book?.publicationYear ?? null,
        isbn13: group.isbn13,
        imageUrl: this.sessionBookCover(group),
        scannedCount: group.entries.length,
        quantityAvailable: item.book?.qtyAvailable ?? entry.quantityAvailable,
        quantityAnnounced: item.book?.qtyAnnounced ?? entry.quantityAnnounced,
        salesCount: item.book?.salesCount ?? entry.salesCount,
        kept: entry.kept === true,
        scannedAt: new Date(entry.occurredAt).toLocaleString('fr-FR'),
      },
    });

    if (!confirmed) {
      if (resumeCamera) {
        this.startCameraIfNeeded(true);
      }
      return;
    }

    try {
      await this.scanWorkflow.requestSessionScanRemoval(entry.clientGestureId);
      await this.refreshLocalState();
      this.trySync();
      this.refreshView();
    } catch (error: unknown) {
      this.setStorageError('critical', this.describeStorageError(
        error,
        'Le scan n’a pas pu être retiré de la session.',
      ));
      this.refreshView();
    } finally {
      if (resumeCamera) {
        this.startCameraIfNeeded(true);
      }
    }
  }

  async chooseSessionMode(mode: LocalScanMode): Promise<void> {
    if (this.accountSwitchPrompt) {
      return;
    }

    this.selectedMode = mode;
    this.stopCamera();

    if (this.scanWorkflow) {
      try {
        this.session = await this.scanWorkflow.setSessionMode(mode);
        await this.bindCurrentAccountToSession();
        this.session = await this.scanWorkflow.getSession() ?? this.session;
      } catch (error: unknown) {
        this.setStorageError('critical', this.describeStorageError(
          error,
          'Le mode de session n’a pas pu être conservé localement.',
        ));
      }
    } else if (this.session) {
      this.session = {...this.session, mode};
    }

    this.screen = 'tri';
    this.refreshView();
    this.startCameraIfNeeded();
  }

  openCash(): void {
    if (this.authAvailable && !this.canSell) {
      return;
    }

    this.stopCamera();
    this.screen = 'cash';
    this.resetLookupState();
    this.cashMessage = null;
    this.scanPassageAssociation?.clear();
    this.rareCashPickerOpen = false;
    this.selectedRareBook = null;
    void this.refreshRareCashBooks();
    this.refreshView();
    this.startCameraIfNeeded(true);
  }

  startCashAssociation(): void {
    this.scanPassageAssociation?.startAssociation();
    this.manualAssociationCode = false;
    this.refreshView();
  }

  async openRareCashPicker(): Promise<void> {
    if (this.authAvailable && !this.canSell) {
      return;
    }

    this.rareCashPickerOpen = true;
    this.selectedRareBook = null;
    this.rareCashSearch = '';
    await this.refreshRareCashBooks();
    this.refreshView();
  }

  closeRareCashPicker(): void {
    this.rareCashPickerOpen = false;
    this.selectedRareBook = null;
    this.refreshView();
  }

  async refreshRareCashBooks(): Promise<void> {
    if (!this.scanRareCash) {
      this.availableRareBooks = [];
      this.rareCashResults = [];
      return;
    }

    try {
      const books = await this.scanRareCash.listAvailable(this.rareCashSearch);
      this.availableRareBooks = books;
      this.rareCashResults = books;
    } catch (error: unknown) {
      this.setStorageError('warning', this.describeStorageError(
        error,
        'Le catalogue local des livres rares n’a pas pu être chargé.',
      ));
      this.availableRareBooks = [];
      this.rareCashResults = [];
    }
    this.refreshView();
  }

  selectRareCashBook(book: ScanRareBook): void {
    if (book.serverId && this.cashItems.some(item => item.rareBookId === book.serverId)) {
      this.cashMessage = 'Ce livre rare est déjà dans la vente.';
      return;
    }

    this.selectedRareBook = book;
    this.cashMessage = null;
    this.refreshView();
  }

  addSelectedRareCashBook(): void {
    const book = this.selectedRareBook;
    if (!book?.serverId || book.status !== 'Published' || book.isSold) {
      return;
    }
    if (this.cashItems.some(item => item.rareBookId === book.serverId)) {
      this.cashMessage = 'Ce livre rare est déjà dans la vente.';
      return;
    }

    this.cashItems = [...this.cashItems, this.createRareCashItem(book)];
    this.rareCashPickerOpen = false;
    this.selectedRareBook = null;
    this.cashMessage = null;
    this.refreshView();
  }

  openBookWithoutIsbn(): void {
    if (this.authAvailable && !this.canSort && !this.canManageRareBooks) {
      return;
    }

    this.stopCamera();
    if (this.router) {
      void this.router.navigateByUrl('/sans-isbn');
    }
  }

  openBookLookup(): void {
    this.stopCamera();
    if (this.router) {
      void this.router.navigateByUrl('/recherche-livre');
    }
  }

  openLabelPrinter(): void {
    if (this.authAvailable && !this.canSort && !this.canManageRareBooks) {
      return;
    }

    this.stopCamera();
    if (this.router) {
      void this.router.navigateByUrl('/imprimante');
    }
  }

  openRareBooks(): void {
    if (this.authAvailable && !this.canManageRareBooks) {
      return;
    }

    this.stopCamera();
    if (this.router) {
      void this.router.navigateByUrl('/livres-rares');
      return;
    }

    this.screen = 'home';
    this.refreshView();
  }

  openRecovery(): void {
    this.stopCamera();
    this.screen = 'reprise';
    this.refreshView();
  }

  openManualInput(): void {
    this.stopCamera();
    this.manualReturnScreen = this.destinationForScreen();
    this.manualAssociationCode = this.manualReturnScreen === 'cash' && this.isAwaitingCashMemberCredential;
    this.manualIsbn = '';
    this.manualError = null;
    this.screen = 'manual';
    this.refreshView();
  }

  appendManualKey(key: ManualKey): void {
    this.manualError = null;
    if (key === 'clear') {
      this.manualIsbn = '';
    } else if (key === 'backspace') {
      this.manualIsbn = this.manualIsbn.slice(0, -1);
    } else if (this.manualIsbn.replace(/[^0-9Xx]/g, '').length < 13) {
      this.manualIsbn += key;
    }
    this.refreshView();
  }

  async validateManualIsbn(): Promise<void> {
    if (this.manualAssociationCode && this.manualReturnScreen === 'cash') {
      const rawValue = this.manualIsbn.trim();
      const normalizedIsbn = normalizeIsbn(rawValue);
      if (normalizedIsbn && parseMemberCredential(rawValue) === null) {
        const destination = this.manualReturnScreen;
        this.manualAssociationCode = false;
        this.screen = destination;
        try {
          await this.lookup(normalizedIsbn, destination);
        } finally {
          this.restartContinuousCamera(destination);
        }
        return;
      }

      if (!this.scanPassageAssociation) {
        this.manualError = 'Carte non reconnue. Réessayez, saisissez le code de secours ou continuez en vente anonyme.';
        this.refreshView();
        return;
      }

      await this.scanPassageAssociation.submitCredential(rawValue);
      if (this.cashAssociationState.kind === 'not-recognised') {
        this.manualError = 'Carte non reconnue. Réessayez, saisissez le code de secours ou continuez en vente anonyme.';
        this.refreshView();
        return;
      }

      this.manualAssociationCode = false;
      this.screen = this.manualReturnScreen;
      this.refreshView();
      this.restartContinuousCamera(this.manualReturnScreen);
      return;
    }

    const normalizedIsbn = normalizeIsbn(this.manualIsbn);
    if (!normalizedIsbn) {
      this.manualError = 'Ce code n’est pas un ISBN valide.';
      this.refreshView();
      return;
    }

    const destination = this.manualReturnScreen;
    this.screen = destination;
    try {
      await this.lookup(normalizedIsbn, destination);
    } finally {
      this.restartContinuousCamera(destination);
    }
  }

  returnToScan(): void {
    this.manualAssociationCode = false;
    this.screen = this.manualReturnScreen;
    this.manualError = null;
    this.refreshView();
    this.startCameraIfNeeded();
  }

  async keepCurrentScan(): Promise<void> {
    await this.decideCurrentScan(true);
  }

  async rejectCurrentScan(): Promise<void> {
    await this.decideCurrentScan(false);
  }

  login(): void {
    this.scanAuth?.login().subscribe({
      error: () => undefined,
    });
  }

  async resumeAccountSwitch(): Promise<void> {
    const volunteerId = this.accountSwitchAccountId;
    if (!volunteerId || !this.scanWorkflow || this.accountSwitchBusy) {
      return;
    }

    this.accountSwitchBusy = true;
    try {
      await this.scanWorkflow.bindSessionToVolunteer(volunteerId, true);
      await this.scanWorkflow.reattachNeedsReattachToCurrentSession();
      this.accountSwitchPrompt = null;
      this.accountSwitchAccountId = null;
      await this.refreshLocalState();
      this.trySync();
    } catch {
      this.setStorageError('warning', 'La session précédente n’a pas pu être reprise. Les gestes restent conservés localement.');
    } finally {
      this.accountSwitchBusy = false;
      this.refreshView();
    }
  }

  async setAsideAccountSwitch(): Promise<void> {
    if (!this.scanWorkflow || this.accountSwitchBusy) {
      return;
    }

    this.accountSwitchBusy = true;
    try {
      await this.scanWorkflow.setAsideCurrentSessionForOtherVolunteer();
      await this.scanWorkflow.clearSession();
      this.accountSwitchPrompt = null;
      this.accountSwitchAccountId = null;
      this.session = null;
      this.sessionCounts = emptySessionCounts();
      this.completedSession = null;
      this.completedSessionCounts = emptySessionCounts();
      this.sessionEnded = false;
      this.sessionCloseCompleted = false;
      this.sessionSummary?.clear();
      this.screen = 'home';
      await this.refreshLocalState();
    } catch {
      this.setStorageError('warning', 'La session précédente n’a pas pu être mise de côté. Les gestes restent conservés localement.');
    } finally {
      this.accountSwitchBusy = false;
      this.refreshView();
    }
  }

  async logout(): Promise<void> {
    this.logoutError = null;

    if (this.scanWorkflow) {
      try {
        await this.refreshLocalState();
      } catch {
        this.logoutError = 'Les données locales ne peuvent pas être vérifiées. Réessayez avant de changer d’utilisateur.';
        this.refreshView();
        return;
      }
    }

    const pendingCount = this.pendingDecisionCount + this.pendingTransmissionCount;
    if (pendingCount > 0) {
      this.logoutError = `${pendingCount} livre${pendingCount > 1 ? 's' : ''} reste${pendingCount > 1 ? 'nt' : ''} à traiter ou à transmettre. Synchronisez avant de changer d’utilisateur.`;
      this.refreshView();
      return;
    }

    try {
      await this.scanWorkflow?.clearAccountState();
    } catch {
      this.logoutError = 'Les données locales n’ont pas pu être nettoyées. Réessayez avant de changer d’utilisateur.';
      this.refreshView();
      return;
    }

    this.stopCamera();
    this.cashItems = [];
    this.cashMessage = null;
    this.lastValidatedSaleIds = [];
    this.resetLookupState();
    this.session = null;
    this.sessionCounts = emptySessionCounts();
    this.completedSession = null;
    this.completedSessionCounts = emptySessionCounts();
    this.sessionEnded = false;
    this.sessionCloseCompleted = false;
    this.sessionCloseError = null;
    this.sessionSummary?.clear();
    this.scanAuth?.logout();
    this.screen = 'home';
    this.refreshView();
  }

  async syncNow(options: ScanSyncOptions = {}): Promise<void> {
    if (
      !this.scanSync ||
      this.accountSwitchPrompt ||
      !this.isAuthenticated ||
      !this.canSynchronize ||
      !this.isOnline ||
      !this.localModeReady
    ) {
      return;
    }

    if (this.syncPromise) {
      if (options.forceCatalog || options.retryIfDue) {
        this.queueSyncOptions(options);
      }
      await this.syncPendingActionsWhileCatalogWaits(this.scanSync);
      if (options.forceCatalog || options.retryIfDue) {
        await this.syncPromise;
        if (this.pendingSyncOptions) {
          await this.syncNow();
        }
      }
      return;
    }

    this.queueSyncOptions(options);
    const syncPromise = this.runQueuedSyncs(this.scanSync);
    this.syncPromise = syncPromise;
    try {
      await syncPromise;
    } finally {
      if (this.syncPromise === syncPromise) {
        this.syncPromise = null;
      }
      if (this.pendingSyncOptions) {
        void this.syncNow();
      }
    }
  }

  private queueSyncOptions(options: ScanSyncOptions): void {
    const pending = this.pendingSyncOptions;
    this.pendingSyncOptions = {
      forceCatalog: pending?.forceCatalog === true || options.forceCatalog === true,
      retryIfDue: pending?.retryIfDue === true || options.retryIfDue === true,
    };
  }

  private async runQueuedSyncs(scanSync: ScanSyncService): Promise<void> {
    while (this.pendingSyncOptions) {
      const options = this.pendingSyncOptions;
      this.pendingSyncOptions = null;
      await this.performSync(scanSync, options);
    }
  }

  private async syncPendingActionsWhileCatalogWaits(scanSync: ScanSyncService): Promise<void> {
    const pendingActions = this.pendingActionsSyncPromise ?? scanSync.syncPendingActions();
    this.pendingActionsSyncPromise = pendingActions;
    try {
      const summary = await pendingActions;
      if (summary.unauthenticated) {
        return;
      }
      this.scanStatus?.updateSetAsideTotals({
        orphaned: summary.outbox.orphaned ?? 0,
        quarantined: summary.outbox.quarantined ?? 0,
      });
      this.scanStatus?.setOutboxSummary(
        summary.outbox.remaining,
        summary.outbox.stoppedOnError,
      );
      const closeWasRequested = this.session?.closeRequested === true;
      await this.refreshLocalState();
      if (summary.closed || (closeWasRequested && this.session?.closeRequested !== true)) {
        this.sessionCloseCompleted = true;
        this.sessionCloseError = null;
      } else if (this.session?.closeRequested) {
        this.sessionCloseError = 'La session reste enregistrée localement et sera clôturée dès que la synchronisation aboutira.';
      }
      this.refreshView();
    } catch {
      this.syncStatus = 'error';
      this.setSyncError('info', 'La synchronisation a échoué ; les gestes restent conservés localement.');
      this.refreshView();
    } finally {
      if (this.pendingActionsSyncPromise === pendingActions) {
        this.pendingActionsSyncPromise = null;
      }
    }
  }

  openStatusModal(): void {
    if (!this.hasActionableStatus) {
      return;
    }

    this.statusModalOpen = true;
    this.refreshView();
  }

  closeStatusModal(): void {
    this.statusModalOpen = false;
    this.refreshView();
  }

  dismissSyncToast(): void {
    this.scanStatus?.clearMessage();
    this.refreshView();
  }

  async retrySyncFromStatus(): Promise<void> {
    this.closeStatusModal();
    await this.syncNow({forceCatalog: true});
  }

  async protectOfflineData(): Promise<void> {
    if (!this.scanWorkflow || !this.canRequestPersistentStorage) {
      return;
    }

    this.storagePersistenceBusy = true;
    this.storagePersistenceFeedback = null;
    this.refreshView();

    try {
      this.persistenceStatus = await this.scanWorkflow.requestPersistentStorage();
      if (this.persistenceStatus.persisted) {
        this.scanStatus?.showSuccess('Données hors ligne protégées');
        this.closeStatusModal();
      } else {
        this.storagePersistenceFeedback = STORAGE_PERSISTENCE_REJECTED_FEEDBACK;
      }
    } catch {
      this.storagePersistenceFeedback = STORAGE_PERSISTENCE_ERROR_FEEDBACK;
    } finally {
      this.storagePersistenceBusy = false;
      this.refreshView();
    }
  }

  goToSortingFromStatus(): void {
    this.closeStatusModal();
    this.screen = 'tri';
    this.refreshView();
    this.startCameraIfNeeded();
  }

  openRecoveryFromStatus(): void {
    this.closeStatusModal();
    this.openRecovery();
  }

  async resumeAccountSwitchFromStatus(): Promise<void> {
    this.closeStatusModal();
    await this.resumeAccountSwitch();
  }

  async setAsideAccountSwitchFromStatus(): Promise<void> {
    this.closeStatusModal();
    await this.setAsideAccountSwitch();
  }

  private async performSync(
    scanSync: ScanSyncService,
    options: ScanSyncOptions = {},
  ): Promise<void> {
    const previousCatalogSyncStatus = this.catalogSyncStatus;
    const previousSyncAlert = this.syncAlert;
    this.syncStatus = 'syncing';
    this.catalogSyncStatus = 'syncing';
    this.catalogSyncSkipReason = null;
    this.syncAlert = null;
    this.refreshView();

    try {
      const summary = await scanSync.syncAll(options);
      const catalogStatus = summary.catalogStatus ?? (summary.catalog ? 'synced' : 'failed');
      this.catalogSyncStatus = catalogStatus;
      this.catalogSyncSkipReason = summary.catalogSkipReason ?? null;
      const quarantined = summary.outbox.quarantined ?? 0;
      const orphaned = summary.outbox.orphaned ?? 0;
      const newlySetAside = summary.outbox.newlyOrphaned + summary.outbox.newlyQuarantined;
      const reattached = summary.outbox.reattached ?? 0;
      this.scanStatus?.updateSetAsideTotals({orphaned, quarantined});
      this.scanStatus?.setOutboxSummary(
        summary.outbox.remaining,
        summary.outbox.stoppedOnError,
      );
      await this.refreshLocalState();
      await this.refreshSaleCancellationState();
      if (this.completedSession) {
        await this.refreshCompletedManualRequestSummary(summary.sessionCounts);
      }
      const closeRequested = this.session?.closeRequested === true;
      if (summary.closed) {
        this.sessionCloseCompleted = true;
        this.sessionCloseError = null;
      }
      if (catalogStatus === 'failed') {
        this.syncStatus = 'error';
        this.setSyncError('warning', 'Le compte est connecté, mais le catalogue n’a pas pu être synchronisé (droits ou réseau).');
      } else if (orphaned > 0) {
        this.syncStatus = 'error';
        this.setSyncError('critical', `${orphaned} geste${orphaned > 1 ? 's' : ''} sans décision a été isolé${orphaned > 1 ? 's' : ''} avec la session précédente. Prévenez un responsable avant toute publication.`);
      } else if (quarantined > 0) {
        this.syncStatus = 'error';
        this.setSyncError('critical', `${quarantined} entrée${quarantined > 1 ? 's' : ''} a été mise en quarantaine après plusieurs refus serveur. Prévenez un responsable.`);
      } else if (summary.outbox.stoppedOnError) {
        this.syncStatus = 'error';
        this.setSyncError('info', 'La file locale reste conservée et sera réessayée automatiquement.');
      } else if (closeRequested && !summary.closed) {
        this.syncStatus = 'error';
        this.setSyncError('info', 'La session est prête, mais sa fermeture serveur sera réessayée automatiquement.');
        this.sessionCloseError = 'La session reste enregistrée localement et sera clôturée dès que la synchronisation aboutira.';
      } else if (catalogStatus === 'skipped' && previousCatalogSyncStatus === 'failed') {
        this.syncStatus = 'error';
        if (previousSyncAlert) {
          this.syncAlert = previousSyncAlert;
        } else {
          this.setSyncError('warning', 'Le catalogue n’a pas pu être actualisé ; une nouvelle tentative sera faite prochainement.');
        }
      } else {
        this.syncStatus = 'success';
      }
    } catch {
      this.syncStatus = 'error';
      this.catalogSyncStatus = 'idle';
      this.catalogSyncSkipReason = null;
      this.scanStatus?.clearMessage();
      this.setSyncError('info', 'La synchronisation a échoué ; les gestes restent conservés localement.');
    } finally {
      this.refreshView();
    }
  }

  async endSession(): Promise<void> {
    if (!this.session || this.sessionEnding) {
      return;
    }

    if (this.localScan?.entry.status === 'Pending' || this.pendingDecisionCount > 0) {
      this.setSyncError('critical', 'Choisissez « Garder » ou « Jeter » pour le dernier livre avant de terminer.');
      this.screen = 'tri';
      this.refreshView();
      return;
    }

    if (!await this.confirmAction({
      title: 'Terminer cette session de tri ?',
      message: 'La clôture sera synchronisée avec le serveur.',
      confirmLabel: 'Terminer la session',
      cancelLabel: 'Poursuivre le tri',
    })) {
      return;
    }

    this.sessionEnding = true;
    this.sessionCloseError = null;

    try {
      const completedSession = {...this.session};
      this.completedSession = completedSession;
      this.completedSessionCounts = {...this.sessionCounts};
      this.sessionDurationLabel = this.formatSessionDuration(completedSession);
      this.sessionSummary?.setSummary(
        completedSession,
        this.completedSessionCounts,
        this.sessionDurationLabel,
      );
      await this.loadManualRequestMissedTitles(this.completedSessionCounts);
      this.sessionEnded = true;
      this.sessionCloseCompleted = false;
      this.stopCamera();

      if (this.scanWorkflow) {
        try {
          this.session = await this.scanWorkflow.requestClose('Manual');
          await this.refreshLocalState();
          await this.refreshCompletedManualRequestSummary();
        } catch (error: unknown) {
          this.sessionCloseError = this.describeStorageError(
            error,
            'La demande de fin n’a pas pu être conservée localement.',
          );
          this.completedSession = null;
          this.completedSessionCounts = emptySessionCounts();
          this.manualRequestMissedTitles.clear();
          this.sessionEnded = false;
          this.sessionSummary?.clear();
          this.screen = 'tri';
          return;
        }
      }

      this.resetLookupState();
      this.screen = 'session-end';
      this.refreshView();
      await this.waitForScreenNavigation();

      if (!this.scanWorkflow) {
        this.sessionCloseCompleted = true;
        return;
      }

      if (!this.scanSync) {
        this.sessionCloseError = 'Session enregistrée localement ; la synchronisation est indisponible.';
        return;
      }

      if (!this.isAuthenticated || !this.canSynchronize || !this.isOnline || !this.localModeReady) {
        this.sessionCloseError = 'Session enregistrée localement ; reconnectez-vous pour publier les livres.';
        return;
      }

      await this.syncNow();
      if (this.session?.closeRequested && !this.sessionCloseCompleted) {
        // A sync already in progress may have started before requestClose().
        await this.syncNow();
      }
      if (this.session?.closeRequested && !this.sessionCloseCompleted) {
        this.sessionCloseError = 'La session reste enregistrée localement et sera clôturée dès que la synchronisation aboutira.';
      }
    } catch {
      this.sessionCloseError = 'La session n’a pas pu être clôturée. Les scans restent conservés localement.';
    } finally {
      this.sessionEnding = false;
      this.refreshView();
    }
  }

  leaveSession(): void {
    if (!this.canLeaveSession) {
      return;
    }

    this.returnHome();
  }

  returnHome(): void {
    if (this.cashItems.length > 0 && this.confirmation) {
      void this.confirmAction({
        title: 'Quitter la caisse ?',
        message: 'Cette vente contient encore des livres. Revenir à l’accueil videra la vente locale.',
        confirmLabel: 'Vider et revenir',
        cancelLabel: 'Rester dans la caisse',
      }).then(confirmed => {
        if (confirmed) {
          this.completeReturnHome();
        }
      });
      return;
    }

    this.completeReturnHome();
  }

  private completeReturnHome(): void {

    this.stopCamera();
    this.resetLookupState();
    this.cashItems = [];
    this.cashMessage = null;
    this.sessionSummary?.clear();
    this.screen = 'home';
    this.refreshView();
  }

  removeCashItem(id: string): void {
    const remainingItems = this.cashItems.filter(item => item.id !== id);
    if (remainingItems.length === this.cashItems.length) {
      return;
    }

    this.cashItems = remainingItems;
    this.cashMessage = null;
    this.refreshView();
  }

  undoLastCashItem(): void {
    const lastItem = this.cashItems.at(-1);
    if (!lastItem) {
      return;
    }

    this.removeCashItem(lastItem.id);
  }

  async validateCash(): Promise<void> {
    if (this.cashItems.length === 0) {
      return;
    }

    const items = [...this.cashItems];
    const count = items.length;
    const ordinaryIsbns = items
      .filter(item => !item.isRare && !item.media)
      .map(item => item.isbn13)
      .filter((isbn13): isbn13 is string => isbn13 !== null && isbn13.length > 0);
    const rareItems = items.filter(item => item.isRare);
    const mediaItems = items.filter(item => item.media);
    const rareBookIds = rareItems
      .map(item => item.rareBookId)
      .filter((id): id is string => id !== null && id !== undefined && id.length > 0);

    if (!this.scanWorkflow && !this.scanRareCash && !this.mediaService) {
      this.cashMessage = `${count} livre${count > 1 ? 's' : ''} dans la vente.`;
      this.cashItems = [];
      this.scanPassageAssociation?.clear();
      this.refreshView();
      return;
    }

    if (ordinaryIsbns.length !== items.filter(item => !item.isRare && !item.media).length || (
      rareBookIds.length !== rareItems.length && rareItems.length > 0
    )) {
      this.cashMessage = 'Une ligne de caisse ne possède pas l’identifiant attendu. Retirez-la puis rescanez le livre.';
      this.refreshView();
      return;
    }

    this.lastValidatedSaleIds = [];
    this.lastValidatedRareSales = [];
    this.lastValidatedMediaSales = [];

    let saleEntries: Awaited<ReturnType<ScanWorkflowService['recordCashSales']>> = [];
    let rareSaleEntries: Awaited<ReturnType<ScanRareCashService['recordSales']>> = [];
    const associationState = this.cashAssociationState;
    const checkoutPassageId = associationState.kind === 'anonymous' && mediaItems.length === 0
      ? null
      : createScanClientId();
    const occurredAt = new Date();

    try {
      if (ordinaryIsbns.length > 0 && !this.scanWorkflow) {
        throw new Error('La caisse des livres ordinaires n’est pas disponible sur cet appareil.');
      }
      if (rareBookIds.length > 0 && !this.scanRareCash) {
        throw new Error('La caisse des livres rares n’est pas disponible sur cet appareil.');
      }

      saleEntries = ordinaryIsbns.length > 0
        ? checkoutPassageId
          ? await this.scanWorkflow!.recordCashSales(ordinaryIsbns, occurredAt, checkoutPassageId)
          : await this.scanWorkflow!.recordCashSales(ordinaryIsbns)
        : [];
      this.lastValidatedSaleIds = saleEntries
        .filter(entry => (entry.status ?? 'Pending') === 'Pending')
        .map(entry => entry.clientGestureId);

      rareSaleEntries = rareBookIds.length > 0
        ? checkoutPassageId
          ? await this.scanRareCash!.recordSales(rareBookIds, occurredAt, this.session, checkoutPassageId)
          : await this.scanRareCash!.recordSales(rareBookIds, occurredAt, this.session)
        : [];
      this.lastValidatedRareSales = rareSaleEntries
        .filter(entry => (entry.status ?? 'Pending') === 'Pending')
        .map(entry => ({
          clientGestureId: entry.clientGestureId,
          rareBookId: entry.rareBookId,
          occurredAt: entry.occurredAt,
        }));
      if (mediaItems.length && !this.mediaService) throw new Error('La caisse des supports est indisponible.');
      for (const item of mediaItems) {
        const id = await this.mediaService!.queue({windowId: item.media!.windowId, action: MediaScanAction.Sale,
          editionId: item.isbn13 ?? undefined, kind: item.media!.kind, note: item.media!.note,
          checkoutPassageId: checkoutPassageId!});
        this.lastValidatedMediaSales.push({id, windowId: item.media!.windowId, at: occurredAt.getTime()});
      }
      const associationCommitted = associationState.kind !== 'anonymous' && checkoutPassageId !== null && this.scanPassageAssociation
        ? await this.scanPassageAssociation.commit(checkoutPassageId, occurredAt)
        : false;
      this.cashItems = [];
      if (associationCommitted && associationState.kind === 'associated') {
        this.cashMessage = `${count} livre${count > 1 ? 's' : ''} enregistré${count > 1 ? 's' : ''}. ${count === 1 ? 'Associé' : 'Associés'} au compte de ${associationState.displayLabel}.`;
      } else if (associationCommitted && associationState.kind === 'pending-offline') {
        this.cashMessage = `${count} livre${count > 1 ? 's' : ''} enregistré${count > 1 ? 's' : ''}. Association en attente de synchronisation.`;
      } else {
        this.cashMessage = `${count} livre${count > 1 ? 's' : ''} enregistré${count > 1 ? 's' : ''} localement. Synchronisation automatique en cours.`;
      }
      this.scanPassageAssociation?.clear();
      await this.refreshLocalState();
      this.trySync();
    } catch (error: unknown) {
      const ordinaryItemsPersisted = saleEntries.length > 0;
      const rareItemsPersisted = rareSaleEntries.length > 0;
      const mediaPersisted = this.lastValidatedMediaSales.length;
      if (ordinaryItemsPersisted || rareItemsPersisted || mediaPersisted) {
        let mediaIndex = 0;
        this.cashItems = items.filter(item => item.media ? mediaIndex++ >= mediaPersisted : item.isRare
          ? !rareItemsPersisted
          : !ordinaryItemsPersisted);
        this.cashMessage = 'Une partie de la vente a été enregistrée localement ; les lignes restantes sont conservées à l’écran.';
        try {
          await this.refreshLocalState();
        } catch {
          // The successful outbox write remains durable even if the status refresh fails.
        }
        this.trySync();
      } else {
        this.cashMessage = this.describeStorageError(
          error,
          'La vente n’a pas pu être conservée localement. Réessayez sans quitter cet écran.',
        );
      }
    }

    this.refreshView();
  }

  async cancelLastSale(): Promise<void> {
    if ((!this.scanWorkflow && !this.scanRareCash && !this.mediaService) || !this.canCancelLastSale) {
      return;
    }

    const saleIds = [...this.lastValidatedSaleIds];
    const rareSales = [...this.lastValidatedRareSales];
    let cancelledCount = 0;
    let remoteCancelledCount = 0;
    let expiredCount = 0;
    try {
      if (this.scanWorkflow) {
        const saleCancellation = await this.scanWorkflow.cancelSaleOutboxEntries(saleIds);
        cancelledCount += saleCancellation.localCancelledCount;
        remoteCancelledCount += saleCancellation.correctionQueuedCount;
        expiredCount += saleCancellation.expiredCount;
      }
      if (this.scanRareCash) {
        for (const rareSale of rareSales) {
          const result = await this.scanRareCash.cancelSale(rareSale);
          if (result === 'local') {
            cancelledCount += 1;
          } else if (result === 'remote') {
            remoteCancelledCount += 1;
          } else if (result === 'expired') {
            expiredCount += 1;
          }
        }
      }
      if (this.mediaService) {
        for (const sale of this.lastValidatedMediaSales) {
          if (Date.now() - sale.at > 30_000) { expiredCount++; continue; }
          await this.mediaService.queue({windowId: sale.windowId, action: MediaScanAction.Void, saleId: sale.id, note: 'Annulation de la dernière vente'});
          remoteCancelledCount++;
        }
      }
      this.lastValidatedSaleIds = [];
      this.lastValidatedRareSales = [];
      this.lastValidatedMediaSales = [];
      const totalCancelled = cancelledCount + remoteCancelledCount;
      this.cashMessage = totalCancelled > 0
        ? `${totalCancelled} vente${totalCancelled > 1 ? 's' : ''} ${remoteCancelledCount > 0 ? 'corrigée' : 'annulée'}${totalCancelled > 1 ? 's' : ''}${remoteCancelledCount > 0 ? ' dans la file locale ou sur le serveur.' : ' localement.'}`
        : expiredCount > 0
          ? 'La fenêtre de correction de cette vente est passée.'
          : 'Cette vente a déjà été transmise et ne peut plus être annulée ici.';
      await this.refreshLocalState();
      if (remoteCancelledCount > 0) {
        this.trySync();
      }
    } catch (error: unknown) {
      this.cashMessage = this.describeStorageError(
        error,
        'La vente n’a pas pu être annulée localement. Réessayez.',
      );
    }

    this.refreshView();
  }

  @HostListener('window:online')
  onNetworkOnline(): void {
    this.isOnline = true;
    this.scanCatalogLookup?.notifyOnline();
    this.refreshView();
    void this.syncNow({retryIfDue: true});
  }

  @HostListener('window:offline')
  onNetworkOffline(): void {
    this.isOnline = false;
    this.refreshView();
  }

  @HostListener('window:resize')
  @HostListener('window:orientationchange')
  onViewportResize(): void {
    this.syncCameraFrame();
  }

  ngDoCheck(): void {
    this.rebuildAlerts();
  }

  ngAfterViewChecked(): void {
    this.syncCameraFrame();
  }

  onCoverError(): void {
    if (!this.metadata) {
      return;
    }

    const fallbackCoverUrl = ScannerComponent.openLibraryCoverUrlTemplate.replace(
      '{isbn13}',
      encodeURIComponent(this.metadata.isbn13),
    );

    this.coverUrl = this.coverUrl === fallbackCoverUrl
      ? null
      : fallbackCoverUrl;
    this.refreshView();
  }

  async toggleCamera(): Promise<void> {
    if (this.cameraHandle || this.cameraActive) {
      this.stopCamera();
      return;
    }

    await this.startCamera();
  }

  retryCamera(): void {
    this.cameraError = null;
    this.refreshView();
    this.startCameraIfNeeded(true);
  }

  async refocusCamera(): Promise<void> {
    if (!this.cameraHandle || !this.cameraActive || this.isLoading || this.cameraFocusStatus === 'refocusing') {
      return;
    }

    this.cameraFocusStatus = 'refocusing';
    this.refreshView();

    try {
      const didRefocus = await this.cameraHandle.refocus();
      this.cameraFocusStatus = didRefocus ? 'requested' : 'unavailable';
    } catch {
      this.cameraFocusStatus = 'unavailable';
    } finally {
      this.refreshView();
    }
  }

  private async startCamera(): Promise<void> {
    if (this.cameraHandle || this.cameraActive || this.cameraStartPending) {
      return;
    }

    this.cameraError = null;
    this.cameraFocusStatus = 'idle';
    this.cameraActive = true;
    const startToken = ++this.cameraStartToken;
    this.cameraStartPending = true;
    this.cameraResumePending = false;
    this.beginCameraTelemetry(this.destinationForScreen());
    this.refreshView();

    try {
      const cameraHandle = await this.cameraScanner.start(
        this.cameraContainer.nativeElement,
        rawValue => {
          if (startToken === this.cameraStartToken) {
            this.handleCameraDetection(rawValue);
          }
        },
        error => this.handleCameraRecoveryError(startToken, error),
      );
      if (startToken !== this.cameraStartToken) {
        await cameraHandle.stop();
        return;
      }

      this.cameraStartPending = false;
      this.cameraHandle = cameraHandle;
      this.syncCameraFrame();
      if (this.cameraResumePending) {
        this.cameraResumePending = false;
        cameraHandle.resume();
        this.cameraActive = true;
        this.refreshView();
      }
    } catch (error: unknown) {
      if (startToken !== this.cameraStartToken) {
        return;
      }

      this.cameraStartPending = false;
      this.cameraResumePending = false;
      this.cameraActive = false;
      this.cameraError = error instanceof Error
        ? error.message
        : 'La caméra ne peut pas être activée.';
      this.finishCameraTelemetry('camera_error');
      this.refreshView();
    }
  }

  private handleCameraRecoveryError(startToken: number, error: Error): void {
    if (startToken !== this.cameraStartToken) {
      return;
    }

    this.stopCamera('camera_error');
    this.cameraError = error.message || 'La caméra s’est interrompue. Réessayez la caméra.';
    this.refreshView();
  }

  async scanImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const imageFile = input.files?.[0];
    input.value = '';

    if (!imageFile) {
      return;
    }

    const destination = this.destinationForScreen();
    this.stopCamera();
    this.cameraError = null;
    this.refreshView();

    try {
      const rawValue = await this.cameraScanner.scanFile(imageFile);
      await this.lookup(rawValue, destination);
    } catch {
      this.cameraError = 'Aucun code-barres lisible n’a été trouvé dans cette photo.';
      this.refreshView();
    } finally {
      this.restartContinuousCamera(destination);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.statusModalOpen) {
      this.closeStatusModal();
      return;
    }

    if (!this.isScanDestinationActive() || this.isEditableTarget(event.target)) {
      return;
    }

    const now = Date.now();
    if (now - this.lastScannerKeyAt > 120) {
      this.scannerBuffer = '';
    }

    if (event.key === 'Enter') {
      const scannedValue = this.scannerBuffer;
      this.scannerBuffer = '';
      if (scannedValue) {
        void this.lookup(scannedValue, this.destinationForScreen());
      }
      return;
    }

    const keyIsScanCharacter = /^[A-Za-z0-9._-]$/.test(event.key);
    if (keyIsScanCharacter) {
      this.scannerBuffer += event.key;
      this.lastScannerKeyAt = now;
    }
  }

  ngOnDestroy(): void {
    this.stopCamera();
    if (this.syncTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.syncTimer);
    }
  }

  private async initializeLocalMode(): Promise<void> {
    try {
      this.persistenceStatus = await this.scanWorkflow!.initialize();
      this.localScan = await this.scanWorkflow!.getLatestPendingResult();
      this.session = await this.scanWorkflow!.getSession();
      this.sessionCounts = this.session
        ? await this.getSessionCounts(this.session)
        : emptySessionCounts();
      this.selectedMode = this.session?.mode ?? 'AvailableNow';
      await this.refreshLocalState();
      this.localModeReady = true;
      await this.bindCurrentAccountToSession();

      if (this.localScan || this.sessionCounts.scannedCount > 0) {
        if (this.screen === 'session-end') {
          this.restoreCompletedSummary();
        } else if (this.screen !== 'session-books' && this.screen !== 'home') {
          this.screen = 'tri';
        }
      }
      this.trySync();
      this.refreshView();
      this.startCameraIfNeeded();
    } catch (error: unknown) {
      this.setStorageError('critical', this.describeStorageError(
        error,
        'Le stockage local ne peut pas être initialisé. Aucun geste ne sera considéré comme conservé.',
      ));
      this.refreshView();
    }
  }

  private async decideCurrentScan(kept: boolean): Promise<void> {
    if (!this.scanWorkflow || !this.localScan || this.localScan.entry.status !== 'Pending') {
      return;
    }

    try {
      this.localScan.entry = await this.scanWorkflow.decide(
        this.localScan.entry.clientGestureId,
        kept,
      );
      await this.refreshLocalState();
      this.trySync();
      this.resetLookupState();
      this.refreshView();
      this.resumeCamera();
    } catch (error: unknown) {
      this.setStorageError('critical', this.describeStorageError(
        error,
        'La décision n’a pas pu être conservée localement.',
      ));
      this.refreshView();
    }
  }

  private async refreshLocalState(): Promise<void> {
    if (!this.scanWorkflow) {
      return;
    }

    this.session = await this.scanWorkflow.getSession();
    this.sessionCounts = this.session
      ? await this.getSessionCounts(this.session)
      : emptySessionCounts();
    this.sessionScanHistory = this.session
      ? await this.scanWorkflow.getSessionScanHistory(this.session.clientSessionId)
      : [];
    this.rebuildSessionBookGroups();
    const counts = this.session
      ? await this.scanWorkflow.getOutboxCounts(this.session.clientSessionId)
      : {pendingDecisionCount: 0, pendingTransmissionCount: 0};
    this.pendingDecisionCount = counts.pendingDecisionCount;
    this.pendingTransmissionCount = counts.pendingTransmissionCount;
    this.selectedMode = this.session?.mode ?? this.selectedMode;
    this.associationSettings = await this.scanWorkflow.getSettings();
    const catalogSyncState = await this.scanWorkflow.getCatalogSyncState();
    this.nextFair = catalogSyncState?.nextFair ?? null;
    const workflowWithSetAside = this.scanWorkflow as ScanWorkflowService & {
      getSetAsideCounts?: () => Promise<{orphaned: number; quarantined: number}>;
    };
    const setAsideCounts = typeof workflowWithSetAside.getSetAsideCounts === 'function'
      ? await workflowWithSetAside.getSetAsideCounts()
      : {orphaned: 0, quarantined: 0};
    this.setAsideCount = setAsideCounts.orphaned + setAsideCounts.quarantined;
    if (this.scanStatus) {
      this.scanStatus.updateFromLocalState(catalogSyncState, counts, setAsideCounts);
    }
  }

  private async getSessionCounts(session: ScanSessionSnapshot): Promise<ScanSessionCounts> {
    const workflow = this.scanWorkflow as ScanWorkflowService & {
      getSessionCounts?: (clientSessionId: string) => Promise<ScanSessionCounts>;
    };
    return typeof workflow.getSessionCounts === 'function'
      ? await workflow.getSessionCounts(session.clientSessionId)
      : this.sessionCounts;
  }

  private bookCountLabel(count: number): string {
    return this.scanStatus?.bookCountLabel(count)
      ?? `${count} livre${count > 1 ? 's' : ''}`;
  }

  private async bindCurrentAccountToSession(): Promise<void> {
    const volunteerId = this.scanAuth?.authState.account?.homeAccountId;
    if (volunteerId) {
      await this.reconcileCurrentAccount(volunteerId);
    }
  }

  private async reconcileCurrentAccount(volunteerId: string): Promise<void> {
    if (!this.scanWorkflow || !this.localModeReady) {
      return;
    }

    const session = await this.scanWorkflow.getSession();
    if (session?.volunteerId && session.volunteerId !== volunteerId) {
      this.accountSwitchAccountId = volunteerId;
      this.accountSwitchPrompt = ACCOUNT_SWITCH_PROMPT;
      this.refreshView();
      return;
    }

    await this.scanWorkflow.bindSessionToVolunteer(volunteerId);
    this.accountSwitchAccountId = null;
    this.accountSwitchPrompt = null;
    this.trySync();
  }

  private async refreshSaleCancellationState(): Promise<void> {
    this.lastValidatedRareSales = this.lastValidatedRareSales
      .filter(reference => isWithinRareSaleCorrectionWindow(reference.occurredAt));

    if (!this.scanWorkflow || this.lastValidatedSaleIds.length === 0) {
      return;
    }

    const workflow = this.scanWorkflow as ScanWorkflowService & {
      hasPendingSaleOutboxEntry?: (clientGestureId: string) => Promise<boolean>;
    };
    if (typeof workflow.hasPendingSaleOutboxEntry !== 'function') {
      return;
    }

    const saleIds = [...this.lastValidatedSaleIds];
    try {
      const pending = await Promise.all(
        saleIds.map(saleId => workflow.hasPendingSaleOutboxEntry!(saleId)),
      );
      this.lastValidatedSaleIds = saleIds.filter((_saleId, index) => pending[index]);
    } catch {
      // Keep the cancellation action available when the status cannot be read.
    }
  }

  private stopCamera(stopReason: 'stopped' | 'camera_error' = 'stopped'): void {
    this.finishCameraTelemetry(stopReason);
    this.cameraStartToken += 1;
    this.cameraStartPending = false;
    this.cameraResumePending = false;
    this.cameraHandle?.stop();
    this.cameraHandle = null;
    this.cameraActive = false;
    this.cameraFocusStatus = 'idle';
  }

  private resumeCamera(): void {
    if (
      !this.isCameraDestinationActive() || this.mediaPanel !== null ||
      !this.authAvailable ||
      !this.isAuthenticated
    ) {
      return;
    }

    if (this.cameraHandle) {
      this.cameraHandle.resume();
      this.cameraActive = true;
      this.cameraError = null;
      this.refreshView();
      return;
    }

    if (this.cameraStartPending) {
      this.cameraResumePending = true;
      this.cameraError = null;
      return;
    }

    this.startCameraIfNeeded(true);
  }

  private startCameraIfNeeded(force = false): void {
    if (
      !this.isCameraDestinationActive() ||
      !this.authAvailable ||
      !this.isAuthenticated ||
      (!force && this.screen === 'tri' && (this.localScan !== null || this.metadata !== null)) ||
      this.cameraActive ||
      this.cameraStartPending ||
      this.cameraHandle
    ) {
      return;
    }

    void this.startCamera();
  }

  private restartContinuousCamera(destination: ScanDestination): void {
    if (this.screen !== destination || this.mediaPanel) {
      return;
    }

    // A valid triage result intentionally pauses the camera until the volunteer
    // chooses Garder/Jeter. If the decoded value produced no local result (for
    // example, an incomplete barcode), there is no decision action to resume it.
    if (destination === 'tri' && this.localScan !== null) {
      return;
    }

    this.resumeCamera();
  }

  private handleCameraDetection(rawValue: string): void {
    const destination = this.destinationForScreen();
    const memberCredential = destination === 'cash' &&
      this.isAwaitingCashMemberCredential &&
      this.scanPassageAssociation !== null &&
      parseMemberCredential(rawValue) !== null;
    const recognized = normalizeBookCode(rawValue) !== null || memberCredential || (this.mediaService !== null && mediaCode(rawValue) !== null);
    this.recordCameraDecode(recognized);
    this.cameraActive = false;
    this.cameraFocusStatus = 'idle';

    if (!recognized) {
      this.cameraCaptureStatus = null;
      this.errorMessage = 'Code non reconnu. Cadrez un ISBN ou utilisez la saisie manuelle.';
      this.refreshView();
      this.restartContinuousCamera(destination);
      return;
    }

    this.refreshView();
    const lookup = this.lookup(rawValue, destination);
    this.cameraCaptureStatus = 'recognized';
    this.refreshView();
    void lookup.finally(() => {
      this.cameraCaptureStatus = null;
      this.refreshView();
      this.restartContinuousCamera(destination);
    });
  }

  private beginCameraTelemetry(destination: ScanDestination): void {
    this.cameraTelemetryStartedAt = performance.now();
    this.cameraTelemetryDestination = destination;
    this.firstCameraDecodeAt = null;
    this.acceptedCameraDecodeCount = 0;
    this.rejectedCameraDecodeCount = 0;
  }

  private recordCameraDecode(accepted: boolean): void {
    if (this.cameraTelemetryStartedAt === null) {
      return;
    }

    this.firstCameraDecodeAt ??= performance.now();
    if (accepted) {
      this.acceptedCameraDecodeCount += 1;
    } else {
      this.rejectedCameraDecodeCount += 1;
    }
  }

  private finishCameraTelemetry(stopReason: 'stopped' | 'camera_error'): void {
    const startedAt = this.cameraTelemetryStartedAt;
    if (startedAt === null) {
      return;
    }

    const finishedAt = performance.now();
    this.trackScanEvent('scan_camera_session', {
      destination: this.cameraTelemetryDestination ?? 'unknown',
      acceptedDecodeCount: String(this.acceptedCameraDecodeCount),
      rejectedDecodeCount: String(this.rejectedCameraDecodeCount),
      timeToFirstDecodeMs: this.firstCameraDecodeAt === null
        ? 'none'
        : String(Math.round(this.firstCameraDecodeAt - startedAt)),
      sessionDurationMs: String(Math.round(finishedAt - startedAt)),
      stopReason,
    });
    this.cameraTelemetryStartedAt = null;
    this.cameraTelemetryDestination = null;
    this.firstCameraDecodeAt = null;
    this.acceptedCameraDecodeCount = 0;
    this.rejectedCameraDecodeCount = 0;
  }

  private isCameraDestinationActive(): boolean {
    return this.screen === 'tri' || this.screen === 'cash';
  }

  private refreshView(): void {
    this.changeDetector.markForCheck();
  }

  private rebuildAlerts(): void {
    const alerts: ScanAlert[] = [];

    const capabilityAlert = this.visibleStorageCapabilityAlert;
    if (capabilityAlert) {
      alerts.push(capabilityAlert);
    }

    if (this.storageAlert) {
      alerts.push(this.storageAlert);
    }

    if (this.authDegraded) {
      alerts.push({
        id: 'auth-degraded',
        level: 'warning',
        message: 'Mode dégradé : reconnectez-vous pour synchroniser. Caméra, catalogue local et file d’attente restent disponibles.',
      });
    }

    if (this.syncAlert) {
      alerts.push(this.syncAlert);
    }

    if (!this.isOnline) {
      alerts.push({
        id: 'offline',
        level: 'info',
        message: 'Hors ligne : les gestes restent sur cet appareil et partiront à la reconnexion.',
      });
    }

    if (this.actionablePendingDecisionCount > 0) {
      const count = this.actionablePendingDecisionCount;
      alerts.push({
        id: 'pending-decisions',
        level: 'info',
        message: `${count} décision${count > 1 ? 's' : ''} à prendre`,
      });
    }

    if (this.pendingTransmissionCount > 0) {
      const count = this.pendingTransmissionCount;
      alerts.push({
        id: 'pending-transmissions',
        level: 'info',
        message: `${count} opération${count > 1 ? 's' : ''} enregistrée${count > 1 ? 's' : ''} à synchroniser`,
      });
    }

    this.priorityAlerts = alerts
      .filter(alert => alert.level !== 'info')
      .sort((left, right) => (left.level === 'critical' ? 0 : 1) - (right.level === 'critical' ? 0 : 1));
    this.infoAlerts = alerts.filter(alert => alert.level === 'info');
  }

  /**
   * The placeholder can be pushed out of a scrolled or clipped container when
   * the status strip takes space; the preview follows what is really visible so
   * it never paints over the dock or the header.
   */
  private visibleSlotBounds(slot: HTMLElement): {top: number; left: number; width: number; height: number} | null {
    if (slot !== this.cameraSlotElement) {
      this.cameraSlotElement = slot;
      this.cameraClipAncestors = this.collectClippingAncestors(slot);
    }

    const bounds = slot.getBoundingClientRect();
    let top = bounds.top;
    let left = bounds.left;
    let bottom = bounds.bottom;
    let right = bounds.right;

    for (const ancestor of this.cameraClipAncestors) {
      const clip = ancestor.getBoundingClientRect();
      top = Math.max(top, clip.top);
      left = Math.max(left, clip.left);
      bottom = Math.min(bottom, clip.bottom);
      right = Math.min(right, clip.right);
    }

    return {top, left, width: right - left, height: bottom - top};
  }

  private collectClippingAncestors(slot: HTMLElement): readonly HTMLElement[] {
    if (typeof window === 'undefined') {
      return [];
    }

    const ancestors: HTMLElement[] = [];
    for (let node = slot.parentElement; node; node = node.parentElement) {
      const {overflowX, overflowY} = window.getComputedStyle(node);
      if (overflowX !== 'visible' || overflowY !== 'visible') {
        ancestors.push(node);
      }
    }

    return ancestors;
  }

  private setStorageError(level: ScanAlertLevel, message: string): void {
    this.storageAlert = {id: 'storage', level, message};
  }

  private setSyncError(level: ScanAlertLevel, message: string): void {
    this.syncAlert = {id: 'sync', level, message};
  }

  private syncCameraFrame(): void {
    const host = this.cameraContainer?.nativeElement;
    if (!host) {
      return;
    }

    const slot = this.cameraActive ? this.cameraSlot?.nativeElement : undefined;
    const bounds = slot ? this.visibleSlotBounds(slot) : null;
    if (!bounds || bounds.width < 1 || bounds.height < 1) {
      if (this.cameraFrame !== null) {
        this.cameraFrame = null;
        host.style.removeProperty('top');
        host.style.removeProperty('left');
        host.style.removeProperty('right');
        host.style.removeProperty('width');
        host.style.removeProperty('height');
      }
      return;
    }

    const top = Math.round(bounds.top);
    const left = Math.round(bounds.left);
    const width = Math.round(bounds.width);
    const height = Math.round(bounds.height);

    // Layout is read on every check, so only a real move touches the style.
    const frame = `${top}:${left}:${width}:${height}`;
    if (frame === this.cameraFrame) {
      return;
    }

    this.cameraFrame = frame;
    host.style.top = `${top}px`;
    host.style.left = `${left}px`;
    host.style.right = 'auto';
    host.style.width = `${width}px`;
    host.style.height = `${height}px`;
  }

  private confirmAction(request: ScanConfirmationRequest): Promise<boolean> {
    return Promise.resolve(this.confirmation?.confirm(request) ?? true);
  }

  private async waitForScreenNavigation(): Promise<void> {
    const navigation = this.pendingScreenNavigation;
    this.pendingScreenNavigation = null;
    if (navigation) {
      await navigation;
    }
  }

  private restoreCompletedSummary(): void {
    const summary = this.sessionSummary?.summary();
    if (!summary) {
      return;
    }

    this.completedSession = {...summary.session};
    this.completedSessionCounts = {...summary.counts};
    this.sessionDurationLabel = summary.durationLabel;
    this.selectedMode = summary.session.mode;
    this.sessionEnded = true;
    void this.loadManualRequestMissedTitles(this.completedSessionCounts);
  }

  private async refreshCompletedManualRequestSummary(
    synchronizedCounts?: ScanSessionCounts | null,
  ): Promise<void> {
    if (!this.completedSession) {
      return;
    }

    let counts = synchronizedCounts ?? this.completedSessionCounts;
    const workflow = this.scanWorkflow as ScanWorkflowService & {
      getSessionCounts?: (clientSessionId: string) => Promise<ScanSessionCounts>;
    } | null;
    if (
      !synchronizedCounts &&
      this.session?.clientSessionId === this.completedSession.clientSessionId &&
      typeof workflow?.getSessionCounts === 'function'
    ) {
      counts = await workflow.getSessionCounts(this.completedSession.clientSessionId);
    }

    this.completedSessionCounts = {...counts};
    await this.loadManualRequestMissedTitles(this.completedSessionCounts);
    this.sessionSummary?.setSummary(
      this.completedSession,
      this.completedSessionCounts,
      this.sessionDurationLabel,
    );
  }

  private async loadManualRequestMissedTitles(counts: ScanSessionCounts): Promise<void> {
    const titles = new Map<string, string>();
    const workflow = this.scanWorkflow as ScanWorkflowService & {
      getCatalogBook?: (isbn13: string) => Promise<ScanCatalogBook | null>;
    } | null;
    if (typeof workflow?.getCatalogBook === 'function') {
      await Promise.all(counts.manualRequestMissedIsbns.map(async isbn13 => {
        try {
          const title = (await workflow.getCatalogBook!(isbn13))?.title?.trim();
          if (title) {
            titles.set(isbn13, title);
          }
        } catch {
          // The ISBN remains a useful fallback when its cached title is unavailable.
        }
      }));
    }
    this.manualRequestMissedTitles = titles;
  }

  private trySync(): void {
    void this.syncNow();
  }

  private routeForScreen(screen: ScanScreen): string | null {
    switch (screen) {
      case 'home':
        return '/accueil';
      case 'session-mode':
        return '/tri/mode';
      case 'tri':
        return '/tri';
      case 'session-books':
        return '/tri/livres';
      case 'session-end':
        return '/tri/fin';
      case 'cash':
        return '/caisse';
      case 'reprise':
        return '/reprise';
      case 'manual':
        return null;
    }
  }

  private destinationForScreen(): ScanDestination {
    return this.screen === 'cash' ? 'cash' : 'tri';
  }

  private isScanDestinationActive(): boolean {
    return this.screen === 'tri' || this.screen === 'cash';
  }

  private resetLookupState(invalidatePendingLookup = true): void {
    if (invalidatePendingLookup) {
      this.lookupVersion++;
    }
    this.storageAlert = null;
    this.metadata = null;
    this.metadataLookupState = 'idle';
    this.bookPhotoActionVersion++;
    this.notFoundBookPhotos = [];
    this.bookPhotosLoading = false;
    this.bookPhotoUploading = false;
    this.bookPhotoError = null;
    this.coverUrl = null;
    this.localScan = null;
    this.manualRequestLookup = {state: 'none'};
    this.errorMessage = null;
    this.catalogLookupMessage = null;
    this.cameraCaptureStatus = null;
    this.cameraError = null;
    this.isLoading = false;
  }

  private async resolveTriageMetadata(
    metadataPromise: Promise<BookMetadata>,
    lookupVersion: number,
  ): Promise<void> {
    const [metadataOutcome] = await Promise.allSettled([metadataPromise]);
    if (lookupVersion !== this.lookupVersion) {
      return;
    }

    if (metadataOutcome.status === 'fulfilled') {
      const metadata = metadataOutcome.value;
      this.metadata = metadata;
      this.coverUrl = metadata.coverUrl;
      this.metadataLookupState = 'found';
      this.errorMessage = null;
      this.refreshView();

      if (this.scanWorkflow) {
        try {
          await this.scanWorkflow.cacheMetadata(metadata);
        } catch {
          // Bibliographic metadata is best-effort; the durable scan remains in the outbox.
        }
      }
      if (!this.localScan?.relatedEditionsComplete) {
        await this.refreshTriageOtherEditions(lookupVersion);
      }
      return;
    }

    const error = metadataOutcome.reason;
    this.metadataLookupState = error instanceof HttpErrorResponse && error.status === 404
      ? 'not-found'
      : 'unavailable';
    this.errorMessage = this.metadataLookupState === 'not-found'
      ? 'Aucune notice bibliographique trouvée pour cet ISBN.'
      : 'La notice ne peut pas être chargée pour le moment.';
    this.refreshView();
    if (this.metadataLookupState === 'not-found') {
      void this.loadNotFoundBookPhotos(this.activeIsbn, lookupVersion);
    }
  }

  private async loadNotFoundBookPhotos(isbn13: string, lookupVersion: number): Promise<void> {
    if (!this.bookPhotoService) {
      return;
    }

    const actionVersion = ++this.bookPhotoActionVersion;
    this.bookPhotosLoading = true;
    this.bookPhotoError = null;
    this.refreshView();

    try {
      const photos = await firstValueFrom(this.bookPhotoService.getPhotos(isbn13));
      if (lookupVersion !== this.lookupVersion || actionVersion !== this.bookPhotoActionVersion) {
        return;
      }

      this.notFoundBookPhotos = [...photos].sort((left, right) => left.position - right.position);
    } catch (error) {
      if (lookupVersion !== this.lookupVersion || actionVersion !== this.bookPhotoActionVersion) {
        return;
      }

      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.notFoundBookPhotos = [];
      } else {
        this.bookPhotoError = 'Les photos déjà enregistrées ne peuvent pas être chargées.';
      }
    } finally {
      if (lookupVersion === this.lookupVersion && actionVersion === this.bookPhotoActionVersion) {
        this.bookPhotosLoading = false;
        this.refreshView();
      }
    }
  }

  private async refreshTriageOtherEditions(lookupVersion: number): Promise<void> {
    const localScan = this.localScan;
    const scannedBook = this.metadata ?? localScan?.catalogBook;
    if (!localScan || !scannedBook || !this.scanWorkflow) {
      return;
    }

    try {
      const otherEditions = await this.scanWorkflow.getSiblingEditions(scannedBook);
      if (
        lookupVersion !== this.lookupVersion ||
        this.localScan?.entry.isbn13 !== localScan.entry.isbn13
      ) {
        return;
      }

      this.localScan = {
        ...this.localScan,
        verdict: {
          ...this.localScan.verdict,
          otherEditions,
        },
      };
      this.refreshView();
    } catch {
      // Edition grouping is supplemental; a local read failure must not alter the triage decision.
    }
  }

  private startManualRequestLookup(isbn13: string, lookupVersion: number): void {
    if (!this.scanManualRequest) {
      this.manualRequestLookup = {state: 'none'};
      return;
    }

    const online = this.isOnline && this.canSynchronize;
    this.manualRequestLookup = online ? {state: 'loading'} : {state: 'unavailable'};
    void this.scanManualRequest.lookup(isbn13, online).then(
      result => {
        if (lookupVersion !== this.lookupVersion) {
          return;
        }
        this.manualRequestLookup = result.state === 'loading'
          ? {state: 'unavailable'}
          : result;
        this.refreshView();
      },
      () => {
        if (lookupVersion !== this.lookupVersion) {
          return;
        }
        this.manualRequestLookup = {state: 'unavailable'};
        this.refreshView();
      },
    );
  }

  private describeStorageError(error: unknown, fallback: string): string {
    if (!(error instanceof ScanLocalStoreError)) {
      return fallback;
    }

    switch (error.reason) {
      case 'closed-by-other-instance':
        return 'La base locale a été fermée par une autre instance. Fermez l’autre onglet puis réessayez.';
      case 'blocked-by-other-instance':
        return 'La base locale est bloquée par une autre instance. Fermez l’autre onglet puis réessayez.';
      default:
        return 'Le stockage local est indisponible. Aucun livre ne peut être conservé ici.';
    }
  }

  private isSessionClosePendingError(error: unknown): boolean {
    return error instanceof ScanSessionClosePendingError || (
      error instanceof Error &&
      error.message === 'The scan session is waiting for synchronization to close.'
    );
  }

  private createCashItem(
    isbn13: string,
    book: ScanCatalogBook | null,
    catalogSnapshot?: CashScanItem['catalogSnapshot'],
  ): CashScanItem {
    return {
      id: `${isbn13}-${Date.now()}-${this.cashItems.length}`,
      isbn13,
      rareBookId: null,
      price: null,
      thumbnail: null,
      title: book?.title ?? `ISBN ${isbn13}`,
      authors: book?.authors ?? null,
      publisher: null,
      publicationYear: null,
      isRare: book?.isRare ?? false,
      quantityAvailable: book?.qtyAvailable ?? 0,
      quantityAnnounced: book?.qtyAnnounced ?? 0,
      ...(catalogSnapshot ? {catalogSnapshot} : {}),
    };
  }

  private createRareCashItem(book: ScanRareBook): CashScanItem {
    return {
      id: `rare-${book.serverId}-${Date.now()}-${this.cashItems.length}`,
      isbn13: book.isbn13,
      rareBookId: book.serverId,
      price: book.price,
      thumbnail: book.thumbnail,
      title: book.title,
      authors: book.authorMention,
      publisher: book.publisher,
      publicationYear: book.publicationYear,
      isRare: true,
      quantityAvailable: 1,
      quantityAnnounced: 0,
    };
  }

  private formatSessionDuration(session: ScanSessionSnapshot): string {
    const startedAt = Date.parse(session.startedAt);
    const lastScanAt = Date.parse(session.lastScanAt);
    if (Number.isNaN(startedAt) || Number.isNaN(lastScanAt) || lastScanAt <= startedAt) {
      return '0 min de tri';
    }

    const totalMinutes = Math.round((lastScanAt - startedAt) / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0
      ? `${hours} h ${minutes.toString().padStart(2, '0')} de tri`
      : `${minutes} min de tri`;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'BUTTON' ||
      target.isContentEditable
    );
  }
}

function emptySessionCounts(): ScanSessionCounts {
  return {
    scannedCount: 0,
    keptCount: 0,
    rejectedCount: 0,
    heldForManualRequestCount: 0,
    manualRequestMissedIsbns: [],
  };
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

function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) {
    return 'délai à préciser';
  }

  const roundedMinutes = Math.round(minutes);
  const hours = Math.floor(roundedMinutes / 60);
  const remainingMinutes = roundedMinutes % 60;
  if (hours === 0) {
    return `${remainingMinutes} min`;
  }

  return remainingMinutes === 0
    ? `${hours} h`
    : `${hours} h ${remainingMinutes}`;
}

function isWithinRareSaleCorrectionWindow(occurredAt: string, now = Date.now()): boolean {
  const occurred = Date.parse(occurredAt);
  return Number.isFinite(occurred) &&
    now >= occurred &&
    now - occurred <= 30_000;
}

function normalizePhysicalFormat(value: string | null | undefined): string {
  return value
    ?.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/^format\s+/i, '')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('fr-FR') ?? '';
}
