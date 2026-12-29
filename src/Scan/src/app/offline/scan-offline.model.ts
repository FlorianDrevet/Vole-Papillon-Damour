export const scanDatabaseName = 'vpd-scan';
export const scanDatabaseVersion = 9;

export const scanStoreNames = {
  catalog: 'catalog',
  outbox: 'outbox',
  sales: 'sales',
  session: 'session',
  rareBooks: 'rareBooks',
  rarePhotoQueue: 'rarePhotoQueue',
  rareSales: 'rareSales',
  passageAssociations: 'passageAssociations',
  media: 'media',
  mediaOutbox: 'mediaOutbox',
} as const;

export type ScanStoreName = typeof scanStoreNames[keyof typeof scanStoreNames];

export type LocalScanMode = 'AvailableNow' | 'NextFair';

export type LocalScanCloseReason = 'Manual' | 'Inactivity' | 'Disconnect' | 'TokenExpired';

export type ScanLocalStoreFailureReason =
  | 'unavailable'
  | 'closed-by-other-instance'
  | 'blocked-by-other-instance';

export class ScanLocalStoreError extends Error {
  constructor(
    readonly reason: ScanLocalStoreFailureReason,
    message: string,
  ) {
    super(message);
    this.name = 'ScanLocalStoreError';
  }
}

export class ScanSessionClosePendingError extends Error {
  constructor() {
    super('The scan session is waiting for synchronization to close.');
    this.name = 'ScanSessionClosePendingError';
  }
}

export type LocalBookVerdict = 'ManualRequest' | 'Wanted' | 'Selling' | 'TooMany' | 'FirstCopy';

export type ScanOutboxStatus =
  | 'Pending'
  | 'Kept'
  | 'Rejected'
  | 'CancelledLocal'
  | 'NeedsDecision'
  | 'NeedsReattach'
  | 'RejectedByServer'
  | 'Synced'
  | 'Removed';

export type ScanSetAsideReason =
  | 'no-session'
  | 'other-volunteer'
  | 'undecided'
  | 'server-refused';

export type ScanSaleOutboxStatus =
  | 'Pending'
  | 'Sending'
  | 'Cancelled'
  | 'Synced'
  | 'VoidPending'
  | 'Quarantined';
export type ScanRareSaleOutboxStatus = 'Pending' | 'Cancelled' | 'Quarantined';

export type ScanFailureKind = 'transient' | 'permanent' | 'authorization';

export type ScanMemberCredential = {kind: 'qr' | 'recovery-code'; value: string};

export type ScanPassageAssociationStatus = 'Pending' | 'Accepted' | 'Unresolved' | 'Quarantined';

export interface ScanCatalogBook {
  isbn13: string;
  title: string | null;
  authors: string | null;
  workId: string | null;
  workKey?: string | null;
  publisher?: string | null;
  publicationYear?: number | null;
  physicalFormat?: string | null;
  coverUrl?: string | null;
  otherIsbns?: string[];
  qtyAvailable: number;
  qtyAnnounced: number;
  salesCount: number;
  isWanted: boolean;
  favoriteCount?: number;
  isManuallyRequested?: boolean;
  isRare: boolean;
  updatedAt: string;
}

export interface ScanPublicCatalogBook {
  isbn13: string;
  title: string | null;
  authors: string | null;
  publisher: string | null;
  publicationYear: number | null;
  genre: string | null;
  coverUrl: string | null;
  quantityAvailable: number;
  quantityAnnounced: number;
  nextFairAt: string | null;
  isRare: boolean;
}

export interface DiscardBookCopyResponse {
  isbn13: string;
  quantityAvailable: number;
  movementId: string;
  alreadyProcessed: boolean;
}

export interface ScanManualRequestCandidate {
  requestId: string;
  firstName: string;
  lastName: string;
  phone: string;
}

export type ScanRareBookStatus = 'Draft' | 'Published';
export type ScanRareBookSyncStatus = 'PendingCreate' | 'PendingUpdate' | 'Synced' | 'Failed';

