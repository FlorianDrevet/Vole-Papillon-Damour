import {PLATFORM_ID, provideZonelessChangeDetection, signal, WritableSignal} from '@angular/core';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, ParamMap, Router, RouterModule, convertToParamMap} from '@angular/router';
import {provideHttpClient} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import type {AccountInfo} from '@azure/msal-browser';
import {BehaviorSubject, Observable, Subject, of, throwError} from 'rxjs';
import {DesignSystemModule} from '@vpd/ui';

import {CatalogApiService} from '../../core/catalog-api.service';
import {CatalogAuthService} from '../../core/catalog-auth.service';
import {CatalogMemberApiService} from '../../core/catalog-member-api.service';
import {
  CatalogAddedWatchlistItem,
  CatalogBookReference,
  CatalogIsbndbEditionSearchResponse,
  CatalogReferenceSearchResponse,
  CatalogRareBook,
  CatalogRareBookPage,
  CatalogSearchResponse,
  CatalogWatchlistResponse,
} from '../../core/catalog.models';
import {CatalogSearchPageComponent} from './catalog-search-page.component';
import {CatalogSupportSelectorComponent} from './catalog-support-selector.component';
import {UnifiedCatalogComponent} from '../unified-catalog/unified-catalog.component';
import {BookCardComponent} from '../../shared/book-card/book-card.component';
import {CatalogRareBookCardComponent} from '../../shared/rare-book-card/rare-book-card.component';
import {CatalogAuthPromptComponent} from '../../shared/components/auth-prompt/catalog-auth-prompt.component';
import {CatalogCoverDirective} from '../../shared/catalog-cover.directive';

function emptyWatchlist(items: CatalogWatchlistResponse['items'] = []): CatalogWatchlistResponse {
  return {
    generatedAt: '',
    alertStatus: 'Active',
    bounceCount: 0,
    items,
  };
}

