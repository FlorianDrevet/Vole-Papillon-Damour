import {HttpErrorResponse} from '@angular/common/http';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ChangeDetectorRef, Component, DestroyRef, signal, WritableSignal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Router} from '@angular/router';
import {defer, of, Subject, throwError} from 'rxjs';

import {DesignSystemModule} from '@vpd/ui';
import {BookMetadata} from './book-metadata.model';
import {BookMetadataService} from './book-metadata.service';
import {BookPhoto} from './book-photo.model';
import {BookPhotoService} from './book-photo.service';
import {CameraScannerService} from './camera-scanner.service';
import {ScannerComponent} from './scanner.component';
import {ScanAuthService} from '../auth/scan-auth.service';
import {MediaScanService} from '../media/media-scan.service';
import {
  LocalScanResult,
  ScanAssociationSettings,
  ScanCatalogLookupResponse,
  ScanLocalStoreError,
  ScanNextBookFair,
  ScanRareBook,
  ScanRareSaleOutboxEntry,
  ScanSaleOutboxEntry,
  ScanSessionSnapshot,
} from '../offline/scan-offline.model';
import {ScanSyncService} from '../offline/scan-sync.service';
import {ScanStatusBarComponent} from '../offline/scan-status-bar.component';
import {ScanRecoveryComponent} from '../offline/scan-recovery.component';
import {ScanStatusService} from '../offline/scan-status.service';
import {ScanCatalogLookupService} from '../offline/scan-catalog-lookup.service';
import {ScanTelemetryService} from '../offline/scan-telemetry.service';
import {ScanWorkflowService} from '../offline/scan-workflow.service';
import {ScanManualRequestService} from '../offline/scan-manual-request.service';
import {ScanRareCashService} from '../offline/scan-rare-cash.service';
import {ScanPassageAssociationService, ScanPassageAssociationState} from '../offline/scan-passage-association.service';
import {ScanConfirmationService} from '../scan-confirmation.service';
import {ScanSessionSummaryService} from '../scan-session-summary.service';

@Component({
  selector: 'app-scan-update-control',
  template: '',
  standalone: false,
})
class ScanUpdateControlStubComponent {}