export interface ScanRareBook {
  clientId: string;
  serverId: string | null;
  clientGestureId: string;
  isbn13: string | null;
  // Code interne de l'exemplaire (RG-173), gardé à vie sur l'étiquette (RG-174).
  internalCode?: string | null;
  title: string;
  authorMention: string | null;
  publisher: string | null;
  publicationYear: number | null;
  price: number;
  condition: string;
  publicDescription: string | null;
  status: ScanRareBookStatus;
  isSold: boolean;
  thumbnail: string | null;
  updatedAt: string;
  rowVersion: string | null;
  syncStatus: ScanRareBookSyncStatus;
  lastError: string | null;
}

export interface ScanRareBookPhotoQueueEntry {
  queueId: string;
  rareBookClientId: string;
  rareBookServerId: string | null;
  blob: Blob;
  fileName: string;
  contentType: 'image/jpeg' | 'image/webp' | 'image/png';
  caption: string | null;
  position: number;
  createdAt: string;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
}

export interface ScanRareBookDraftInput {
  title: string;
  authorMention?: string | null;
  publisher?: string | null;
  publicationYear?: number | null;
  price: number;
  condition: string;
  publicDescription?: string | null;
  isbn13?: string | null;
}

export interface ScanCatalogRareBook {
  id: string;
  isbn13: string | null;
  internalCode?: string | null;
  title: string;
  authorMention: string | null;
  price: number;
  condition: string;
  shortDescription: string | null;
  thumbnail: string | null;
  isAvailable: boolean;
  updatedAt: string;
}

export interface ScanAssociationSettings {
  duplicateThreshold: number;
  demandSalesThreshold: number;
  deadStockMinAgeDays: number;
  deadStockMinQuantity: number;
  watchlistMaxItems: number;
  alertCooldownDays: number;
  sessionIdleTimeoutMinutes: number;
  alertDelayMinutes: number;
  updatedAt: string;
}

export interface ScanAssociationSettingsRecord extends ScanAssociationSettings {
  key: 'association-settings';
}

export interface ScanCatalogSyncState {
  key: 'catalog-sync';
  watermark: string | null;
  updatedAt: string;
  refreshedAt?: string;
  nextFair: ScanNextBookFair | null;
}

export interface ScanNextBookFair {
  id: string;
  name: string;
  dateStart: string;
  dateEnd: string | null;
  openAt: string;
  closeAt: string | null;
}

export interface ScanSessionSnapshot {
  key: 'active-session';
  clientSessionId: string;
  remoteSessionId: string | null;
  volunteerId: string | null;
  mode: LocalScanMode;
  targetAssoEventsId: string | null;
  startedAt: string;
  lastScanAt: string;
  lastSyncAt: string;
  counts?: ScanSessionCounts;
  closeRequested?: boolean;
  closeReason?: LocalScanCloseReason | null;
}

export interface ScanSessionCounts {
  scannedCount: number;
  keptCount: number;
  rejectedCount: number;
  heldForManualRequestCount: number;
  manualRequestMissedIsbns: string[];
}

export interface ScanSessionCloseRequest {
  key: string;
  clientSessionId: string;
  remoteSessionId: string | null;
  volunteerId?: string | null;
  mode: LocalScanMode;
  targetAssoEventsId: string | null;
  closeReason: LocalScanCloseReason;
  requestedAt: string;
  startedAt?: string;
}

export interface ScanOutboxEntry {
  clientGestureId: string;
  clientSessionId: string;
  isbn13: string;
  occurredAt: string;
  createdAt: string;
  status: ScanOutboxStatus;
  kept: boolean | null;
  catalogApplied: boolean;
  verdict: LocalBookVerdict;
  quantityAvailable: number;
  quantityAnnounced: number;
  salesCount: number;
  isRare: boolean;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  lastFailureKind?: ScanFailureKind | null;
  setAsideReason?: ScanSetAsideReason | null;
  manualRequestOutcome?: 'Held' | 'Missed' | null;
  remoteScanSessionId?: string | null;
  removalRequested?: boolean;
  removalError?: string | null;
}