describe('CatalogSearchPageComponent', () => {
  let fixture: ComponentFixture<CatalogSearchPageComponent>;
  let api: jasmine.SpyObj<CatalogApiService>;
  let auth: {
    account: WritableSignal<AccountInfo | null>;
    initialized: WritableSignal<boolean>;
    isAuthenticated: WritableSignal<boolean>;
    error: WritableSignal<string | null>;
    initialize: jasmine.Spy;
    login: jasmine.Spy;
    register: jasmine.Spy;
    getApiAccessToken: jasmine.Spy;
    tryGetApiAccessToken: jasmine.Spy;
  };
  let memberApi: jasmine.SpyObj<CatalogMemberApiService>;
  let response$: Subject<CatalogSearchResponse>;
  let routeParams: BehaviorSubject<ParamMap>;

  const response: CatalogSearchResponse = {
    generatedAt: '2026-09-05T06:00:00Z',
    books: [{
      isbn13: '9791036377426',
      title: 'Petit Ours brun se promène en forêt',
      authors: 'Aubinais, Marie, Bour, Danièle',
      publisher: 'Bayard jeunesse',
      publicationYear: 2025,
      physicalFormat: null,
      language: 'fr',
      genre: 'Jeunesse',
      workId: null,
      coverUrl: null,
      quantityAvailable: 3,
      quantityAnnounced: 0,
      nextFairAt: null,
      lastAvailableAt: '2026-09-05T06:00:00Z',
      firstSeenAt: '2026-09-05T06:00:00Z',
      updatedAt: '2026-09-05T06:00:00Z',
      isRare: false,
    }],
    totalCount: 1,
    hasMore: false,
    page: 1,
    pageSize: 24,
    genres: ['Jeunesse'],
  };

  const reference: CatalogBookReference = {
    isbn13: '9782070612758',
    workId: 'OL42W',
    title: 'Le Petit Prince',
    authors: 'Antoine de Saint-Exupéry',
    publisher: 'Gallimard',
    publicationYear: 1999,
    coverUrl: 'https://covers.example.test/le-petit-prince.jpg',
    source: 'OpenLibrary',
  };

  const secondEditionReference: CatalogBookReference = {
    ...reference,
    isbn13: '9782070612759',
    publisher: 'Folio',
    publicationYear: 2015,
  };

  const otherWorkReference: CatalogBookReference = {
    ...secondEditionReference,
    isbn13: '9782070612760',
    workId: 'OL99W',
    title: 'Un autre titre',
  };

  beforeEach(async () => {
    sessionStorage.removeItem('vpd.catalog.pending-reference-follow');
    sessionStorage.removeItem('vpd.catalog.pending-genre-favorite');
    response$ = new Subject<CatalogSearchResponse>();
    routeParams = new BehaviorSubject<ParamMap>(convertToParamMap({q: 'saint-exupéry'}));
    api = jasmine.createSpyObj<CatalogApiService>(
      'CatalogApiService',
      ['search', 'getPublicRareBooks', 'searchReferences', 'searchIsbndbEditions'],
    );
    api.search.and.returnValue(of({generatedAt: '', books: [], totalCount: 0, hasMore: false, page: 1, pageSize: 24, genres: []}));
    api.getPublicRareBooks.and.returnValue(of({
      generatedAt: '',
      books: [],
      totalCount: 0,
      page: 1,
      pageSize: 24,
      shelves: [],
    }));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference],
      page: 1,
      pageSize: 20,
    }));

    auth = {
      account: signal<AccountInfo | null>(null),
      initialized: signal(true),
      isAuthenticated: signal(false),
      error: signal<string | null>(null),
      initialize: jasmine.createSpy('initialize').and.resolveTo(),
      login: jasmine.createSpy('login'),
      register: jasmine.createSpy('register').and.resolveTo(),
      getApiAccessToken: jasmine.createSpy('getApiAccessToken'),
      tryGetApiAccessToken: jasmine.createSpy('tryGetApiAccessToken').and.resolveTo('member-token'),
    };
    memberApi = jasmine.createSpyObj<CatalogMemberApiService>('CatalogMemberApiService', [
      'addWatchlistItem',
      'getWatchlist',
      'getGenreFavorites',
      'addGenreFavorite',
      'removeGenreFavorite',
    ]);
    memberApi.getWatchlist.and.returnValue(of(emptyWatchlist()));
    memberApi.getGenreFavorites.and.returnValue(of({genres: []}));
    memberApi.addGenreFavorite.and.returnValue(of({genres: []}));
    memberApi.removeGenreFavorite.and.returnValue(of({genres: []}));

    await TestBed.configureTestingModule({
      declarations: [
        CatalogSearchPageComponent,
        UnifiedCatalogComponent,
        CatalogCoverDirective,
        BookCardComponent,
        CatalogRareBookCardComponent,
        CatalogAuthPromptComponent,
      ],
      imports: [FormsModule, RouterModule.forRoot([]), DesignSystemModule, CatalogSupportSelectorComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {provide: CatalogApiService, useValue: api},
        {provide: CatalogAuthService, useValue: auth},
        {provide: CatalogMemberApiService, useValue: memberApi},
        {provide: ActivatedRoute, useValue: {snapshot: {data: {}, queryParamMap: routeParams.value}, queryParamMap: routeParams}},
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogSearchPageComponent);
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify({ignoreCancelled: true}));

  it('uses the normal desktop and mobile search forms for vinyl results', async () => {
    fixture.componentRef.setInput('mediaSearch', true);
    routeParams.next(convertToParamMap({q: 'jazz', support: '2', vitesse: '3'}));
    fixture.detectChanges();
    const request = TestBed.inject(HttpTestingController).expectOne(req =>
      req.url.endsWith('/catalog/media') && req.params.get('kind') === '2' && req.params.get('speed') === '3');
    request.flush({items: [], page: 1, hasMore: false});
    await fixture.whenStable();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector<HTMLInputElement>('#catalog-search-desktop')?.value).toBe('jazz');
    expect(page.querySelector<HTMLInputElement>('#catalog-search-mobile')?.value).toBe('jazz');
    expect(page.querySelector('#media-results-title')?.textContent?.trim()).toBe('Vinyles');
    expect(page.querySelector('.filters-panel')).toBeNull();
    expect(api.search).not.toHaveBeenCalled();
  });

  it('offers list and grid controls and makes the grid view the default', async () => {
    api.search.and.returnValue(of(response));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const viewGroup = fixture.nativeElement.querySelector(
      '[role="group"][aria-label="Affichage des livres"]',
    ) as HTMLElement;
    const columnsGroup = fixture.nativeElement.querySelector(
      '[role="group"][aria-label="Nombre de cartes par rangée"]',
    ) as HTMLElement;
    const listButton = viewGroup?.querySelector('[data-view="list"]') as HTMLButtonElement;
    const gridButton = viewGroup?.querySelector('[data-view="grid"]') as HTMLButtonElement;
    const columnButtons = Array.from(
      columnsGroup?.querySelectorAll<HTMLButtonElement>('[data-columns]') ?? [],
    );

    expect(viewGroup).not.toBeNull();
    expect(listButton.getAttribute('aria-pressed')).toBe('false');
    expect(gridButton.getAttribute('aria-pressed')).toBe('true');
    expect(columnsGroup).not.toBeNull();
    expect(columnButtons.map(button => button.dataset['columns'])).toEqual(['3', '4', '5']);
    expect(columnButtons.map(button => button.getAttribute('aria-label'))).toEqual([
      '3 cartes par rangée',
      '4 cartes par rangée',
      '5 cartes par rangée',
    ]);
    expect(columnsGroup.querySelector('[data-columns="4"]')?.getAttribute('aria-pressed')).toBe('true');
    const grid = fixture.nativeElement.querySelector('.book-list.book-grid') as HTMLElement;
    expect(grid).not.toBeNull();
    expect(grid.style.getPropertyValue('--catalog-grid-columns')).toBe('4');
    expect(fixture.nativeElement.querySelector('.book-card--square')).not.toBeNull();
  });

  it('changes grid columns while preserving the search URL and avoiding a catalogue reload', async () => {
    routeParams.next(convertToParamMap({
      q: 'saint-exupéry',
      genre: 'Jeunesse',
      availability: 'all',
      includeExhausted: 'true',
      sort: 'relevance',
      page: '2',
      referencePage: '2',
      columns: '3',
    }));
    api.search.and.returnValue(of({...response, page: 2}));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const searchCount = api.search.calls.count();
    expect(fixture.nativeElement.querySelector('[data-columns="3"]')?.getAttribute('aria-pressed')).toBe('true');
    const button = fixture.nativeElement.querySelector('[data-columns="5"]') as HTMLButtonElement;

    button.click();
    fixture.detectChanges();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/recherche'], {
      queryParams: jasmine.objectContaining({
        q: 'saint-exupéry',
        genre: 'Jeunesse',
        availability: 'all',
        includeExhausted: true,
        sort: 'relevance',
        page: 2,
        referencePage: 2,
        columns: 5,
      }),
    });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    const grid = fixture.nativeElement.querySelector('.book-list.book-grid') as HTMLElement;
    expect(grid.style.getPropertyValue('--catalog-grid-columns')).toBe('5');
    expect(api.search).toHaveBeenCalledTimes(searchCount);
  });

  it('restores the selected grid columns from the URL', async () => {
    routeParams.next(convertToParamMap({q: 'saint-exupéry', columns: '5'}));
    api.search.and.returnValue(of(response));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-columns="5"]')?.getAttribute('aria-pressed')).toBe('true');
    const grid = fixture.nativeElement.querySelector('.book-list.book-grid') as HTMLElement;
    expect(grid.style.getPropertyValue('--catalog-grid-columns')).toBe('5');
  });

  it('falls back to four grid columns when the URL value is invalid', () => {
    routeParams.next(convertToParamMap({q: 'saint-exupéry', columns: '6'}));

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-columns="4"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('switches to list cards while preserving the search URL and avoiding a catalogue reload', async () => {
    routeParams.next(convertToParamMap({q: 'saint-exupéry', genre: 'Jeunesse', page: '2', columns: '5'}));
    api.search.and.returnValue(of({...response, page: 2}));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const searchCount = api.search.calls.count();

    fixture.componentInstance.selectView('list');
    fixture.detectChanges();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/recherche'], {
      queryParams: jasmine.objectContaining({
        q: 'saint-exupéry',
        genre: 'Jeunesse',
        page: 2,
        columns: 5,
        view: 'list',
      }),
    });
    expect(fixture.componentInstance.view).toBe('list');
    expect(fixture.componentInstance.response?.books).toHaveSize(1);
    expect(fixture.nativeElement.querySelector('[data-columns]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.book-list.book-grid')).toBeNull();
    expect(fixture.nativeElement.querySelector('.book-card--square')).toBeNull();
    expect(fixture.nativeElement.querySelector('.book-list')).not.toBeNull();

    routeParams.next(convertToParamMap({q: 'saint-exupéry', genre: 'Jeunesse', page: '2', columns: '5', view: 'list'}));
    fixture.detectChanges();

    expect(fixture.componentInstance.view).toBe('list');
    expect(api.search).toHaveBeenCalledTimes(searchCount);
  });

  it('restores grid view from a shared search URL', async () => {
    routeParams.next(convertToParamMap({q: 'saint-exupéry', view: 'grid'}));
    api.search.and.returnValue(of(response));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.view).toBe('grid');
    expect((fixture.nativeElement.querySelector('[data-view="grid"]') as HTMLButtonElement).getAttribute('aria-pressed'))
      .toBe('true');
    expect(fixture.nativeElement.querySelector('.book-card--square')).not.toBeNull();
  });

  it('shows a follow action for catalogue books in both grid and list views', async () => {
    api.search.and.returnValue(of(response));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.book-search-result .book-follow-button')).not.toBeNull();

    fixture.componentInstance.selectView('list');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.book-search-result .book-follow-button')).not.toBeNull();
  });

  it('follows a catalogue book as a precise edition when it has no work id', async () => {
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'catalog-watchlist-item',
      scope: 'Edition',
      workId: null,
      isbn13: response.books[0].isbn13,
      addedAt: '2026-09-05T06:00:00Z',
    }));
    api.search.and.returnValue(of(response));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.book-search-result .book-follow-button') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    if (!button) {
      return;
    }

    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const request = memberApi.addWatchlistItem.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
    expect(request).toEqual({
      scope: 'Edition',
      workId: null,
      isbn13: response.books[0].isbn13,
      title: response.books[0].title,
      authors: response.books[0].authors,
      publisher: response.books[0].publisher,
      publicationYear: response.books[0].publicationYear,
      coverUrl: response.books[0].coverUrl,
    });
    expect(fixture.nativeElement.querySelector('.book-search-result .book-followed')).not.toBeNull();
  });

  it('follows every edition of a catalogue book when it has a work id', async () => {
    const book = {...response.books[0], workId: 'OL42W'};
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'catalog-work-watchlist-item',
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      addedAt: '2026-09-05T06:00:00Z',
    }));
    api.search.and.returnValue(of({...response, books: [book]}));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.book-search-result .book-follow-button') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    if (!button) {
      return;
    }

    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const request = memberApi.addWatchlistItem.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
    expect(request).toEqual({
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      title: book.title,
      authors: book.authors,
      publisher: book.publisher,
      publicationYear: book.publicationYear,
      coverUrl: book.coverUrl,
    });
    expect(fixture.nativeElement.querySelector('.book-search-result .book-followed')).not.toBeNull();
  });

  it('uses the dedicated rare-book endpoint and cards when the rare filter is active', async () => {
    const rareBook: CatalogRareBook = {
      id: 'rare-1',
      slug: 'atlas-des-jardins',
      isbn13: '9782070408504',
      title: 'Atlas des jardins',
      authorMention: 'Un auteur',
      publisher: 'Un éditeur',
      publicationYear: 1920,
      price: 60,
      condition: 'GoodWithFlaws',
      publicDescription: null,
      status: 'Published',
      isSold: false,
      soldAt: null,
      photos: [],
    };
    const rarePage: CatalogRareBookPage = {
      generatedAt: '2026-09-17T10:00:00Z',
      books: [rareBook],
      totalCount: 1,
      page: 1,
      pageSize: 24,
    };
    api.getPublicRareBooks.and.returnValue(of(rarePage));
    routeParams.next(convertToParamMap({q: 'atlas', rare: 'true'}));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getPublicRareBooks).toHaveBeenCalledWith(jasmine.objectContaining({
      search: 'atlas',
      includeSold: false,
      sort: 'price-desc',
      page: 1,
      pageSize: 24,
    }));
    expect(fixture.nativeElement.querySelector('.rare-book-card')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.book-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('.view-switch')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Nombre de cartes par rangée"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Atlas des jardins');
  });

  it('explains the two catalogue scopes without exposing the reference provider', () => {
    fixture.detectChanges();

    expect(api.search).toHaveBeenCalled();
    expect(api.searchReferences).toHaveBeenCalledWith('saint-exupéry', 1, 20);
    expect(fixture.nativeElement.textContent).toContain('Dans la bourse aux livres');
    expect(fixture.nativeElement.textContent).toContain('Pas encore dans la bourse aux livres');
    expect(fixture.nativeElement.textContent).toContain('Pas encore dans la bourse aux livres');
    expect(fixture.nativeElement.textContent).not.toContain('Premier périmètre');
    expect(fixture.nativeElement.textContent).not.toContain('Second périmètre');
    expect(fixture.nativeElement.textContent).not.toContain('Référentiel externe');
    expect(fixture.nativeElement.textContent).not.toContain('Open Library');
    expect(fixture.nativeElement.textContent).not.toContain('OPENLIBRARY');
    expect(fixture.nativeElement.textContent).toContain('Le Petit Prince');
    expect(fixture.nativeElement.querySelector('.reference-follow--work')).not.toBeNull();
    expect((fixture.nativeElement.querySelector('.reference-follow--edition') as HTMLButtonElement).textContent)
      .toContain('Suivre cette édition');
  });

  it('does not render an external edition that is already in the catalogue', () => {
    api.search.and.returnValue(of({
      ...response,
      books: [{
        ...response.books[0],
        isbn13: reference.isbn13!,
        title: reference.title,
        authors: reference.authors,
        publisher: reference.publisher,
        publicationYear: reference.publicationYear,
        workId: reference.workId,
      }],
    }));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference, secondEditionReference],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const externalBlock = fixture.nativeElement.querySelector('.external-block') as HTMLElement;
    const cards = externalBlock.querySelectorAll('.reference-card');

    expect(cards).toHaveSize(1);
    expect(cards[0].textContent).toContain('Folio');
    expect(cards[0].textContent).not.toContain('Gallimard');
    expect(externalBlock.querySelector('.section-count')?.textContent).toContain('1 édition');
  });

  it('removes an external duplicate when the local response arrives afterwards', async () => {
    const localResults$ = new Subject<CatalogSearchResponse>();
    const externalResults$ = new Subject<CatalogReferenceSearchResponse>();
    api.search.and.returnValue(localResults$.asObservable());
    api.searchReferences.and.returnValue(externalResults$.asObservable());

    fixture.detectChanges();
    externalResults$.next({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference],
      page: 1,
      pageSize: 20,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.reference-card')).toHaveSize(1);

    localResults$.next({
      ...response,
      books: [{
        ...response.books[0],
        isbn13: reference.isbn13!,
      }],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.reference-card')).toHaveSize(0);
  });

  it('limits the search tab to available books by default without an exhausted filter', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.search).toHaveBeenCalledWith(jasmine.objectContaining({
      availability: 'available',
      includeExhausted: false,
    }));
    expect((fixture.nativeElement.querySelector(
      'input[name="availability"][value="available"]',
    ) as HTMLInputElement).checked).toBeTrue();
    expect(fixture.nativeElement.querySelector('input[name="includeExhausted"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Afficher les livres épuisés');
  });

  it('keeps a fixed shortlist and sorts the complete genre dialog by book count', async () => {
    const genres = ['Jeunesse', 'Romans', 'Policier', 'Histoire', 'Poésie', 'Théâtre', 'Sciences'];
    const genreFacets = [
      {name: 'Théâtre', bookCount: 3},
      {name: 'Sciences', bookCount: 12},
      {name: 'Romans', bookCount: 3},
      {name: 'Jeunesse', bookCount: 1},
    ];
    api.search.and.returnValue(of({...response, genres, genreFacets}));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.availableGenres()).toEqual([
      'Roman', 'Jeunesse', 'Bande dessinée', 'Manga', 'Policier', 'Thriller',
      'Science-fiction', 'Fantasy', 'Romance', 'Histoire', 'Biographie',
      'Documentaire', 'Essai', 'Théâtre', 'Poésie', 'Cuisine',
    ]);
    expect(fixture.nativeElement.querySelector('.all-genres-link')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.filters-panel').textContent).not.toContain('Sciences');

    fixture.componentInstance.openGenreDialog();
    fixture.detectChanges();
    const options = fixture.componentInstance.filteredGenreOptions().map(option => option.name);
    expect(options).toEqual(['Sciences', 'Romans', 'Théâtre', 'Jeunesse']);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('searches genres without accents and applies one selected genre from the dialog', async () => {
    api.search.and.returnValue(of({...response, genres: ['Théâtre', 'Policier']}));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    fixture.componentInstance.openGenreDialog();
    fixture.componentInstance.genreSearchTerm = 'theatre';
    expect(fixture.componentInstance.filteredGenreOptions().map(option => option.name)).toEqual(['Théâtre']);

    const applyFilters = spyOn(fixture.componentInstance, 'applyFilters');
    fixture.componentInstance.selectGenreOption('Théâtre');
    fixture.componentInstance.applyGenreDialogSelection();

    expect(fixture.componentInstance.genre).toBe('Théâtre');
    expect(fixture.componentInstance.genreDialogOpen).toBeFalse();
    expect(applyFilters).toHaveBeenCalledOnceWith();
  });

  it('closes the genre dialog when Escape is pressed outside the dialog focus', () => {
    fixture.detectChanges();
    fixture.componentInstance.openGenreDialog();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    fixture.detectChanges();

    expect(fixture.componentInstance.genreDialogOpen).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('asks for an account before pinning a genre and preserves the action through sign-in', async () => {
    fixture.detectChanges();
    await fixture.componentInstance.toggleGenreFavorite('Manga');

    expect(auth.login).not.toHaveBeenCalled();
    expect(fixture.componentInstance.authPromptOpen).toBeTrue();
    expect(fixture.componentInstance.authPromptTitle).toContain('épingler un genre');
    expect(fixture.componentInstance.authPromptBenefits).toEqual([]);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement).textContent)
      .not.toContain('liste de suivi');

    await fixture.componentInstance.confirmAuthPrompt('login');

    expect(auth.login).toHaveBeenCalled();
    expect(sessionStorage.getItem('vpd.catalog.pending-genre-favorite')).toBe('Manga');
  });

  it('resumes pinning a genre after the member signs in', async () => {
    sessionStorage.setItem('vpd.catalog.pending-genre-favorite', 'Manga');
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.getGenreFavorites.and.returnValue(of({genres: []}));
    memberApi.addGenreFavorite.and.returnValue(of({genres: ['Manga']}));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(memberApi.addGenreFavorite).toHaveBeenCalledOnceWith('member-token', 'Manga');
    expect(fixture.componentInstance.genreFavorites).toEqual(['Manga']);
    expect(sessionStorage.getItem('vpd.catalog.pending-genre-favorite')).toBeNull();
  });

  it('uses ISBN wording and omits the decorative arrow in both search forms', () => {
    fixture.detectChanges();

    const forms = Array.from(fixture.nativeElement.querySelectorAll('.search-form')) as HTMLElement[];
    expect(forms).toHaveSize(2);

    for (const form of forms) {
      expect((form.querySelector('input[name="query"]') as HTMLInputElement).placeholder)
        .toBe('Titre, auteur ou ISBN');
      const submit = form.querySelector('.search-submit') as HTMLButtonElement;
      expect(submit.textContent?.trim()).toBe('Rechercher');
      expect(submit.querySelector('[aria-hidden="true"]')).toBeNull();
    }
  });

  it('shows accessible loading feedback on both search buttons', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.loading = true;
    fixture.detectChanges();

    const forms = Array.from(fixture.nativeElement.querySelectorAll('.search-form')) as HTMLElement[];
    for (const form of forms) {
      const submit = form.querySelector('.search-submit') as HTMLButtonElement;
      const status = submit.querySelector('.search-submit-loading[role="status"]');
      expect(submit.disabled).toBeTrue();
      expect(submit.getAttribute('aria-busy')).toBe('true');
      expect(status?.textContent?.trim()).toBe('Recherche…');
      expect(status?.querySelector('.search-submit-spinner[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('centers the search bar within the content width', () => {
    fixture.detectChanges();

    const pageWidth = fixture.nativeElement.querySelector('.search-toolbar .page-width') as HTMLElement;
    const searchForm = fixture.nativeElement.querySelector('.search-form') as HTMLElement;
    pageWidth.style.width = '1200px';
    pageWidth.style.maxWidth = 'none';
    pageWidth.style.marginInline = '0';
    fixture.detectChanges();

    const containerBounds = pageWidth.getBoundingClientRect();
    const formBounds = searchForm.getBoundingClientRect();
    expect(formBounds.left + formBounds.width / 2).toBeCloseTo(
      containerBounds.left + containerBounds.width / 2,
      0,
    );
  });

  it('restores the available scope when search filters are reset', () => {
    fixture.detectChanges();
    fixture.componentInstance.availability = 'all';
    fixture.componentInstance.includeExhausted = true;
    const applyFilters = spyOn(fixture.componentInstance, 'applyFilters');

    fixture.componentInstance.clearFilters();

    expect(fixture.componentInstance.availability).toBe('available');
    expect(fixture.componentInstance.includeExhausted).toBeFalse();
    expect(applyFilters).toHaveBeenCalledOnceWith();
  });

  it('restores exhausted inclusion from the URL and preserves it when another filter changes', async () => {
    fixture.detectChanges();
    routeParams.next(convertToParamMap({q: 'saint-exupéry', includeExhausted: 'true'}));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.includeExhausted).toBeTrue();
    expect(fixture.nativeElement.querySelector('input[name="includeExhausted"]')).toBeNull();
    expect(api.search).toHaveBeenCalledWith(jasmine.objectContaining({includeExhausted: true}));

    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    fixture.componentInstance.genre = 'Romans';
    fixture.componentInstance.applyFilters();

    expect(navigate).toHaveBeenCalledWith(['/recherche'], {
      queryParams: jasmine.objectContaining({includeExhausted: true}),
    });
  });

  it('keeps an explicit all scope in the search URL', () => {
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    fixture.componentInstance.availability = 'all';

    fixture.componentInstance.applyFilters();

    expect(navigate).toHaveBeenCalledWith(['/recherche'], {
      queryParams: jasmine.objectContaining({availability: 'all'}),
    });
  });

  it('keeps the result heading on the last submitted query while the draft changes', async () => {
    fixture.detectChanges();

    fixture.componentInstance.query = 'petit prince';
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('.results-toolbar h1') as HTMLElement).textContent)
      .toContain('Résultats pour « saint-exupéry »');
  });

  it('explains that the callout follows search results and keeps edition actions below', () => {
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference, secondEditionReference],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const callout = fixture.nativeElement.querySelector('.external-follow-callout') as HTMLElement;

    expect(callout).not.toBeNull();
    expect(callout.textContent).toContain('Suivre les titres de cette recherche');
    expect(callout.textContent).toContain('édition précise');
    expect(fixture.nativeElement.querySelectorAll('.reference-card .reference-follow--work').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.reference-card .reference-follow--edition').length).toBe(2);
  });

  it('Given_NumericIsbnSearch_When_ResultsLoad_Then_OnlyEditionFollowRemains', () => {
    routeParams.next(convertToParamMap({q: '9782070612758'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: '9782070612758',
      items: [reference],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.external-follow-callout')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.reference-card .reference-follow--edition').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.reference-card .reference-follow--work').length).toBe(0);
  });

  it('uses the submitted search text in the callout instead of one result title', () => {
    routeParams.next(convertToParamMap({q: 'Le grand'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'Le grand',
      items: [
        {...reference, title: 'Le grand cahier'},
        {...otherWorkReference, workId: 'OL99W', title: 'Le grand Meaulnes'},
      ],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const description = fixture.nativeElement.querySelector('#external-follow-description') as HTMLElement;
    const referenceList = fixture.nativeElement.querySelector('.reference-list') as HTMLElement;

    expect(description.textContent).toContain('« Le grand »');
    expect(description.textContent).not.toContain('Le grand cahier');
    expect(referenceList.textContent).toContain('Le grand cahier');
    expect(referenceList.textContent).toContain('Le grand Meaulnes');
  });

  it('enables the title follow action for several editions of the same title', () => {
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [
        reference,
        {...reference, isbn13: '9782070612759', workId: 'OL99W'},
      ],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('.reference-follow--work') as HTMLButtonElement).disabled)
      .toBeFalse();
  });

  it('allows following a recognized title without selecting an edition', async () => {
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'work-watchlist-item',
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      addedAt: '2026-09-05T06:00:00Z',
    }));
    routeParams.next(convertToParamMap({q: 'Le grand'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'Le grand',
      items: [{...reference, isbn13: null, workId: 'OL42W'}],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const followTitle = fixture.nativeElement.querySelector('.reference-card .reference-follow--work') as HTMLButtonElement;
    expect(followTitle).not.toBeNull();
    expect(followTitle.disabled).toBeFalse();
    followTitle.click();
    await fixture.whenStable();

    expect(memberApi.addWatchlistItem).toHaveBeenCalledWith('member-token', jasmine.objectContaining({
      scope: 'Work', workId: 'OL42W', isbn13: null,
    }));
  });

  it('follows each distinct work returned for the search, even when titles differ', async () => {
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'work-watchlist-item',
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      addedAt: '2026-09-05T06:00:00Z',
    }));
    routeParams.next(convertToParamMap({q: 'Le grand'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'Le grand',
      items: [
        {...reference, title: 'Le grand cahier'},
        {...reference, isbn13: '9782070612759', workId: 'OL99W', title: 'Le grand Meaulnes'},
        {...reference, isbn13: '9782070612761', workId: null, source: 'BnF', title: 'Le grand cahier'},
      ],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.reference-follow--work') as HTMLButtonElement).click();
    await fixture.whenStable();

    const requests = memberApi.addWatchlistItem.calls.allArgs()
      .map(args => args[1] as unknown as Record<string, unknown>);
    expect(requests.map(request => request['scope'])).toEqual(['Work', 'Work']);
    expect(requests.map(request => request['workId'] ?? request['isbn13']))
      .toEqual(['OL42W', 'OL99W']);
    expect(fixture.nativeElement.textContent).toContain('Les titres ont été ajoutés');
  });

  it('disables title-level follow when search results only identify editions', async () => {
    routeParams.next(convertToParamMap({q: 'Le grand'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'Le grand',
      items: [{...reference, workId: null, source: 'BnF'}],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.reference-follow--work') as HTMLButtonElement;

    expect(button.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Le suivi par titre n’est pas disponible');
    button.click();
    await fixture.whenStable();
    expect(memberApi.addWatchlistItem).not.toHaveBeenCalled();
  });

  it('enables following different titles returned for the same search', () => {
    routeParams.next(convertToParamMap({q: 'Le grand'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'Le grand',
      items: [
        {...reference, title: 'Le grand cahier'},
        {...otherWorkReference, title: 'Le grand Meaulnes'},
      ],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const callout = fixture.nativeElement.querySelector('.external-follow-callout') as HTMLElement;
    const referenceList = fixture.nativeElement.querySelector('.reference-list') as HTMLElement;
    const button = callout.querySelector('.reference-follow--work') as HTMLButtonElement;

    expect(callout).not.toBeNull();
    expect(button.disabled).toBeFalse();
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(Array.from(callout.parentElement!.children).indexOf(callout))
      .toBeLessThan(Array.from(callout.parentElement!.children).indexOf(referenceList));
    expect(fixture.nativeElement.querySelectorAll('.reference-card .reference-follow--work').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.reference-card .reference-follow--edition').length).toBe(2);
  });

  it('shows a disabled title follow action when the reference search is empty', () => {
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const callout = fixture.nativeElement.querySelector('.external-follow-callout') as HTMLElement;
    const button = callout.querySelector('.reference-follow--work') as HTMLButtonElement;

    expect(callout).not.toBeNull();
    expect(callout.textContent).toContain('Suivre les titres de cette recherche');
    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    expect(memberApi.addWatchlistItem).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Aucun autre titre ne correspond à cette recherche.');
  });

  it('replaces the edition follow button when the edition is already in the watchlist', async () => {
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.getWatchlist.and.returnValue(of(emptyWatchlist([{
      id: 'watchlist-item',
      scope: 'Edition',
      workId: null,
      isbn13: reference.isbn13,
      title: reference.title,
      authors: reference.authors,
      publisher: reference.publisher,
      publicationYear: reference.publicationYear,
      coverUrl: reference.coverUrl,
      book: null,
      addedAt: '2026-09-05T06:00:00Z',
      lastAlertAt: null,
    }])));

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.reference-card') as HTMLElement;

    expect(card.querySelector('.reference-follow--edition')).toBeNull();
    expect(card.querySelector('.reference-followed')).not.toBeNull();
    expect(card.textContent).toContain('Déjà dans vos livres suivis');
    await fixture.componentInstance.followReference(reference);
    expect(memberApi.addWatchlistItem).not.toHaveBeenCalled();
  });

  it('recognizes that a followed work also covers each listed edition', async () => {
    auth.isAuthenticated.set(true);
    memberApi.getWatchlist.and.returnValue(of(emptyWatchlist([{
      id: 'work-watchlist-item',
      scope: 'Work',
      workId: reference.workId,
      isbn13: null,
      title: reference.title,
      authors: reference.authors,
      publisher: reference.publisher,
      publicationYear: reference.publicationYear,
      coverUrl: reference.coverUrl,
      book: null,
      addedAt: '2026-09-05T06:00:00Z',
      lastAlertAt: null,
    }])));

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.reference-card') as HTMLElement;

    expect(card.querySelector('.reference-follow--edition')).toBeNull();
    expect(card.textContent).toContain('Déjà dans vos livres suivis');
  });

  it('follows any edition from the section callout without opening a modal', async () => {
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'work-watchlist-item',
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      addedAt: '2026-09-05T06:00:00Z',
    }));

    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.reference-follow--work') as HTMLButtonElement).click();
    await fixture.whenStable();

    const request = memberApi.addWatchlistItem.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
    expect(request).toEqual({
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      coverUrl: 'https://covers.example.test/le-petit-prince.jpg',
    });
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Le titre a été ajouté à vos livres suivis.');
  });

  it('renders an asynchronous catalog response in zoneless mode', async () => {
    api.search.and.returnValue(response$.asObservable());

    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-loader="skeleton"]')).not.toBeNull();

    response$.next(response);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Petit Ours brun se promène en forêt');
    expect(fixture.nativeElement.querySelector('[data-loader="skeleton"]')).toBeNull();
  });

  it('reloads only the external section when its page changes', async () => {
    const initialReferences: CatalogReferenceSearchResponse = {
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference],
      page: 1,
      pageSize: 20,
    };
    const externalPage$ = new Subject<CatalogReferenceSearchResponse>();
    api.search.and.returnValue(of({...response, totalCount: 48}));
    api.searchReferences.and.returnValues(of(initialReferences), externalPage$.asObservable());

    fixture.detectChanges();
    api.search.calls.reset();
    api.searchReferences.calls.reset();

    routeParams.next(convertToParamMap({q: 'saint-exupéry', referencePage: '2'}));
    fixture.detectChanges();

    expect(api.search).not.toHaveBeenCalled();
    expect(api.searchReferences).toHaveBeenCalledOnceWith('saint-exupéry', 2, 20);
    expect(fixture.componentInstance.loading).toBeFalse();
    expect(fixture.nativeElement.querySelector('.book-list')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.external-loader')).not.toBeNull();

    externalPage$.next({...initialReferences, items: [secondEditionReference], page: 2});
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Folio');
    expect(fixture.nativeElement.querySelector('.external-loader')).toBeNull();
  });

  it('keeps the previous-page control visible on a short final external page', () => {
    routeParams.next(convertToParamMap({q: 'saint-exupéry', referencePage: '2'}));
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [secondEditionReference],
      page: 2,
      pageSize: 20,
    }));

    fixture.detectChanges();

    const pagination = fixture.nativeElement.querySelector('.external-pagination') as HTMLElement;
    expect(pagination).not.toBeNull();
    if (!pagination) {
      return;
    }
    const buttons = pagination.querySelectorAll('button');

    expect(buttons[0].disabled).toBeFalse();
    expect(buttons[1].disabled).toBeTrue();
  });

  it('reloads only the catalogue section when its page changes', async () => {
    const localPage$ = new Subject<CatalogSearchResponse>();
    api.search.and.returnValues(of({...response, totalCount: 48}), localPage$.asObservable());

    fixture.detectChanges();
    api.search.calls.reset();
    api.searchReferences.calls.reset();

    routeParams.next(convertToParamMap({q: 'saint-exupéry', page: '2'}));
    fixture.detectChanges();

    expect(api.search).toHaveBeenCalledOnceWith(jasmine.objectContaining({page: 2}));
    expect(api.searchReferences).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.external-block')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Le Petit Prince');

    localPage$.next({...response, totalCount: 48, page: 2});
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-loader="skeleton"]')).toBeNull();
  });

  it('shows next-page navigation without inventing an exact total', async () => {
    const responseWithoutExactTotal = Object.assign({}, response, {
      totalCount: null,
      hasMore: true,
    }) as unknown as CatalogSearchResponse;
    api.search.and.returnValue(of(responseWithoutExactTotal));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const count = fixture.nativeElement.querySelector('.catalog-block .section-count') as HTMLElement;
    expect(count.textContent?.trim()).toBe('Plus de 24 éditions');

    const pagination = fixture.nativeElement.querySelector('.pagination:not(.external-pagination)') as HTMLElement;
    expect(pagination).not.toBeNull();
    if (!pagination) {
      return;
    }

    expect(pagination.textContent).toContain('Page 1');
    expect(pagination.querySelectorAll('button')).toHaveSize(2);
    expect((pagination.querySelectorAll('button')[0] as HTMLButtonElement).disabled).toBeTrue();
    expect((pagination.querySelectorAll('button')[1] as HTMLButtonElement).disabled).toBeFalse();
  });

  it('centers the external reference loader in its section', () => {
    const references$ = new Subject<CatalogReferenceSearchResponse>();
    api.searchReferences.and.returnValue(references$.asObservable());

    fixture.detectChanges();

    const loader = fixture.nativeElement.querySelector('.external-loader') as HTMLElement;
    expect(loader).not.toBeNull();
    if (!loader) {
      return;
    }

    const loaderStyle = getComputedStyle(loader);

    expect(loaderStyle.display).toBe('grid');
    expect(loaderStyle.alignItems).toBe('center');
    expect(loaderStyle.justifyItems).toBe('center');
    expect(loaderStyle.minHeight).toBe('150px');
  });

  it('follows a precise edition with only the edition target', async () => {
    const addResponse$ = new Subject<CatalogAddedWatchlistItem>();
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(addResponse$.asObservable());

    fixture.detectChanges();

    const followPromise = fixture.componentInstance.followReference(reference);
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.reference-follow--edition [data-loader="ring"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Ajout…');

    const request = memberApi.addWatchlistItem.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
    expect(request).toEqual({
      scope: 'Edition',
      workId: null,
      isbn13: '9782070612758',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      coverUrl: 'https://covers.example.test/le-petit-prince.jpg',
    });

    addResponse$.next({
      id: 'watchlist-item',
      scope: 'Edition',
      workId: null,
      isbn13: '9782070612758',
      addedAt: '2026-09-05T06:00:00Z',
    });
    addResponse$.complete();
    await followPromise;
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('L’édition a été ajoutée à vos livres suivis.');
    expect(fixture.nativeElement.querySelector('.reference-follow--edition')).toBeNull();
    expect(fixture.nativeElement.querySelector('.reference-followed')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Déjà dans vos livres suivis');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('sends the reference cover URL when following an edition', async () => {
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'watchlist-item',
      scope: 'Edition',
      workId: null,
      isbn13: '9782070612758',
      addedAt: '2026-09-05T06:00:00Z',
    }));

    fixture.detectChanges();
    await fixture.componentInstance.followReference(reference);

    const request = memberApi.addWatchlistItem.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
    expect(request['coverUrl']).toBe(reference.coverUrl);
  });

  it('opens the auth prompt instead of redirecting immediately when signed out', async () => {
    fixture.detectChanges();

    await fixture.componentInstance.followReference(reference);
    fixture.detectChanges();

    expect(auth.login).not.toHaveBeenCalled();
    expect(fixture.componentInstance.authPromptOpen).toBeTrue();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('liste de suivi');
  });

  it('keeps the direct edition target across the sign-in redirect', async () => {
    fixture.detectChanges();

    await fixture.componentInstance.followReference(reference);
    fixture.detectChanges();
    await fixture.componentInstance.confirmAuthPrompt('login');

    expect(auth.login).toHaveBeenCalled();
    expect(fixture.componentInstance.authPromptOpen).toBeFalse();
    expect(sessionStorage.getItem('vpd.catalog.pending-reference-follow'))
      .toContain('"scope":"Edition"');
    sessionStorage.removeItem('vpd.catalog.pending-reference-follow');
  });

  it('starts registration instead of login when creating an account from the prompt', async () => {
    fixture.detectChanges();

    await fixture.componentInstance.followReference(reference);
    fixture.detectChanges();
    await fixture.componentInstance.confirmAuthPrompt('register');

    expect(auth.login).not.toHaveBeenCalled();
    expect(auth.register).toHaveBeenCalled();
    expect(sessionStorage.getItem('vpd.catalog.pending-reference-follow'))
      .toContain('"scope":"Edition"');
    sessionStorage.removeItem('vpd.catalog.pending-reference-follow');
  });

  it('closes the auth prompt without starting a sign-in when dismissed', async () => {
    fixture.detectChanges();

    await fixture.componentInstance.followReference(reference);
    fixture.detectChanges();
    fixture.componentInstance.closeAuthPrompt();
    fixture.detectChanges();

    expect(auth.login).not.toHaveBeenCalled();
    expect(auth.register).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(sessionStorage.getItem('vpd.catalog.pending-reference-follow')).toBeNull();
  });

  it('resumes a pending direct follow after sign-in without opening a modal', async () => {
    sessionStorage.setItem('vpd.catalog.pending-reference-follow', JSON.stringify({
      item: reference,
      scope: 'Work',
    }));
    auth.isAuthenticated.set(true);
    auth.getApiAccessToken.and.resolveTo('member-token');
    memberApi.addWatchlistItem.and.returnValue(of({
      id: 'work-watchlist-item',
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      addedAt: '2026-09-05T06:00:00Z',
    }));

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>(resolve => setTimeout(resolve, 0));

    expect(auth.initialize).toHaveBeenCalledOnceWith();
    const request = memberApi.addWatchlistItem.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
    expect(request).toEqual({
      scope: 'Work',
      workId: 'OL42W',
      isbn13: null,
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 1999,
      coverUrl: 'https://covers.example.test/le-petit-prince.jpg',
    });
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(sessionStorage.getItem('vpd.catalog.pending-reference-follow')).toBeNull();
  });

  it('keeps the curated genre filters when the API has no genre metadata', () => {
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const options = Array.from(
      element.querySelectorAll<HTMLInputElement>('.filters-panel input[name="genre"]'),
    ).map(input => input.value);

    expect(options).toEqual([
      '', 'Roman', 'Jeunesse', 'Bande dessinée', 'Manga', 'Policier', 'Thriller',
      'Science-fiction', 'Fantasy', 'Romance', 'Histoire', 'Biographie',
      'Documentaire', 'Essai', 'Théâtre', 'Poésie', 'Cuisine',
    ]);
  });

  it('opens a branded sort menu instead of relying on the native select popup', () => {
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector('.sort-select-trigger') as HTMLButtonElement;

    expect(element.querySelector('select[name="sort"]')).toBeNull();
    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute('aria-label')).toBe('Trier les résultats');
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.click();
    fixture.detectChanges();

    const panel = element.querySelector('.sort-select-panel') as HTMLElement;
    expect(panel.getAttribute('role')).toBe('menu');
    expect(panel.querySelectorAll('.sort-option')).toHaveSize(2);
    expect(panel.querySelector('.sort-option--selected')?.textContent).toContain('Arrivée récente');
    expect(fixture.nativeElement.querySelector('.sort-select-chevron')).not.toBeNull();
  });

  it('uses recent arrivals by default and keeps that default out of the search URL', async () => {
    routeParams.next(convertToParamMap({}));
    api.search.and.returnValue(of(response));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.sort).toBe('recent');
    expect(fixture.componentInstance.sortLabel()).toBe('Arrivée récente');
    expect(api.search).toHaveBeenCalledWith(jasmine.objectContaining({sort: 'recent'}));

    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    fixture.componentInstance.applyFilters();

    const queryParams = navigate.calls.mostRecent().args[1]?.queryParams as Record<string, string>;
    expect(queryParams['sort']).toBeUndefined();
  });

  it('preserves an explicit relevance sort in the search URL', async () => {
    routeParams.next(convertToParamMap({sort: 'relevance'}));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.sort).toBe('relevance');
    expect(fixture.componentInstance.sortLabel()).toBe('Pertinence');

    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    fixture.componentInstance.applyFilters();

    const queryParams = navigate.calls.mostRecent().args[1]?.queryParams as Record<string, string>;
    expect(queryParams['sort']).toBe('relevance');
  });

  it('updates the sort and closes the branded menu when an option is chosen', async () => {
    fixture.detectChanges();
    const applyFilters = spyOn(fixture.componentInstance, 'applyFilters');
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector('.sort-select-trigger') as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();
    (element.querySelector('[data-sort="recent"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.sort).toBe('recent');
    expect(applyFilters).toHaveBeenCalledOnceWith();
    expect(element.querySelector('.sort-select-panel')).toBeNull();
    expect(trigger.textContent).toContain('Arrivée récente');
  });

  it('supports keyboard opening and selection in the branded sort menu', async () => {
    fixture.detectChanges();
    const applyFilters = spyOn(fixture.componentInstance, 'applyFilters');
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector('.sort-select-trigger') as HTMLButtonElement;

    trigger.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.sort-select-panel')).not.toBeNull();

    const recentOption = element.querySelector('[data-sort="recent"]') as HTMLButtonElement;
    recentOption.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.sort).toBe('recent');
    expect(applyFilters).toHaveBeenCalledOnceWith();
    expect(element.querySelector('.sort-select-panel')).toBeNull();
  });

  it('closes the branded sort menu when focus moves outside it', () => {
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector('.sort-select-trigger') as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();
    document.body.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    fixture.detectChanges();

    expect(element.querySelector('.sort-select-panel')).toBeNull();
  });

  it('gives the availability heading breathing room and uses the brand gradient for both sections', () => {
    fixture.detectChanges();

    const availabilityLegend = fixture.nativeElement.querySelector('.filter-group legend') as HTMLElement;
    const availableRule = fixture.nativeElement.querySelector('.available-rule') as HTMLElement;
    const externalRule = fixture.nativeElement.querySelector('.external-rule') as HTMLElement;

    expect(getComputedStyle(availabilityLegend).marginBottom).toBe('2px');
    expect(getComputedStyle(availableRule).backgroundImage).toBe(getComputedStyle(externalRule).backgroundImage);
    expect(getComputedStyle(availableRule).backgroundImage).toContain('linear-gradient');
  });

  it('loads the filtered results when opened with a genre query parameter', async () => {
    routeParams.next(convertToParamMap({genre: 'Romans'}));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.search).toHaveBeenCalledWith(jasmine.objectContaining({genre: 'Romans'}));
    expect(fixture.componentInstance.genre).toBe('Romans');
  });

  it('offers ISBNdb editions only on the last external-reference page', () => {
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: Array.from({length: 20}, () => reference),
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.isbndb-editions-callout')).toBeNull();

    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference],
      page: 2,
      pageSize: 20,
    }));
    routeParams.next(convertToParamMap({q: 'saint-exupéry', referencePage: '2'}));
    fixture.detectChanges();

    const callout = fixture.nativeElement.querySelector('.isbndb-editions-callout') as HTMLElement;
    expect(callout.textContent).toContain('Vous n\'avez pas trouvé l\'édition que vous cherchez ?');
    expect(callout.textContent).toContain('D\'autres éditions en français peuvent exister ailleurs.');
    expect(callout.querySelector('button')?.textContent).toContain('Voir d\'autres éditions');
  });

  it('offers ISBNdb editions when the external-reference search is empty', () => {
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [],
      page: 1,
      pageSize: 20,
    }));

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aucun autre titre ne correspond à cette recherche.');
    expect(fixture.nativeElement.querySelector('.isbndb-editions-callout')).not.toBeNull();
  });

  it('loads ISBNdb editions on demand, removes duplicate ISBNs and offers edition-only follow', async () => {
    const suggestedEdition: CatalogIsbndbEditionSearchResponse['items'][number] = {
      isbn13: '9782070612761',
      title: 'Le Petit Prince',
      authors: 'Antoine de Saint-Exupéry',
      publisher: 'Gallimard',
      publicationYear: 2024,
      coverUrl: 'https://covers.example.test/new-edition.jpg',
      binding: 'Paperback',
    };
    api.searchReferences.and.returnValue(of({
      generatedAt: '',
      query: 'saint-exupéry',
      items: [reference],
      page: 1,
      pageSize: 20,
    }));
    api.searchIsbndbEditions.and.returnValue(of({
      items: [
        {...suggestedEdition, isbn13: ` ${reference.isbn13} `},
        suggestedEdition,
      ],
      total: 2,
      truncated: false,
      unavailable: null,
    }));

    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement;
    expect(button).not.toBeNull();
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.searchIsbndbEditions).toHaveBeenCalledOnceWith('saint-exupéry');
    expect(fixture.nativeElement.textContent).toContain('Autres éditions proposées');
    expect(fixture.nativeElement.querySelector('.isbndb-editions-count')?.textContent).toContain('1 édition');
    const card = fixture.nativeElement.querySelector('.isbndb-editions-results .reference-card') as HTMLElement;
    expect(card.textContent).toContain('9782070612761');
    expect(fixture.nativeElement.querySelectorAll('.isbndb-editions-results .reference-card')).toHaveSize(1);
    expect(card.querySelector('.reference-follow--work')).toBeNull();
    expect(card.querySelector('.reference-follow--edition')?.textContent).toContain('Suivre cette édition');

    const follow = spyOn(fixture.componentInstance, 'followReference').and.resolveTo();
    (card.querySelector('.reference-follow--edition') as HTMLButtonElement).click();
    expect(follow).toHaveBeenCalledWith(jasmine.objectContaining({
      isbn13: suggestedEdition.isbn13,
      source: 'ISBNdb',
      workId: null,
    }), 'Edition');
  });

  it('shows the ISBNdb loading, empty and truncated states', async () => {
    const response$ = new Subject<CatalogIsbndbEditionSearchResponse>();
    api.searchIsbndbEditions.and.returnValue(response$.asObservable());
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Recherche d\'autres éditions…');
    expect(fixture.nativeElement.querySelector('.isbndb-editions-results vpd-loader')).not.toBeNull();

    response$.next({items: [], total: 104, truncated: true, unavailable: null});
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucune autre édition trouvée pour cette recherche.');
    expect(fixture.nativeElement.textContent).toContain(
      'Seules les 100 premières éditions sont affichées. Précisez votre recherche pour affiner.',
    );
  });

  it('shows a neutral unavailable message for quota responses and HTTP 429', async () => {
    api.searchIsbndbEditions.and.returnValue(of({
      items: [],
      total: 0,
      truncated: false,
      unavailable: 'quota',
    }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    const unavailableMessage = 'Les propositions supplémentaires sont momentanément indisponibles. Réessayez plus tard.';
    expect(fixture.nativeElement.textContent).toContain(unavailableMessage);
    expect(fixture.nativeElement.querySelector('.isbndb-editions-results .error-message')).toBeNull();

    api.searchIsbndbEditions.and.returnValue(throwError(() => new HttpErrorResponse({status: 429})));
    (fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(unavailableMessage);
  });

  it('cancels stale genre searches and only renders the latest response', () => {
    const http = TestBed.inject(HttpTestingController);
    const httpApi = new CatalogApiService(TestBed.inject(HttpClient), TestBed.inject(PLATFORM_ID));
    api.search.and.callFake(params => httpApi.search(params));

    fixture.detectChanges();
    const initialRequest = http.expectOne(request =>
      request.url.endsWith('/catalog/search') && request.params.get('q') === 'saint-exupéry');
    initialRequest.flush(response);

    routeParams.next(convertToParamMap({q: 'saint-exupéry', genre: 'Roman'}));
    const staleRequest = http.expectOne(request => request.params.get('genre') === 'Roman');
    routeParams.next(convertToParamMap({q: 'saint-exupéry', genre: 'Policier'}));

    expect(staleRequest.cancelled).toBeTrue();
    const latestRequest = http.expectOne(request => request.params.get('genre') === 'Policier');
    latestRequest.flush({
      ...response,
      books: [{...response.books[0], title: 'Réponse du filtre Policier'}],
    });
    fixture.detectChanges();

    const results = fixture.nativeElement.querySelector('.book-list') as HTMLElement;
    expect(results.textContent).toContain('Réponse du filtre Policier');
    expect(results.textContent).not.toContain(response.books[0].title);
  });

  it('keeps the previous page visible and faded while the next page loads', () => {
    const nextPage$ = new Subject<CatalogSearchResponse>();
    api.search.and.returnValues(
      of({...response, totalCount: null, hasMore: true}),
      nextPage$.asObservable(),
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.book-search-result')?.textContent)
      .toContain(response.books[0].title);

    routeParams.next(convertToParamMap({q: 'saint-exupéry', page: '2'}));
    fixture.detectChanges();

    const results = fixture.nativeElement.querySelector('.book-list') as HTMLElement;
    expect(fixture.componentInstance.loading).toBeTrue();
    expect(results.classList).toContain('book-list--refreshing');
    expect(results.textContent).toContain(response.books[0].title);
    expect(fixture.nativeElement.querySelector('.search-refresh-status')?.textContent)
      .toContain('Page 2…');
    expect((fixture.nativeElement.querySelector('.pagination button:last-child') as HTMLButtonElement).disabled)
      .toBeFalse();
    const genreBrowser = fixture.nativeElement.querySelector(
      '.genre-filter-options .all-genres-link',
    ) as HTMLButtonElement;
    expect(genreBrowser.disabled).toBeFalse();
    expect(fixture.nativeElement.querySelector('vpd-loader[variant="skeleton"]')).toBeNull();
  });

  it('prefetches the next page and serves forward and back navigation from the cache', async () => {
    const firstPage: CatalogSearchResponse = {
      ...response,
      totalCount: null,
      hasMore: true,
      page: 1,
    };
    const secondPage: CatalogSearchResponse = {
      ...response,
      books: [{...response.books[0], title: 'Résultat de la page deux'}],
      totalCount: null,
      hasMore: false,
      page: 2,
    };
    api.search.and.returnValues(of(firstPage), of(secondPage));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.callFake(async (_commands, extras) => {
      routeParams.next(convertToParamMap(extras?.queryParams ?? {}));
      return true;
    });

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.search).toHaveBeenCalledTimes(2);
    expect(api.search.calls.argsFor(1)[0]).toEqual(jasmine.objectContaining({page: 2}));

    const pagination = fixture.nativeElement.querySelector('.pagination:not(.external-pagination)') as HTMLElement;
    (pagination.querySelector('button:last-child') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.search).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('.book-list')?.textContent)
      .toContain('Résultat de la page deux');

    const updatedPagination = fixture.nativeElement.querySelector(
      '.pagination:not(.external-pagination)',
    ) as HTMLElement;
    (updatedPagination.querySelector('button:first-child') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.search).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('.book-list')?.textContent)
      .toContain(response.books[0].title);
  });

  it('cancels a pending ISBNdb request when the reference page changes or the component is destroyed', () => {
    let unsubscribeCount = 0;
    api.searchIsbndbEditions.and.returnValue(new Observable(() => () => unsubscribeCount++));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement).click();
    fixture.detectChanges();

    routeParams.next(convertToParamMap({q: 'saint-exupéry', referencePage: '2'}));
    fixture.detectChanges();
    expect(unsubscribeCount).toBe(1);

    (fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement).click();
    fixture.detectChanges();
    fixture.destroy();
    expect(unsubscribeCount).toBe(2);
  });

  it('cancels the ISBNdb request and resets the block when the search query changes', () => {
    let unsubscribeCount = 0;
    api.searchIsbndbEditions.and.returnValue(new Observable(() => () => unsubscribeCount++));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.isbndb-editions-callout button') as HTMLButtonElement).click();
    fixture.detectChanges();

    routeParams.next(convertToParamMap({q: 'dune'}));
    fixture.detectChanges();

    expect(unsubscribeCount).toBe(1);
    expect(fixture.componentInstance.isbndbEditionResponse).toBeNull();
    expect(fixture.componentInstance.isbndbEditionRequested).toBeFalse();
  });
});