describe('ScannerComponent', () => {
  let fixture: ComponentFixture<ScannerComponent>;
  let component: ScannerComponent;
  let router: jasmine.SpyObj<Router>;
  let metadataService: jasmine.SpyObj<BookMetadataService>;
  let bookPhotoService: jasmine.SpyObj<BookPhotoService>;
  let cameraService: jasmine.SpyObj<CameraScannerService>;
  let confirmDialog: jasmine.Spy;
  let sessionSummary: ScanSessionSummaryService;
  let rareCash: jasmine.SpyObj<ScanRareCashService>;
  let catalogLookup: jasmine.SpyObj<ScanCatalogLookupService>;
  let manualRequestService: jasmine.SpyObj<ScanManualRequestService>;
  let passageAssociation: ScanPassageAssociationService;
  let passageState: WritableSignal<ScanPassageAssociationState>;
  let commitPassageAssociation: jasmine.Spy;

  beforeEach(async () => {
    metadataService = jasmine.createSpyObj<BookMetadataService>('BookMetadataService', ['getMetadata']);
    bookPhotoService = jasmine.createSpyObj<BookPhotoService>('BookPhotoService', ['getPhotos', 'uploadPhoto']);
    bookPhotoService.getPhotos.and.returnValue(of([]));
    bookPhotoService.uploadPhoto.and.returnValue(of({
      id: 'photo-1',
      url: 'https://images.example.test/photo-1.jpg',
      position: 0,
      contentType: 'image/jpeg',
    }));
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    router.navigateByUrl.and.resolveTo(true);
    cameraService = jasmine.createSpyObj<CameraScannerService>('CameraScannerService', ['start', 'scanFile']);
    const confirmation = jasmine.createSpyObj<ScanConfirmationService>(
      'ScanConfirmationService',
      ['confirm'],
    );
    confirmation.confirm.and.resolveTo(true);
    confirmDialog = confirmation.confirm;
    rareCash = jasmine.createSpyObj<ScanRareCashService>('ScanRareCashService', [
      'listAvailable',
      'findByIsbn',
      'findAvailableByIsbn',
      'mergeCatalogLookup',
      'recordSales',
      'cancelSale',
    ]);
    rareCash.listAvailable.and.resolveTo([]);
    rareCash.findByIsbn.and.resolveTo(null);
    rareCash.findAvailableByIsbn.and.resolveTo(null);
    rareCash.mergeCatalogLookup.and.resolveTo(null);
    rareCash.recordSales.and.resolveTo([]);
    rareCash.cancelSale.and.resolveTo('local');
    manualRequestService = jasmine.createSpyObj<ScanManualRequestService>(
      'ScanManualRequestService',
      ['lookup'],
    );
    manualRequestService.lookup.and.resolveTo({state: 'none'});
    catalogLookup = jasmine.createSpyObj<ScanCatalogLookupService>(
      'ScanCatalogLookupService',
      ['lookup', 'notifyOnline'],
    );
    catalogLookup.lookup.and.resolveTo({kind: 'unavailable', reason: 'offline'});

    passageState = signal<ScanPassageAssociationState>({kind: 'anonymous'});
    const associationDouble = {
      state: passageState,
      startAssociation: jasmine.createSpy('startAssociation').and.callFake(() => {
        passageState.set({kind: 'resolving'});
      }),
      submitCredential: jasmine.createSpy('submitCredential').and.resolveTo(),
      clear: jasmine.createSpy('clear').and.callFake(() => {
        passageState.set({kind: 'anonymous'});
      }),
      commit: jasmine.createSpy('commit').and.resolveTo(true),
    };
    commitPassageAssociation = associationDouble.commit;
    passageAssociation = associationDouble as unknown as ScanPassageAssociationService;

    await TestBed.configureTestingModule({
      declarations: [ScannerComponent, ScanStatusBarComponent, ScanRecoveryComponent, ScanUpdateControlStubComponent],
      imports: [CommonModule, FormsModule, DesignSystemModule],
      providers: [
        {provide: Router, useValue: router},
        {provide: BookMetadataService, useValue: metadataService},
        {provide: BookPhotoService, useValue: bookPhotoService},
        {provide: CameraScannerService, useValue: cameraService},
        {provide: ScanAuthService, useValue: null},
        {provide: MediaScanService, useValue: null},
        {provide: ScanSyncService, useValue: null},
        ScanStatusService,
        {provide: ScanWorkflowService, useValue: null},
        {provide: ScanRareCashService, useValue: rareCash},
        {provide: ScanManualRequestService, useValue: manualRequestService},
        {provide: ScanCatalogLookupService, useValue: catalogLookup},
        {provide: ScanPassageAssociationService, useValue: passageAssociation},
        {provide: ScanConfirmationService, useValue: confirmation},
        ScanSessionSummaryService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ScannerComponent);
    component = fixture.componentInstance;
    sessionSummary = TestBed.inject(ScanSessionSummaryService);
    fixture.detectChanges();
  });

  it('normalizes a valid ISBN before requesting metadata', async () => {
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(of(metadata));
    component.isbnInput = '0-306-40615-2';

    await component.lookup(component.isbnInput, 'tri');

    expect(metadataService.getMetadata).toHaveBeenCalledOnceWith('9780306406157');
    expect(component.metadata).toEqual(metadata);
    expect(component.errorMessage).toBeNull();
  });

  it('looks up a manual requester in parallel and overrides a missing local catalog verdict', async () => {
    const candidate = {
      requestId: 'request-1',
      firstName: 'Camille',
      lastName: 'DUPONT',
      phone: '0612345678',
    };
    metadataService.getMetadata.and.returnValue(of(createMetadata()));
    manualRequestService.lookup.and.resolveTo({state: 'found', candidate});
    component.isOnline = true;

    await component.lookup('9782070363735', 'tri');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(manualRequestService.lookup).toHaveBeenCalledOnceWith('9782070363735', true);
    expect(component.activeVerdictKey).toBe('ManualRequest');
    expect(component.verdictTitle).toBe('À mettre de côté');
    expect(fixture.nativeElement.textContent).toContain('Demande manuelle');
    expect(fixture.nativeElement.textContent).toContain('Camille DUPONT');
    expect(fixture.nativeElement.textContent).toContain('06 12 34 56 78');
  });

  it('shows loading and administrator fallback details for a cached manual request', () => {
    const manualFixture = TestBed.createComponent(ScannerComponent);
    const manualComponent = manualFixture.componentInstance;
    const result = createLocalScanResult();
    result.entry.verdict = 'ManualRequest';
    result.verdict.verdict = 'ManualRequest';
    result.verdict.isRare = true;
    manualComponent.localScan = result;
    manualComponent.manualRequestLookup = {state: 'loading'};
    manualFixture.detectChanges();

    expect(manualFixture.nativeElement.textContent).toContain('À mettre de côté');
    expect(manualFixture.nativeElement.textContent).toContain('Chargement des coordonnées…');
    expect(manualFixture.nativeElement.querySelector('[data-testid="manual-request-contact-skeleton"]')).not.toBeNull();
    expect(manualFixture.nativeElement.textContent).toContain('Fiche livre rare liée');
    manualFixture.destroy();
  });

  it('shows the administrator fallback and set-aside action while offline', () => {
    const manualFixture = TestBed.createComponent(ScannerComponent);
    const manualComponent = manualFixture.componentInstance;
    const result = createLocalScanResult();
    result.entry.verdict = 'ManualRequest';
    result.verdict.verdict = 'ManualRequest';
    manualComponent.isOnline = false;
    manualComponent.localScan = result;
    manualComponent.manualRequestLookup = {state: 'unavailable'};
    manualFixture.detectChanges();

    expect(manualFixture.nativeElement.textContent).toContain('Coordonnées dans l’administration');
    expect(manualFixture.nativeElement.textContent).toContain('Administration → Demandes manuelles');
    expect(manualFixture.nativeElement.querySelector('.decision-reject')?.textContent).toContain('Jeter');
    expect(manualFixture.nativeElement.textContent).not.toContain('Scanner le suivant vaut');
    expect(manualFixture.nativeElement.querySelector('.decision-keep')?.textContent).toContain('Mettre de côté');
    manualFixture.destroy();
  });

  it('shows other editions and explains a duplicate verdict across the whole work', () => {
    const otherFixture = TestBed.createComponent(ScannerComponent);
    const otherComponent = otherFixture.componentInstance;
    const result = createLocalScanResult();
    result.verdict.verdict = 'TooMany';
    result.verdict.totalKnownQuantity = 3;
    (result.verdict as unknown as {otherEditions: unknown[]}).otherEditions = [{
      isbn13: '9782070612758',
      publisher: 'Gallimard',
      publicationYear: 1998,
      quantity: 2,
      strong: true,
    }, {
      isbn13: '9782070412083',
      publisher: null,
      publicationYear: null,
      quantity: 1,
      strong: false,
    }];
    otherComponent.localScan = result;
    otherFixture.detectChanges();

    expect(otherComponent.verdictSummary).toBe('Déjà 3 exemplaires de cette œuvre · toutes éditions');
    expect(otherFixture.nativeElement.textContent).toContain('Autre édition déjà à la bourse');
    expect(otherFixture.nativeElement.textContent).toContain('Gallimard · 1998');
    expect(otherFixture.nativeElement.textContent).toContain('2 exemplaires');
    expect(otherFixture.nativeElement.textContent).toContain('Édition inconnue');
    expect(otherFixture.nativeElement.textContent).toContain('Même titre et même auteur — à vérifier');
    otherFixture.destroy();
  });

  it('promotes a related edition into the first-copy verdict banner', () => {
    const otherFixture = TestBed.createComponent(ScannerComponent);
    const otherComponent = otherFixture.componentInstance;
    const result = createLocalScanResult();
    (result.verdict as unknown as {otherEditions: unknown[]}).otherEditions = [{
      isbn13: '9782702159637',
      publisher: 'Calmann-Lévy',
      publicationYear: 2017,
      quantity: 1,
      strong: false,
    }];
    otherComponent.localScan = result;
    otherFixture.detectChanges();

    const banner = otherFixture.nativeElement.querySelector('.verdict-card');
    expect(banner.classList).toContain('verdict-card-other-edition');
    expect(banner.querySelector('#verdict-title')?.textContent).toContain('Autre édition déjà à la bourse aux livres');
    expect(banner.textContent).toContain('Une édition proche a été trouvée ; la correspondance reste à vérifier.');
    expect(banner.textContent).not.toContain('Ce titre n’est pas encore au catalogue');
    expect(banner.querySelector('[data-testid="other-editions"]')).not.toBeNull();
    expect(banner.textContent).toContain('Calmann-Lévy · 2017');
    expect(banner.textContent).toContain('Même titre et même auteur — à vérifier');
    expect(otherFixture.nativeElement.querySelector('.tri-result > [data-testid="other-editions"]')).toBeNull();
    otherFixture.destroy();
  });

  it('places the compact label reprint action beside the ISBN', () => {
    const printFixture = TestBed.createComponent(ScannerComponent);
    const printComponent = printFixture.componentInstance;
    const result = createLocalScanResult();
    printComponent.localScan = result;
    printComponent.isbnInput = result.entry.isbn13;
    printFixture.detectChanges();

    const button = printFixture.nativeElement.querySelector('[data-zone="E4-bouton-reimprimer-isbn"]');
    expect(button.getAttribute('aria-label')).toBe('Réimprimer l’étiquette ISBN');
    expect(button.querySelector('svg')).not.toBeNull();
    expect(button.closest('.book-isbn-row')).not.toBeNull();
    expect(getComputedStyle(button).position).toBe('absolute');
    expect(printFixture.nativeElement.querySelector('.reprint-isbn')).toBeNull();
    printFixture.destroy();
  });

  it('adds sibling editions when later metadata arrives without changing the recorded verdict', async () => {
    const localResult = createLocalScanResult();
    const workflow = {
      recordScan: jasmine.createSpy('recordScan').and.resolveTo(localResult),
      cacheMetadata: jasmine.createSpy('cacheMetadata').and.resolveTo(),
      getSiblingEditions: jasmine.createSpy('getSiblingEditions').and.resolveTo([{
        isbn13: '9782070612758',
        publisher: 'Gallimard',
        publicationYear: 1998,
        quantity: 2,
        strong: false,
      }]),
      getSession: jasmine.createSpy('getSession').and.resolveTo(null),
      getOutboxCounts: jasmine.createSpy('getOutboxCounts'),
      getSettings: jasmine.createSpy('getSettings').and.resolveTo(null),
      getCatalogSyncState: jasmine.createSpy('getCatalogSyncState').and.resolveTo(null),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    metadataService.getMetadata.and.returnValue(of(createMetadata('Les Misérables')));

    await component.lookup('9782070409228', 'tri');
    await fixture.whenStable();
    fixture.detectChanges();

    const verdict = component.activeVerdict as unknown as {
      verdict: string;
      otherEditions?: Array<{strong: boolean}>;
    };
    expect(verdict.verdict).toBe('FirstCopy');
    expect(verdict.otherEditions).toEqual([jasmine.objectContaining({strong: false})]);
  });

  it('does not look up manual requester contacts in cash mode', async () => {
    metadataService.getMetadata.and.returnValue(of(createMetadata()));
    component.screen = 'cash';

    await component.lookup('9782070363735', 'cash');

    expect(manualRequestService.lookup).not.toHaveBeenCalled();
  });

  it('passes a complete server projection to triage and skips the local sibling scan', async () => {
    const result = createLocalScanResult();
    result.catalogSource = 'server';
    result.relatedEditionsComplete = true;
    const projection = createLookupResponse();
    const workflow = {
      recordScan: jasmine.createSpy('recordScan').and.resolveTo(result),
      cacheMetadata: jasmine.createSpy('cacheMetadata').and.resolveTo(),
      getSiblingEditions: jasmine.createSpy('getSiblingEditions').and.resolveTo([]),
      getSession: jasmine.createSpy('getSession').and.resolveTo(null),
      getOutboxCounts: jasmine.createSpy('getOutboxCounts'),
      getSettings: jasmine.createSpy('getSettings').and.resolveTo(null),
      getCatalogSyncState: jasmine.createSpy('getCatalogSyncState').and.resolveTo(null),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    metadataService.getMetadata.and.returnValue(of(createMetadata()));
    catalogLookup.lookup.and.resolveTo({kind: 'success', response: projection});

    await component.lookup('9782070363735', 'tri');
    await fixture.whenStable();

    expect(workflow.recordScan).toHaveBeenCalledWith(
      '9782070363735',
      jasmine.any(Date),
      projection,
    );
    expect(workflow.getSiblingEditions).not.toHaveBeenCalled();
  });

  it('uses the online rare book and keeps its server id for durable cash checkout', async () => {
    const projection = createLookupResponse({
      rareBook: {
        id: 'rare-server-1',
        isbn13: '9782070363735',
        internalCode: '2000000000015',
        title: 'Livre rare',
        authorMention: 'Auteur',
        price: 60,
        condition: 'Très bon état',
        shortDescription: null,
        thumbnail: null,
        isAvailable: true,
        updatedAt: '2026-09-04T08:00:00.000Z',
      },
    });
    const rareBook = createRareBook({
      serverId: 'rare-server-1',
      isbn13: '9782070363735',
      internalCode: '2000000000015',
      title: 'Livre rare',
    });
    const workflow = {
      getCatalogBook: jasmine.createSpy('getCatalogBook').and.resolveTo(null),
      applyOnlineCatalogLookup: jasmine.createSpy('applyOnlineCatalogLookup').and.resolveTo('applied'),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    rareCash.mergeCatalogLookup.and.resolveTo(rareBook);
    catalogLookup.lookup.and.resolveTo({kind: 'success', response: projection});

    await component.lookup('2000000000015', 'cash');

    expect(workflow.applyOnlineCatalogLookup).toHaveBeenCalledOnceWith('2000000000015', projection);
    expect(workflow.getCatalogBook).not.toHaveBeenCalled();
    expect(rareCash.mergeCatalogLookup).toHaveBeenCalledOnceWith(
      '2000000000015',
      projection.generatedAt,
      projection.rareBook,
    );
    expect(component.cashItems).toEqual([
      jasmine.objectContaining({rareBookId: 'rare-server-1', title: 'Livre rare'}),
    ]);
  });

  it('does not sell a server-sold rare book when a local update is pending', async () => {
    const projection = createLookupResponse({
      rareBook: {
        id: 'rare-server-1',
        isbn13: '9782070363735',
        internalCode: '2000000000015',
        title: 'Livre rare',
        authorMention: 'Auteur',
        price: 60,
        condition: 'Très bon état',
        shortDescription: null,
        thumbnail: null,
        isAvailable: false,
        updatedAt: '2026-09-04T08:00:00.000Z',
      },
    });
    const workflow = {
      applyOnlineCatalogLookup: jasmine.createSpy('applyOnlineCatalogLookup').and.resolveTo('applied'),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    rareCash.mergeCatalogLookup.and.resolveTo(createRareBook({syncStatus: 'PendingUpdate'}));
    catalogLookup.lookup.and.resolveTo({kind: 'success', response: projection});

    await component.lookup('2000000000015', 'cash');

    expect(rareCash.mergeCatalogLookup).toHaveBeenCalledOnceWith(
      '2000000000015',
      projection.generatedAt,
      projection.rareBook,
    );
    expect(component.cashItems).toEqual([]);
    expect(component.cashMessage).toContain('n’est plus disponible');
  });

  it('keeps a successful server absence authoritative instead of reading a stale local cash book', async () => {
    const projection = createLookupResponse({book: null, rareBook: null});
    const workflow = {
      getCatalogBook: jasmine.createSpy('getCatalogBook').and.resolveTo({
        isbn13: '9782070363735',
        title: 'Ancienne fiche',
      }),
      applyOnlineCatalogLookup: jasmine.createSpy('applyOnlineCatalogLookup').and.resolveTo('applied'),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    catalogLookup.lookup.and.resolveTo({kind: 'success', response: projection});

    await component.lookup('9782070363735', 'cash');

    expect(workflow.getCatalogBook).not.toHaveBeenCalled();
    expect(component.cashItems[0].title).toBe('ISBN 9782070363735');
  });

  it('shows the storage error and leaves checkout empty when applying the online projection fails', async () => {
    const workflow = {
      getCatalogSyncState: jasmine.createSpy('getCatalogSyncState').and.resolveTo(null),
      applyOnlineCatalogLookup: jasmine.createSpy('applyOnlineCatalogLookup')
        .and.rejectWith(new Error('IndexedDB transaction failed.')),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    catalogLookup.lookup.and.resolveTo({kind: 'success', response: createLookupResponse()});

    await component.lookup('9782070363735', 'cash');

    expect(component.isLoading).toBeFalse();
    expect(component.cashItems).toEqual([]);
    expect(component.storageAlert?.level).toBe('critical');
    expect(component.storageAlert?.message).toContain('catalogue local');
  });

  it('aborts lookup after an authorization response without creating a local gesture or cash line', async () => {
    const workflow = {
      recordScan: jasmine.createSpy('recordScan').and.resolveTo(createLocalScanResult()),
      getCatalogBook: jasmine.createSpy('getCatalogBook').and.resolveTo(null),
      applyOnlineCatalogLookup: jasmine.createSpy('applyOnlineCatalogLookup').and.resolveTo('applied'),
    };
    Object.defineProperty(component, 'scanWorkflow', {value: workflow});
    catalogLookup.lookup.and.resolveTo({kind: 'authorization'});
    const auth = jasmine.createSpyObj<ScanAuthService>('ScanAuthService', [
      'handleServerAuthorizationFailure',
    ]);
    Object.defineProperty(component, 'scanAuth', {value: auth});

    await component.lookup('9782070363735', 'tri');
    await component.lookup('9782070363735', 'cash');

    expect(auth.handleServerAuthorizationFailure).toHaveBeenCalledTimes(2);
    expect(workflow.recordScan).not.toHaveBeenCalled();
    expect(workflow.applyOnlineCatalogLookup).not.toHaveBeenCalled();
    expect(workflow.getCatalogBook).not.toHaveBeenCalled();
    expect(component.cashItems).toEqual([]);
  });

  it('clears the lookup cooldown when the browser reconnects', () => {
    component.onNetworkOffline();
    expect(component.isOnline).toBeFalse();

    component.onNetworkOnline();

    expect(component.isOnline).toBeTrue();
    expect(catalogLookup.notifyOnline).toHaveBeenCalledOnceWith();
  });

  it('keeps catalog lookups local when the browser is online but authorization is degraded', async () => {
    component.isOnline = true;
    component.authDegraded = true;
    (component as unknown as {canSynchronize: boolean}).canSynchronize = false;

    await component.lookup('9782070363735', 'tri');

    expect(catalogLookup.lookup).toHaveBeenCalledOnceWith('9782070363735', false, true);
    expect(manualRequestService.lookup).toHaveBeenCalledOnceWith('9782070363735', false);
    expect(metadataService.getMetadata).not.toHaveBeenCalled();
  });

  it('subscribes to a login request started from the scanner surface', () => {
    let loginStarted = false;
    const auth = jasmine.createSpyObj<ScanAuthService>('ScanAuthService', ['login']);
    auth.login.and.returnValue(defer(() => {
      loginStarted = true;
      return of(undefined);
    }));

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      null,
      auth,
      null,
    );

    localComponent.login();

    expect(auth.login).toHaveBeenCalledOnceWith();
    expect(loginStarted).toBeTrue();
  });

  it('asks before reconciling a local session owned by another account', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getSession',
      'bindSessionToVolunteer',
    ]);
    workflow.getSession.and.resolveTo(createSession({volunteerId: 'account-a'}));
    const internals = component as unknown as {
      reconcileCurrentAccount: (volunteerId: string) => Promise<void>;
    };
    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = workflow;
    (component as unknown as {localModeReady: boolean}).localModeReady = true;

    await internals.reconcileCurrentAccount('account-b');

    expect(component.accountSwitchPrompt).toBe(
      "Des gestes d'une session précédente sont présents sur cet appareil. Les reprendre sous votre compte, ou les mettre de côté pour un responsable ?",
    );
    expect(workflow.bindSessionToVolunteer).not.toHaveBeenCalled();
  });

  it('rebinds explicitly and returns the set-aside gestures to the active session', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'bindSessionToVolunteer',
      'reattachNeedsReattachToCurrentSession',
      'getSession',
      'getSessionCounts',
      'getOutboxCounts',
      'getSettings',
      'getCatalogSyncState',
    ]);
    const session = createSession({volunteerId: 'account-b'});
    workflow.bindSessionToVolunteer.and.resolveTo();
    workflow.reattachNeedsReattachToCurrentSession.and.resolveTo(2);
    workflow.getSession.and.resolveTo(session);
    workflow.getSessionCounts.and.resolveTo({
      scannedCount: 0,
      keptCount: 0,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    });
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 0});
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    const internals = component as unknown as {
      accountSwitchAccountId: string | null;
    };
    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = workflow;
    internals.accountSwitchAccountId = 'account-b';
    component.accountSwitchPrompt = "Des gestes d'une session précédente sont présents sur cet appareil. Les reprendre sous votre compte, ou les mettre de côté pour un responsable ?";

    await component.resumeAccountSwitch();

    expect(workflow.bindSessionToVolunteer).toHaveBeenCalledOnceWith('account-b', true);
    expect(workflow.reattachNeedsReattachToCurrentSession).toHaveBeenCalledOnceWith();
    expect(component.accountSwitchPrompt).toBeNull();
  });

  it('sets the previous session aside explicitly before allowing a new account session', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'setAsideCurrentSessionForOtherVolunteer',
      'clearSession',
    ]);
    workflow.setAsideCurrentSessionForOtherVolunteer.and.resolveTo(2);
    workflow.clearSession.and.resolveTo();
    const internals = component as unknown as {
      accountSwitchAccountId: string | null;
    };
    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = workflow;
    internals.accountSwitchAccountId = 'account-b';
    component.accountSwitchPrompt = "Des gestes d'une session précédente sont présents sur cet appareil. Les reprendre sous votre compte, ou les mettre de côté pour un responsable ?";

    await component.setAsideAccountSwitch();

    expect(workflow.setAsideCurrentSessionForOtherVolunteer).toHaveBeenCalledOnceWith();
    expect(workflow.clearSession).toHaveBeenCalledOnceWith();
    expect(component.accountSwitchPrompt).toBeNull();
    expect(component.screen).toBe('home');
  });

  it('blocks changing user while local gestures still need attention', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getOutboxCounts',
      'getSession',
      'getSessionScanHistory',
      'getSettings',
      'getCatalogSyncState',
      'clearAccountState',
    ]);
    const auth = jasmine.createSpyObj<ScanAuthService>('ScanAuthService', ['logout']);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 1, pendingTransmissionCount: 2});
    workflow.getSession.and.resolveTo(createSession());
    workflow.getSessionScanHistory.and.resolveTo([]);
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      auth,
      null,
    );

    await localComponent.logout();

    expect(auth.logout).not.toHaveBeenCalled();
    expect(workflow.clearAccountState).not.toHaveBeenCalled();
    expect(localComponent.logoutError).toContain('Synchronisez');
  });

  it('purges local account state before logging out when no gesture remains', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getOutboxCounts',
      'getSession',
      'getSessionScanHistory',
      'getSettings',
      'getCatalogSyncState',
      'clearAccountState',
    ]);
    const auth = jasmine.createSpyObj<ScanAuthService>('ScanAuthService', ['logout']);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 0});
    workflow.getSession.and.resolveTo(createSession());
    workflow.getSessionScanHistory.and.resolveTo([]);
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    workflow.clearAccountState.and.resolveTo();

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      auth,
      null,
    );
    localComponent.cashItems = [{
      id: 'cash-1',
      isbn13: '9782070363735',
      title: 'Livre',
      authors: null,
      publisher: null,
      publicationYear: null,
      isRare: false,
      quantityAvailable: 1,
      quantityAnnounced: 0,
    }];
    localComponent.localScan = createLocalScanResult();
    localComponent.cashMessage = 'Vente locale';

    await localComponent.logout();

    expect(workflow.clearAccountState).toHaveBeenCalledOnceWith();
    expect(auth.logout).toHaveBeenCalledOnceWith();
    expect(localComponent.cashItems).toEqual([]);
    expect(localComponent.localScan).toBeNull();
    expect(localComponent.cashMessage).toBeNull();
  });

  it('refreshes the rendered result when a manual lookup completes', async () => {
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(of(metadata));
    component.isbnInput = '978-2-07-036373-5';

    await component.lookup(component.isbnInput, 'tri');
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('#book-title')?.textContent).toContain(metadata.title);
  });

  it('shows the local keep-or-discard verdict and bibliographic skeleton before online metadata arrives', async () => {
    const metadataResponse = new Subject<BookMetadata>();
    const localScan = createLocalScanResult();
    const workflow = createLocalScanWorkflow(localScan);
    metadataService.getMetadata.and.returnValue(metadataResponse.asObservable());
    (component as unknown as {scanWorkflow: ScanWorkflowService | null}).scanWorkflow = workflow;

    await component.lookup('9782070363735', 'tri');
    fixture.detectChanges();

    expect(component.localScan).toEqual(localScan);
    expect(component.isLoading).toBeFalse();
    expect(fixture.nativeElement.querySelector('.decision-dock')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.decision-reject')?.textContent).toContain('Jeter');
    expect(fixture.nativeElement.querySelector('.decision-keep')?.textContent).toContain('Garder');
    expect(fixture.nativeElement.querySelector('[data-testid="book-metadata-skeleton"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Scanner le suivant vaut');
    expect(fixture.nativeElement.textContent).not.toContain('Le verdict est disponible immédiatement');

    metadataResponse.next(createMetadata('Le Petit Prince'));
    metadataResponse.complete();
    await new Promise(resolve => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#book-title')?.textContent).toContain('Le Petit Prince');
    expect(fixture.nativeElement.querySelector('[data-testid="book-metadata-skeleton"]')).toBeNull();
    expect(workflow.cacheMetadata).toHaveBeenCalled();
  });

  it('shows a plural favorite banner under the tri verdict without changing the verdict', () => {
    const result = createLocalScanResult();
    result.verdict.verdict = 'TooMany';
    result.verdict.favoriteCount = 3;
    const bannerFixture = TestBed.createComponent(ScannerComponent);
    const bannerComponent = bannerFixture.componentInstance;
    bannerComponent.screen = 'tri';
    bannerComponent.localScan = result;
    bannerFixture.detectChanges();

    const banner = bannerFixture.nativeElement.querySelector('[data-zone="E10-bandeau-a-deja-plu"]') as HTMLElement | null;
    expect(banner?.getAttribute('role')).toBe('status');
    expect(banner?.textContent).toContain('3 lecteurs');
    expect(banner?.textContent).toContain('de la bourse');
    expect(bannerFixture.nativeElement.querySelector('#verdict-title')?.textContent).toContain('Inutile d’en garder');
    bannerFixture.destroy();
  });

  it('does not show the favorite banner when the book has no favorites', () => {
    const result = createLocalScanResult();
    const bannerFixture = TestBed.createComponent(ScannerComponent);
    const bannerComponent = bannerFixture.componentInstance;
    bannerComponent.screen = 'tri';
    bannerComponent.localScan = result;
    bannerFixture.detectChanges();

    expect(bannerFixture.nativeElement.querySelector('[data-zone="E10-bandeau-a-deja-plu"]')).toBeNull();
    bannerFixture.destroy();
  });

  it('does not show the favorite banner in cash mode', () => {
    const result = createLocalScanResult();
    result.verdict.favoriteCount = 3;
    const bannerFixture = TestBed.createComponent(ScannerComponent);
    const bannerComponent = bannerFixture.componentInstance;
    bannerComponent.screen = 'cash';
    bannerComponent.localScan = result;
    bannerFixture.detectChanges();

    expect(bannerFixture.nativeElement.querySelector('[data-zone="E10-bandeau-a-deja-plu"]')).toBeNull();
    bannerFixture.destroy();
  });

  it('keeps offline freshness above the favorite banner', () => {
    const result = createLocalScanResult();
    result.verdict.favoriteCount = 5;
    const bannerFixture = TestBed.createComponent(ScannerComponent);
    const bannerComponent = bannerFixture.componentInstance;
    bannerComponent.screen = 'tri';
    bannerComponent.isOnline = false;
    bannerComponent.localScan = result;
    bannerFixture.detectChanges();

    const freshness = bannerFixture.nativeElement.querySelector('.verdict-freshness') as HTMLElement | null;
    const banner = bannerFixture.nativeElement.querySelector('[data-zone="E10-bandeau-a-deja-plu"]') as HTMLElement | null;
    expect(freshness).not.toBeNull();
    expect(banner).not.toBeNull();
    expect(Boolean(freshness!.compareDocumentPosition(banner!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTrue();
    bannerFixture.destroy();
  });

  it('shows an error-toned manual-entry notice when no online bibliographic record exists', async () => {
    const localScan = createLocalScanResult();
    const workflow = createLocalScanWorkflow(localScan);
    metadataService.getMetadata.and.returnValue(throwError(
      () => new HttpErrorResponse({status: 404}),
    ));
    (component as unknown as {scanWorkflow: ScanWorkflowService | null}).scanWorkflow = workflow;

    await component.lookup('9782070363735', 'tri');
    await fixture.whenStable();
    fixture.detectChanges();

    const missingNotice = fixture.nativeElement.querySelector('[data-testid="book-metadata-missing"]') as HTMLElement | null;
    expect(missingNotice).not.toBeNull();
    expect(missingNotice?.getAttribute('role')).toBe('status');
    expect(missingNotice?.querySelector('svg')).not.toBeNull();
    expect(missingNotice?.textContent).toContain('Fiche introuvable sur Internet');
    expect(missingNotice?.textContent).toContain('renseignées à la main plus tard');
    expect(fixture.nativeElement.textContent).not.toContain('Titre non renseigné');
    expect(fixture.nativeElement.querySelector('.decision-dock')).not.toBeNull();
  });

  it('shows a friendly missing-record notice for a cash line without a title', () => {
    const cashFixture = TestBed.createComponent(ScannerComponent);
    const cashComponent = cashFixture.componentInstance;
    cashComponent.screen = 'cash';
    cashComponent.cashItems = [{...createCashItem('cash-missing', ''), title: null}];
    cashFixture.detectChanges();

    const missingNotice = cashFixture.nativeElement.querySelector('[data-testid="cash-book-metadata-missing"]') as HTMLElement | null;
    expect(missingNotice).not.toBeNull();
    expect(missingNotice?.querySelector('svg')).not.toBeNull();
    expect(missingNotice?.textContent).toContain('Fiche introuvable sur Internet');
    expect(missingNotice?.textContent).toContain('renseignées à la main plus tard');
    expect(cashFixture.nativeElement.textContent).not.toContain('Titre non renseigné');
    cashFixture.destroy();
  });

  it('uses the new tri decision label without the removed scan-next guidance', () => {
    const decisionFixture = TestBed.createComponent(ScannerComponent);
    const decisionComponent = decisionFixture.componentInstance;
    decisionComponent.screen = 'tri';
    decisionComponent.localScan = createLocalScanResult();
    decisionFixture.detectChanges();

    const text = decisionFixture.nativeElement.textContent as string;
    expect(decisionFixture.nativeElement.querySelector('.decision-reject')?.textContent).toContain('Jeter');
    expect(text).not.toContain('Écarter');
    expect(text).not.toContain('Scanner le suivant vaut');
    expect(text).not.toContain('Le verdict est disponible immédiatement');
    decisionFixture.destroy();
  });

  it('notifies Angular when a manual lookup completes outside a template event', async () => {
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(of(metadata));
    const componentChangeDetector = (component as unknown as {
      changeDetector: ChangeDetectorRef;
    }).changeDetector;
    const markForCheck = spyOn(componentChangeDetector, 'markForCheck');

    await component.lookup('9782070363735');

    expect(markForCheck).toHaveBeenCalled();
  });

  it('rejects an invalid ISBN without making a request', async () => {
    component.isbnInput = '4006381333931';

    await component.lookup(component.isbnInput, 'tri');

    expect(metadataService.getMetadata).not.toHaveBeenCalled();
    expect(component.metadata).toBeNull();
    expect(component.errorMessage).toContain('ISBN');
  });

  it('ignores metadata that belongs to an older scan', async () => {
    const firstResponse = new Subject<BookMetadata>();
    const firstMetadata = createMetadata('Premier livre');
    const secondMetadata = createMetadata('Livre courant');
    metadataService.getMetadata.and.returnValues(firstResponse.asObservable(), of(secondMetadata));

    const firstLookup = component.lookup('9780306406157');
    await component.lookup('9782070363735');
    firstResponse.next(firstMetadata);
    firstResponse.complete();
    await firstLookup;

    expect(component.metadata).toEqual(secondMetadata);
  });

  it('looks up an ISBN decoded from a camera photo', async () => {
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(of(metadata));
    cameraService.scanFile.and.returnValue(Promise.resolve('9782070363735'));
    const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    const imageFile = new File(['barcode'], 'book.jpg', {type: 'image/jpeg'});
    Object.defineProperty(input, 'files', {value: [imageFile]});

    await component.scanImage({target: input} as unknown as Event);

    expect(cameraService.scanFile).toHaveBeenCalledOnceWith(imageFile);
    expect(metadataService.getMetadata).toHaveBeenCalledOnceWith('9782070363735');
    expect(component.metadata).toEqual(metadata);
    expect(component.cameraError).toBeNull();
  });

  it('keeps a metadata error separate from a successfully decoded camera photo', async () => {
    cameraService.scanFile.and.returnValue(Promise.resolve('9782070363735'));
    metadataService.getMetadata.and.returnValue(throwError(
      () => new HttpErrorResponse({status: 404}),
    ));
    const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    const imageFile = new File(['barcode'], 'book.jpg', {type: 'image/jpeg'});
    Object.defineProperty(input, 'files', {value: [imageFile]});

    await component.scanImage({target: input} as unknown as Event);

    expect(component.cameraError).toBeNull();
    expect(component.errorMessage).toContain('Aucune notice bibliographique');
  });

  it('offers book photo capture only when the ISBN has no metadata', () => {
    const missingFixture = TestBed.createComponent(ScannerComponent);
    missingFixture.componentInstance.screen = 'tri';
    missingFixture.componentInstance.isOnline = true;
    missingFixture.componentInstance.isbnInput = '9782070363735';
    missingFixture.componentInstance.metadataLookupState = 'not-found';
    missingFixture.detectChanges();

    expect(missingFixture.nativeElement.querySelector('[data-testid="not-found-photo-capture"]')).not.toBeNull();

    const unavailableFixture = TestBed.createComponent(ScannerComponent);
    unavailableFixture.componentInstance.screen = 'tri';
    unavailableFixture.componentInstance.isOnline = true;
    unavailableFixture.componentInstance.isbnInput = '9782070363735';
    unavailableFixture.componentInstance.metadataLookupState = 'unavailable';
    unavailableFixture.detectChanges();

    expect(unavailableFixture.nativeElement.querySelector('[data-testid="not-found-photo-capture"]')).toBeNull();
    missingFixture.destroy();
    unavailableFixture.destroy();
  });

  it('uploads a photo for the current missing ISBN and disables capture at five photos', async () => {
    const photo: BookPhoto = {
      id: 'photo-1',
      url: 'https://images.example.test/photo-1.jpg',
      position: 0,
      contentType: 'image/jpeg',
    };
    bookPhotoService.uploadPhoto.and.returnValue(of(photo));
    const uploadFixture = TestBed.createComponent(ScannerComponent);
    const uploadComponent = uploadFixture.componentInstance;
    uploadComponent.screen = 'tri';
    uploadComponent.isOnline = true;
    uploadComponent.isbnInput = '9782070363735';
    uploadComponent.metadataLookupState = 'not-found';
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', {
      value: [new File(['photo'], 'book.jpg', {type: 'image/jpeg'})],
    });

    await uploadComponent.addNotFoundPhoto({target: input} as unknown as Event);

    expect(bookPhotoService.uploadPhoto).toHaveBeenCalledOnceWith(
      '9782070363735',
      jasmine.any(File),
    );
    expect(uploadComponent.notFoundBookPhotos).toEqual([photo]);

    uploadComponent.notFoundBookPhotos = Array.from({length: 5}, (_, position) => ({
      ...photo,
      id: `photo-${position + 1}`,
      position,
    }));
    expect(uploadComponent.canAddNotFoundBookPhoto).toBeFalse();

    const fullFixture = TestBed.createComponent(ScannerComponent);
    fullFixture.componentInstance.screen = 'tri';
    fullFixture.componentInstance.isOnline = true;
    fullFixture.componentInstance.isbnInput = '9782070363735';
    fullFixture.componentInstance.metadataLookupState = 'not-found';
    fullFixture.componentInstance.notFoundBookPhotos = uploadComponent.notFoundBookPhotos;
    fullFixture.detectChanges();
    expect((fullFixture.nativeElement.querySelector(
      '[data-testid="not-found-photo-capture"]',
    ) as HTMLButtonElement).disabled).toBeTrue();
    uploadFixture.destroy();
    fullFixture.destroy();
  });

  it('falls back to the ISBN cover when the metadata cover cannot be loaded', async () => {
    const metadata = createMetadata();
    metadata.coverUrl = 'https://openapi.bnf.fr/couverture/image/image/recupererImage?ISBN=9782070363735&couverture=1';
    metadataService.getMetadata.and.returnValue(of(metadata));

    await component.lookup(metadata.isbn13);
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('.cover-frame img') as HTMLImageElement;

    image.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(image.getAttribute('src'))
      .toBe('https://covers.openlibrary.org/b/isbn/9782070363735-L.jpg?default=false');
  });

  it('shows a placeholder when neither cover source can be loaded', async () => {
    const metadata = createMetadata();
    metadata.coverUrl = 'https://openapi.bnf.fr/couverture/image/image/recupererImage?ISBN=9782070363735&couverture=1';
    metadataService.getMetadata.and.returnValue(of(metadata));

    await component.lookup(metadata.isbn13);
    fixture.detectChanges();
    const originalImage = fixture.nativeElement.querySelector('.cover-frame img') as HTMLImageElement;
    originalImage.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    const fallbackImage = fixture.nativeElement.querySelector('.cover-frame img') as HTMLImageElement;
    fallbackImage.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('vpd-book-cover-placeholder')).not.toBeNull();
  });

  it('refreshes the rendered error when a camera photo cannot be decoded', async () => {
    cameraService.scanFile.and.returnValue(Promise.reject(new Error('not found')));
    const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    const imageFile = new File(['barcode'], 'book.jpg', {type: 'image/jpeg'});
    Object.defineProperty(input, 'files', {value: [imageFile]});

    await component.scanImage({target: input} as unknown as Event);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.message-error')?.textContent)
      .toContain('Aucun code-barres lisible');
  });

  it('renders the mode selection surface when the component enters the home screen', () => {
    component.returnHome();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.home-screen')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Que faites-vous maintenant ?');
    expect(fixture.nativeElement.querySelector('app-book-lookup-page')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-zone="E1-entree-recherche-livre"]')).not.toBeNull();
  });

  it('opens the dedicated catalog lookup page from its home action', async () => {
    component.returnHome();
    fixture.detectChanges();

    const lookupButton = fixture.nativeElement.querySelector('[data-zone="E1-entree-recherche-livre"]') as HTMLButtonElement;
    lookupButton.click();
    await fixture.whenStable();

    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/recherche-livre');
  });

  it('places cash after rare books and names the no-ISBN entry with a barcode icon', () => {
    component.returnHome();
    fixture.detectChanges();

    const labels = Array.from(
      fixture.nativeElement.querySelectorAll('.home-mode'),
      (button: Element) => button.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(labels).toEqual([
      'Trier des livres',
      'Livres rares',
      'Caisse',
      'Livre sans ISBN',
      'Rechercher un livre',
      'Imprimante d\'étiquettes',
    ]);
    const noIsbnButton = fixture.nativeElement.querySelector('[data-zone="E1-entree-ajouter-sans-isbn"]') as HTMLElement;
    expect(noIsbnButton.querySelector('svg')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Consulter');
  });

  it('centers the home actions between the header and footer', () => {
    component.returnHome();
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('.home-header') as HTMLElement;
    const actions = fixture.nativeElement.querySelector('.home-mode-actions') as HTMLElement;
    const footer = fixture.nativeElement.querySelector('.home-footer') as HTMLElement;
    const actionsRect = actions.getBoundingClientRect();
    const availableCenter = (header.getBoundingClientRect().bottom + footer.getBoundingClientRect().top) / 2;
    const actionsCenter = (actionsRect.top + actionsRect.bottom) / 2;

    expect(actionsCenter).toBeCloseTo(availableCenter, 0);
  });

  it('presents authenticated secondary actions as paired cards with a chart icon for statistics', () => {
    component.authAvailable = true;
    component.isAuthenticated = true;
    component.returnHome();
    fixture.detectChanges();

    const actions = Array.from(
      fixture.nativeElement.querySelectorAll('.home-footer-action'),
    ) as HTMLElement[];

    expect(actions.length).toBe(2);
    expect(actions[0].querySelector('[data-icon="statistics"]')).not.toBeNull();
    expect(actions[0].textContent).toContain('Mes statistiques');
    expect(actions[1].textContent).toContain('Changer d’utilisateur');
  });

  it('keeps the live preview inside the reserved area, below the status strip and above the dock', async () => {
    cameraService.start.and.returnValue(Promise.resolve({
      resume: () => undefined,
      refocus: () => Promise.resolve(true),
      stop: () => Promise.resolve(),
    }));
    component.authAvailable = true;
    component.isAuthenticated = true;
    component.authDegraded = true;

    component.retryCamera();
    await fixture.whenStable();
    fixture.detectChanges();

    const statusStrip = fixture.nativeElement.querySelector('.status-strip') as HTMLElement;
    const slot = fixture.nativeElement.querySelector('.camera-slot') as HTMLElement;
    const dock = fixture.nativeElement.querySelector('.scan-dock') as HTMLElement;
    const preview = fixture.nativeElement.querySelector('.camera-engine-host-active') as HTMLElement;
    const slotBounds = slot.getBoundingClientRect();
    const previewBounds = preview.getBoundingClientRect();

    // The preview tracks the reserved placeholder and never spills over the
    // surrounding chrome, however little room the status strip leaves it.
    expect(previewBounds.left).toBeGreaterThanOrEqual(slotBounds.left - 1);
    expect(previewBounds.right).toBeLessThanOrEqual(slotBounds.right + 1);
    expect(previewBounds.top).toBeGreaterThanOrEqual(slotBounds.top - 1);
    expect(previewBounds.bottom).toBeLessThanOrEqual(slotBounds.bottom + 1);
    expect(previewBounds.height).toBeGreaterThan(0);
    expect(statusStrip.getBoundingClientRect().bottom).toBeLessThanOrEqual(previewBounds.top);
    expect(previewBounds.bottom).toBeLessThanOrEqual(dock.getBoundingClientRect().top + 1);
  });

  it('lines up manual entry, live photo and the session book list on a single dock row', () => {
    const actions = Array.from(
      fixture.nativeElement.querySelectorAll('.scan-dock .dock-action'),
    ) as HTMLElement[];

    expect(actions.map(action => action.textContent?.trim()))
      .toEqual(['Saisir un code', 'Photo', 'Livres (0)']);
    expect(new Set(actions.map(action => Math.round(action.getBoundingClientRect().top))).size).toBe(1);

    const cameraInput = fixture.nativeElement.querySelector('#camera-input') as HTMLInputElement;
    expect(cameraInput.getAttribute('capture')).toBe('environment');

    (fixture.nativeElement.querySelector('.dock-session-books') as HTMLButtonElement).click();
    expect(component.screen).toBe('session-books');
  });

  it('offers a way back to the menu while the session has nothing sorted yet', () => {
    expect(component.canLeaveSession).toBeTrue();
    expect(fixture.nativeElement.querySelector('.session-finish')).toBeNull();

    (fixture.nativeElement.querySelector('.session-back') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.screen).toBe('home');
  });

  it('keeps the closing action once the session holds a sorted book', () => {
    const sortedFixture = TestBed.createComponent(ScannerComponent);
    sortedFixture.componentInstance.session = createSession();
    sortedFixture.componentInstance.sessionCounts = {
      scannedCount: 2,
      keptCount: 2,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };
    sortedFixture.detectChanges();

    expect(sortedFixture.componentInstance.canLeaveSession).toBeFalse();
    expect(sortedFixture.nativeElement.querySelector('.session-back')).toBeNull();
    expect(sortedFixture.nativeElement.querySelector('.session-finish')).not.toBeNull();
  });

  it('lets a volunteer step back from the session mode choice', () => {
    component.returnHome();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.home-mode-tri') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.session-mode-screen')).not.toBeNull();

    (fixture.nativeElement.querySelector('.session-mode-screen .screen-back') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.screen).toBe('home');
  });

  it('renders the manual ISBN keypad with an accessible return action', () => {
    component.openManualInput();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.manual-keypad')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Retour au scan"]')).not.toBeNull();
  });

  it('gives labeled scan containers an accessible semantic role and lets the ISBN speak its value', () => {
    const cameraHost = fixture.nativeElement.querySelector('.camera-engine-host') as HTMLElement;
    expect(cameraHost.getAttribute('role')).toBe('region');

    const manualFixture = TestBed.createComponent(ScannerComponent);
    const manualComponent = manualFixture.componentInstance;
    manualFixture.detectChanges();
    manualComponent.openManualInput();
    manualFixture.detectChanges();

    const manualValue = manualFixture.nativeElement.querySelector('.manual-value') as HTMLElement;
    expect(manualValue.getAttribute('aria-live')).toBe('polite');
    expect(manualValue.hasAttribute('aria-label')).toBeFalse();
    expect(manualFixture.nativeElement.querySelector('.manual-keypad')?.getAttribute('role')).toBe('group');
    manualFixture.destroy();

    const cashFixture = TestBed.createComponent(ScannerComponent);
    cashFixture.componentInstance.screen = 'cash';
    cashFixture.detectChanges();

    const cashItems = cashFixture.nativeElement.querySelector('.cash-items') as HTMLElement;
    expect(cashItems.getAttribute('role')).toBe('region');
    expect(cashItems.getAttribute('aria-label')).toBe('Livres de la vente');
    cashFixture.destroy();
  });

  it('keeps the three cash actions grouped in a touch-friendly dock', () => {
    const cashFixture = TestBed.createComponent(ScannerComponent);
    cashFixture.componentInstance.screen = 'cash';
    cashFixture.detectChanges();

    const dock = cashFixture.nativeElement.querySelector('.cash-dock') as HTMLElement;
    const buttons = Array.from(dock.querySelectorAll('.cash-buttons > button')) as HTMLButtonElement[];

    expect(dock.querySelector('.dock-hint')).toBeNull();
    expect(buttons).toHaveSize(3);
    expect(buttons.map(button => getComputedStyle(button).minHeight)).toEqual(['56px', '56px', '56px']);

    cashFixture.destroy();
  });

  it('keeps a valid h1 label target for every operating screen and triage state', () => {
    const screens = [
      ['tri', '.tri-screen'],
      ['manual', '.manual-screen'],
      ['session-end', '.session-end-screen'],
      ['cash', '.cash-screen'],
    ] as const;

    for (const [screen, selector] of screens) {
      const screenFixture = TestBed.createComponent(ScannerComponent);
      const screenComponent = screenFixture.componentInstance;
      screenComponent.screen = screen;
      screenComponent.localScan = null;
      screenComponent.metadata = null;
      screenFixture.detectChanges();

      const section = screenFixture.nativeElement.querySelector(selector) as HTMLElement;
      const headingId = section.getAttribute('aria-labelledby');
      const heading = headingId ? section.querySelector(`#${headingId}`) : null;
      expect(headingId).withContext(screen).toBeTruthy();
      expect(heading?.tagName).withContext(screen).toBe('H1');
      screenFixture.destroy();
    }

    const verdictFixture = TestBed.createComponent(ScannerComponent);
    const verdictComponent = verdictFixture.componentInstance;
    verdictComponent.screen = 'tri';
    verdictComponent.localScan = createLocalScanResult();
    verdictFixture.detectChanges();

    const triSection = verdictFixture.nativeElement.querySelector('.tri-screen') as HTMLElement;
    const triHeadingId = triSection.getAttribute('aria-labelledby');
    expect(triHeadingId).toBeTruthy();
    expect(triHeadingId ? triSection.querySelector(`#${triHeadingId}`)?.tagName : null).toBe('H1');
    verdictFixture.destroy();
  });

  it('refreshes the rendered result when the live camera detects an ISBN', async () => {
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(of(metadata));
    let onDetected: ((rawValue: string) => void) | undefined;
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume: () => undefined, refocus: async () => true, stop: async () => undefined};
    });

    await component.toggleCamera();
    onDetected?.('9782070363735');
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('#book-title')?.textContent).toContain(metadata.title);
  });

  it('adds a live camera scan before metadata resolves', async () => {
    const metadataResponse = new Subject<BookMetadata>();
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(metadataResponse.asObservable());
    let onDetected: ((rawValue: string) => void) | undefined;
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume: () => undefined, refocus: async () => true, stop: async () => undefined};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();
    onDetected?.('9782070363735');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isLoading).toBeFalse();
    expect(component.cashItems).toHaveSize(1);
    expect(component.cashItems[0]?.title).toBe('ISBN 9782070363735');
    expect(fixture.nativeElement.querySelector('.scan-progress')).toBeNull();

    metadataResponse.next(metadata);
    metadataResponse.complete();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cashItems[0]?.title).toBe(metadata.title);
  });

  it('shows the scan progress in the tri screen while the lookup is pending', async () => {
    const metadataResponse = new Subject<BookMetadata>();
    metadataService.getMetadata.and.returnValue(metadataResponse.asObservable());

    const lookup = component.lookup('9782070363735', 'tri');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.scan-progress-dark')?.textContent)
      .toContain('Recherche du livre');

    metadataResponse.next(createMetadata());
    metadataResponse.complete();
    await lookup;
  });

  it('shows the scan progress in cash while the lookup is pending', async () => {
    const metadataResponse = new Subject<BookMetadata>();
    metadataService.getMetadata.and.returnValue(metadataResponse.asObservable());
    component.screen = 'cash';

    const lookup = component.lookup('9782070363735', 'cash');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.cash-lookup-progress')?.textContent)
      .toContain('Recherche en cours');

    metadataResponse.next(createMetadata());
    metadataResponse.complete();
    await lookup;
  });

  it('shows the normalized code in the camera loader while cash lookup is pending', () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', ['getCatalogBook']);
    workflow.getCatalogBook.and.returnValue(new Promise(() => undefined));
    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = workflow;
    let onDetected: ((rawValue: string) => void) | undefined;
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume: () => undefined, refocus: async () => true, stop: async () => undefined};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;
    component.openCash();

    onDetected?.('0-306-40615-2');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.cash-lookup-progress')?.textContent)
      .toContain('Code 9780306406157');
    expect(fixture.nativeElement.querySelector('.cash-lookup-progress')?.textContent)
      .toContain('Recherche du livre');
  });

  it('requests a refocus when the active camera preview is tapped', async () => {
    const refocus = jasmine.createSpy('refocus').and.returnValue(Promise.resolve(true));
    cameraService.start.and.callFake(async (_container, _callback) => ({
      resume: () => undefined,
      refocus,
      stop: async () => undefined,
    }));
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();
    fixture.detectChanges();

    const preview = fixture.nativeElement.querySelector('.camera-engine-host-active') as HTMLElement;
    expect(preview.getAttribute('role')).toBe('button');
    expect(preview.getAttribute('aria-label')).toContain('mise au point');
    preview.click();
    await fixture.whenStable();

    expect(refocus).toHaveBeenCalledOnceWith();
  });

  it('keeps the native autofocus fallback explicit when refocus is unavailable', async () => {
    const refocus = jasmine.createSpy('refocus').and.returnValue(Promise.resolve(false));
    cameraService.start.and.returnValue(Promise.resolve({
      resume: () => undefined,
      refocus,
      stop: async () => undefined,
    }));
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();
    await component.refocusCamera();
    fixture.detectChanges();

    expect(component.cameraFocusStatus).toBe('unavailable');
    expect(fixture.nativeElement.querySelector('.camera-engine-host-focus-unavailable')).not.toBeNull();
  });

  it('adds a cash line before waiting for network metadata', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['getCatalogBook', 'cacheMetadata'],
    );
    workflow.getCatalogBook.and.resolveTo({
      isbn13: '9782070363735',
      title: 'Titre du catalogue local',
      authors: 'Auteur local',
      workId: null,
      qtyAvailable: 1,
      qtyAnnounced: 0,
      salesCount: 0,
      isWanted: false,
      isRare: false,
      updatedAt: '2026-09-03T08:00:00Z',
    });
    workflow.cacheMetadata.and.resolveTo();
    const pendingMetadata = new Subject<BookMetadata>();
    metadataService.getMetadata.and.returnValue(pendingMetadata);
    const cashComponent = createCashComponent(workflow);
    const telemetry = jasmine.createSpyObj<ScanTelemetryService>('ScanTelemetryService', ['trackEvent']);
    Object.defineProperty(cashComponent, 'scanTelemetry', {value: telemetry});

    const lookup = cashComponent.lookup('9782070363735', 'cash');
    const finishedBeforeMetadata = await Promise.race([
      lookup.then(() => true),
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 0)),
    ]);

    expect(finishedBeforeMetadata).toBeTrue();
    expect(workflow.getCatalogBook).toHaveBeenCalledOnceWith('9782070363735');
    expect(cashComponent.cashItems[0]?.title).toBe('Titre du catalogue local');
    expect(telemetry.trackEvent).toHaveBeenCalledWith(
      'scan_cash_lookup',
      jasmine.objectContaining({
        result: 'book_added',
        catalogResult: 'found',
        rareResult: 'not_found',
        totalMs: jasmine.any(String),
        localLookupMs: jasmine.any(String),
        rareLookupMs: jasmine.any(String),
      }),
    );

    pendingMetadata.next(createMetadata('Titre enrichi'));
    pendingMetadata.complete();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(cashComponent.cashItems[0]?.title).toBe('Titre enrichi');
    expect(telemetry.trackEvent).toHaveBeenCalledWith(
      'scan_cash_metadata',
      jasmine.objectContaining({
        result: 'found',
        cacheResult: 'stored',
        metadataMs: jasmine.any(String),
        cacheMs: jasmine.any(String),
      }),
    );
  });

  it('shows rejected camera codes in cash and resumes scanning without creating a line', async () => {
    fixture.nativeElement.style.width = '320px';
    let onDetected: ((rawValue: string) => void) | undefined;
    const resume = jasmine.createSpy('resume');
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume, refocus: async () => true, stop: async () => undefined};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();
    onDetected?.('4006381333931');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cashItems).toEqual([]);
    expect(rareCash.findByIsbn).not.toHaveBeenCalled();
    expect(component.cameraActive).toBeTrue();
    expect(resume).toHaveBeenCalledOnceWith();
    const feedback = fixture.nativeElement.querySelector('.cash-scan-feedback') as HTMLElement;
    expect(feedback.textContent)
      .toContain('Code non reconnu');
    expect(feedback.scrollWidth).toBeLessThanOrEqual(feedback.clientWidth);
  });

  it('does not add a cash line when the local catalog lookup fails', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getCatalogBook',
    ]);
    workflow.getCatalogBook.and.rejectWith(new Error('IndexedDB unavailable'));
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
    );

    await localComponent.lookup('9782070363735', 'cash');

    expect(localComponent.cashItems).toEqual([]);
    expect(localComponent.storageError).toContain('catalogue local');
  });

  it('surfaces a local catalog lookup failure in cash', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getCatalogBook',
    ]);
    workflow.getCatalogBook.and.rejectWith(new Error('IndexedDB unavailable'));
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
    );

    await localComponent.lookup('9782070363735', 'cash');

    expect(localComponent.storageError).toContain('catalogue local');
  });

  it('distinguishes a local database closed by another instance', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getCatalogBook',
    ]);
    workflow.getCatalogBook.and.rejectWith(new ScanLocalStoreError(
      'closed-by-other-instance',
      'connection closed',
    ));
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
    );

    await localComponent.lookup('9782070363735', 'cash');

    expect(localComponent.storageError).toContain('fermée par une autre instance');
  });

  it('uses a dedicated message when a scan is attempted while the session awaits closure', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'recordScan',
    ]);
    workflow.recordScan.and.rejectWith(
      new Error('The scan session is waiting for synchronization to close.'),
    );
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
    );

    await localComponent.lookup('9782070363735', 'tri');

    expect(localComponent.storageError).toContain('clôture');
    expect(localComponent.storageError).not.toContain('conservé localement');
  });

  it('starts the live camera when the scan screen opens without a scanner button', async () => {
    cameraService.start.and.returnValue(Promise.resolve({resume: () => undefined, refocus: async () => true, stop: async () => undefined}));
    component.authAvailable = true;
    component.isAuthenticated = true;

    await component.chooseSessionMode('AvailableNow');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(cameraService.start).toHaveBeenCalledOnceWith(
      jasmine.any(HTMLElement),
      jasmine.any(Function),
      jasmine.any(Function),
    );
    expect(component.cameraActive).toBeTrue();
    expect(fixture.nativeElement.querySelector('.scan-dock .dock-primary')).toBeNull();
  });

  it('starts the live camera as soon as the cash screen opens', async () => {
    cameraService.start.and.returnValue(Promise.resolve({resume: () => undefined, refocus: async () => true, stop: async () => undefined}));
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();

    expect(cameraService.start).toHaveBeenCalledOnceWith(
      jasmine.any(HTMLElement),
      jasmine.any(Function),
      jasmine.any(Function),
    );
    expect(component.cameraActive).toBeTrue();
  });

  it('offers a retry after the cashier camera cannot reacquire an ended stream', async () => {
    let reportCameraError: ((error: Error) => void) | undefined;
    const stop = jasmine.createSpy('stop').and.resolveTo();
    cameraService.start.and.callFake(async (_container, _onDetected, onCameraError) => {
      reportCameraError = onCameraError;
      return {resume: () => undefined, refocus: async () => true, stop};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();
    reportCameraError?.(new Error('La caméra s’est interrompue après sa reconnexion.'));
    fixture.detectChanges();

    expect(stop).toHaveBeenCalledOnceWith();
    expect(component.cameraActive).toBeFalse();
    expect(component.cameraError).toContain('interrompue');
    expect(fixture.nativeElement.querySelector('.cash-screen .camera-retry')?.textContent)
      .toContain('Réessayer la caméra');

    (fixture.nativeElement.querySelector('.cash-screen .camera-retry') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(cameraService.start).toHaveBeenCalledTimes(2);
    expect(component.cameraActive).toBeTrue();
    expect(component.cameraError).toBeNull();
  });

  it('adds a rare book from the local picker and displays its firm price without a total', async () => {
    const rareBook = createRareBook();
    rareCash.listAvailable.and.resolveTo([rareBook]);

    component.openCash();
    await component.openRareCashPicker();
    component.selectRareCashBook(rareBook);
    component.addSelectedRareCashBook();
    fixture.detectChanges();

    expect(component.cashItems[0]).toEqual(jasmine.objectContaining({
      isRare: true,
      rareBookId: 'rare-server-1',
      price: 60,
    }));
    expect(fixture.nativeElement.querySelector('.cash-add-rare')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Prix ferme');
    expect(fixture.nativeElement.querySelector('.cash-total')).toBeNull();
  });

  it('turns a scanned rare ISBN into a dedicated cash line', async () => {
    const rareBook = createRareBook();
    rareCash.findByIsbn.and.resolveTo(rareBook);
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    await component.lookup('9782070363735', 'cash');

    expect(component.cashItems).toHaveSize(1);
    expect(component.cashItems[0]).toEqual(jasmine.objectContaining({
      isRare: true,
      rareBookId: 'rare-server-1',
      price: 60,
    }));
  });

  it('does not turn a sold rare ISBN into an ordinary cash line', async () => {
    const soldRareBook = {...createRareBook(), isSold: true};
    rareCash.findByIsbn.and.resolveTo(soldRareBook);
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    await component.lookup('9782070363735', 'cash');

    expect(component.cashItems).toEqual([]);
    expect(component.cashMessage).toContain('n’est plus disponible');
  });

  it('keeps the live camera session after a cash scan so the next book can be read immediately', async () => {
    const metadata = createMetadata();
    metadataService.getMetadata.and.returnValue(of(metadata));
    const detected: Array<(rawValue: string) => void> = [];
    const resume = jasmine.createSpy('resume');
    cameraService.start.and.callFake(async (_container, callback) => {
      detected.push(callback);
      return {resume, refocus: async () => true, stop: async () => undefined};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;

    component.openCash();
    await fixture.whenStable();
    detected[0]('9782070363735');
    await fixture.whenStable();

    expect(component.cashItems).toHaveSize(1);
    expect(cameraService.start).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledOnceWith();
    expect(component.cameraActive).toBeTrue();
  });

  it('resumes the existing camera session after keeping a triaged book', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'recordScan',
      'cacheMetadata',
      'getOutboxCounts',
      'getSession',
      'getSessionScanHistory',
      'getSettings',
      'getCatalogSyncState',
      'decide',
    ]);
    const localScan = createLocalScanResult();
    const resume = jasmine.createSpy('resume');
    let onDetected: ((rawValue: string) => void) | undefined;

    workflow.recordScan.and.resolveTo(localScan);
    workflow.cacheMetadata.and.resolveTo();
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 0});
    workflow.getSession.and.resolveTo(createSession());
    workflow.getSessionScanHistory.and.resolveTo([]);
    workflow.decide.and.resolveTo({...localScan.entry, status: 'Kept', kept: true});
    metadataService.getMetadata.and.returnValue(of(createMetadata()));
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume, refocus: async () => true, stop: async () => undefined};
    });

    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = workflow;
    (component as unknown as {localModeReady: boolean}).localModeReady = true;
    component.authAvailable = true;
    component.isAuthenticated = true;
    component.screen = 'tri';

    await (component as unknown as {startCamera: () => Promise<void>}).startCamera();
    onDetected?.('9782070363735');
    await fixture.whenStable();

    expect(component.localScan).toEqual(localScan);
    expect(component.cameraActive).toBeFalse();
    expect(resume).not.toHaveBeenCalled();

    await component.keepCurrentScan();

    expect(cameraService.start).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledOnceWith();
    expect(component.cameraActive).toBeTrue();
  });

  it('resumes the camera after a detected value cannot produce a triage result', async () => {
    const resume = jasmine.createSpy('resume');
    let onDetected: ((rawValue: string) => void) | undefined;
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume, refocus: async () => true, stop: async () => undefined};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;

    await component.toggleCamera();
    onDetected?.('not-an-isbn');
    await fixture.whenStable();

    expect(component.errorMessage).toContain('ISBN');
    expect(resume).toHaveBeenCalledOnceWith();
    expect(component.cameraActive).toBeTrue();
  });

  it('aggregates camera outcomes and time to first decode without recording payloads', async () => {
    const telemetry = jasmine.createSpyObj<ScanTelemetryService>('ScanTelemetryService', ['trackEvent']);
    Object.defineProperty(component, 'scanTelemetry', {value: telemetry});
    metadataService.getMetadata.and.returnValue(of(createMetadata()));
    let onDetected: ((rawValue: string) => void) | undefined;
    cameraService.start.and.callFake(async (_container, callback) => {
      onDetected = callback;
      return {resume: jasmine.createSpy('resume'), refocus: async () => true, stop: async () => undefined};
    });
    component.authAvailable = true;
    component.isAuthenticated = true;

    await component.toggleCamera();
    onDetected?.('4006381333931');
    onDetected?.('9782070363735');
    await fixture.whenStable();
    (component as unknown as {stopCamera: () => void}).stopCamera();

    const cameraEvent = telemetry.trackEvent.calls.allArgs().find(([name]) => name === 'scan_camera_session');
    expect(cameraEvent?.[1]).toEqual(jasmine.objectContaining({
      destination: 'tri',
      acceptedDecodeCount: '1',
      rejectedDecodeCount: '1',
      timeToFirstDecodeMs: jasmine.any(String),
      sessionDurationMs: jasmine.any(String),
    }));
    expect(JSON.stringify(cameraEvent?.[1])).not.toContain('9782070363735');
  });

  it('labels a repeated local scan instead of showing the first-copy verdict again', () => {
    component.localScan = Object.assign(createLocalScanResult(), {isImmediateRepeat: true});

    expect(component.verdictTitle).toBe('Déjà scanné à l’instant');
    expect(component.verdictSummary).toContain('déjà été scanné');
  });

  it('removes the selected cash item rather than only the last one', () => {
    component.cashItems = [
      createCashItem('first', 'Premier livre'),
      createCashItem('second', 'Second livre'),
    ];
    component.removeCashItem('first');

    expect(component.cashItems.map(item => item.id)).toEqual(['second']);
  });

  it('keeps an unfinished cash sale when leaving is cancelled', () => {
    confirmDialog.and.returnValue(false);
    component.screen = 'cash';
    component.cashItems = [createCashItem('sale-1', 'Livre vendu')];

    component.returnHome();

    expect(confirmDialog).toHaveBeenCalled();
    expect(component.cashItems).toHaveSize(1);
    expect(component.screen).toBe('cash');
  });

  it('asks for confirmation before ending a session', async () => {
    confirmDialog.and.returnValue(false);
    component.session = createSession();
    component.sessionCounts = {
      scannedCount: 1,
      keptCount: 1,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };

    await component.endSession();

    expect(confirmDialog).toHaveBeenCalled();
    expect(component.screen).not.toBe('session-end');
    expect(component.completedSession).toBeNull();
  });

  it('keeps the routed session summary screen while restoring a closing session', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'initialize',
      'getLatestPendingResult',
      'getSession',
      'getSessionCounts',
      'getOutboxCounts',
      'getSettings',
      'getCatalogSyncState',
    ]);
    const closingSession = createSession({closeRequested: true, closeReason: 'Manual'});
    workflow.initialize.and.resolveTo({available: true, persisted: true, requestAttempted: false});
    workflow.getLatestPendingResult.and.resolveTo(null);
    workflow.getSession.and.resolveTo(closingSession);
    workflow.getSessionCounts.and.resolveTo({
      scannedCount: 1,
      keptCount: 1,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    });
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 0});
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);

    const internals = component as unknown as {
      initializeLocalMode: () => Promise<void>;
      scanWorkflow: ScanWorkflowService;
    };
    internals.scanWorkflow = workflow;
    component.routeScreen = 'session-end';

    await internals.initializeLocalMode();

    expect(component.screen).toBe('session-end');
  });

  it('restores the completed counters when the summary route creates a new scanner', () => {
    const session = createSession({mode: 'NextFair', closeRequested: true, closeReason: 'Manual'});
    const counts = {
      scannedCount: 3,
      keptCount: 2,
      rejectedCount: 1,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };
    sessionSummary.setSummary(session, counts, '4 min de tri');

    component.routeScreen = 'session-end';
    component.session = createSession({mode: 'AvailableNow'});
    component.sessionCounts = {
      scannedCount: 0,
      keptCount: 0,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };

    expect(component.completedSession).toEqual(session);
    expect(component.completedSessionCounts).toEqual(counts);
    expect(component.sessionDurationLabel).toBe('4 min de tri');
    expect(component.activeMode).toBe(session.mode);
  });

  it('waits for the summary route before starting close synchronization', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'requestClose',
      'getSession',
      'getSessionScanHistory',
      'getOutboxCounts',
      'getSettings',
      'getCatalogSyncState',
    ]);
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    const router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    const session = createSession();
    const closingSession = {...session, closeRequested: true, closeReason: 'Manual' as const};
    let resolveNavigation!: (result: boolean) => void;
    const navigation = new Promise<boolean>(resolve => {
      resolveNavigation = resolve;
    });

    Object.defineProperty(router, 'url', {value: '/tri'});
    router.navigateByUrl.and.returnValue(navigation);
    workflow.requestClose.and.resolveTo(closingSession);
    workflow.getSession.and.resolveTo(closingSession);
    workflow.getSessionScanHistory.and.resolveTo([]);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 0});
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    sync.syncAll.and.resolveTo({
      catalog: {booksReceived: 0, booksRemoved: 0, watermark: 'watermark'},
      outbox: {sent: 0, remaining: 0, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      sync,
      null,
      router,
      null,
      sessionSummary,
    );
    localComponent.routeScreen = 'tri';
    localComponent.session = session;
    localComponent.sessionCounts = {
      scannedCount: 1,
      keptCount: 1,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };
    localComponent.authAvailable = true;
    localComponent.isAuthenticated = true;
    localComponent.isOnline = true;
    (localComponent as unknown as {localModeReady: boolean}).localModeReady = true;

    const endPromise = localComponent.endSession();
    for (let attempt = 0; attempt < 20 && router.navigateByUrl.calls.count() === 0; attempt += 1) {
      await Promise.resolve();
    }

    try {
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/tri/fin');
      expect(sync.syncAll).not.toHaveBeenCalled();
    } finally {
      resolveNavigation(true);
      await endPromise;
    }
  });

  it('does not report a close retry when another scanner instance already cleared the session', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'getSession',
      'getSettings',
      'getCatalogSyncState',
    ]);
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    workflow.getSession.and.resolveTo(null);
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    sync.syncAll.and.resolveTo({
      catalog: {booksReceived: 0, booksRemoved: 0, watermark: 'watermark'},
      outbox: {sent: 0, remaining: 0, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });

    const internals = component as unknown as {
      performSync: (scanSync: ScanSyncService, showSuccessToast: boolean) => Promise<void>;
      scanWorkflow: ScanWorkflowService;
    };
    internals.scanWorkflow = workflow;
    component.session = createSession({closeRequested: true, closeReason: 'Manual'});

    await internals.performSync(sync, false);

    expect(component.syncStatus).toBe('success');
    expect(component.syncError).toBeNull();
  });

  it('persists the cash batch before clearing the visible list', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['recordCashSales', 'getOutboxCounts', 'getSession', 'getSettings', 'getCatalogSyncState'],
    );
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    workflow.recordCashSales.and.resolveTo([]);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 1});
    workflow.getSession.and.resolveTo(null);
    sync.syncAll.and.resolveTo({
      catalog: {booksReceived: 0, booksRemoved: 0, watermark: 'watermark'},
      outbox: {sent: 0, remaining: 1, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      sync,
    );
    localComponent.authAvailable = true;
    localComponent.isAuthenticated = true;
    localComponent.isOnline = true;
    (localComponent as unknown as {localModeReady: boolean}).localModeReady = true;
    localComponent.cashItems = [createCashItem('sale-1', 'Livre vendu')];

    await localComponent.validateCash();

    expect(workflow.recordCashSales).toHaveBeenCalledOnceWith(['9782070363735']);
    expect(localComponent.cashItems).toEqual([]);
    expect(localComponent.cashMessage).toContain('enregistré localement');
    expect(sync.syncAll).toHaveBeenCalledOnceWith({forceCatalog: false, retryIfDue: false});
  });

  it('sends ordinary and rare cash lines to separate offline outboxes', async () => {
    const saleEntry = createSaleOutboxEntry();
    const rareSaleEntry = createRareSaleOutboxEntry();
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['recordCashSales', 'getOutboxCounts', 'getSession', 'getSettings', 'getCatalogSyncState'],
    );
    workflow.recordCashSales.and.resolveTo([saleEntry]);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 2});
    workflow.getSession.and.resolveTo(createSession({remoteSessionId: 'remote-session-1'}));
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    rareCash.recordSales.and.resolveTo([rareSaleEntry]);
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    sync.syncAll.and.resolveTo({
      catalog: null,
      outbox: {sent: 0, remaining: 2, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      sync,
      null,
      null,
      null,
      null,
      rareCash,
    );
    localComponent.authAvailable = true;
    localComponent.isAuthenticated = true;
    localComponent.session = createSession({remoteSessionId: 'remote-session-1'});
    localComponent.cashItems = [
      createCashItem('ordinary', 'Livre ordinaire'),
      {
        ...createCashItem('rare', 'Livre rare'),
        isRare: true,
        isbn13: '9782070363735',
        rareBookId: 'rare-server-1',
        price: 60,
      },
    ];

    await localComponent.validateCash();

    expect(workflow.recordCashSales).toHaveBeenCalledOnceWith(['9782070363735']);
    expect(rareCash.recordSales).toHaveBeenCalledOnceWith(
      ['rare-server-1'],
      jasmine.any(Date),
      jasmine.anything(),
    );
    const rareRequest = rareCash.recordSales.calls.mostRecent().args[0] as readonly string[];
    expect(rareRequest).not.toContain('60');
    expect(localComponent.cashItems).toEqual([]);
  });

  it('keeps unpersisted cash lines visible when the second offline outbox fails', async () => {
    const saleEntry = createSaleOutboxEntry();
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['recordCashSales', 'getOutboxCounts', 'getSession', 'getSettings', 'getCatalogSyncState'],
    );
    workflow.recordCashSales.and.resolveTo([saleEntry]);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 1});
    workflow.getSession.and.resolveTo(createSession({remoteSessionId: 'remote-session-1'}));
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    rareCash.recordSales.and.rejectWith(new Error('IndexedDB unavailable'));
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    sync.syncAll.and.resolveTo({
      catalog: null,
      outbox: {sent: 0, remaining: 1, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      sync,
      null,
      null,
      null,
      null,
      rareCash,
    );
    localComponent.authAvailable = true;
    localComponent.isAuthenticated = true;
    localComponent.session = createSession({remoteSessionId: 'remote-session-1'});
    localComponent.cashItems = [
      createCashItem('ordinary', 'Livre ordinaire'),
      {
        ...createCashItem('rare', 'Livre rare'),
        isRare: true,
        isbn13: '9782070363735',
        rareBookId: 'rare-server-1',
        price: 60,
      },
    ];

    await localComponent.validateCash();

    expect(localComponent.cashItems).toHaveSize(1);
    expect(localComponent.cashItems[0].isRare).toBeTrue();
    expect((localComponent as unknown as {lastValidatedSaleIds: string[]}).lastValidatedSaleIds)
      .toEqual([saleEntry.clientGestureId]);
    expect(localComponent.cashMessage).toContain('partie de la vente');
  });

  it('exposes cancellation of the last validated sale while its outbox entries remain pending', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-09-03T08:01:10.000Z'));
    try {
      const saleEntry = createSaleOutboxEntry();
      const recordCashSales = jasmine.createSpy('recordCashSales').and.resolveTo([saleEntry]);
      const cancelSaleOutboxEntries = jasmine.createSpy('cancelSaleOutboxEntries')
        .and.resolveTo({localCancelledCount: 1, correctionQueuedCount: 0, expiredCount: 0});
      const workflow = {
        recordCashSales,
        cancelSaleOutboxEntries,
        getOutboxCounts: jasmine.createSpy('getOutboxCounts').and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 1}),
        getSession: jasmine.createSpy('getSession').and.resolveTo(null),
        getSettings: jasmine.createSpy('getSettings').and.resolveTo(null),
        getCatalogSyncState: jasmine.createSpy('getCatalogSyncState').and.resolveTo(null),
      } as unknown as ScanWorkflowService;

      const internals = component as unknown as {
        changeDetector: ChangeDetectorRef;
        destroyRef: DestroyRef;
      };
      const localComponent = new ScannerComponent(
        metadataService,
        cameraService,
        internals.changeDetector,
        internals.destroyRef,
        workflow,
        null,
        null,
      );
      localComponent.cashItems = [createCashItem('sale-1', 'Livre vendu')];

      await localComponent.validateCash();

      const state = localComponent as unknown as {canCancelLastSale: boolean};
      const cancelLastSale = (localComponent as unknown as {
        cancelLastSale: () => Promise<void>;
      }).cancelLastSale;
      expect(state.canCancelLastSale).toBeTrue();

      await cancelLastSale.call(localComponent);

      expect(cancelSaleOutboxEntries).toHaveBeenCalledOnceWith([saleEntry.clientGestureId]);
      expect(state.canCancelLastSale).toBeFalse();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('offers the ISBN-10 control key X on the manual keypad', () => {
    expect(component.manualKeys as readonly string[]).toContain('X');

    component.openManualInput();
    fixture.detectChanges();

    const keypadLabels = Array.from(
      fixture.nativeElement.querySelectorAll('.manual-key') as NodeListOf<HTMLButtonElement>,
    ).map(button => button.textContent?.trim());
    expect(keypadLabels).toContain('X');
  });

  it('describes the manual input as 10 or 13 ISBN characters', () => {
    component.openManualInput();
    component.manualIsbn = '123456789X';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.manual-count')?.textContent)
      .toContain('10 caractères');
    expect(fixture.nativeElement.querySelector('.manual-count')?.textContent)
      .toContain('10 ou 13');
  });

  it('does not label the current pending scan as a separate status action', () => {
    const screenFixture = TestBed.createComponent(ScannerComponent);
    const screenComponent = screenFixture.componentInstance;
    screenComponent.screen = 'tri';
    screenComponent.localScan = createLocalScanResult();
    screenComponent.pendingDecisionCount = 1;
    screenFixture.detectChanges();

    expect(screenComponent.hasActionableStatus).toBeFalse();
    expect(screenFixture.nativeElement.querySelector('.status-strip')).toBeNull();

    screenFixture.destroy();
  });

  it('does not show an action strip for transmissions handled automatically', () => {
    const screenFixture = TestBed.createComponent(ScannerComponent);
    const screenComponent = screenFixture.componentInstance;
    screenComponent.screen = 'tri';
    screenComponent.isOnline = true;
    screenComponent.pendingTransmissionCount = 1;
    screenFixture.detectChanges();

    expect(screenComponent.hasActionableStatus).toBeFalse();
    expect(screenFixture.nativeElement.querySelector('.status-strip')).toBeNull();

    screenFixture.destroy();
  });

  it('describes a decided book waiting for synchronization instead of another decision', () => {
    const screenFixture = TestBed.createComponent(ScannerComponent);
    const screenComponent = screenFixture.componentInstance;
    screenComponent.screen = 'tri';
    screenComponent.pendingTransmissionCount = 1;
    screenFixture.detectChanges();

    expect(screenComponent.statusSummary)
      .toBe('1 opération enregistrée attend la synchronisation.');
    expect(screenComponent.infoAlerts.find(alert => alert.id === 'pending-transmissions')?.message)
      .toBe('1 opération enregistrée à synchroniser');

    screenFixture.destroy();
  });

  it('keeps a failed synchronization visible while transmissions remain pending', () => {
    const screenFixture = TestBed.createComponent(ScannerComponent);
    const screenComponent = screenFixture.componentInstance;
    screenComponent.screen = 'tri';
    screenComponent.isOnline = true;
    screenComponent.pendingTransmissionCount = 1;
    screenComponent.syncStatus = 'error';
    screenComponent.syncAlert = {
      id: 'sync',
      level: 'info',
      message: 'La synchronisation a échoué ; les gestes restent conservés localement.',
    };
    screenFixture.detectChanges();

    expect(screenComponent.hasActionableStatus).toBeTrue();
    expect(screenFixture.nativeElement.querySelector('.status-strip')).not.toBeNull();

    screenFixture.destroy();
  });

  it('keeps earlier pending decisions visible while the current scan awaits a decision', () => {
    const screenFixture = TestBed.createComponent(ScannerComponent);
    const screenComponent = screenFixture.componentInstance;
    screenComponent.screen = 'tri';
    screenComponent.localScan = createLocalScanResult();
    screenComponent.pendingDecisionCount = 2;
    screenFixture.detectChanges();

    expect(screenComponent.hasActionableStatus).toBeTrue();
    expect(screenComponent.statusSummary).toContain('1 livre');
    expect(screenFixture.nativeElement.querySelector('.status-strip')).not.toBeNull();

    screenFixture.destroy();
  });

  it('keeps status feedback below the session bar and opens actions from the compact strip', () => {
    for (const screen of ['tri', 'cash'] as const) {
      const screenFixture = TestBed.createComponent(ScannerComponent);
      const screenComponent = screenFixture.componentInstance;
      screenComponent.screen = screen;
      screenComponent.pendingDecisionCount = 2;
      screenComponent.pendingTransmissionCount = 3;
      screenComponent.isOnline = false;
      screenFixture.detectChanges();

      expect(screenFixture.nativeElement.querySelector('.alert-rail')).toBeNull();
      const modeHeader = screenFixture.nativeElement.querySelector('.mode-header') as HTMLElement;
      const sessionBar = screenFixture.nativeElement.querySelector('.session-bar') as HTMLElement;
      const panel = screenFixture.nativeElement.querySelector('.status-strip') as HTMLButtonElement | null;
      expect(panel).not.toBeNull();
      expect(panel?.textContent).toContain('(hors connexion)');
      expect(panel?.textContent).toContain('(action à faire)');
      const statusAnchor = sessionBar ?? modeHeader;
      if (sessionBar) {
        expect(modeHeader.compareDocumentPosition(sessionBar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
      expect(statusAnchor.compareDocumentPosition(panel as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      panel?.click();
      screenFixture.detectChanges();

      const modal = screenFixture.nativeElement.querySelector('.status-modal') as HTMLElement | null;
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('Hors connexion');
      expect(modal?.textContent).toContain('2 décisions à prendre');
      expect(modal?.textContent).toContain('3 opérations enregistrées à synchroniser');

      screenFixture.destroy();
    }
  });

  it('does not announce a successful automatic synchronization', async () => {
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    sync.syncAll.and.resolveTo({
      catalog: {booksReceived: 2, booksRemoved: 0, watermark: 'watermark'},
      outbox: {sent: 0, remaining: 0, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });
    const status = TestBed.inject(ScanStatusService);
    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      null,
      null,
      sync,
      status,
    );
    localComponent.authAvailable = true;
    localComponent.isAuthenticated = true;
    localComponent.isOnline = true;
    (localComponent as unknown as {localModeReady: boolean}).localModeReady = true;
    const showSuccess = spyOn(status, 'showSuccess').and.callThrough();
    const trySync = (localComponent as unknown as {trySync: () => void}).trySync;

    trySync.call(localComponent);
    await new Promise<void>(resolve => window.setTimeout(resolve, 0));
    trySync.call(localComponent);
    await new Promise<void>(resolve => window.setTimeout(resolve, 0));

    expect(localComponent.syncToast).toBeNull();
    expect(sync.syncAll).toHaveBeenCalledTimes(2);
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it('lets the operator dismiss an explicit success toast', () => {
    const status = TestBed.inject(ScanStatusService);
    status.showSuccess('Données hors ligne protégées');
    fixture.detectChanges();

    const dismissButton = fixture.nativeElement.querySelector(
      '.scan-toast-dismiss',
    ) as HTMLButtonElement | null;
    expect(dismissButton).not.toBeNull();
    expect(dismissButton?.getAttribute('aria-label')).toBe('Fermer la notification');

    dismissButton?.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.scan-toast')).toBeNull();
  });

  it('keeps blocking details available from the compact status modal', () => {
    const railFixture = TestBed.createComponent(ScannerComponent);
    const railComponent = railFixture.componentInstance;
    railComponent.authDegraded = true;
    railComponent.pendingTransmissionCount = 4;
    railComponent.isOnline = false;
    railComponent.syncAlert = {
      id: 'sync',
      level: 'critical',
      message: '2 entrées ont été mises en quarantaine. Prévenez un responsable.',
    };
    railFixture.detectChanges();

    expect(railComponent.priorityAlerts.map(alert => alert.id)).toEqual(['sync', 'auth-degraded']);
    expect(railComponent.infoAlerts.map(alert => alert.id))
      .toEqual(['offline', 'pending-transmissions']);
    expect(railComponent.hasActionableStatus).toBeTrue();
    railComponent.openStatusModal();
    railFixture.detectChanges();

    const modal = railFixture.nativeElement.querySelector('.status-modal') as HTMLElement;
    expect(modal.textContent).toContain('Hors connexion');
    expect(modal.textContent).toContain('2 entrées ont été mises en quarantaine');
    expect(modal.textContent).toContain('4 opérations enregistrées à synchroniser');

    railFixture.destroy();
  });

  it('keeps an unusable local store critical without showing a persistence warning banner', () => {
    const unusable = TestBed.createComponent(ScannerComponent);
    unusable.componentInstance.persistenceStatus =
      {available: false, persisted: false, requestAttempted: true};
    unusable.detectChanges();

    expect(unusable.componentInstance.priorityAlerts[0].level).toBe('critical');
    expect(unusable.componentInstance.priorityAlerts[0].message).toContain('IndexedDB');
    expect(unusable.nativeElement.querySelector('.status-strip')).not.toBeNull();
    unusable.destroy();

    const fragile = TestBed.createComponent(ScannerComponent);
    fragile.componentInstance.persistenceStatus =
      {available: true, persisted: false, requestAttempted: true};
    fragile.detectChanges();

    expect(fragile.componentInstance.storageCapabilityAlert?.level).toBe('warning');
    expect(fragile.componentInstance.priorityAlerts[0].level).toBe('warning');
    expect(fragile.componentInstance.priorityAlerts[0].message)
      .toContain('Données hors ligne non protégées');
    expect(fragile.nativeElement.querySelector('.status-strip')).toBeNull();
    fragile.destroy();

    const healthy = TestBed.createComponent(ScannerComponent);
    healthy.componentInstance.persistenceStatus =
      {available: true, persisted: true, requestAttempted: true};
    healthy.detectChanges();

    expect(healthy.componentInstance.hasAlerts).toBeFalse();
    healthy.destroy();
  });

  it('does not let the persistence warning replace another status in the strip', () => {
    const statusFixture = TestBed.createComponent(ScannerComponent);
    const statusComponent = statusFixture.componentInstance;
    statusComponent.persistenceStatus =
      {available: true, persisted: false, requestAttempted: true};
    statusComponent.authDegraded = true;
    statusFixture.detectChanges();

    const strip = statusFixture.nativeElement.querySelector('.status-strip') as HTMLElement | null;
    expect(strip).not.toBeNull();
    expect(strip?.textContent).toContain('Reconnectez-vous');
    expect(strip?.textContent).not.toContain('Données hors ligne non protégées');

    statusFixture.destroy();
  });

  it('does not show the persistence warning on either pre-scan choice screen', () => {
    for (const screen of ['home', 'session-mode'] as const) {
      const choiceFixture = TestBed.createComponent(ScannerComponent);
      choiceFixture.componentInstance.screen = screen;
      choiceFixture.componentInstance.persistenceStatus =
        {available: true, persisted: false, requestAttempted: true};
      choiceFixture.detectChanges();

      expect(choiceFixture.nativeElement.querySelector('.status-strip')).toBeNull();
      expect(choiceFixture.componentInstance.priorityAlerts.map(alert => alert.id))
        .not.toContain('storage-capability');

      choiceFixture.destroy();
    }
  });

  it('offers browser storage protection instead of a synchronization retry', () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['requestPersistentStorage'],
    );
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    (component as unknown as {scanWorkflow: ScanWorkflowService | null}).scanWorkflow = workflow;
    (component as unknown as {scanSync: ScanSyncService | null}).scanSync = sync;
    (component as unknown as {localModeReady: boolean}).localModeReady = true;
    component.isAuthenticated = true;
    component.persistenceStatus =
      {available: true, persisted: false, requestAttempted: true};
    component.screen = 'tri';
    component.openStatusModal();
    fixture.detectChanges();

    const modal = fixture.nativeElement.querySelector('.status-modal') as HTMLElement;
    expect(modal.querySelector('#status-modal-title')?.textContent).toContain('Données hors ligne');
    expect(modal.textContent).toContain('Protéger les données hors ligne');
    expect(modal.textContent).not.toContain('Synchroniser maintenant');
  });

  it('retries persistent storage and closes the status when the browser accepts it', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['requestPersistentStorage'],
    );
    workflow.requestPersistentStorage.and.resolveTo({
      available: true,
      persisted: true,
      requestAttempted: true,
    });
    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
      TestBed.inject(ScanStatusService),
    );
    localComponent.persistenceStatus =
      {available: true, persisted: false, requestAttempted: true};
    localComponent.screen = 'tri';
    localComponent.statusModalOpen = true;

    await localComponent.protectOfflineData();

    expect(workflow.requestPersistentStorage).toHaveBeenCalledOnceWith();
    expect(localComponent.persistenceStatus?.persisted).toBeTrue();
    expect(localComponent.storageCapabilityAlert).toBeNull();
    expect(localComponent.statusModalOpen).toBeFalse();
  });

  it('keeps the warning and explains when the browser declines protection', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['requestPersistentStorage'],
    );
    workflow.requestPersistentStorage.and.resolveTo({
      available: true,
      persisted: false,
      requestAttempted: true,
    });
    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
      TestBed.inject(ScanStatusService),
    );
    localComponent.persistenceStatus =
      {available: true, persisted: false, requestAttempted: true};
    localComponent.screen = 'tri';
    localComponent.statusModalOpen = true;

    await localComponent.protectOfflineData();

    expect(localComponent.storageCapabilityAlert).not.toBeNull();
    expect(localComponent.storagePersistenceFeedback).toContain('n’a pas accepté');
    expect(localComponent.statusModalOpen).toBeTrue();
  });

  it('does not duplicate the persistence explanation in its status modal', () => {
    const statusFixture = TestBed.createComponent(ScannerComponent);
    const statusComponent = statusFixture.componentInstance;
    statusComponent.persistenceStatus =
      {available: true, persisted: false, requestAttempted: true};
    statusFixture.detectChanges();
    statusComponent.openStatusModal();
    statusFixture.detectChanges();

    const warning = statusComponent.storageCapabilityAlert?.message ?? '';
    const modalText = (statusFixture.nativeElement.querySelector('.status-modal') as HTMLElement).textContent ?? '';
    expect(modalText.split(warning).length - 1).toBe(1);

    statusFixture.destroy();
  });

  it('uses the synchronized next fair date and alert delay in the session copy', () => {
    component.nextFair = {
      id: 'fair-1',
      name: 'Bourse de septembre',
      dateStart: '2026-09-14T09:00:00+02:00',
      dateEnd: '2026-09-14T18:00:00+02:00',
      openAt: '2026-09-14T09:00:00+02:00',
      closeAt: '2026-09-14T18:00:00+02:00',
    } satisfies ScanNextBookFair;
    component.associationSettings = {
      duplicateThreshold: 5,
      demandSalesThreshold: 1,
      deadStockMinAgeDays: 30,
      deadStockMinQuantity: 1,
      watchlistMaxItems: 100,
      alertCooldownDays: 30,
      sessionIdleTimeoutMinutes: 120,
      alertDelayMinutes: 90,
      updatedAt: '2026-09-03T08:00:00Z',
    } satisfies ScanAssociationSettings;

    expect(component.nextFairShortLabel).toContain('14 septembre 2026');
    expect(component.nextFairLongLabel).toContain('14 septembre 2026');
    expect(component.correctionWindowLabel).toBe('1 h 30');
  });

  it('opens a new session mode screen after a session has been ended', async () => {
    component.session = createSession();
    component.sessionCounts = {
      scannedCount: 2,
      keptCount: 2,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };

    await component.endSession();
    component.returnHome();
    await component.startSorting();

    expect(component.screen).toBe('session-mode');
  });

  it('clears the durable session only after the sync service confirms close', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>('ScanWorkflowService', [
      'requestClose',
      'getOutboxCounts',
      'getSession',
      'getSessionScanHistory',
      'getSettings',
      'getCatalogSyncState',
    ]);
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    const session = createSession();
    const completedScan = createLocalScanResult();
    completedScan.entry = {...completedScan.entry, status: 'Kept', kept: true};
    const requestedSession = {...session, closeRequested: true, closeReason: 'Manual' as const};

    workflow.requestClose.and.resolveTo(requestedSession);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 0});
    workflow.getSession.and.returnValues(
      Promise.resolve(requestedSession),
      Promise.resolve(null),
    );
    workflow.getSessionScanHistory.and.resolveTo([]);
    sync.syncAll.and.resolveTo({
      catalog: {booksReceived: 0, booksRemoved: 0, watermark: 'watermark'},
      outbox: {sent: 1, remaining: 0, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: true,
      sessionCounts: {
        scannedCount: 1,
        keptCount: 1,
        rejectedCount: 0,
        heldForManualRequestCount: 1,
        manualRequestMissedIsbns: ['9782070363735'],
      },
    });

    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = workflow;
    (component as unknown as {scanSync: ScanSyncService}).scanSync = sync;
    (component as unknown as {localModeReady: boolean}).localModeReady = true;
    component.authAvailable = true;
    component.isAuthenticated = true;
    component.isOnline = true;
    component.session = session;
    component.sessionCounts = {
      scannedCount: 1,
      keptCount: 1,
      rejectedCount: 0,
      heldForManualRequestCount: 0,
      manualRequestMissedIsbns: [],
    };
    component.localScan = completedScan;

    await component.endSession();

    expect(workflow.requestClose).toHaveBeenCalledOnceWith('Manual');
    expect(sync.syncAll).toHaveBeenCalledOnceWith({forceCatalog: false, retryIfDue: false});
    expect(component.session).toBeNull();
    expect(component.screen).toBe('session-end');
    expect(sessionSummary.summary()?.counts).toEqual({
      scannedCount: 1,
      keptCount: 1,
      rejectedCount: 0,
      heldForManualRequestCount: 1,
      manualRequestMissedIsbns: ['9782070363735'],
    });
  });

  it('shows the manual request hold and missed-book messages at session end', () => {
    const missedIsbn = '9782070363735';
    const summaryFixture = TestBed.createComponent(ScannerComponent);
    const summaryComponent = summaryFixture.componentInstance;
    const counts = {
      scannedCount: 2,
      keptCount: 2,
      rejectedCount: 0,
      heldForManualRequestCount: 1,
      manualRequestMissedIsbns: [missedIsbn],
    };
    summaryComponent.completedSession = createSession();
    summaryComponent.completedSessionCounts = counts;
    summaryComponent.sessionDurationLabel = '2 min de tri';
    summaryComponent.manualRequestMissedTitles.set(missedIsbn, 'Le Petit Prince');
    summaryComponent.screen = 'session-end';
    summaryFixture.detectChanges();

    expect(summaryFixture.nativeElement.querySelector('.manual-request-summary-held')?.textContent.trim())
      .toBe('1 livres mis de côté pour des demandes manuelles. La présidente les retrouve dans l’administration.');
    expect(summaryFixture.nativeElement.querySelector('.manual-request-summary-missed')?.textContent.trim())
      .toBe("Le Petit Prince n'est plus attendu : la demande a été servie par un autre poste. Remettez-le avec les livres gardés.");
    summaryFixture.destroy();
  });
  it('starts synchronizing after a scan is stored locally', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      [
        'recordScan',
        'cacheMetadata',
        'getOutboxCounts',
        'getSession',
        'getSessionScanHistory',
        'getSettings',
        'getCatalogSyncState',
      ],
    );
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    workflow.recordScan.and.returnValue(Promise.resolve(createLocalScanResult()));
    workflow.cacheMetadata.and.returnValue(Promise.resolve());
    workflow.getOutboxCounts.and.returnValue(Promise.resolve({pendingDecisionCount: 0, pendingTransmissionCount: 1}));
    workflow.getSession.and.returnValue(Promise.resolve(createSession()));
    workflow.getSessionScanHistory.and.resolveTo([]);
    sync.syncAll.and.returnValue(Promise.resolve({
      catalog: {booksReceived: 0, booksRemoved: 0, watermark: 'watermark'},
      outbox: {sent: 0, remaining: 1, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    }));
    metadataService.getMetadata.and.returnValue(of(createMetadata()));

    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      sync,
    );
    localComponent.authAvailable = true;
    localComponent.isAuthenticated = true;
    localComponent.isOnline = true;
    (localComponent as unknown as {localModeReady: boolean}).localModeReady = true;

    await localComponent.lookup('9782070363735', 'tri');

    expect(sync.syncAll).toHaveBeenCalled();
  });

  it('keeps a session open while its last scan still needs a decision', async () => {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['requestClose'],
    );
    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      null,
    );
    localComponent.session = createSession();
    localComponent.localScan = createLocalScanResult();

    await localComponent.endSession();

    expect(workflow.requestClose).not.toHaveBeenCalled();
    expect(localComponent.screen).toBe('tri');
    expect(localComponent.syncError).toContain('dernier livre');
  });

  it('shows the scanned client in the cashier header without exposing the signed-in volunteer', () => {
    component.openCash();
    component.accountName = 'Bénévole connecté';
    const scannedName = 'Camille au nom volontairement très long';
    passageState.set({kind: 'associated', displayLabel: scannedName});
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('.cash-header') as HTMLElement;
    const buyerName = header.querySelector('.cash-header-label') as HTMLElement;

    expect(buyerName.textContent?.trim()).toBe(scannedName);
    expect(getComputedStyle(buyerName).overflow).toBe('hidden');
    expect(getComputedStyle(buyerName).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(buyerName).textOverflow).toBe('ellipsis');
    expect(header.textContent).not.toContain('Client :');
    expect(header.textContent).not.toContain('CAISSE 2');
    expect(header.textContent).not.toContain('Bénévole connecté');
    const scanButton = header.querySelector('[data-testid="cash-member-scan"]') as HTMLButtonElement;
    const homeButton = header.querySelector('.cash-header-home') as HTMLButtonElement;
    expect(scanButton).not.toBeNull();
    expect(homeButton.textContent).toContain('Accueil');

    scanButton.click();
    expect(passageAssociation.startAssociation).toHaveBeenCalledOnceWith();
    homeButton.click();
    expect(component.screen).toBe('home');
  });

  it('fills and slightly enlarges the cashier camera area without a default refocus prompt', () => {
    component.openCash();
    component.cameraActive = true;
    fixture.detectChanges();

    const screen = fixture.nativeElement.querySelector('.cash-screen') as HTMLElement;
    const slot = fixture.nativeElement.querySelector('.cash-screen .camera-slot-band') as HTMLElement;
    const preview = fixture.nativeElement.querySelector('.camera-engine-host-active') as HTMLElement;
    const screenBounds = screen.getBoundingClientRect();
    const slotBounds = slot.getBoundingClientRect();
    const previewBounds = preview.getBoundingClientRect();

    expect(slotBounds.left).toBeCloseTo(screenBounds.left, 0);
    expect(slotBounds.width).toBeCloseTo(screenBounds.width, 0);
    expect(slotBounds.height).toBeGreaterThanOrEqual(160);
    expect(previewBounds.width).toBeCloseTo(slotBounds.width, 0);
    expect(previewBounds.height).toBeCloseTo(slotBounds.height, 0);
    expect(getComputedStyle(preview, '::before').content).not.toContain('Touchez');
  });

  it('keeps the three cashier actions in the bottom dock and shows only the compact book count', () => {
    component.openCash();
    fixture.detectChanges();

    const dockButtons = Array.from(
      fixture.nativeElement.querySelectorAll('.cash-dock button') as NodeListOf<HTMLButtonElement>,
      button => button.textContent?.trim(),
    );
    const summary = fixture.nativeElement.querySelector('.cash-session-summary') as HTMLElement;

    expect(dockButtons).toEqual(['Annuler dernier', 'Saisir un code', 'Valider']);
    expect(summary.textContent).toContain('0 livre sorti');
    expect(summary.textContent).not.toContain('SESSION EN COURS');
  });

  it('shows a scanned client as pending when the card cannot be resolved offline', () => {
    component.openCash();
    passageState.set({kind: 'pending-offline'});
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('.cash-header') as HTMLElement;

    expect(header.textContent).toContain('Compte en attente');
    expect(header.querySelector('.cash-header-feedback')?.textContent).toContain('en attente du réseau');
  });

  it('shows an anonymous account name and validates without an association warning', async () => {
    component.openCash();
    (component as unknown as {scanWorkflow: ScanWorkflowService}).scanWorkflow = createCashWorkflow();
    component.cashItems = [createCashItem('anonymous', 'Livre vendu')];
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('.cash-header') as HTMLElement;
    expect(header.querySelector('.cash-header-label')?.textContent?.trim()).toBe('Anonyme');
    expect(header.textContent).not.toContain('Client :');
    expect(fixture.nativeElement.textContent).not.toContain('Association en attente');

    await component.validateCash();

    expect(component.cashItems).toEqual([]);
    expect(component.cashMessage).toContain('livre enregistré localement');
    expect(component.cashMessage).not.toContain('Association');
  });

  it('sends the same checkoutPassageId on every sale of an associated passage', async () => {
    passageState.set({kind: 'associated', displayLabel: 'Camille'});
    const workflow = createCashWorkflow();
    rareCash.recordSales.and.resolveTo([createRareSaleOutboxEntry()]);
    const localComponent = createCashComponent(workflow);
    localComponent.session = createSession({remoteSessionId: 'remote-session-1'});
    localComponent.cashItems = [
      createCashItem('ordinary', 'Livre ordinaire'),
      {
        ...createCashItem('rare', 'Livre rare'),
        isRare: true,
        rareBookId: 'rare-server-1',
      },
    ];

    await localComponent.validateCash();

    const ordinaryArgs = workflow.recordCashSales.calls.mostRecent().args;
    const passageId = ordinaryArgs[2];
    const rareArgs = rareCash.recordSales.calls.mostRecent().args;
    expect(passageId).toEqual(jasmine.any(String));
    expect(rareArgs[3]).toBe(passageId);
    expect(rareArgs[1]).toBe(ordinaryArgs[1]);
    expect(commitPassageAssociation).toHaveBeenCalledOnceWith(passageId, ordinaryArgs[1]);
  });

  it('does not create a passage id for an anonymous sale', async () => {
    passageState.set({kind: 'anonymous'});
    const workflow = createCashWorkflow();
    const localComponent = createCashComponent(workflow);
    localComponent.cashItems = [createCashItem('anonymous', 'Livre vendu')];

    await localComponent.validateCash();

    expect(workflow.recordCashSales).toHaveBeenCalledOnceWith(['9782070363735']);
    expect(commitPassageAssociation).not.toHaveBeenCalled();
    expect(passageState()).toEqual({kind: 'anonymous'});
  });

  it('treats an ISBN scanned while waiting for a card as a book', async () => {
    passageState.set({kind: 'resolving'});
    metadataService.getMetadata.and.returnValue(of(createMetadata()));
    component.screen = 'cash';

    await component.lookup('9782070363735', 'cash');

    expect(passageAssociation.submitCredential).not.toHaveBeenCalled();
    expect(component.cashItems).toHaveSize(1);
    expect(component.cashItems[0].isbn13).toBe('9782070363735');
  });

  it('never claims visibility in Mes achats while offline', async () => {
    passageState.set({kind: 'pending-offline'});
    const workflow = createCashWorkflow();
    const localComponent = createCashComponent(workflow);
    localComponent.cashItems = [createCashItem('offline', 'Livre vendu')];

    await localComponent.validateCash();

    expect(localComponent.cashMessage).toContain('Association en attente de synchronisation.');
    expect(localComponent.cashMessage).not.toContain('visibles dans Mes achats');
  });

  it('returns to Vente anonyme after validation', async () => {
    passageState.set({kind: 'associated', displayLabel: 'Camille'});
    const workflow = createCashWorkflow();
    const localComponent = createCashComponent(workflow);
    localComponent.cashItems = [createCashItem('associated', 'Livre vendu')];

    await localComponent.validateCash();

    expect(passageState()).toEqual({kind: 'anonymous'});
    expect(passageAssociation.clear).toHaveBeenCalled();
  });

  it('accepts a manually entered recovery code while waiting for a card', async () => {
    component.openCash();
    passageState.set({kind: 'resolving'});
    component.openManualInput();
    component.manualIsbn = 'LUNE 4271';
    fixture.detectChanges();

    const recoveryInput = fixture.nativeElement.querySelector('#manual-member-code') as HTMLInputElement;
    expect(recoveryInput.type).toBe('text');
    expect(fixture.nativeElement.querySelector('.manual-keypad')).toBeNull();

    await component.validateManualIsbn();

    expect(passageAssociation.submitCredential).toHaveBeenCalledOnceWith('LUNE 4271');
    expect(component.screen).toBe('cash');
  });

  function createCashWorkflow(): jasmine.SpyObj<ScanWorkflowService> {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['recordCashSales', 'getOutboxCounts', 'getSession', 'getSettings', 'getCatalogSyncState'],
    );
    workflow.recordCashSales.and.resolveTo([createSaleOutboxEntry()]);
    workflow.getOutboxCounts.and.resolveTo({pendingDecisionCount: 0, pendingTransmissionCount: 1});
    workflow.getSession.and.resolveTo(null);
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    return workflow;
  }

  function createCashComponent(workflow: ScanWorkflowService): ScannerComponent {
    const internals = component as unknown as {
      changeDetector: ChangeDetectorRef;
      destroyRef: DestroyRef;
    };
    const sync = jasmine.createSpyObj<ScanSyncService>('ScanSyncService', ['syncAll']);
    sync.syncAll.and.resolveTo({
      catalog: null,
      outbox: {sent: 0, remaining: 0, stoppedOnError: false, newlyOrphaned: 0, newlyQuarantined: 0},
      closed: false,
    });
    const localComponent = new ScannerComponent(
      metadataService,
      cameraService,
      internals.changeDetector,
      internals.destroyRef,
      workflow,
      null,
      sync,
      null,
      null,
      null,
      null,
      rareCash,
      passageAssociation,
    );
    localComponent.isOnline = false;
    return localComponent;
  }

  function createMetadata(title = 'Le Petit Prince'): BookMetadata {
    return {
      isbn13: '9782070363735',
      title,
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1946,
      coverUrl: null,
      source: 'BnF',
      workId: null,
      retrievedAt: '2026-09-03T08:00:00Z',
    };
  }

  function createLocalScanResult(): LocalScanResult {
    return {
      entry: {
        clientGestureId: 'gesture-1',
        clientSessionId: 'session-1',
        isbn13: '9782070363735',
        occurredAt: '2026-09-03T08:00:00Z',
        createdAt: '2026-09-03T08:00:00Z',
        status: 'Pending',
        kept: null,
        catalogApplied: false,
        verdict: 'FirstCopy',
        quantityAvailable: 0,
        quantityAnnounced: 0,
        salesCount: 0,
        isRare: false,
        attemptCount: 0,
        lastAttemptAt: null,
        lastError: null,
      },
      verdict: {
        verdict: 'FirstCopy',
        favoriteCount: 0,
        totalKnownQuantity: 0,
        salesCount: 0,
        activeRequesterCount: 0,
        isRare: false,
        isKnown: false,
        otherEditions: [],
      },
      catalogBook: null,
      isImmediateRepeat: false,
    };
  }

  function createCashItem(id: string, title: string) {
    return {
      id,
      isbn13: '9782070363735',
      title,
      authors: null,
      publisher: null,
      publicationYear: null,
      isRare: false,
      quantityAvailable: 0,
      quantityAnnounced: 0,
    };
  }

  function createSaleOutboxEntry(): ScanSaleOutboxEntry {
    return {
      clientGestureId: 'sale-1',
      isbn13: '9782070363735',
      quantity: 1,
      status: 'Pending',
      occurredAt: '2026-09-03T08:01:00.000Z',
      createdAt: '2026-09-03T08:01:00.000Z',
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
    };
  }

  function createRareSaleOutboxEntry(): ScanRareSaleOutboxEntry {
    return {
      clientGestureId: 'rare-sale-1',
      clientSessionId: 'session-1',
      rareBookId: 'rare-server-1',
      scanSessionId: 'remote-session-1',
      assoEventsId: null,
      occurredAt: '2026-09-03T08:01:00.000Z',
      createdAt: '2026-09-03T08:01:00.000Z',
      status: 'Pending',
      attemptCount: 0,
      lastAttemptAt: null,
      lastError: null,
    };
  }

  function createRareBook(overrides: Partial<ScanRareBook> = {}): ScanRareBook {
    return {
      clientId: 'rare-client-1',
      serverId: 'rare-server-1',
      clientGestureId: 'rare-create-1',
      isbn13: '9782070363735',
      title: 'Livre rare',
      authorMention: 'Auteur',
      publisher: 'Éditeur',
      publicationYear: 1900,
      price: 60,
      condition: 'Très bon état',
      publicDescription: null,
      status: 'Published',
      isSold: false,
      thumbnail: null,
      updatedAt: '2026-09-03T08:00:00.000Z',
      rowVersion: 'AAAA',
      syncStatus: 'Synced',
      lastError: null,
      ...overrides,
    };
  }

  function createLookupResponse(
    overrides: Partial<ScanCatalogLookupResponse> = {},
  ): ScanCatalogLookupResponse {
    return {
      generatedAt: '2026-09-04T08:00:00.000Z',
      book: {
        isbn13: '9782070363735',
        title: 'Le Petit Prince',
        authors: 'Antoine de Saint-Exupéry',
        workId: 'work-1',
        workKey: null,
        publisher: 'Gallimard',
        publicationYear: 1943,
        physicalFormat: 'Poche',
        coverUrl: null,
        otherIsbns: [],
        qtyAvailable: 1,
        qtyAnnounced: 0,
        salesCount: 0,
        isWanted: false,
        favoriteCount: 0,
        isManuallyRequested: false,
        isRare: false,
        updatedAt: '2026-09-04T07:59:00.000Z',
      },
      rareBook: null,
      settings: {
        duplicateThreshold: 5,
        demandSalesThreshold: 1,
        deadStockMinAgeDays: 180,
        deadStockMinQuantity: 3,
        watchlistMaxItems: 20,
        alertCooldownDays: 30,
        sessionIdleTimeoutMinutes: 45,
        alertDelayMinutes: 120,
        updatedAt: '2026-09-04T07:00:00.000Z',
      },
      relatedBooks: [],
      ...overrides,
    };
  }

  function createLocalScanWorkflow(localScan: LocalScanResult) {
    const workflow = jasmine.createSpyObj<ScanWorkflowService>(
      'ScanWorkflowService',
      ['recordScan', 'cacheMetadata', 'getSession', 'getSettings', 'getCatalogSyncState'],
    );
    workflow.recordScan.and.resolveTo(localScan);
    workflow.cacheMetadata.and.resolveTo();
    workflow.getSession.and.resolveTo(null);
    workflow.getSettings.and.resolveTo(null);
    workflow.getCatalogSyncState.and.resolveTo(null);
    return workflow;
  }

  function createSession(overrides: Partial<ScanSessionSnapshot> = {}): ScanSessionSnapshot {
    return {
      key: 'active-session',
      clientSessionId: 'session-1',
      remoteSessionId: null,
      volunteerId: null,
      mode: 'AvailableNow',
      targetAssoEventsId: null,
      startedAt: '2026-09-03T08:00:00Z',
      lastScanAt: '2026-09-03T08:02:00Z',
      lastSyncAt: '2026-09-03T08:00:00Z',
      ...overrides,
    };
  }
});