export interface ScanBookRemovalResponse {
  isbn13: string;
  qtyAvailable: number;
  qtyAnnounced: number;
  scanSessionId: string;
  alreadyRemoved: boolean;
}

export interface ScanSessionHistoryItem {
  entry: ScanOutboxEntry;
  book: ScanCatalogBook | null;
}

export interface ScanSaleOutboxEntry {
  clientGestureId: string;
  isbn13: string;
  quantity: number;
  saleMovementId?: string | null;
  voidClientGestureId?: string | null;
  checkoutPassageId?: string | null;
  status?: ScanSaleOutboxStatus;
  occurredAt: string;
  createdAt: string;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  lastFailureKind?: ScanFailureKind | null;
}

export interface ScanSaleCancellationSummary {
  localCancelledCount: number;
  correctionQueuedCount: number;
}

export interface ScanRareSaleOutboxEntry {
  clientGestureId: string;
  clientSessionId: string | null;
  rareBookId: string;
  checkoutPassageId?: string | null;
  scanSessionId: string | null;
  assoEventsId: string | null;
  occurredAt: string;
  createdAt: string;
  status?: ScanRareSaleOutboxStatus;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  lastFailureKind?: ScanFailureKind | null;
}

export interface ScanPassageAssociationEntry {
  checkoutPassageId: string;
  credential: ScanMemberCredential;
  occurredAt: string;
  createdAt: string;
  status: ScanPassageAssociationStatus;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  lastFailureKind?: ScanFailureKind | null;
}

export interface LocalVerdict {
  verdict: LocalBookVerdict;
  favoriteCount: number;
  totalKnownQuantity: number;
  salesCount: number;
  activeRequesterCount: number;
  isRare: boolean;
  isKnown: boolean;
  otherEditions: ScanOtherEdition[];
}

export interface ScanOtherEdition {
  isbn13: string;
  publisher: string | null;
  publicationYear: number | null;
  physicalFormat?: string | null;
  quantity: number;
  strong: boolean;
}

export interface LocalScanResult {
  entry: ScanOutboxEntry;
  verdict: LocalVerdict;
  catalogBook: ScanCatalogBook | null;
  isImmediateRepeat: boolean;
  catalogSource?: 'server' | 'local';
  relatedEditionsComplete?: boolean;
  catalogFallbackReason?: 'pending-local-changes' | 'newer-local-cache';
}

export interface PersistentStorageStatus {
  available: boolean;
  persisted: boolean;
  requestAttempted: boolean;
}

export interface ScanCatalogDeltaResponse {
  generatedAt: string;
  nextWatermark: string;
  nextFair: ScanNextBookFair | null;
  books: Array<ScanCatalogBook & {isHidden: boolean}>;
  rareBooks: ScanCatalogRareBook[];
  removedRareBookIds: string[];
  settings: ScanAssociationSettings;
}

export interface ScanCatalogLookupResponse {
  generatedAt: string;
  book: ScanCatalogBook | null;
  rareBook: ScanCatalogRareBook | null;
  settings: ScanAssociationSettings;
  relatedBooks: ScanCatalogBook[] | null;
}

export interface ScanSessionResponse {
  scanSessionId: string;
  volunteerId: string;
  mode: LocalScanMode;
  targetAssoEventsId: string | null;
  startedAt: string;
  lastScanAt: string;
  lastSyncAt: string;
  lateArrivals: boolean;
  endedAt: string | null;
  closeReason: string | null;
  status: string;
  reusedExistingSession: boolean;
  scannedCount: number;
  keptCount: number;
  rejectedCount: number;
}

export interface ScanBookResponse {
  isbn13: string;
  verdict: LocalBookVerdict;
  heldForManualRequest: boolean;
  qtyAvailable: number;
  qtyAnnounced: number;
  scanSessionId: string;
  movementType: string;
  alreadyProcessed: boolean;
  clockSuspect: boolean;
}

