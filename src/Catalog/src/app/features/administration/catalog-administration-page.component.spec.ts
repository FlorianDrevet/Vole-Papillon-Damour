import {HttpErrorResponse, provideHttpClient, withXhr} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormsModule} from '@angular/forms';
import {Meta} from '@angular/platform-browser';
import {ActivatedRoute, ParamMap, Router, RouterModule, convertToParamMap} from '@angular/router';
import {signal, WritableSignal} from '@angular/core';
import type {AccountInfo} from '@azure/msal-browser';
import {DesignSystemModule} from '@vpd/ui';
import {BehaviorSubject, of, Subject, throwError} from 'rxjs';

import {
  CatalogAuthenticationRedirectStartedError,
  CatalogAuthService,
} from '../../core/catalog-auth.service';
import {CatalogAdminApiService} from '../../core/catalog-admin-api.service';
import {CatalogApiService} from '../../core/catalog-api.service';
import {
  CatalogAdminAlertPage,
  CatalogAdminAccount,
  CatalogAdminAccountPage,
  CatalogAdminBook,
  CatalogAdminBookMetadataQueue,
  CatalogAdminBookMovement,
  CatalogAdminBookPage,
  CatalogAdminFairPage,
  CatalogAdminFairsEvolution,
  CatalogAdminCatalogueFlowStats,
  CatalogAdminMemberDetail,
  CatalogAdminMemberPage,
  CatalogAdminMemberOperation,
  CatalogAdminOverview,
  CatalogAdminNavigationCounts,
  CatalogAdminIsbndbStatus,
  CatalogAdminIsbndbAbsentBooksPage,
  CatalogAdminRareBookPage,
  CatalogAdminRareBook,
  CatalogAdminRareBookPublishResult,
  CatalogAdminScanSessionPage,
  CatalogAdminScanSession,
  CatalogAdminSettings,
  CatalogAdminVolunteerStatistics,
  CatalogDeadStockResponse,
  CatalogNotFoundSummary,
} from '../../core/catalog.models';
import {CatalogAdministrationPageComponent} from './catalog-administration-page.component';
import {CatalogCoverDirective} from '../../shared/catalog-cover.directive';
import {toDeadStockCsv} from './dead-stock-export';
import {AdminRareBookFormComponent} from './rare-books/admin-rare-book-form.component';
import {AdminRareBookPhotosComponent} from './rare-books/admin-rare-book-photos.component';
import {AdminRareBooksComponent} from './rare-books/admin-rare-books.component';
import {NotFoundReportCloseDialogComponent} from './not-found-reports/not-found-report-close-dialog.component';
import {NotFoundReportsViewComponent} from './not-found-reports/not-found-reports-view.component';
import {ManualRequestsViewComponent} from './manual-requests/manual-requests-view.component';
import {ManualRequesterDetailComponent} from './manual-requests/manual-requester-detail.component';
import {ManualRequestAddDialogComponent} from './manual-requests/manual-request-add-dialog.component';
import {ManualRequestDecisionDialogComponent} from './manual-requests/manual-request-decision-dialog.component';
import {IsbndbAbsentViewComponent} from './isbndb/isbndb-absent-view.component';
import {IsbnNotFoundViewComponent} from './isbn-not-found/isbn-not-found-view.component';
import {IsbnNotFoundImportDialogComponent} from './isbn-not-found/isbn-not-found-import-dialog.component';
import {IsbndbStatusCardComponent} from './isbndb/isbndb-status-card.component';
import {FairDigestAdminComponent} from './fair-digest/fair-digest-admin.component';

describe('CatalogAdministrationPageComponent', () => {
  let fixture: ComponentFixture<CatalogAdministrationPageComponent>;
  let auth: {
    account: WritableSignal<AccountInfo | null>;
    initialized: WritableSignal<boolean>;
    isAuthenticated: WritableSignal<boolean>;
    isAdministrator: WritableSignal<boolean>;
    isRareBookManager: WritableSignal<boolean>;
    error: WritableSignal<string | null>;
    initialize: jasmine.Spy;
    login: jasmine.Spy;
    logout: jasmine.Spy;
    getApiAccessToken: jasmine.Spy;
  };
  let api: jasmine.SpyObj<CatalogAdminApiService>;
  let catalogApi: jasmine.SpyObj<CatalogApiService>;
  let routeParams: BehaviorSubject<ParamMap>;
  let routeQueryParams: BehaviorSubject<ParamMap>;

  const response: CatalogDeadStockResponse = {
    generatedAt: '2026-09-04T12:00:00Z',
    minAgeMonths: 6,
    minQuantity: 3,
    books: [{
      isbn13: '9782070408504',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      genre: 'Jeunesse',
      quantityAvailable: 7,
      firstAvailableAt: '2025-01-12T10:00:00Z',
    }],
  };

  const account = (name: string): AccountInfo => ({
    homeAccountId: 'home-account-id',
    environment: 'volepapillondamour.ciamlogin.com',
    tenantId: 'tenant-id',
    username: `${name.toLowerCase()}@example.test`,
    localAccountId: 'local-account-id',
    name,
  });

  const scanSession = (
    id: string,
    pendingAlertCount: number,
    overrides: Partial<CatalogAdminScanSession> = {},
  ): CatalogAdminScanSession => ({
    id,
    volunteerId: 'volunteer-id',
    volunteerName: 'Ada Lovelace',
    mode: 'AvailableNow',
    fairId: null,
    fairName: null,
    startedAt: '2026-09-11T08:00:00Z',
    lastScanAt: '2026-09-11T08:01:00Z',
    lastSyncAt: '2026-09-11T08:01:00Z',
    endedAt: '2026-09-11T08:02:00Z',
    closeReason: 'Manual',
    status: 'Closed',
    scannedCount: 2,
    keptCount: 1,
    rejectedCount: 1,
    alertCount: pendingAlertCount,
    pendingAlertCount,
    sentAlertCount: 0,
    cancelledAlertCount: 0,
    failedAlertCount: 0,
    nextAlertDueAt: pendingAlertCount > 0 ? '2099-09-11T09:00:00Z' : null,
    movements: [],
    ...overrides,
  });

  const scanMovement = (overrides: Partial<CatalogAdminBookMovement> = {}): CatalogAdminBookMovement => ({
    id: 'movement-1',
    isbn13: '9782070363735',
    type: 'DirectEntry',
    quantity: 1,
    occurredAt: '2026-09-11T08:01:00Z',
    receivedAt: '2026-09-11T08:01:02Z',
    clockSuspect: false,
    scanSessionId: 'session-journal',
    volunteerId: 'volunteer-id',
    fairId: null,
    note: null,
    clientGestureId: 'gesture-1',
    reversalOfMovementId: null,
    ...overrides,
  });

  const catalogueBook = (overrides: Partial<CatalogAdminBook> = {}): CatalogAdminBook => ({
    isbn13: '9782070363735',
    workId: 'OL42W',
    title: 'Le Petit Prince',
    authors: 'Antoine de Saint-Exupéry',
    publisher: 'Gallimard',
    publicationYear: 1999,
    physicalFormat: 'Poche',
    language: 'fr',
    genre: 'Jeunesse',
    metadataStatus: 'Complete',
    metadataSource: 'OpenLibrary',
    manuallyEditedFields: null,
    isIsbndbSourced: false,
    isAbsentFromIsbndb: false,
    isbndbCheckedAt: null,
    isbndbCompletedAt: null,
    pages: null,
    edition: null,
    summary: null,
    genres: [],
    subjects: [],
    fallbackSource: null,
    quantityAvailable: 4,
    quantityAnnounced: 1,
    salesCount: 2,
    rejectionCount: 0,
    isRare: false,
    isHidden: false,
    redirectedToIsbn13: null,
    coverUrl: null,
    firstSeenAt: '2026-01-10T10:00:00Z',
    lastAvailableAt: '2026-09-10T10:00:00Z',
    updatedAt: '2026-09-10T10:00:00Z',
    announcements: [],
    movements: [],
    ...overrides,
  });

  const isbndbStatus = (): CatalogAdminIsbndbStatus => ({
    dailyLimit: 5000,
    dailyRemaining: 4800,
    observedAt: '2026-10-24T09:00:00Z',
    resetsAt: '2026-10-25T00:00:00Z',
    status: 'Operational',
    exhaustedUntil: null,
    usageToday: [{usage: 'CatchUp', credits: 3}, {usage: 'Scan', credits: 2}],
    pendingCatchUp: {total: 16, inStock: 5, beforeMigration: 12},
    absentToComplete: 4,
    lastRun: null,
    unmatchedSubjects: [],
  });

  const memberDetail = (): CatalogAdminMemberDetail => ({
    member: {
      id: 'member-id',
      externalId: 'entra-member-id',
      email: 'member@example.test',
      displayName: 'Membre Test',
      createdAt: '2026-09-01T10:00:00Z',
      lastSeenAt: '2026-09-12T10:00:00Z',
      anonymizedAt: null,
      alertStatus: 'Active',
      bounceCount: 0,
      watchlistItemCount: 1,
      alertHistoryCount: 2,
    },
    watchlist: [{
      id: 'watchlist-item-id',
      scope: 'Edition',
      workId: null,
      isbn13: '9782070363735',
      rareBookId: null,
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      quantityAvailable: 3,
      quantityAnnounced: 0,
      addedAt: '2026-09-05T10:00:00Z',
      lastAlertAt: null,
    }],
    alerts: [],
  });

  beforeEach(async () => {
    auth = {
      account: signal<AccountInfo | null>(null),
      initialized: signal(true),
      isAuthenticated: signal(false),
      isAdministrator: signal(true),
      isRareBookManager: signal(false),
      error: signal<string | null>(null),
      initialize: jasmine.createSpy('initialize'),
      login: jasmine.createSpy('login'),
      logout: jasmine.createSpy('logout'),
      getApiAccessToken: jasmine.createSpy('getApiAccessToken'),
    };
    auth.initialize.and.resolveTo();
    auth.login.and.resolveTo();
    auth.logout.and.resolveTo();
    auth.getApiAccessToken.and.resolveTo('access-token');
    routeParams = new BehaviorSubject(convertToParamMap({}));
    routeQueryParams = new BehaviorSubject(convertToParamMap({}));

    api = jasmine.createSpyObj<CatalogAdminApiService>('CatalogAdminApiService', [
      'getOverview', 'getNavigationCounts', 'getBooks', 'getBook', 'getBookMetadataQueue', 'getIsbnNotFoundBooks',
      'previewIsbnNotFoundImport', 'importIsbnNotFound', 'retryBookMetadata',
      'getIsbndbStatus', 'getIsbndbAbsentBooks', 'setIsbndbCompletion', 'recheckIsbndbBook',
      'addBook', 'updateMetadata', 'uploadBookCover', 'correctQuantity',
      'withdraw', 'correctAnnouncement', 'setVisibility', 'merge', 'deleteBook', 'permanentlyDeleteBook',
      'getFairs', 'getFairStats', 'setFairRevenue', 'getSessions', 'getSession',
      'getVolunteerStatistics', 'getFairsEvolution', 'getCatalogueFlowStats',
      'removeMovement', 'reassignSession', 'cancelSession', 'cancelSessionAlerts',
      'forceSessionAlerts', 'getAlerts', 'cancelAlert', 'forceAlert', 'getMembers',
      'getMember', 'setAlertStatus', 'deleteMember', 'getSettings', 'updateSettings',
      'getDeadStock', 'getAdminAccounts', 'createAdminAccount', 'updateAdminAccountRoles',
      'updateAdminAccountStatus', 'lookupCheckoutPassage', 'dissociateCheckoutPassage',
      'getRareBooks', 'getRareBook', 'createRareBook',
      'updateRareBook', 'publishRareBook', 'unpublishRareBook', 'deleteRareBook',
      'addRareBookPhoto', 'reorderRareBookPhotos', 'updateRareBookPhotoCaption',
      'deleteRareBookPhoto',
      'getNotFoundQueue', 'getClosedNotFoundReports', 'getNotFoundSummary', 'closeNotFound',
      'getManualRequests', 'getManualRequestSummary',
      'getFairDigestStatus', 'getFairDigestPreview', 'sendFairDigestTest',
      'suspendFairDigest', 'resumeFairDigest',
    ]);
    catalogApi = jasmine.createSpyObj<CatalogApiService>('CatalogApiService', ['searchReferences']);
    catalogApi.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: '',
      items: [],
      page: 1,
      pageSize: 20,
    }));
    api.getOverview.and.returnValue(of({
      generatedAt: '',
      currentPeriod: {from: '', to: '', scannedCount: 0, keptCount: 0, rejectedCount: 0, soldQuantity: 0, soldTitles: 0},
      previousPeriod: {from: '', to: '', scannedCount: 0, keptCount: 0, rejectedCount: 0, soldQuantity: 0, soldTitles: 0},
      stock: {availableQuantity: 0, availableTitles: 0, announcedQuantity: 0, announcedTitles: 0},
      lastFair: null,
      deadStockCount: null,
      deadStockComputedAt: null,
      undatedAnnouncementCount: 0,
      isbndbAbsentToCompleteCount: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
    } as CatalogAdminOverview));
    api.getNavigationCounts.and.returnValue(of({
      openScanSessions: 0,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 0,
      manualRequestsFoundOverdue: 0,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    } as CatalogAdminNavigationCounts));
    api.getBooks.and.returnValue(of({generatedAt: '', books: [], totalCount: 0, page: 1, pageSize: 50} as CatalogAdminBookPage));
    api.getBookMetadataQueue.and.returnValue(of({generatedAt: '', items: [], totalCount: 0, page: 1, pageSize: 50, failedCount: 0} as CatalogAdminBookMetadataQueue));
    api.getIsbnNotFoundBooks.and.returnValue(of({items: [], totalCount: 0, page: 1, pageSize: 5}));
    api.getIsbndbStatus.and.returnValue(of(isbndbStatus()));
    api.getIsbndbAbsentBooks.and.returnValue(of({items: [], totalCount: 0, page: 1, pageSize: 5} as CatalogAdminIsbndbAbsentBooksPage));
    api.setIsbndbCompletion.and.returnValue(of({isbn13: '9782070363735', isCompleted: true, completedAt: null, completedBy: null, changed: true}));
    api.recheckIsbndbBook.and.returnValue(of({isbn13: '9782070363735', outcome: 'NotFound', resetsAt: null}));
    api.updateMetadata.and.returnValue(of({}));
    api.retryBookMetadata.and.returnValue(of({isbn13: '9782070363735', metadataStatus: 'Pending', queued: true}));
    api.getFairs.and.returnValue(of({generatedAt: '', fairs: [], totalCount: 0, page: 1, pageSize: 50} as CatalogAdminFairPage));
    api.getVolunteerStatistics.and.returnValue(of({
      generatedAt: '',
      from: null,
      to: null,
      fairId: null,
      team: {
        activeVolunteerCount: 0,
        scannedCount: 0,
        keptCount: 0,
        rejectedCount: 0,
        keptRatePercent: null,
        soldQuantity: 0,
        soldOfKeptRatePercent: null,
        sessionCount: 0,
        scanDurationMinutes: 0,
        cashDurationMinutes: 0,
        totalDurationMinutes: 0,
        averageSessionsPerVolunteer: null,
      },
      volunteers: [],
      monthlyActivity: [],
      renewal: {newCount: 0, regularCount: 0, withdrawingCount: 0, windowDays: 90},
      dominantGenres: [],
    } as CatalogAdminVolunteerStatistics));
    api.getFairsEvolution.and.returnValue(of({
      generatedAt: '',
      from: null,
      to: null,
      fairCount: 0,
      totalSoldQuantity: 0,
      totalRevenue: null,
      averageBasket: null,
      growthSinceFirstPercent: null,
      seasons: [],
      fairs: [],
    } as CatalogAdminFairsEvolution));
    api.getCatalogueFlowStats.and.returnValue(of({
      generatedAt: '',
      from: null,
      to: null,
      funnel: {
        scannedCount: 0,
        keptCount: 0,
        keptRatePercent: null,
        soldCount: 0,
        soldRatePercent: null,
        dormantCount: 0,
        dormantOverYearCount: 0,
      },
      flowRateByGenre: [],
      timeToSellDistribution: [],
    } as CatalogAdminCatalogueFlowStats));
    api.getSessions.and.returnValue(of({generatedAt: '', sessions: [], totalCount: 0, page: 1, pageSize: 50} as CatalogAdminScanSessionPage));
    api.getAlerts.and.returnValue(of({generatedAt: '', alerts: [], totalCount: 0, page: 1, pageSize: 50} as CatalogAdminAlertPage));
    api.getMembers.and.returnValue(of({generatedAt: '', members: [], totalCount: 0, page: 1, pageSize: 50} as CatalogAdminMemberPage));
    api.getAdminAccounts.and.returnValue(of({generatedAt: '', accounts: [], totalCount: 0, page: 1, pageSize: 25} as CatalogAdminAccountPage));
    api.lookupCheckoutPassage.and.returnValue(of({
      id: '3f2a9c1b-0000-0000-0000-000000000001',
      occurredAt: '2026-09-14T15:00:00Z',
      lineCount: 2,
      displayLabel: 'Camille',
    }));
    api.dissociateCheckoutPassage.and.returnValue(of(undefined));
    api.getSettings.and.returnValue(of({} as CatalogAdminSettings));
    api.getNotFoundSummary.and.returnValue(of({
      openTargetCount: 0,
      overdueTargetCount: 0,
      openReportCount: 0,
      firstReportedAt: null,
      latestComment: null,
      withdrawalMovementIds: [],
    } as CatalogNotFoundSummary));
    api.getManualRequestSummary.and.returnValue(of({foundCount: 0, foundOverdueCount: 0}));
    api.getManualRequests.and.returnValue(of({
      items: [], totalCount: 0, foundCount: 0, searchingCount: 0, closedCount: 0,
      foundOverdueCount: 0, page: 1, pageSize: 50,
    }));
    api.getDeadStock.and.returnValue(of(response));
    api.getRareBooks.and.returnValue(of({generatedAt: '', books: [], totalCount: 0, page: 1, pageSize: 50} as CatalogAdminRareBookPage));
    api.getRareBook.and.returnValue(of({} as CatalogAdminRareBook));
    api.createRareBook.and.returnValue(of({} as CatalogAdminRareBook));
    api.updateRareBook.and.returnValue(of({} as CatalogAdminRareBook));
    api.publishRareBook.and.returnValue(of({} as CatalogAdminRareBookPublishResult));
    api.unpublishRareBook.and.returnValue(of({} as CatalogAdminRareBook));
    api.deleteRareBook.and.returnValue(of(undefined));
    api.addRareBookPhoto.and.returnValue(of({} as CatalogAdminRareBook));
    api.reorderRareBookPhotos.and.returnValue(of({} as CatalogAdminRareBook));
    api.updateRareBookPhotoCaption.and.returnValue(of({} as CatalogAdminRareBook));
    api.deleteRareBookPhoto.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      declarations: [
        CatalogAdministrationPageComponent,
        IsbndbStatusCardComponent,
        IsbndbAbsentViewComponent,
        IsbnNotFoundViewComponent,
        IsbnNotFoundImportDialogComponent,
        FairDigestAdminComponent,
        CatalogCoverDirective,
        AdminRareBooksComponent,
        AdminRareBookFormComponent,
        AdminRareBookPhotosComponent,
        NotFoundReportsViewComponent,
        ManualRequestsViewComponent,
        ManualRequesterDetailComponent,
        ManualRequestAddDialogComponent,
        ManualRequestDecisionDialogComponent,
        NotFoundReportCloseDialogComponent,
      ],
      imports: [FormsModule, RouterModule.forRoot([]), DesignSystemModule],
      providers: [
        {provide: CatalogAuthService, useValue: auth},
        {provide: CatalogAdminApiService, useValue: api},
        {provide: CatalogApiService, useValue: catalogApi},
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: routeParams,
            queryParamMap: routeQueryParams,
            snapshot: {
              paramMap: routeParams.value,
              queryParamMap: routeQueryParams.value,
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogAdministrationPageComponent);
  });

  it('offers a dedicated administrator login when signed out', async () => {
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Accès administration');
    expect(fixture.nativeElement.textContent).toContain('Se connecter avec Microsoft');
    expect(fixture.nativeElement.querySelector('[data-testid="admin-login"]')).not.toBeNull();
    expect(api.getDeadStock).not.toHaveBeenCalled();
  });

  it('marks the administration route as not indexable', () => {
    const meta = TestBed.inject(Meta);
    spyOn(meta, 'updateTag').and.callThrough();

    fixture.detectChanges();

    expect(meta.updateTag).toHaveBeenCalledWith({name: 'robots', content: 'noindex, nofollow'});
  });

  it('renders feedback as an accessible fixed toast that can be dismissed', () => {
    auth.isAuthenticated.set(true);
    fixture.componentInstance.successMessage.set('Les paramètres ont été enregistrés.');
    fixture.detectChanges();

    const toast = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="admin-feedback-toast"]',
    );

    expect(toast).not.toBeNull();
    expect(toast?.classList.contains('admin-toast-success')).toBeTrue();
    expect(toast?.getAttribute('role')).toBe('status');
    expect(toast?.querySelector('button[aria-label="Fermer la notification"]')).not.toBeNull();
    expect(getComputedStyle(toast!).position).toBe('fixed');
    expect(fixture.nativeElement.querySelector('.admin-status-success')).toBeNull();

    (toast?.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="admin-feedback-toast"]')).toBeNull();
  });

  it('loads and renders the dead-stock list for an authenticated administrator', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('dead-stock');
    fixture.detectChanges();

    expect(api.getDeadStock).toHaveBeenCalledWith('access-token', 6, 3);
    expect(fixture.nativeElement.textContent).toContain('Le Petit Prince');
    expect(fixture.nativeElement.textContent).toContain('7');
    expect(fixture.nativeElement.querySelector('[data-testid="dead-stock-list"]')).not.toBeNull();
  });

  it('uses the AdminSidebar information architecture from the maquette', () => {
    fixture.detectChanges();

    const sidebar = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="admin-sidebar"]')!;
    expect(sidebar).not.toBeNull();
    expect(sidebar.textContent).toContain('Pendant la bourse');
    expect(sidebar.textContent).toContain('Le fonds de livres');
    expect(sidebar.textContent).toContain("Réservé à l'administration");
    expect(sidebar.textContent).toContain('Statistiques');
    expect(sidebar.textContent).not.toContain('Statistiques par bourse');
    expect(sidebar.textContent).toContain('Comptes & rôles');
    expect(sidebar.textContent).toContain('Paramètres');
    expect(sidebar.textContent).toContain('E-mail avant la bourse');
    expect(sidebar.textContent).not.toContain('Membres du site');
    expect(sidebar.textContent).not.toContain('Bénévoles');
    expect(Array.from(sidebar.querySelectorAll<HTMLElement>('.admin-nav-item-label')).map(label => label.textContent?.trim())).toEqual([
      'Tableau de bord',
      'Sessions de scan',
      'Désengorgement',
      'Livres introuvables',
      'Demandes manuelles',
      'Catalogue',
      'Analyse des ISBNs',
      'ISBN non trouvés',
      'Livres hors ISBNdb',
      'Livres rares',
      'Livres sans ISBN',
      'Statistiques',
      'Comptes & rôles',
      'E-mail avant la bourse',
      'Paramètres',
    ]);
    expect(getComputedStyle(sidebar).backgroundColor).not.toBe('rgb(7, 43, 69)');
  });

  it('shows the fair digest entry only to administrators', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href="/administration/fair-digest"]')?.textContent)
      .toContain('E-mail avant la bourse');

    auth.isAdministrator.set(false);
    auth.isRareBookManager.set(true);
    fixture.detectChanges();

    expect(fixture.componentInstance.navItems.some(item => item.id === 'fair-digest')).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/administration/fair-digest"]')).toBeNull();
  });

  it('nav lists Livres introuvables right after Désengorgement with its badge', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getNavigationCounts.and.returnValue(of({
      openScanSessions: 0,
      notFoundOpenTargets: 2,
      notFoundOverdueTargets: 1,
      manualRequestsFound: 0,
      manualRequestsFoundOverdue: 0,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    }));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const duringFair = fixture.componentInstance.navGroups()[0].items;
    const labels = duringFair.map(item => item.label);

    expect(labels.indexOf('Livres introuvables')).toBe(labels.indexOf('Désengorgement') + 1);
    expect(fixture.componentInstance.navBadge('not-found')).toBe('2');
    expect(fixture.nativeElement.textContent).toContain('À vérifier en rayon');
  });

  it('shows a manual request sidebar badge only for administrators with books to hand over', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getNavigationCounts.and.returnValue(of({
      openScanSessions: 0,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 2,
      manualRequestsFoundOverdue: 1,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    }));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const duringFair = fixture.componentInstance.navGroups()[0].items;
    expect(duringFair.map(item => item.id)).toContain('manual-requests');
    expect(fixture.componentInstance.navBadge('manual-requests')).toBe('2');
    expect(fixture.nativeElement.querySelector('.admin-nav-badge-manual-requests')).not.toBeNull();
  });

  it('loads only overview data once at entry, then only the selected catalogue section', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getNavigationCounts.and.returnValue(of({
      openScanSessions: 3,
      notFoundOpenTargets: 2,
      notFoundOverdueTargets: 1,
      manualRequestsFound: 4,
      manualRequestsFoundOverdue: 2,
      catalogueBooks: 84,
      isbnQueue: 7,
      isbnFailedCount: 2,
      isbnNotFoundCount: 5,
      isbndbAbsentToComplete: 4,
      publishedRareBooks: 12,
    }));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.componentInstance.activeSection()).toBe('overview');
    expect(fixture.componentInstance.navBadge('catalogue')).toBeNull();
    expect(fixture.componentInstance.navBadge('isbn-queue')).toBe('2');
    expect(fixture.componentInstance.navBadge('isbn-not-found')).toBe('5');
    expect(fixture.componentInstance.navBadge('isbndb-absent')).toBe('4');
    expect(fixture.componentInstance.navBadge('rare-books')).toBeNull();
    expect(fixture.componentInstance.navBadge('sessions')).toBe('3');
    expect(fixture.componentInstance.navBadge('not-found')).toBe('2');
    expect(fixture.componentInstance.navBadge('manual-requests')).toBe('4');
    expect(fixture.nativeElement.querySelector('a[href="/administration/catalogue"] .admin-nav-badge')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/administration/isbn-queue"] .admin-nav-badge')?.textContent.trim()).toBe('2');
    expect(fixture.nativeElement.querySelector('a[href="/administration/isbn-not-found"] .admin-nav-badge')?.textContent.trim()).toBe('5');
    expect(fixture.nativeElement.querySelector('a[href="/administration/isbndb-absent"] .admin-nav-badge')?.textContent.trim()).toBe('4');
    expect(fixture.nativeElement.querySelector('a[href="/administration/rare-books"] .admin-nav-badge')).toBeNull();
    expect(fixture.nativeElement.querySelector('option[value="catalogue"]')?.textContent.trim()).toBe('Catalogue');
    expect(fixture.nativeElement.querySelector('option[value="isbn-queue"]')?.textContent.trim()).toBe('Analyse des ISBNs (2)');
    expect(fixture.nativeElement.querySelector('option[value="isbn-not-found"]')?.textContent.trim()).toBe('ISBN non trouvés (5)');
    expect(fixture.nativeElement.querySelector('option[value="rare-books"]')?.textContent.trim()).toBe('Livres rares');
    expect(api.getNavigationCounts).toHaveBeenCalledOnceWith('access-token');
    expect(api.getOverview).toHaveBeenCalledOnceWith('access-token', undefined, undefined, true);
    expect(api.getIsbndbStatus).toHaveBeenCalledOnceWith('access-token');
    expect(api.getSessions).toHaveBeenCalledTimes(1);
    expect(auth.initialize).toHaveBeenCalledTimes(1);
    expect(api.getBooks).not.toHaveBeenCalled();
    expect(api.getBookMetadataQueue).not.toHaveBeenCalled();
    expect(api.getRareBooks).not.toHaveBeenCalled();
    expect(api.getIsbndbAbsentBooks).not.toHaveBeenCalled();
    expect(api.getDeadStock).not.toHaveBeenCalled();
    expect(api.getNotFoundSummary).not.toHaveBeenCalled();
    expect(api.getManualRequestSummary).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[data-testid="isbndb-status-card"]')?.textContent).toContain('4 livres hors ISBNdb à compléter');

    routeParams.next(convertToParamMap({section: 'catalogue'}));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getBooks).toHaveBeenCalledTimes(1);
    expect(api.getBooks).toHaveBeenCalledWith('access-token', jasmine.objectContaining({page: 1}));
    expect(api.getNavigationCounts).toHaveBeenCalledTimes(1);
    expect(api.getOverview).toHaveBeenCalledTimes(1);
    expect(api.getSessions).toHaveBeenCalledTimes(1);
  });

  it('shows per-block skeletons while the overview and navigation counts are loading', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getOverview.and.returnValue(new Subject<CatalogAdminOverview>());
    api.getNavigationCounts.and.returnValue(new Subject<CatalogAdminNavigationCounts>());
    api.getIsbndbStatus.and.returnValue(new Subject<CatalogAdminIsbndbStatus>());
    api.getSessions.and.returnValue(new Subject<CatalogAdminScanSessionPage>());

    fixture.detectChanges();
    void fixture.componentInstance.initialize();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('[data-testid="overview-skeleton-card"][aria-hidden="true"]').length).toBe(4);
    expect(root.querySelector('[data-testid="isbndb-status-skeleton"][aria-hidden="true"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="overview-alerts-skeleton"][aria-hidden="true"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="admin-nav-badge-skeleton"][aria-hidden="true"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="admin-loading-announcement"][role="status"]')?.textContent)
      .toContain('Chargement des indicateurs…');
  });

  it('keeps overview cards and correction actions available when ISBNdb status fails, with a local retry', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getSessions.and.returnValue(of({
      generatedAt: '',
      sessions: [scanSession('session-correctable', 1)],
      totalCount: 1,
      page: 1,
      pageSize: 50,
    }));
    const refreshedStatus = new Subject<CatalogAdminIsbndbStatus>();
    api.getIsbndbStatus.and.returnValues(
      throwError(() => new HttpErrorResponse({status: 503})),
      refreshedStatus,
    );

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('[data-testid="admin-stat-card"]').length).toBe(4);
    expect(root.querySelector('[data-testid="isbndb-status-error"][role="alert"]')?.textContent)
      .toContain('Ce chiffre n’a pas pu être chargé.');
    expect(root.querySelector('[data-testid="isbndb-status-retry"]')).not.toBeNull();
    expect(root.querySelector('.pending-alert-row button')?.textContent).toContain('Corriger');
    expect((root.querySelector('.pending-alert-row button') as HTMLButtonElement).disabled).toBeFalse();

    const retry = root.querySelector<HTMLButtonElement>('[data-testid="isbndb-status-retry"]')!;
    retry.click();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.componentInstance.actionPending()).toBeNull();
    expect((root.querySelector('.pending-alert-row button') as HTMLButtonElement).disabled).toBeFalse();

    refreshedStatus.next(isbndbStatus());
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getIsbndbStatus).toHaveBeenCalledTimes(2);
    expect(api.getOverview).toHaveBeenCalledTimes(1);
    expect(api.getSessions).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-testid="isbndb-status-error"]')).toBeNull();
    expect(root.querySelector('[data-testid="isbndb-status-card"]')).not.toBeNull();
  });

  it('shows an overview-sized local error card and retries only the overview request', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getOverview.and.returnValues(
      throwError(() => new HttpErrorResponse({status: 503})),
      of({
        generatedAt: '',
        currentPeriod: {from: '', to: '', scannedCount: 0, keptCount: 0, rejectedCount: 0, soldQuantity: 0, soldTitles: 0},
        previousPeriod: {from: '', to: '', scannedCount: 0, keptCount: 0, rejectedCount: 0, soldQuantity: 0, soldTitles: 0},
        stock: {availableQuantity: 0, availableTitles: 0, announcedQuantity: 0, announcedTitles: 0},
        lastFair: null,
        deadStockCount: null,
        deadStockComputedAt: null,
        undatedAnnouncementCount: 0,
      } as CatalogAdminOverview),
    );

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="overview-error-state"] [data-testid="overview-block-error"][role="alert"]')?.textContent)
      .toContain('Les indicateurs n’ont pas pu être chargés.');
    expect(root.querySelector('[data-testid="overview-error-state"] .stat-card')?.clientHeight).toBeGreaterThan(150);

    root.querySelector<HTMLButtonElement>('[data-testid="overview-block-error"] button')!.click();
    await fixture.whenStable();
    expect(api.getOverview).toHaveBeenCalledTimes(2);
    expect(api.getIsbndbStatus).toHaveBeenCalledTimes(1);
    expect(api.getSessions).toHaveBeenCalledTimes(1);

    fixture.detectChanges();
    expect(root.querySelector('[data-testid="overview-error-state"]')).toBeNull();
    expect(root.querySelectorAll('[data-testid="admin-stat-card"]').length).toBe(4);
  });

  it('keeps the previous catalogue page visible and faded while loading the requested page', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const firstPage: CatalogAdminBookPage = {
      generatedAt: 'first', books: [catalogueBook()], totalCount: 6, page: 1, pageSize: 5,
    };
    const nextPage = new Subject<CatalogAdminBookPage>();
    api.getBooks.and.returnValues(of(firstPage), nextPage);

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.detectChanges();

    fixture.componentInstance.goToCataloguePage(2);
    await Promise.resolve();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const list = root.querySelector<HTMLElement>('[data-testid="catalogue-book-list"]');
    expect(list?.classList.contains('catalogue-book-list-refreshing')).toBeTrue();
    expect(list?.textContent).toContain('Le Petit Prince');
    expect(root.textContent).toContain('Chargement de la page 2…');
    expect((root.querySelector('.pagination button:last-child') as HTMLButtonElement).disabled).toBeFalse();

    nextPage.next({...firstPage, generatedAt: 'second', books: [], page: 2});
    await fixture.whenStable();
  });

  it('keeps the previous catalogue results visible while a search is pending', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const firstPage: CatalogAdminBookPage = {
      generatedAt: 'first', books: [catalogueBook()], totalCount: 1, page: 1, pageSize: 5,
    };
    const searchResults = new Subject<CatalogAdminBookPage>();
    api.getBooks.and.returnValues(of(firstPage), searchResults);

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.detectChanges();

    fixture.componentInstance.catalogueSearch = 'Prince';
    const request = fixture.componentInstance.loadCatalogue();
    await Promise.resolve();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const list = root.querySelector<HTMLElement>('[data-testid="catalogue-book-list"]');
    expect(list?.classList.contains('catalogue-book-list-refreshing')).toBeTrue();
    expect(list?.textContent).toContain('Le Petit Prince');
    expect(root.querySelector('[data-testid="catalogue-load-status"]')?.textContent).toContain('Recherche en cours…');

    searchResults.next({...firstPage, generatedAt: 'search', books: []});
    searchResults.complete();
    await request;
  });

  it('preserves a catalogue list after a failed refresh and retries only that list', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const firstPage: CatalogAdminBookPage = {
      generatedAt: 'first', books: [catalogueBook()], totalCount: 1, page: 1, pageSize: 5,
    };
    api.getBooks.and.returnValues(
      of(firstPage),
      throwError(() => new HttpErrorResponse({status: 503})),
      of({...firstPage, generatedAt: 'recovered'}),
    );

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('catalogue');
    await fixture.componentInstance.loadCatalogue();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="catalogue-book-list"]')?.textContent).toContain('Le Petit Prince');
    expect(root.querySelector('[data-testid="catalogue-list-error"][role="alert"]')?.textContent)
      .toContain('La liste n’a pas pu être chargée.');
    expect(root.querySelector('[data-testid="catalogue-list-retry"]')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('[data-testid="catalogue-list-retry"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getBooks).toHaveBeenCalledTimes(3);
    expect(api.getOverview).toHaveBeenCalledTimes(1);
    expect(api.getSessions).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-testid="catalogue-list-error"]')).toBeNull();
    expect(root.querySelector('[data-testid="catalogue-book-list"]')?.textContent).toContain('Le Petit Prince');
  });

  it('only applies the newest in-flight response for session and ISBN queue lists', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const staleSessions = new Subject<CatalogAdminScanSessionPage>();
    const newestSessions = new Subject<CatalogAdminScanSessionPage>();
    api.getSessions.and.returnValues(staleSessions, newestSessions);

    const staleSessionsRequest = fixture.componentInstance.loadSessions();
    await Promise.resolve();
    await Promise.resolve();
    expect(api.getSessions).toHaveBeenCalledTimes(1);
    const newestSessionsRequest = fixture.componentInstance.loadSessions();
    await Promise.resolve();
    await Promise.resolve();
    expect(api.getSessions).toHaveBeenCalledTimes(2);
    newestSessions.next({generatedAt: 'newest-session', sessions: [], totalCount: 0, page: 1, pageSize: 50});
    newestSessions.complete();
    await newestSessionsRequest;
    staleSessions.next({generatedAt: 'stale-session', sessions: [], totalCount: 0, page: 1, pageSize: 50});
    staleSessions.complete();
    await staleSessionsRequest;
    expect(fixture.componentInstance.sessionsPage()?.generatedAt).toBe('newest-session');

    const staleQueue = new Subject<CatalogAdminBookMetadataQueue>();
    const newestQueue = new Subject<CatalogAdminBookMetadataQueue>();
    api.getBookMetadataQueue.and.returnValues(staleQueue, newestQueue);
    const staleQueueRequest = fixture.componentInstance.loadIsbnMetadataQueue();
    await Promise.resolve();
    await Promise.resolve();
    expect(api.getBookMetadataQueue).toHaveBeenCalledTimes(1);
    const newestQueueRequest = fixture.componentInstance.loadIsbnMetadataQueue();
    await Promise.resolve();
    await Promise.resolve();
    expect(api.getBookMetadataQueue).toHaveBeenCalledTimes(2);
    newestQueue.next({generatedAt: 'newest-queue', items: [], totalCount: 0, page: 1, pageSize: 50, failedCount: 0});
    newestQueue.complete();
    await newestQueueRequest;
    staleQueue.next({generatedAt: 'stale-queue', items: [], totalCount: 0, page: 1, pageSize: 50, failedCount: 0});
    staleQueue.complete();
    await staleQueueRequest;
    expect(fixture.componentInstance.isbnMetadataQueue()?.generatedAt).toBe('newest-queue');
  });

  it('hides the badge and the dashboard tile when nothing is open', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.componentInstance.navBadge('not-found')).toBeNull();
    expect(fixture.componentInstance.navBadge('manual-requests')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="not-found-dashboard-tile"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="manual-request-dashboard-tile"]')).toBeNull();
    const options = Array.from(fixture.nativeElement.querySelectorAll('option')) as HTMLOptionElement[];
    expect(options.every(option => !/\(0\)|\.\.\.|…/.test(option.textContent ?? ''))).toBeTrue();
  });

  it('keeps a recently visited section visible while refreshing it in the background', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const firstPage: CatalogAdminBookPage = {generatedAt: 'first', books: [], totalCount: 1, page: 1, pageSize: 50};
    const refreshedPage: CatalogAdminBookPage = {generatedAt: 'refreshed', books: [], totalCount: 2, page: 1, pageSize: 50};
    const refresh = new Subject<CatalogAdminBookPage>();
    api.getBooks.and.returnValues(of(firstPage), refresh);

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('catalogue');
    await fixture.componentInstance.selectSection('sessions');
    await fixture.componentInstance.selectSection('catalogue');

    expect(api.getBooks).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.catalogueBooksPage()).toBe(firstPage);

    refresh.next(refreshedPage);
    refresh.complete();
    await fixture.whenStable();

    expect(fixture.componentInstance.catalogueBooksPage()).toBe(refreshedPage);
  });

  it('shows the dashboard handover tile with the overdue count and opens manual requests', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getNavigationCounts.and.returnValue(of({
      openScanSessions: 0,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 3,
      manualRequestsFoundOverdue: 2,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    }));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const tile = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="manual-request-dashboard-tile"]',
    );
    expect(tile).not.toBeNull();
    expect(tile?.textContent).toContain('Demandes manuelles');
    expect(tile?.textContent).toContain('3 livres à remettre');
    expect(tile?.textContent).toContain('dont 2 trouvés il y a plus de 14 jours');
    expect(tile?.textContent).toContain('Ouvrir la liste →');

    const selectSection = spyOn(fixture.componentInstance, 'selectSection').and.resolveTo();
    tile?.click();

    expect(selectSection).toHaveBeenCalledOnceWith('manual-requests');
  });

  it('omits the dashboard handover overdue mention when no books are overdue', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getNavigationCounts.and.returnValue(of({
      openScanSessions: 0,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 1,
      manualRequestsFoundOverdue: 0,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    }));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const tile = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="manual-request-dashboard-tile"]',
    );
    expect(tile).not.toBeNull();
    expect(tile?.textContent).toContain('1 livre à remettre');
    expect(tile?.textContent).not.toContain('plus de 14 jours');
  });

  it('does not expose the removed inventory workspace', () => {
    fixture.detectChanges();

    const sidebar = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="admin-sidebar"]')!;

    expect(sidebar.textContent).not.toContain('Inventaire');
    expect(Array.from(sidebar.querySelectorAll<HTMLElement>('.admin-nav-item-label'))
      .map(label => label.textContent?.trim())).not.toContain('Inventaire');
  });

  it('renders administration workspaces as real router links', () => {
    auth.isAuthenticated.set(true);
    fixture.detectChanges();

    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.admin-nav-item'),
    );

    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/administration/medias',
      '/administration/overview',
      '/administration/sessions',
      '/administration/dead-stock',
      '/administration/not-found',
      '/administration/manual-requests',
      '/administration/catalogue',
      '/administration/isbn-queue',
      '/administration/isbn-not-found',
      '/administration/isbndb-absent',
      '/administration/rare-books',
      '/administration/books-without-isbn',
      '/administration/statistics',
      '/administration/accounts',
      '/administration/fair-digest',
      '/administration/settings',
    ]);
  });

  it('restricts the rare-book role to its single workspace and redirects the bare administration route', async () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    auth.isAdministrator.set(false);
    auth.isRareBookManager.set(true);
    auth.isAuthenticated.set(true);

    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.componentInstance.navItems).toEqual([
      {id: 'rare-books', label: 'Livres rares', icon: 'rare-books'},
      {id: 'not-found', label: 'Livres introuvables', icon: 'flag'},
    ]);
    expect(router.navigate).toHaveBeenCalledWith(
      ['/administration', 'rare-books'],
      {replaceUrl: true},
    );
    expect(api.getOverview).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Livres rares');
    expect(fixture.nativeElement.textContent).toContain('Accès limité à la gestion des livres rares');
  });

  it('shows the reserved-access state to an authenticated account without an administration role', async () => {
    auth.isAdministrator.set(false);
    auth.isRareBookManager.set(false);
    auth.isAuthenticated.set(true);

    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(api.getOverview).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('ne possède pas les droits d’administration');
    expect(fixture.nativeElement.querySelector('[data-testid="admin-sidebar"]')?.textContent)
      .not.toContain('Tableau de bord');
  });

  it('does not load administrator workspaces for a rare-book manager already on the rare route', async () => {
    auth.isAdministrator.set(false);
    auth.isRareBookManager.set(true);
    auth.isAuthenticated.set(true);
    fixture.componentInstance.activeSection.set('rare-books');

    await fixture.componentInstance.initialize();

    expect(api.getOverview).not.toHaveBeenCalled();
    expect(api.getSessions).not.toHaveBeenCalled();
    expect(api.getDeadStock).not.toHaveBeenCalled();
  });

  it('places ISBN not found immediately after ISBN analysis in navigation', () => {
    fixture.detectChanges();

    expect(fixture.componentInstance.navItems.filter(item => item.id === 'catalogue')).toEqual([
      {id: 'catalogue', label: 'Catalogue', icon: 'catalogue'},
    ]);
    const navItems = fixture.componentInstance.navItems;
    const analysisIndex = navItems.findIndex(item => item.label === 'Analyse des ISBNs');
    expect(analysisIndex).toBeGreaterThanOrEqual(0);
    expect(navItems[analysisIndex + 1]?.label).toBe('ISBN non trouvés');
    expect(navItems[analysisIndex + 2]).toEqual({id: 'isbndb-absent', label: 'Livres hors ISBNdb', icon: 'isbn'});
  });

  it('shows only nonzero badges and counts queue failures independent of its selected filter', () => {
    const component = fixture.componentInstance;
    component.metadataQueueFilter = 'pending';
    component.isbnMetadataQueue.set({
      generatedAt: '', items: [], totalCount: 7, page: 1, pageSize: 50, failedCount: 3,
    });
    component.navigationBadgeCounts.set({
      openScanSessions: 0,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 0,
      manualRequestsFoundOverdue: 0,
      catalogueBooks: 84,
      isbnQueue: 3,
      isbnNotFoundCount: 2,
      isbnFailedCount: 3,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 12,
    });
    const navBadge = component.navBadge as (section: string) => string | null;

    expect(navBadge.call(component, 'isbn-queue')).toBe('3');
    expect(navBadge.call(component, 'isbn-not-found')).toBe('2');
    expect(navBadge.call(component, 'isbndb-absent')).toBeNull();
    expect(navBadge.call(component, 'catalogue')).toBeNull();
    expect(navBadge.call(component, 'rare-books')).toBeNull();
  });

  it('loads the ISBNdb absent-books workspace and opens the selected book from that list', async () => {
    auth.isAuthenticated.set(true);
    const book = catalogueBook({isAbsentFromIsbndb: true, isIsbndbSourced: false});
    api.getIsbndbAbsentBooks.and.returnValue(of({
      items: [{
        isbn13: book.isbn13, title: book.title, authors: book.authors, coverUrl: null,
        fallbackSource: 'Bnf', quantityAvailable: 4, missingFields: ['Summary'], summary: null,
        genre: book.genre, publisher: book.publisher, publicationYear: book.publicationYear,
        pages: null, edition: null, genres: [], subjects: [], firstSeenAt: book.firstSeenAt,
        isbndbCheckedAt: null, isbndbCompletedAt: null,
      }], totalCount: 1, page: 1, pageSize: 5,
    }));
    api.getBook.and.returnValue(of(book));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('isbndb-absent');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getIsbndbAbsentBooks).toHaveBeenCalledWith('access-token', {
      status: 'to-complete', page: 1, pageSize: 1,
    });
    expect(api.getIsbndbAbsentBooks).toHaveBeenCalledWith('access-token', jasmine.objectContaining({
      status: 'to-complete', page: 1, pageSize: 5,
    }));
    expect(fixture.nativeElement.textContent).toContain('Livres hors ISBNdb.');
    expect(fixture.nativeElement.querySelectorAll('[data-testid="isbndb-absent-book"]')).toHaveSize(1);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    (fixture.nativeElement.querySelector('[data-testid="isbndb-absent-open-book"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.bookDetailReturnSection()).toBe('isbndb-absent');
    expect(fixture.componentInstance.selectedBook()?.isbn13).toBe(book.isbn13);
  });

  it('edits the complete ISBNdb metadata set through the existing manual metadata endpoint', async () => {
    auth.isAuthenticated.set(true);
    const book = catalogueBook({isAbsentFromIsbndb: true});
    api.getBook.and.returnValue(of(book));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.openBook(book.isbn13);

    Object.assign(fixture.componentInstance.metadataForm, {
      title: 'Titre corrigé', authors: 'Auteur corrigé', publisher: 'Gallimard',
      publicationYear: 2020, pages: 240, edition: 'Édition revue', physicalFormat: 'Poche',
      language: 'fr', genre: 'Roman', genres: ['Roman', 'Histoire'], summary: 'Résumé corrigé',
    });
    await fixture.componentInstance.updateMetadata(book);
    fixture.detectChanges();

    expect(api.updateMetadata).toHaveBeenCalledWith('access-token', book.isbn13, jasmine.objectContaining({
      title: 'Titre corrigé', authors: 'Auteur corrigé', pages: 240, edition: 'Édition revue',
      summary: 'Résumé corrigé', genre: 'Roman', genres: ['Roman', 'Histoire'],
      fields: jasmine.arrayContaining(['Pages', 'Edition', 'Summary', 'Genre']),
    }));
    expect(fixture.nativeElement.textContent).toContain("Un champ enregistré ici devient une correction manuelle et n'est plus écrasé.");
    expect(fixture.nativeElement.textContent).toContain('Sujets reçus');
  });

  it('shows the scan photos alongside the metadata form for an ISBN without a notice', async () => {
    auth.isAuthenticated.set(true);
    const book = Object.assign(catalogueBook({title: null, authors: null}), {
      photos: [{
        id: 'photo-1',
        url: 'https://images.example.test/isbn-non-trouve/photo-1.jpg',
        position: 0,
        contentType: 'image/jpeg',
      }],
    });
    api.getBook.and.returnValue(of(book));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.openBook(book.isbn13);
    fixture.detectChanges();

    const photo = fixture.nativeElement.querySelector(
      '[data-testid="isbn-not-found-book-photo"]',
    ) as HTMLImageElement | null;
    expect(photo).not.toBeNull();
    expect(photo?.getAttribute('src')).toBe(book.photos[0].url);
    expect(fixture.nativeElement.querySelector('input[name="metaTitle"]')).not.toBeNull();
  });

  it('saves an edited title and author before marking an absent book complete', async () => {
    auth.isAuthenticated.set(true);
    const book = catalogueBook({title: null, authors: null, isAbsentFromIsbndb: true});
    api.getBook.and.returnValue(of(book));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.openBook(book.isbn13);
    fixture.componentInstance.metadataForm.title = 'Titre complété';
    fixture.componentInstance.metadataForm.authors = 'Auteur complété';

    await fixture.componentInstance.setIsbndbCompletion(book, true);

    expect(api.updateMetadata).toHaveBeenCalledWith('access-token', book.isbn13, jasmine.objectContaining({
      title: 'Titre complété', authors: 'Auteur complété', fields: ['Title', 'Authors'],
    }));
    expect(api.setIsbndbCompletion).toHaveBeenCalledOnceWith('access-token', book.isbn13, true);
    expect(api.getIsbndbStatus).toHaveBeenCalled();
    expect(fixture.componentInstance.successMessage()).toBe('Le livre est marqué comme complété.');
  });

  it('hides the ISBNdb absent navigation badge when no books need completion', () => {
    fixture.componentInstance.navigationBadgeCounts.set({
      openScanSessions: 0,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 0,
      manualRequestsFoundOverdue: 0,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    });

    expect(fixture.componentInstance.navBadge('isbndb-absent')).toBeNull();
  });

  it('renders the catalogue page title for the book-management workspace', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();

    await fixture.componentInstance.selectSection('catalogue');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#admin-title')?.textContent).toContain('Catalogue.');
  });

  it('shows ISBN, status, and failure reason in the separate metadata queue', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getBookMetadataQueue.and.returnValue(of({
      generatedAt: '2026-10-20T10:00:00Z',
      items: [{
        isbn13: '9782070363735',
        metadataStatus: 'Failed',
        failureReason: 'Aucune notice bibliographique exploitable.',
        resolveAttempts: 2,
        lastAttemptAt: '2026-10-20T09:00:00Z',
      }],
      totalCount: 1,
      page: 1,
      pageSize: 50,
      failedCount: 1,
    } as CatalogAdminBookMetadataQueue));
    fixture.detectChanges();

    await fixture.componentInstance.selectSection('isbn-queue');
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('[data-testid="isbn-analysis-9782070363735"]') as HTMLElement;
    expect(fixture.nativeElement.querySelector('#admin-title')?.textContent).toContain('Analyse des ISBNs.');
    expect(fixture.nativeElement.querySelector('.admin-intro')?.textContent).toContain('Les échecs affichent leur motif');
    expect(fixture.nativeElement.querySelector('.admin-intro a[href="/administration/isbn-not-found"]')?.textContent).toContain('ISBN non trouvés →');
    expect(api.getBookMetadataQueue).toHaveBeenCalledWith('access-token', {page: 1, pageSize: 50});
    expect(row.textContent).toContain('9782070363735');
    expect(row.textContent).toContain('Échec');
    expect(row.textContent).toContain('Aucune notice bibliographique exploitable.');
    expect(row.textContent).not.toContain('Titre à compléter');
    expect(row.querySelectorAll('button').length).toBe(3);
    const actions = row.querySelector('[data-testid="isbn-analysis-actions"]') as HTMLElement;
    expect(actions.classList.contains('isbn-analysis-actions')).toBeTrue();
  });

  it('filters the ISBN analysis queue by status and resets its page', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getBookMetadataQueue.and.returnValue(of({
      generatedAt: '',
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 50,
      failedCount: 0,
    } as CatalogAdminBookMetadataQueue));
    fixture.detectChanges();

    await fixture.componentInstance.selectSection('isbn-queue');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.isbn-queue-filters .period-chip')).toHaveSize(3);
    expect(fixture.nativeElement.querySelector('[data-testid="isbn-queue-filter-not-found"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Aucun ISBN à vérifier');

    fixture.componentInstance.metadataQueuePage = 2;
    fixture.detectChanges();
    const failedFilter = fixture.nativeElement.querySelector('[data-testid="isbn-queue-filter-failed"]') as HTMLButtonElement;
    expect(failedFilter).not.toBeNull();

    await fixture.componentInstance.setIsbnMetadataQueueFilter('failed');

    expect(api.getBookMetadataQueue).toHaveBeenCalledWith('access-token', {
      page: 1,
      pageSize: 50,
      metadataStatus: 'Failed',
    });

    await fixture.componentInstance.setIsbnMetadataQueueFilter('pending');

    expect(api.getBookMetadataQueue).toHaveBeenCalledWith('access-token', {
      page: 1,
      pageSize: 50,
      metadataStatus: 'Pending',
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun ISBN en cours');

    await fixture.componentInstance.setIsbnMetadataQueueFilter('failed');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun échec');
  });

  it('retries an ISBN from its analysis row and refreshes the queue', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const item = {
      isbn13: '9782070363735',
      metadataStatus: 'Failed',
      failureReason: 'Erreur réseau.',
      resolveAttempts: 1,
      lastAttemptAt: '2026-10-20T09:00:00Z',
    };
    fixture.detectChanges();

    await fixture.componentInstance.retryIsbnMetadata(item);

    expect(api.retryBookMetadata).toHaveBeenCalledWith('access-token', item.isbn13);
    expect(api.getBookMetadataQueue).toHaveBeenCalled();
    expect(fixture.componentInstance.successMessage()).toContain(item.isbn13);
  });

  it('opens correction for an ISBN without presenting it as a catalog title', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({title: null, metadataStatus: 'Failed'});
    api.getBook.and.returnValue(of(book));
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance.activeSection.set('isbn-queue');
    fixture.detectChanges();

    await fixture.componentInstance.openBook(book.isbn13, 'isbn-queue');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedBook()?.isbn13).toBe(book.isbn13);
    expect(fixture.nativeElement.querySelector('#admin-title')?.textContent).toContain('Analyse des ISBNs');
    expect(fixture.nativeElement.textContent).not.toContain('Titre à compléter');
    expect(fixture.nativeElement.querySelector('input[type="file"][accept*="image/jpeg"]')).not.toBeNull();
  });

  it('opens an ISBN not found from its tab and returns to that tab from the fiche', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const isbn13 = '9782070368228';
    api.getBook.and.returnValue(of(catalogueBook({isbn13, title: null, metadataStatus: 'NotFound'})));
    api.getIsbnNotFoundBooks.and.returnValue(of({
      items: [{isbn13, failureReason: 'Aucune notice bibliographique trouvée pour cet ISBN.', resolveAttempts: 2, lastAttemptAt: null}],
      totalCount: 1,
      page: 1,
      pageSize: 5,
    }));
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    fixture.componentInstance.activeSection.set('isbn-not-found');
    fixture.componentInstance.isbnNotFoundAccessToken.set('access-token');
    await fixture.whenStable();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-testid="isbn-not-found-open-book"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedBook()?.isbn13).toBe(isbn13);
    expect(fixture.nativeElement.querySelector('#admin-title')?.textContent).toContain('ISBN non trouvés');

    fixture.componentInstance.closeBookDetail();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.activeSection()).toBe('isbn-not-found');
    expect(fixture.nativeElement.querySelector('[data-testid="isbn-not-found-view"]')).not.toBeNull();
  });

  it('opens and closes the CSV import dialog from ISBN non trouvés', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    fixture.componentInstance.activeSection.set('isbn-not-found');
    fixture.componentInstance.isbnNotFoundAccessToken.set('access-token');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="isbn-not-found-view"]')).not.toBeNull();
    const openDialog = spyOn(fixture.componentInstance, 'openIsbnNotFoundImportDialog').and.callThrough();
    (fixture.nativeElement.querySelector('[data-testid="isbn-not-found-import"]') as HTMLButtonElement).click();
    expect(openDialog).toHaveBeenCalled();
    expect(fixture.componentInstance.isbnNotFoundImportOpen()).toBeTrue();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="isbn-not-found-import-dialog"]')).not.toBeNull();

    (fixture.nativeElement.querySelector('[data-testid="isbn-import-cancel"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="isbn-not-found-import-dialog"]')).toBeNull();
  });

  it('previews a selected cover and uploads it separately from metadata', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({coverUrl: null});
    const uploadedBook = {...book, coverUrl: 'https://storage.example.test/book-covers/cover.jpg'};
    api.getBook.and.returnValues(of(book), of(uploadedBook));
    api.uploadBookCover.and.returnValue(of({
      isbn13: book.isbn13,
      coverUrl: uploadedBook.coverUrl,
      changed: true,
      updatedAt: book.updatedAt,
    }));
    fixture.detectChanges();

    await fixture.componentInstance.openBook(book.isbn13);
    fixture.detectChanges();

    const file = new File(['cover'], 'cover.jpg', {type: 'image/jpeg'});
    const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {value: [file], configurable: true});
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.cover-column img')?.getAttribute('src')).toContain('blob:');
    expect(fixture.nativeElement.textContent).toContain('Envoyer l’image');

    await fixture.componentInstance.uploadBookCover(book);
    fixture.detectChanges();

    expect(api.uploadBookCover).toHaveBeenCalledWith('access-token', book.isbn13, file);
    expect(fixture.componentInstance.selectedBook()?.coverUrl).toBe(uploadedBook.coverUrl);
    expect(fixture.componentInstance.successMessage()).toBe('La couverture a été enregistrée.');
  });

  it('removes an ISBN from the analysis queue after confirmation', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(true);
    const item = {
      isbn13: '9782070363735',
      metadataStatus: 'Failed',
      failureReason: 'Erreur réseau.',
      resolveAttempts: 1,
      lastAttemptAt: '2026-10-20T09:00:00Z',
    };
    api.deleteBook.and.returnValue(of(undefined));
    fixture.detectChanges();

    await fixture.componentInstance.deleteIsbnMetadataCandidate(item);

    expect(confirmSpy).toHaveBeenCalled();
    expect(api.deleteBook).toHaveBeenCalledWith('access-token', item.isbn13);
    expect(api.getBookMetadataQueue).toHaveBeenCalled();
    expect(fixture.componentInstance.successMessage()).toContain('retiré de la file');
  });

  it('redirects the removed inventory route to the administration dashboard', () => {
    fixture.detectChanges();

    routeParams.next(convertToParamMap({section: 'inventory'}));
    fixture.detectChanges();

    expect(fixture.componentInstance.activeSection()).toBe('overview');
  });

  it('restores the selected statistics tab from the current query parameters', () => {
    fixture.detectChanges();

    routeParams.next(convertToParamMap({section: 'statistics'}));
    routeQueryParams.next(convertToParamMap({tab: 'evolution'}));
    fixture.detectChanges();

    expect(fixture.componentInstance.activeSection()).toBe('statistics');
    expect(fixture.componentInstance.statisticsTab()).toBe('evolution');
  });

  it('renders exactly the four maquette dashboard cards in order and keeps the scan-session alert list', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getOverview.and.returnValue(of({
      generatedAt: '2026-09-04T12:00:00Z',
      currentPeriod: {from: '', to: '', scannedCount: 230, keptCount: 183, rejectedCount: 47, soldQuantity: 812, soldTitles: 100},
      previousPeriod: {from: '', to: '', scannedCount: 0, keptCount: 0, rejectedCount: 0, soldQuantity: 0, soldTitles: 0},
      stock: {availableQuantity: 4_812, availableTitles: 1_240, announcedQuantity: 0, announcedTitles: 0},
      lastFair: {id: 'fair', name: 'Bourse du 8 février', dateStart: '2026-02-08', dateEnd: null, soldQuantity: 812, soldTitles: 100, revenue: 1_140},
      deadStockCount: 287,
      deadStockComputedAt: '2026-09-04T12:00:00Z',
      undatedAnnouncementCount: 7,
      isbndbAbsentToCompleteCount: 4,
      isbnNotFoundCount: 5,
      isbnFailedCount: 2,
    } as CatalogAdminOverview));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="admin-title"]')?.textContent).toContain('Tableau de bord.');
    const cards = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="admin-stat-card"]')) as HTMLElement[];
    expect(cards.length).toBe(4);
    expect(cards.map(card => card.querySelector('.stat-label')?.textContent?.trim())).toEqual([
      'Disponibles et annoncés',
      'Livres triés',
      'Livres vendus',
      'Titres jamais vendus',
    ]);
    expect(cards[3].textContent).toContain('287');
    expect(cards[3].textContent).toContain('Calculé à 14:00 · file de retrait');
    expect(fixture.nativeElement.textContent).not.toContain('E-mails en attente');
    expect(fixture.nativeElement.textContent).not.toContain('Rares à expertiser');
    expect(fixture.nativeElement.textContent).not.toContain('Fiches sans métadonnées');
    expect(fixture.nativeElement.textContent).not.toContain('Écart d’inventaire');
    expect(fixture.nativeElement.textContent).toContain('Alertes en attente d’envoi');
  });

  it('shows a waiting state instead of zero before the first never-sold calculation', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    const card = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="admin-stat-card"]'),
    ).find(item => item.querySelector('.stat-label')?.textContent?.trim() === 'Titres jamais vendus') as HTMLElement;

    expect(card.querySelector('.stat-value')?.textContent?.trim()).toBe('—');
    expect(card.textContent).toContain('Premier calcul en cours, disponible dans quelques minutes');
    expect(card.textContent).toContain('Pas encore calculé');
    expect(card.textContent).not.toContain('0');
  });

  it('loads all-time dashboard metrics without period controls', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(api.getOverview).toHaveBeenCalledWith('access-token', undefined, undefined, true);
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-period-scope"]')?.textContent).toContain('Tout l’historique');
    expect(fixture.nativeElement.querySelector('.admin-heading-split .period-chips')).toBeNull();
  });

  it('places all sessions and active sessions before the specialized filters', () => {
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    fixture.componentInstance.activeSection.set('sessions');
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.session-chips button'),
    );
    const labels = buttons.map(button => button.textContent?.trim());

    expect(labels.slice(0, 2)).toEqual(['Toutes', 'En cours']);
    expect(fixture.componentInstance.sessionPreset).toBe('all');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');

    buttons[1].click();
    fixture.detectChanges();

    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('filters active sessions by the InProgress status', () => {
    const active = scanSession('active', 0, {status: 'InProgress', endedAt: null});
    const closed = scanSession('closed', 0, {status: 'Closed'});
    fixture.componentInstance.sessionsPage.set({
      generatedAt: '2026-09-11T10:00:00Z',
      sessions: [active, closed],
      totalCount: 2,
      page: 1,
      pageSize: 25,
    });
    fixture.componentInstance.setSessionPreset('open');

    expect(fixture.componentInstance.visibleSessions().map(session => session.id)).toEqual(['active']);
    expect(fixture.componentInstance.statusLabel(active.status)).toBe('En cours');
  });

  it('shows the active session count from navigation counts in the sidebar badge', () => {
    fixture.componentInstance.navigationBadgeCounts.set({
      openScanSessions: 2,
      notFoundOpenTargets: 0,
      notFoundOverdueTargets: 0,
      manualRequestsFound: 0,
      manualRequestsFoundOverdue: 0,
      catalogueBooks: 0,
      isbnQueue: 0,
      isbnNotFoundCount: 0,
      isbnFailedCount: 0,
      isbndbAbsentToComplete: 0,
      publishedRareBooks: 0,
    });
    fixture.componentInstance.sessionsPage.set({
      generatedAt: '2026-09-11T10:00:00Z',
      sessions: [
        scanSession('active-1', 0, {status: 'InProgress', endedAt: null}),
        scanSession('active-2', 0, {status: 'InProgress', endedAt: null}),
        scanSession('correctable', 2),
      ],
      totalCount: 12,
      page: 1,
      pageSize: 25,
    });
    fixture.detectChanges();

    const sessionButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.admin-nav-item'),
    ).find(button => button.textContent?.includes('Sessions de scan'));

    expect(sessionButton).toBeDefined();
    expect(sessionButton?.querySelector('.admin-nav-badge')?.textContent?.trim()).toBe('2');
  });

  it('confirms session alert actions in the front modal and moves a forced session out of correctable', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-09-11T08:15:00Z'));
    try {
      auth.account.set(account('Administrator'));
      auth.isAuthenticated.set(true);
      const pending = scanSession('session-force', 2);
      const forced = scanSession('session-force', 2, {
        nextAlertDueAt: '2026-09-11T08:15:00Z',
      });
      api.getSession.and.returnValue(of(forced));
      api.getSessions.and.returnValue(of({
        generatedAt: '',
        sessions: [forced],
        totalCount: 1,
        page: 1,
        pageSize: 25,
      }));
      api.forceSessionAlerts.and.returnValue(of({
        scanSessionId: pending.id,
        affectedMovementCount: 0,
        affectedAlertCount: 2,
        changed: true,
      }));
      const nativeConfirm = spyOn(window, 'confirm').and.returnValue(false);

      fixture.detectChanges();
      fixture.componentInstance.selectedSession.set(pending);
      fixture.detectChanges();

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-force-alerts"]')?.click();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="session-confirmation"]')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Lancer l’envoi immédiat');
      expect(nativeConfirm).not.toHaveBeenCalled();

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-confirmation-confirm"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.forceSessionAlerts).toHaveBeenCalledWith('access-token', pending.id);
      expect(fixture.componentInstance.sessionNeedsCorrection(forced)).toBeFalse();
      expect(fixture.componentInstance.sessionAlertState(forced)).toBe('dispatching');
      fixture.componentInstance.setSessionPreset('alerts');
      expect(fixture.componentInstance.visibleSessions()).toEqual([forced]);
      expect(fixture.nativeElement.textContent).toContain('Envoi immédiat demandé');
      expect((fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-force-alerts"]')?.disabled).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('shows an explicit cancelled alert state and keeps both alert actions disabled', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-09-11T08:15:00Z'));
    try {
      auth.account.set(account('Administrator'));
      auth.isAuthenticated.set(true);
      const pending = scanSession('session-cancel-alerts', 2);
      const cancelled = scanSession('session-cancel-alerts', 0, {
        alertCount: 2,
        cancelledAlertCount: 2,
      });
      api.getSession.and.returnValue(of(cancelled));
      api.getSessions.and.returnValue(of({
        generatedAt: '',
        sessions: [cancelled],
        totalCount: 1,
        page: 1,
        pageSize: 25,
      }));
      api.cancelSessionAlerts.and.returnValue(of({
        scanSessionId: pending.id,
        affectedMovementCount: 0,
        affectedAlertCount: 2,
        changed: true,
      }));
      const nativeConfirm = spyOn(window, 'confirm').and.returnValue(false);

      fixture.detectChanges();
      fixture.componentInstance.selectedSession.set(pending);
      fixture.detectChanges();
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-cancel-alerts"]')?.click();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="session-confirmation"]')).not.toBeNull();
      expect(nativeConfirm).not.toHaveBeenCalled();
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-confirmation-confirm"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.cancelSessionAlerts).toHaveBeenCalledWith('access-token', pending.id);
      expect(fixture.componentInstance.sessionAlertState(cancelled)).toBe('cancelled');
      expect(fixture.nativeElement.textContent).toContain('Alertes annulées');
      expect((fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-cancel-alerts"]')?.disabled).toBeTrue();
      expect((fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="session-force-alerts"]')?.disabled).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('opens the complete scan journal with a correction action for each movement', () => {
    const session = scanSession('session-journal', 0, {
      movements: [scanMovement()],
    });

    fixture.detectChanges();
    fixture.componentInstance.selectedSession.set(session);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="session-journal"]')).toBeNull();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="session-journal-toggle"]')?.click();
    fixture.detectChanges();

    const journal = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="session-journal"]');
    expect(journal).not.toBeNull();
    expect(journal?.textContent).toContain('9782070363735');
    expect(journal?.textContent).toContain('Entrée directe');
    expect(journal?.querySelector('[data-testid="session-remove-movement-movement-1"]')).not.toBeNull();
  });

  it('loads the dashboard first and can switch to each connected workspace', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();

    expect(api.getOverview).toHaveBeenCalledWith('access-token', undefined, undefined, true);

    await fixture.componentInstance.selectSection('catalogue');
    await fixture.componentInstance.selectSection('sessions');
    await fixture.componentInstance.selectSection('statistics');
    await fixture.componentInstance.selectSection('alerts');
    await fixture.componentInstance.selectSection('accounts');
    await fixture.componentInstance.selectSection('settings');

    expect(api.getBooks).toHaveBeenCalled();
    expect(api.getSessions).toHaveBeenCalled();
    expect(api.getFairs).toHaveBeenCalled();
    expect(api.getAlerts).toHaveBeenCalled();
    expect(api.getMembers).toHaveBeenCalled();
    expect(api.getSettings).toHaveBeenCalled();
  });

  it('loads available books in the catalogue workspace with server-side paging', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getBooks.and.returnValue(of({
      generatedAt: '2026-09-12T10:00:00Z',
      books: [catalogueBook()],
      totalCount: 1,
      page: 1,
      pageSize: 5,
    }));

    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.detectChanges();

    expect(api.getBooks).toHaveBeenCalledWith('access-token', {
      search: undefined,
      availableOnly: true,
      page: 1,
      pageSize: 5,
    });
    expect(fixture.nativeElement.querySelector('[data-testid="catalogue-book-list"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Livres disponibles');
    expect(fixture.nativeElement.textContent).toContain('Le Petit Prince');
    expect(fixture.nativeElement.textContent).not.toContain('Remise à plat');
    const booksZone = fixture.nativeElement.querySelector('.catalogue-books-zone') as HTMLElement;
    const addZone = fixture.nativeElement.querySelector('.catalogue-add-zone') as HTMLElement;
    expect(booksZone.compareDocumentPosition(addZone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('Ajuster le stock disponible');
    expect(fixture.nativeElement.textContent).not.toContain('Les boutons − et + créent une correction tracée');
    expect(fixture.nativeElement.textContent).not.toContain('Afficher toutes les fiches');
    expect(fixture.nativeElement.textContent).not.toContain('Chaque ajout et chaque correction reste attribué');
  });

  it('opens a book fiche inside the catalogue workspace', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook();
    api.getBooks.and.returnValue(of({
      generatedAt: '',
      books: [book],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    }));
    api.getBook.and.returnValue(of(book));

    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.detectChanges();

    const detailButton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.catalogue-book-detail',
    );
    expect(detailButton).not.toBeNull();

    detailButton!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getBook).toHaveBeenCalledWith('access-token', book.isbn13);
    expect(fixture.componentInstance.activeSection()).toBe('catalogue');
    expect(fixture.nativeElement.querySelector('.detail-screen')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#admin-title')?.textContent).toContain('Le Petit Prince');
    expect(fixture.nativeElement.textContent).not.toContain('Inventaire.');
  });

  it('opens a book without ISBN and uses its first photo as the cover', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({
      isbn13: '2000000000015',
      photos: [{
        id: 'photo-1',
        url: 'https://images.example.test/sans-isbn/2000000000015/cover.jpg',
        position: 0,
        contentType: 'image/jpeg',
      }],
    });
    api.getBook.and.returnValue(of(book));
    api.getNotFoundSummary.and.returnValue(throwError(() => new Error('An ISBN-13 is required.')));
    fixture.detectChanges();
    api.getNotFoundSummary.calls.reset();

    await fixture.componentInstance.openBook(book.isbn13);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getNotFoundSummary).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedBook()).toEqual(book);
    expect(fixture.componentInstance.bookCoverPreviewUrl(book)).toBe(book.photos?.[0]?.url ?? null);
    expect(fixture.nativeElement.querySelector('.detail-screen .cover-column img')).not.toBeNull();
  });

  it('permanently deletes an unused catalogue fiche with direct stock history after confirmation', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({
      quantityAnnounced: 0,
      salesCount: 0,
      announcements: [],
      movements: [scanMovement({type: 'DirectEntry', scanSessionId: null, fairId: null})],
    });
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(true);
    api.getBook.and.returnValue(of(book));
    api.permanentlyDeleteBook.and.returnValue(of(undefined));

    fixture.detectChanges();
    await fixture.componentInstance.openBook(book.isbn13);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.canPermanentlyDeleteBook(book)).toBeTrue();
    expect(fixture.componentInstance.actionPending()).toBeNull();

    const deleteButton = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="permanently-delete-book"]');
    expect(deleteButton).not.toBeNull();
    expect(deleteButton!.disabled).withContext(deleteButton!.outerHTML).toBeFalse();
    deleteButton!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalled();
    expect(api.permanentlyDeleteBook).toHaveBeenCalledWith('access-token', book.isbn13);
    expect(api.deleteBook).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedBook()).toBeNull();
  });

  it('disables permanent deletion when a catalogue fiche has sale history', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({
      quantityAnnounced: 0,
      salesCount: 1,
      announcements: [],
      movements: [scanMovement({type: 'Sale'})],
    });
    api.getBook.and.returnValue(of(book));

    fixture.detectChanges();
    await fixture.componentInstance.openBook(book.isbn13);
    await fixture.whenStable();
    fixture.detectChanges();

    const deleteButton = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="permanently-delete-book"]');
    expect(deleteButton).not.toBeNull();
    expect(deleteButton!.disabled).toBeTrue();
  });

  it('book detail shows the reported box when summary has open reports', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getBook.and.returnValue(of(catalogueBook()));
    api.getNotFoundSummary.and.returnValue(of({
      openTargetCount: 0,
      overdueTargetCount: 0,
      openReportCount: 2,
      firstReportedAt: '2026-09-01T10:00:00Z',
      latestComment: {text: 'Étagère du fond', reportedAt: '2026-09-05T10:00:00Z'},
      withdrawalMovementIds: [],
    } as CatalogNotFoundSummary));
    fixture.detectChanges();

    await fixture.componentInstance.openBook('9782070408504');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="not-found-book-alert"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Signalée introuvable');
  });

  it('settings saves the daily report limit', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const settings: CatalogAdminSettings = {
      duplicateThreshold: 5,
      demandSalesThreshold: 1,
      deadStockMinAgeDays: 180,
      deadStockMinQuantity: 3,
      watchlistMaxItems: 100,
      alertCooldownDays: 30,
      sessionIdleTimeoutMinutes: 120,
      alertDelayMinutes: 120,
      notFoundReportDailyLimit: 10,
      updatedAt: '',
      updatedBy: '',
    };
    api.getSettings.and.returnValue(of(settings));
    api.updateSettings.and.returnValue(of({...settings, notFoundReportDailyLimit: 2}));
    fixture.detectChanges();
    await fixture.componentInstance.selectSection('settings');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('[name="notFoundReportDailyLimit"]')!;
    expect(fixture.nativeElement.textContent).toContain('Signalements par membre et par 24 h');
    input.value = '2';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.settingsForm.notFoundReportDailyLimit = 2;
    await fixture.componentInstance.saveSettings();

    expect(api.updateSettings).toHaveBeenCalledWith('access-token', jasmine.objectContaining({
      notFoundReportDailyLimit: 2,
    }));
  });

  it('keeps the catalogue refresh action available while its read request is pending', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const page: CatalogAdminBookPage = {
      generatedAt: '',
      books: [catalogueBook()],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    };
    api.getBooks.and.returnValue(of(page));

    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');

    const pending = new Subject<CatalogAdminBookPage>();
    api.getBooks.calls.reset();
    api.getBooks.and.returnValue(pending.asObservable());
    const refresh = fixture.componentInstance.loadCatalogue();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="catalogue-refresh-loader"]')).not.toBeNull();
    expect((fixture.nativeElement.querySelector('[data-testid="catalogue-refresh"]') as HTMLButtonElement).disabled).toBeFalse();

    pending.next(page);
    pending.complete();
    await refresh;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="catalogue-refresh-loader"]')).toBeNull();
  });

  it('starts a catalogue search after two seconds of input inactivity and requests the first server page', async () => {
    jasmine.clock().install();
    try {
      auth.account.set(account('Administrator'));
      auth.isAuthenticated.set(true);
      api.getBooks.and.returnValue(of({
        generatedAt: '',
        books: [],
        totalCount: 0,
        page: 1,
        pageSize: 25,
      }));

      fixture.detectChanges();
      await fixture.componentInstance.selectSection('catalogue');
      fixture.detectChanges();
      api.getBooks.calls.reset();
      fixture.componentInstance.cataloguePage = 3;

      const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-testid="catalogue-search"]');
      expect(input).not.toBeNull();
      input!.value = 'prince';
      input!.dispatchEvent(new Event('input', {bubbles: true}));
      fixture.detectChanges();

      expect(api.getBooks).not.toHaveBeenCalled();
      jasmine.clock().tick(1_999);
      expect(api.getBooks).not.toHaveBeenCalled();

      jasmine.clock().tick(1);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.componentInstance.cataloguePage).toBe(1);
      expect(api.getBooks).toHaveBeenCalledWith('access-token', {
        search: 'prince',
        availableOnly: true,
        page: 1,
        pageSize: 5,
      });
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('adjusts a fiche quantity by one from the compact catalogue controls', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({quantityAvailable: 4});
    api.getBooks.and.returnValue(of({
      generatedAt: '',
      books: [book],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    }));
    api.correctQuantity.and.returnValue(of({
      isbn13: book.isbn13,
      previousQuantityAvailable: 4,
      quantityAvailable: 5,
      delta: 1,
      changed: true,
      movementId: 'movement-id',
    }));
    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    await fixture.whenStable();
    fixture.detectChanges();

    const increase = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="catalogue-increase-${book.isbn13}"]`,
    );
    expect(increase).not.toBeNull();

    await fixture.componentInstance.adjustCatalogueQuantity(book, 'increase');
    fixture.detectChanges();

    const confirm = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-confirmation-confirm"]',
    );
    expect(confirm).not.toBeNull();
    confirm!.click();
    await fixture.whenStable();

    expect(api.correctQuantity).toHaveBeenCalledWith('access-token', book.isbn13, {
      quantityAvailable: 5,
      note: 'Correction depuis le catalogue',
    });
  });

  it('opens a styled confirmation modal before changing catalogue quantity', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({quantityAvailable: 4});
    api.getBooks.and.returnValue(of({
      generatedAt: '',
      books: [book],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    }));
    const nativeConfirm = spyOn(window, 'confirm').and.returnValue(false);
    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    await fixture.whenStable();
    fixture.detectChanges();

    const decrease = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="catalogue-decrease-${book.isbn13}"]`,
    );
    expect(decrease).not.toBeNull();
    decrease!.click();
    fixture.detectChanges();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="catalogue-confirmation"]',
    );
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.textContent).toContain('Retirer 1 exemplaire');
    expect((fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="catalogue-confirmation-cancel"]',
    )).not.toBeNull();
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(api.correctQuantity).not.toHaveBeenCalled();

    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="catalogue-confirmation"]')).toBeNull();
  });

  it('removes one unit without allowing a negative stock', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const book = catalogueBook({quantityAvailable: 4});
    api.getBooks.and.returnValue(of({
      generatedAt: '',
      books: [book],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    }));
    api.correctQuantity.and.returnValue(of({
      isbn13: book.isbn13,
      previousQuantityAvailable: 4,
      quantityAvailable: 3,
      delta: -1,
      changed: true,
      movementId: 'movement-id',
    }));
    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    await fixture.whenStable();

    await fixture.componentInstance.adjustCatalogueQuantity(book, 'decrease');
    fixture.detectChanges();

    const confirm = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-confirmation-confirm"]',
    );
    expect(confirm).not.toBeNull();
    confirm!.click();
    await fixture.whenStable();

    expect(api.correctQuantity).toHaveBeenCalledWith('access-token', book.isbn13, {
      quantityAvailable: 3,
      note: 'Correction depuis le catalogue',
    });
  });

  it('normalizes an ISBN before preparing a fiche from the external reference', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const reference = {
      isbn13: '9782070612758',
      workId: 'OL42W',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      coverUrl: null,
      source: 'OpenLibrary',
    };
    catalogApi.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: reference.isbn13,
      items: [reference],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.componentInstance.catalogueIsbn = '978-207-061-2758';
    await fixture.componentInstance.lookupCatalogueIsbn();

    expect(catalogApi.searchReferences).toHaveBeenCalledWith(reference.isbn13, 1, 20);
    expect(fixture.componentInstance.catalogueAddCandidate()?.isbn13).toBe(reference.isbn13);
  });

  it('clears stale external references when the ISBN is invalid', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.componentInstance.catalogueReferenceResults.set([{
      isbn13: '9782070612758',
      workId: null,
      title: 'Ancienne notice',
      authors: null,
      publisher: null,
      publicationYear: null,
      coverUrl: null,
      source: 'OpenLibrary',
    }]);
    fixture.componentInstance.catalogueIsbn = '9782070612759';

    await fixture.componentInstance.lookupCatalogueIsbn();

    expect(catalogApi.searchReferences).not.toHaveBeenCalled();
    expect(fixture.componentInstance.catalogueReferenceResults()).toEqual([]);
    expect(fixture.componentInstance.catalogueLookupError()).toBe('Saisissez un ISBN-10 ou ISBN-13 valide.');
  });

  it('keeps external references separate and lets an administrator add the selected fiche', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const reference = {
      isbn13: '9782070612758',
      workId: 'OL42W',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      coverUrl: 'https://covers.openlibrary.org/isbn/9782070612758-M.jpg',
      source: 'OpenLibrary',
    };
    catalogApi.searchReferences.and.returnValue(of({
      generatedAt: '2026-09-12T10:00:00Z',
      query: 'Le Petit Prince',
      items: [reference],
      page: 1,
      pageSize: 20,
    }));
    api.getBooks.and.returnValue(of({generatedAt: '', books: [], totalCount: 0, page: 1, pageSize: 25}));
    api.getBook.and.returnValue(of(catalogueBook({
      isbn13: reference.isbn13,
      quantityAvailable: 4,
    })));
    api.addBook.and.returnValue(of({changed: true, isbn13: reference.isbn13}));

    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.detectChanges();

    const query = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="catalogue-reference-query"]',
    );
    const search = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-reference-search"]',
    );
    expect(query).not.toBeNull();
    expect(search).not.toBeNull();

    fixture.componentInstance.catalogueReferenceQuery = 'Le Petit Prince';
    fixture.detectChanges();
    search!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(catalogApi.searchReferences).toHaveBeenCalledWith('Le Petit Prince', 1, 20);
    expect(fixture.nativeElement.textContent).toContain('Référentiel externe');
    const useReference = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-use-reference"]',
    );
    expect(useReference).not.toBeNull();

    useReference!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const referenceRow = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.catalogue-reference-row',
    );
    expect(referenceRow?.nextElementSibling?.getAttribute('data-testid')).toBe('catalogue-candidate-form');
    expect(fixture.nativeElement.textContent).toContain('Ce livre est déjà dans le fonds');
    expect(fixture.nativeElement.textContent).toContain('4 exemplaires disponibles');
    const quantity = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="catalogue-add-quantity"]',
    );
    const note = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="catalogue-add-note"]',
    );
    const add = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-add-submit"]',
    );
    const decrease = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-add-quantity-decrease"]',
    );
    const increase = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-add-quantity-increase"]',
    );
    expect(quantity).not.toBeNull();
    expect(note).not.toBeNull();
    expect(add).not.toBeNull();
    expect(decrease).not.toBeNull();
    expect(increase).not.toBeNull();

    fixture.componentInstance.catalogueAddQuantity = 2;
    fixture.componentInstance.catalogueAddNote = 'Ajout du don';
    fixture.detectChanges();
    increase!.click();
    decrease!.click();
    expect(fixture.componentInstance.catalogueAddQuantity).toBe(2);
    add!.click();
    await fixture.whenStable();

    expect(api.addBook).toHaveBeenCalledWith('access-token', {
      isbn13: reference.isbn13,
      quantityAvailable: 2,
      note: 'Ajout du don',
      title: reference.title,
      authors: reference.authors,
      publisher: reference.publisher,
      publicationYear: reference.publicationYear,
      physicalFormat: null,
      language: null,
      genre: null,
      coverUrl: reference.coverUrl,
      workId: reference.workId,
    });

  });

  it('shows when the selected bibliographic fiche is not yet in the fonds', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const reference = {
      isbn13: '9782070612758',
      workId: 'OL42W',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      coverUrl: null,
      source: 'OpenLibrary',
    };
    catalogApi.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'Le Petit Prince',
      items: [reference],
      page: 1,
      pageSize: 20,
    }));
    api.getBook.and.returnValue(throwError(() => new HttpErrorResponse({status: 404})));

    fixture.detectChanges();
    await fixture.componentInstance.selectSection('catalogue');
    fixture.componentInstance.catalogueReferenceQuery = 'Le Petit Prince';
    await fixture.componentInstance.searchCatalogueReferences();
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="catalogue-use-reference"]',
    )!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Ce livre n’est pas encore dans le fonds');
  });

  it('renders the two statistics tabs and omits the quality-data screen', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getVolunteerStatistics.and.returnValue(of({
      generatedAt: '2026-09-12T12:00:00Z',
      from: '2026-08-13T12:00:00Z',
      to: '2026-09-12T12:00:00Z',
      fairId: null,
      team: {
        activeVolunteerCount: 2,
        scannedCount: 5916,
        keptCount: 4619,
        rejectedCount: 1297,
        keptRatePercent: 78,
        soldQuantity: 3697,
        soldOfKeptRatePercent: 80,
        sessionCount: 215,
        scanDurationMinutes: 8340,
        cashDurationMinutes: 3240,
        totalDurationMinutes: 11580,
        averageSessionsPerVolunteer: 14.3,
      },
      volunteers: [{
        volunteerId: 'volunteer-id',
        displayName: 'Michel Bonnet',
        roles: ['Tri', 'Caisse'],
        sessionCount: 31,
        scanDurationMinutes: 1230,
        cashDurationMinutes: 0,
        totalDurationMinutes: 1230,
        scannedCount: 985,
        keptCount: 798,
        keptRatePercent: 81,
        soldQuantity: 662,
        waitingQuantity: 20,
        waitingOverYearQuantity: 4,
        flowRatePercent: 98,
        firstActivityAt: '2026-06-01T08:00:00Z',
        lastActivityAt: '2026-09-09T18:00:00Z',
        dominantGenre: 'Romans',
      }],
      monthlyActivity: [],
      renewal: {newCount: 3, regularCount: 12, withdrawingCount: 3, windowDays: 90},
      dominantGenres: [{name: 'Romans', quantity: 2100}],
    } as CatalogAdminVolunteerStatistics));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('statistics');
    await fixture.componentInstance.selectStatisticsTab('volunteers');
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Statistiques par bourse');
    expect(page.textContent).toContain('Statistiques des bénévoles');
    expect(page.textContent).toContain('Michel Bonnet');
    expect(page.textContent).not.toContain('Qualité des données');
    expect(page.textContent).not.toContain('4C');
    const summary = page.querySelector('[data-testid="volunteer-summary"]');
    expect(summary?.textContent).toContain('Ensemble, sur trente jours');
    expect(summary?.textContent).toContain('livres passés sous la douchette par deux personnes.');
    expect(summary?.textContent).toContain('78 % du scanné');
    expect(summary?.textContent).toContain('139 h tri · 54 h caisse');
    expect(summary?.textContent).toContain('14 par personne');
    expect(page.querySelector('.volunteer-stat-grid')).toBeNull();
    expect(page.querySelector('[data-testid="statistics-period"]')).not.toBeNull();
    expect(page.querySelectorAll('.admin-nav-item')).not.toHaveSize(0);
    expect(Array.from(page.querySelectorAll('.admin-nav-item')).map(item => item.textContent?.trim()))
      .not.toContain('Bénévoles');
    expect(api.getVolunteerStatistics).toHaveBeenCalled();
  });

  it('renders the fairs evolution tab with real cross-fair data', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getFairsEvolution.and.returnValue(of({
      generatedAt: '2026-09-12T12:00:00Z',
      from: null,
      to: null,
      fairCount: 2,
      totalSoldQuantity: 250,
      totalRevenue: 1500,
      averageBasket: 6,
      growthSinceFirstPercent: 50,
      seasons: [{season: 'Printemps', averageSoldQuantity: 100, fairCount: 1}],
      fairs: [
        {
          fairId: 'fair-1',
          name: 'Bourse de mars',
          dateStart: '2025-03-01T00:00:00Z',
          dateEnd: '2025-03-01T00:00:00Z',
          soldQuantity: 100,
          revenue: 500,
          averageBasket: 5,
          variationPercent: null,
          daysOpen: 1,
        },
        {
          fairId: 'fair-2',
          name: 'Bourse de septembre',
          dateStart: '2025-09-01T00:00:00Z',
          dateEnd: '2025-09-01T00:00:00Z',
          soldQuantity: 150,
          revenue: 1000,
          averageBasket: 6.67,
          variationPercent: 50,
          daysOpen: 1,
        },
      ],
    } as CatalogAdminFairsEvolution));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('statistics');
    await fixture.componentInstance.selectStatisticsTab('evolution');
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Évolution');
    expect(page.textContent).toContain('Bourse de mars');
    expect(page.textContent).toContain('Bourse de septembre');
    expect(page.textContent).toContain('Printemps');
    expect(page.textContent).toContain('Mars 2025 → septembre 2025');
    expect(page.textContent).toContain('Deux bourses, d’une fois sur l’autre');
    expect(page.querySelectorAll('[data-testid="evolution-chart"] .evolution-bar').length).toBe(2);
    expect(page.querySelector('[data-testid="evolution-export"]')).not.toBeNull();
    expect(api.getFairsEvolution).toHaveBeenCalled();
  });

  it('renders the books (catalogue flow) tab with real funnel data', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getCatalogueFlowStats.and.returnValue(of({
      generatedAt: '2026-09-12T12:00:00Z',
      from: null,
      to: null,
      funnel: {
        scannedCount: 100,
        keptCount: 80,
        keptRatePercent: 80,
        soldCount: 60,
        soldRatePercent: 75,
        dormantCount: 20,
        dormantOverYearCount: 5,
      },
      flowRateByGenre: [{genre: 'Romans', keptQuantity: 40, soldQuantity: 30, flowRatePercent: 75}],
      timeToSellDistribution: [{bucket: '< 1 mois', quantity: 30, sharePercent: 50}],
    } as CatalogAdminCatalogueFlowStats));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('statistics');
    await fixture.componentInstance.selectStatisticsTab('books');
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Les livres');
    expect(page.textContent).toContain('Romans');
    expect(page.textContent).toContain('< 1 mois');
    expect(api.getCatalogueFlowStats).toHaveBeenCalled();
  });

  it('scopes the evolution tab to a single fair from the period picker', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('statistics');
    await fixture.componentInstance.selectStatisticsTab('evolution');
    fixture.detectChanges();

    expect(api.getFairsEvolution.calls.mostRecent().args[3]).toBeUndefined();
    expect(fixture.nativeElement.querySelector('[data-testid="statistics-period-fair"]')).not.toBeNull();

    await fixture.componentInstance.selectStatisticsFair('fair-2');

    expect(fixture.componentInstance.statisticsPeriod).toBe('fair');
    expect(api.getFairsEvolution.calls.mostRecent().args.slice(1)).toEqual([undefined, undefined, 'fair-2']);

    await fixture.componentInstance.selectStatisticsFair('');

    expect(fixture.componentInstance.statisticsPeriod).toBe('30-days');
    expect(api.getFairsEvolution.calls.mostRecent().args[3]).toBeUndefined();
  });

  it('lists every volunteer with their roles in one sortable "Qui a porté quoi" table', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getVolunteerStatistics.and.returnValue(of({
      generatedAt: '2026-09-12T12:00:00Z',
      from: null,
      to: null,
      fairId: null,
      team: {
        activeVolunteerCount: 2,
        scannedCount: 10,
        keptCount: 8,
        rejectedCount: 2,
        keptRatePercent: 80,
        soldQuantity: 5,
        soldOfKeptRatePercent: 62.5,
        sessionCount: 10,
        scanDurationMinutes: 100,
        cashDurationMinutes: 50,
        totalDurationMinutes: 150,
        averageSessionsPerVolunteer: 5,
      },
      volunteers: [
        {
          volunteerId: 'sorter-id',
          displayName: 'Sylvie Rousseau',
          roles: ['Tri'],
          sessionCount: 5,
          scanDurationMinutes: 100,
          cashDurationMinutes: 0,
          totalDurationMinutes: 100,
          scannedCount: 10,
          keptCount: 8,
          keptRatePercent: 80,
          soldQuantity: 5,
          waitingQuantity: 3,
          waitingOverYearQuantity: 0,
          flowRatePercent: 62.5,
          firstActivityAt: null,
          lastActivityAt: null,
          dominantGenre: null,
        },
        {
          volunteerId: 'cashier-id',
          displayName: 'Patrick Noël',
          roles: ['Caisse'],
          sessionCount: 4,
          scanDurationMinutes: 0,
          cashDurationMinutes: 50,
          totalDurationMinutes: 50,
          scannedCount: 0,
          keptCount: 0,
          keptRatePercent: null,
          soldQuantity: 0,
          waitingQuantity: 0,
          waitingOverYearQuantity: 0,
          flowRatePercent: null,
          firstActivityAt: null,
          lastActivityAt: null,
          dominantGenre: null,
        },
      ],
      monthlyActivity: [],
      renewal: {newCount: 0, regularCount: 0, withdrawingCount: 0, windowDays: 90},
      dominantGenres: [],
    } as CatalogAdminVolunteerStatistics));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('statistics');
    await fixture.componentInstance.selectStatisticsTab('volunteers');
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const names = () => Array.from(page.querySelectorAll('.volunteer-contribution-table tbody .volunteer-name'))
      .map(element => element.textContent?.trim());
    expect(names()).toEqual(['Sylvie Rousseau', 'Patrick Noël']);
    expect(page.querySelector('.volunteer-contribution-table')?.textContent).toContain('Caisse');
    expect(page.querySelector('[data-testid="volunteer-contributions"]')?.textContent).toContain('Deux bénévoles actifs');
    expect(page.querySelector('[data-testid="volunteer-export"]')).not.toBeNull();

    fixture.componentInstance.sortVolunteersBy('sessionCount');
    fixture.detectChanges();
    expect(names()).toEqual(['Sylvie Rousseau', 'Patrick Noël']);

    fixture.componentInstance.sortVolunteersBy('sessionCount');
    fixture.detectChanges();
    expect(names()).toEqual(['Patrick Noël', 'Sylvie Rousseau']);
    expect(page.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('Sess.');

    const scatterLabels = Array.from(page.querySelectorAll('.scatter-label')).map(el => el.textContent);
    expect(scatterLabels).toContain('Sylvie Rousseau');
    expect(scatterLabels).toContain('Patrick Noël');
  });

  it('starts the volunteer statistics request while fair options are still loading', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.componentInstance.statisticsTab.set('volunteers');
    const fairsResponse = new Subject<CatalogAdminFairPage>();
    api.getFairs.and.returnValue(fairsResponse);

    const loading = fixture.componentInstance.loadVolunteerStatistics();
    await Promise.resolve();
    await Promise.resolve();
    const statisticsStartedBeforeFairsLoaded = api.getVolunteerStatistics.calls.count() === 1;

    fairsResponse.next({generatedAt: '', fairs: [], totalCount: 0, page: 1, pageSize: 50});
    fairsResponse.complete();
    await loading;

    expect(statisticsStartedBeforeFairsLoaded).toBeTrue();
  });

  it('ignores a statistics response after the user changes tabs', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const staleVolunteerStats = new Subject<CatalogAdminVolunteerStatistics>();

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('statistics');
    api.getVolunteerStatistics.and.returnValue(staleVolunteerStats);

    const volunteerRequest = fixture.componentInstance.selectStatisticsTab('volunteers');
    await Promise.resolve();
    await Promise.resolve();
    expect(api.getVolunteerStatistics).toHaveBeenCalledTimes(1);

    await fixture.componentInstance.selectStatisticsTab('books');
    staleVolunteerStats.next({
      generatedAt: 'stale', from: null, to: null, fairId: null,
      team: {
        activeVolunteerCount: 0, scannedCount: 0, keptCount: 0, rejectedCount: 0,
        keptRatePercent: null, soldQuantity: 0, soldOfKeptRatePercent: null,
        sessionCount: 0, scanDurationMinutes: 0, cashDurationMinutes: 0,
        totalDurationMinutes: 0, averageSessionsPerVolunteer: null,
      },
      volunteers: [], monthlyActivity: [],
      renewal: {newCount: 0, regularCount: 0, withdrawingCount: 0, windowDays: 90},
      dominantGenres: [],
    });
    staleVolunteerStats.complete();
    await volunteerRequest;

    expect(fixture.componentInstance.statisticsTab()).toBe('books');
    expect(fixture.componentInstance.volunteerStatistics()).toBeNull();
    expect(fixture.componentInstance.catalogueFlowStats()).not.toBeNull();
  });

  it('distinguishes fairs with the same name by their dates in the statistics selector', () => {
    fixture.detectChanges();
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.componentInstance.activeSection.set('statistics');
    fixture.componentInstance.fairsPage.set({
      generatedAt: '2026-09-11T10:00:00Z',
      fairs: [
        {
          id: 'fair-october',
          name: 'Bourse aux livres',
          dateStart: '2026-10-10T10:00:00Z',
          dateEnd: '2026-10-10T18:00:00Z',
          isCancelled: false,
          revenue: null,
        },
        {
          id: 'fair-november',
          name: 'Bourse aux livres',
          dateStart: '2026-11-14T10:00:00Z',
          dateEnd: '2026-11-14T18:00:00Z',
          isCancelled: false,
          revenue: null,
        },
      ],
      totalCount: 2,
      page: 1,
      pageSize: 50,
    });
    fixture.detectChanges();

    const options = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLOptionElement>('select[name="fairId"] option'),
    ).map(option => option.textContent?.trim() ?? '');

    expect(options[1]).toContain(fixture.componentInstance.formatDate('2026-10-10T10:00:00Z'));
    expect(options[2]).toContain(fixture.componentInstance.formatDate('2026-11-14T10:00:00Z'));
    expect(options[1]).not.toBe(options[2]);
  });

  it('loads the accounts and roles workspace from the typed Entra accounts endpoint', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getAdminAccounts.and.returnValue(of({
      generatedAt: '2026-09-04T12:00:00Z',
      accounts: [{
        externalId: 'volunteer-id',
        email: 'volunteer@example.test',
        displayName: 'Bénévole Test',
        accountEnabled: true,
        createdAt: '2026-09-01T10:00:00Z',
        roles: ['Tri', 'LivresRares'],
      }],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    } as CatalogAdminAccountPage));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.detectChanges();

    expect(api.getAdminAccounts).toHaveBeenCalledWith('access-token', {search: undefined, page: 1, pageSize: 25});
    expect(fixture.nativeElement.textContent).toContain('Comptes & rôles');
    expect(fixture.nativeElement.textContent).toContain('Bénévoles.');
    expect(fixture.nativeElement.textContent).toContain('Bénévole Test');
    expect(fixture.nativeElement.textContent).toContain('Tri');
    const rareRoleChip = (fixture.nativeElement as HTMLElement).querySelector('.role-chip-rare');
    expect(rareRoleChip?.textContent).toContain('Livres rares');
  });

  it('offers Livres rares when assigning account roles', () => {
    expect(fixture.componentInstance.accountRoleOptions).toEqual(jasmine.arrayContaining([
      {value: 'LivresRares', label: 'Livres rares'},
    ]));
  });

  it('shows the matching passage details before the administrator confirms', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.lookupCheckoutPassage.and.returnValue(of({
      id: '3f2a9c1b-0000-0000-0000-000000000001',
      occurredAt: '2026-09-14T15:00:00Z',
      lineCount: 2,
      displayLabel: 'Camille',
    }));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.componentInstance.checkoutPassageReference = '3F2A9C1B';

    await fixture.componentInstance.lookupCheckoutPassage();
    fixture.detectChanges();

    expect(api.lookupCheckoutPassage).toHaveBeenCalledWith('access-token', '3F2A9C1B');
    const details = fixture.nativeElement.querySelector('[data-testid="checkout-passage-details"]') as HTMLElement;
    expect(details.textContent).toContain('Camille');
    expect(details.textContent).toContain('2 lignes');
    expect(details.textContent).toContain(fixture.componentInstance.formatDate('2026-09-14T15:00:00Z'));
  });

  it('requires a reason and asks before dissociating the selected passage', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.componentInstance.checkoutPassageLookup.set({
      id: '3f2a9c1b-0000-0000-0000-000000000001',
      occurredAt: '2026-09-14T15:00:00Z',
      lineCount: 2,
      displayLabel: 'Camille',
    });
    fixture.componentInstance.checkoutPassageReason = 'Correction de carte';
    const nativeConfirm = spyOn(window, 'confirm').and.returnValue(true);

    await fixture.componentInstance.dissociateCheckoutPassage();

    expect(nativeConfirm).toHaveBeenCalled();
    expect(api.dissociateCheckoutPassage).toHaveBeenCalledWith(
      'access-token',
      '3f2a9c1b-0000-0000-0000-000000000001',
      'Correction de carte',
    );
    expect(fixture.componentInstance.checkoutPassageLookup()).toBeNull();
  });

  it('creates a volunteer account with separate first and last names', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.createAdminAccount.and.returnValue(of({
      externalId: 'created-account-id',
      email: 'marie@example.test',
      displayName: 'Marie Tri',
      accountEnabled: true,
      createdAt: '2026-09-16T10:00:00Z',
      roles: ['Tri'],
    }));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.componentInstance.showCreateAccount.set(true);
    fixture.detectChanges();

    const form = (fixture.nativeElement as HTMLElement).querySelector<HTMLFormElement>('.account-create-card');
    expect(form).not.toBeNull();
    expect(form?.textContent).toContain('Prénom');
    expect(form?.textContent).toContain('Nom');
    expect(form?.textContent).not.toContain('Nom affiché');

    expect(form?.querySelector<HTMLInputElement>('[name="accountFirstName"]')).not.toBeNull();
    expect(form?.querySelector<HTMLInputElement>('[name="accountLastName"]')).not.toBeNull();
    Object.assign(fixture.componentInstance.createAccountForm, {
      firstName: 'Marie',
      lastName: 'Tri',
      email: 'marie@example.test',
      temporaryPassword: 'Temporaire1!',
    });
    fixture.componentInstance.toggleCreateRole('Tri');
    await fixture.whenStable();

    await fixture.componentInstance.createAccount();

    expect(api.createAdminAccount).toHaveBeenCalledWith('access-token', {
      email: 'marie@example.test',
      firstName: 'Marie',
      lastName: 'Tri',
      temporaryPassword: 'Temporaire1!',
      roles: ['Tri'],
    });
    expect(fixture.componentInstance.showCreateAccount()).toBeFalse();
  });

  it('shows the temporary password policy and rejects a password with too few categories locally', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.componentInstance.showCreateAccount.set(true);
    Object.assign(fixture.componentInstance.createAccountForm, {
      email: 'marie@example.test',
      firstName: 'Marie',
      lastName: 'Tri',
      temporaryPassword: 'abcdef12',
      roles: ['Tri'],
    });
    fixture.detectChanges();

    const form = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.account-create-card');
    expect(form?.textContent).toContain('8 à 256 caractères');
    expect(form?.textContent).toContain('au moins 3 des 4 catégories');

    await fixture.componentInstance.createAccount();
    fixture.detectChanges();

    expect(api.createAdminAccount).not.toHaveBeenCalled();
    expect(fixture.componentInstance.errorMessage()).toContain('au moins 3 des 4 catégories');
    expect(form?.querySelector('#account-password-error')?.textContent).toContain('au moins 3 des 4 catégories');
  });

  it('displays the Entra password policy detail returned by account creation', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const detail = 'Le mot de passe temporaire ne respecte pas la politique Microsoft Entra. Choisissez un autre mot de passe.';
    api.createAdminAccount.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400,
      error: {detail, status: 400},
    })));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.componentInstance.showCreateAccount.set(true);
    Object.assign(fixture.componentInstance.createAccountForm, {
      email: 'marie@example.test',
      firstName: 'Marie',
      lastName: 'Tri',
      temporaryPassword: 'Abcdef1!',
      roles: ['Tri'],
    });

    await fixture.componentInstance.createAccount();

    expect(fixture.componentInstance.errorMessage()).toBe(detail);
  });

  it('offers volunteer and site-member subtabs in the accounts workspace', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.detectChanges();

    const tabs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[data-testid="accounts-subtab"]'),
    );
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Bénévoles', 'Membres du site']);
    expect(tabs[0].classList.contains('active')).toBeTrue();

    tabs[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.accountsTab()).toBe('members');
    expect(fixture.nativeElement.querySelector('[data-testid="members-workspace"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Membres du site.');
  });

  it('opens a member sheet modal with actions and removes the old support notice', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const detail = memberDetail();
    api.getMembers.and.returnValue(of({
      generatedAt: '',
      members: [detail.member],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    } as CatalogAdminMemberPage));
    api.getMember.and.returnValue(of(detail));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    await fixture.componentInstance.selectAccountsTab('members');
    fixture.detectChanges();

    const detailButton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="member-detail-member-id"]');
    expect(detailButton).not.toBeNull();
    detailButton?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="member-detail-modal"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.textContent).toContain('Membre Test');
    expect(dialog?.textContent).toContain('Le Petit Prince');
    expect(fixture.nativeElement.textContent).not.toContain('Consulter la liste de recherche d’un membre sert au support');
  });

  it('labels rare watchlist targets and rare alert history explicitly in the member sheet', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const detail = memberDetail();
    detail.watchlist = [{
      id: 'rare-watchlist-item',
      scope: 'RareBook',
      workId: null,
      isbn13: null,
      title: null,
      authors: null,
      quantityAvailable: 1,
      quantityAnnounced: 0,
      addedAt: '2026-09-17T09:00:00Z',
      lastAlertAt: null,
      rareBookId: 'rare-1',
    }];
    detail.alerts = [{
      id: 'rare-alert',
      isbn13: null,
      title: null,
      sentAt: '2026-09-17T10:00:00Z',
      outboxMessageId: null,
      rareBookId: 'rare-1',
    }] as unknown as typeof detail.alerts;
    api.getMembers.and.returnValue(of({
      generatedAt: '',
      members: [detail.member],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    } as CatalogAdminMemberPage));
    api.getMember.and.returnValue(of(detail));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    await fixture.componentInstance.selectAccountsTab('members');
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="member-detail-member-id"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="member-detail-modal"]');
    expect(dialog?.textContent).toContain('Livre rare suivi');
    expect(dialog?.textContent).toContain('Alerte livre rare');
  });

  it('deletes the member identity through the admin endpoint after modal confirmation', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const detail = memberDetail();
    api.getMember.and.returnValue(of(detail));
    api.deleteMember.and.returnValue(of({
      memberId: detail.member.id,
      alertStatus: 'Deleted',
      changed: true,
      deletionCompleted: true,
    } as CatalogAdminMemberOperation));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.openMember(detail.member.id);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="member-delete"]')?.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="member-delete-confirmation"]')).not.toBeNull();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="member-delete-confirm"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.deleteMember).toHaveBeenCalledWith('access-token', detail.member.id);
    expect(fixture.componentInstance.successMessage()).toContain('Entra');
    expect(fixture.componentInstance.selectedMember()).toBeNull();
  });

  it('enables and disables a volunteer account through the Entra status endpoint', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    const volunteer: CatalogAdminAccount = {
      externalId: 'volunteer-id',
      email: 'volunteer@example.test',
      displayName: 'Bénévole Test',
      accountEnabled: true,
      createdAt: '2026-09-01T10:00:00Z',
      roles: ['Tri'],
    };
    api.getAdminAccounts.and.returnValue(of({
      generatedAt: '',
      accounts: [volunteer],
      totalCount: 1,
      page: 1,
      pageSize: 25,
    } as CatalogAdminAccountPage));
    api.updateAdminAccountStatus.and.returnValue(of({...volunteer, accountEnabled: false}));
    spyOn(window, 'confirm').and.returnValue(true);

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.detectChanges();

    const toggle = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="account-status-volunteer-id"]');
    expect(toggle).not.toBeNull();
    expect(toggle?.disabled).toBeFalse();
    toggle?.click();
    await fixture.whenStable();

    expect(api.updateAdminAccountStatus).toHaveBeenCalledWith('access-token', 'volunteer-id', false);
    expect(fixture.componentInstance.successMessage()).toContain('désactivé');
  });

  it('keeps the accounts workspace readable when the Entra directory is unavailable', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    api.getAdminAccounts.and.returnValue(throwError(() => new HttpErrorResponse({status: 503})));

    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    await fixture.componentInstance.selectSection('accounts');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.admin-status-error')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="account-directory-notice"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('répertoire des comptes Entra');
    expect(api.getMembers).toHaveBeenCalled();
  });

  it('uses the scan-authoritative verdict defaults in the administrator form', () => {
    expect(fixture.componentInstance.settingsForm.duplicateThreshold).toBe(5);
    expect(fixture.componentInstance.settingsForm.demandSalesThreshold).toBe(1);
  });

  it('explains when the signed-in account lacks the administration role', async () => {
    auth.account.set(account('Volunteer'));
    auth.isAdministrator.set(false);
    auth.isRareBookManager.set(false);
    auth.isAuthenticated.set(true);
    api.getDeadStock.and.returnValue(throwError(() => new HttpErrorResponse({status: 403})));
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('ne possède pas les droits d’administration');
  });

  it('explains when the token must be renewed interactively', async () => {
    auth.account.set(account('Administrator'));
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.rejectWith(new CatalogAuthenticationRedirectStartedError());
    fixture.detectChanges();
    await fixture.componentInstance.initialize();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Redirection vers Microsoft');
    expect(fixture.nativeElement.textContent).not.toContain('L’opération n’a pas pu être effectuée');
  });

  it('exports a valid CSV with escaped book fields', () => {
    const csv = toDeadStockCsv({
      ...response,
      books: [{
        ...response.books[0],
        title: 'Livre, "rare"',
        authors: 'Autrice\nAuteur',
      }],
    });

    expect(csv).toContain('ISBN;Titre;Auteur;Éditeur;Année;Genre;Exemplaires;Disponible depuis');
    expect(csv).toContain('9782070408504;"Livre, ""rare""";"Autrice\nAuteur";Gallimard;1999;Jeunesse;7;2025-01-12T10:00:00Z');
  });

  it('neutralizes spreadsheet formula prefixes in exported metadata', () => {
    const csv = toDeadStockCsv({
      ...response,
      books: [{...response.books[0], title: '=HYPERLINK("https://example.test")'}],
    });

    expect(csv).toContain(`;"'=HYPERLINK(""https://example.test"")"`);
  });
});