export interface ScanSaleResponse {
  isbn13: string;
  saleMovementId: string;
  quantity: number;
  qtyAvailable: number;
  salesCount: number;
  assoEventsId: string | null;
  fairMatchStatus: string;
  hadNoAvailableStock: boolean;
  hadUnreleasedAnnouncement: boolean;
  isRare: boolean;
  clockSuspect: boolean;
  alreadyProcessed: boolean;
}

export interface ScanSaleVoidRequest {
  occurredAt: string;
  clientGestureId: string;
}

export interface ScanSaleVoidResponse {
  isbn13: string;
  originalSaleMovementId: string;
  reversalMovementId: string;
  quantity: number;
  qtyAvailable: number;
  salesCount: number;
  assoEventsId: string | null;
  clockSuspect: boolean;
  alreadyProcessed: boolean;
}

export interface ScanVolunteerStatisticsResponse {
  generatedAt: string;
  memberSince: string | null;
  scan: ScanVolunteerScanStatistics;
  cash: ScanVolunteerCashStatistics;
}

export interface ScanVolunteerStatisticsRecord {
  key: 'volunteer-statistics';
  accountId: string;
  fetchedAt: string;
  statistics: ScanVolunteerStatisticsResponse;
}

export interface ScanVolunteerScanStatistics {
  scannedCount: number;
  keptCount: number;
  rejectedCount: number;
  sessionCount: number;
  durationMinutes: number;
  firstSessionAt: string | null;
  medianTeamKeepRatePercent: number | null;
  monthly: ScanVolunteerMonthlyStatistics[];
  timeSlots: ScanVolunteerTimeSlotStatistics[];
  impact: ScanVolunteerImpactStatistics;
  topGenres: ScanVolunteerGenreStatistics[];
  recentSessions: ScanVolunteerSessionStatistics[];
}

export interface ScanVolunteerCashStatistics {
  grossSoldQuantity: number;
  soldQuantity: number;
  saleMovementCount: number;
  voidedSaleQuantity: number;
  fairCount: number;
  estimatedDurationMinutes: number;
  estimatedCadencePerHour: number | null;
  medianTeamCadencePerHour: number | null;
  fairBreakdown: ScanVolunteerFairStatistics[];
  peak: ScanVolunteerPeakStatistics;
  topBooks: ScanVolunteerBookStatistics[];
  topGenres: ScanVolunteerGenreStatistics[];
  estimatedTriAndCashOverlap: number;
  estimatedRevenueShare: number | null;
  revenueShare: ScanVolunteerRevenueShare | null;
  durationIsEstimated: boolean;
  cadenceIsEstimated: boolean;
  revenueShareIsEstimated: boolean;
  triAndCashOverlapIsEstimated: boolean;
}

export interface ScanVolunteerMonthlyStatistics {
  periodStart: string;
  kept: number;
  rejected: number;
}

export interface ScanVolunteerTimeSlotStatistics {
  dayOfWeek: number;
  slot: 'morning' | 'afternoon' | 'evening' | string;
  count: number;
}

export interface ScanVolunteerImpactStatistics {
  foundReaderCount: number;
  newTitleCount: number;
  rareCount: number;
  alertItemCount: number;
  foundReaderIsEstimated: boolean;
}

export interface ScanVolunteerGenreStatistics {
  name: string;
  quantity: number;
}

export interface ScanVolunteerSessionStatistics {
  id: string;
  startedAt: string;
  durationMinutes: number;
  scannedCount: number;
  keptRatePercent: number;
  mode: string;
}

export interface ScanVolunteerFairStatistics {
  id: string;
  name: string;
  dateStart: string;
  netSoldQuantity: number;
}

export interface ScanVolunteerPeakStatistics {
  fairDate: string | null;
  localHour: number | null;
  quantity: number;
}

export interface ScanVolunteerBookStatistics {
  isbn13: string;
  title: string;
  quantity: number;
}

export interface ScanVolunteerRevenueShare {
  fairId: string;
  fairName: string;
  fairDate: string;
  fairRevenue: number;
  volunteerSoldQuantity: number;
  fairSoldQuantity: number;
  estimatedShare: number;
}
