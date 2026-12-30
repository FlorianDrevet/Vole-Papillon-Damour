import {Component, inject, PLATFORM_ID} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NavigationEnd, Router} from '@angular/router';
import {BehaviorSubject, Subject} from 'rxjs';

import {CookieConsentService} from '../services/cookie-consent.service';
import {BOOKS_TOUR_STORAGE_KEY, BooksSiteTourService} from './books-site-tour.service';

@Component({template: '', standalone: false})
class BooksTourTestHostComponent {
  readonly tour = inject(BooksSiteTourService);
}

interface BooksTourHarness {
  fixture: ComponentFixture<BooksTourTestHostComponent>;
  service: BooksSiteTourService;
  router: {url: string; events: Subject<unknown>};
  bannerVisible: BehaviorSubject<boolean>;
  panelOpen: BehaviorSubject<boolean>;
}

function createHarness(options: {
  platformId?: string;
  url?: string;
  bannerVisible?: boolean;
  panelOpen?: boolean;
} = {}): BooksTourHarness {
  const router = {
    url: options.url ?? '/accueil',
    events: new Subject<unknown>(),
  };
  const bannerVisible = new BehaviorSubject(options.bannerVisible ?? false);
  const panelOpen = new BehaviorSubject(options.panelOpen ?? false);
  const cookies = {bannerVisible$: bannerVisible, panelOpen$: panelOpen};

  TestBed.configureTestingModule({
    declarations: [BooksTourTestHostComponent],
    providers: [
      BooksSiteTourService,
      {provide: Router, useValue: router},
      {provide: CookieConsentService, useValue: cookies},
      {provide: PLATFORM_ID, useValue: options.platformId ?? 'browser'},
    ],
  });
  const fixture = TestBed.createComponent(BooksTourTestHostComponent);
  fixture.detectChanges();

  return {
    fixture,
    service: fixture.componentInstance.tour,
    router,
    bannerVisible,
    panelOpen,
  };
}

describe('BooksSiteTourService', () => {
  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2027-01-20T12:00:00Z'));
    window.localStorage.removeItem(BOOKS_TOUR_STORAGE_KEY);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
  });

  it('opens automatically one second after the cookie choice is complete', () => {
    const {service, bannerVisible, panelOpen} = createHarness({bannerVisible: true, panelOpen: true});

    jasmine.clock().tick(1_000);
    expect(service.isOpen()).toBeFalse();

    bannerVisible.next(false);
    panelOpen.next(false);
    jasmine.clock().tick(999);
    expect(service.isOpen()).toBeFalse();
    jasmine.clock().tick(1);

    expect(service.isOpen()).toBeTrue();
    expect(window.localStorage.getItem(BOOKS_TOUR_STORAGE_KEY)).toBe('1');
  });

  it('blocks automatic opening outside the home page', () => {
    const {service} = createHarness({url: '/association'});

    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('cancels the automatic opening when navigation leaves home before the delay', () => {
    const {service, router} = createHarness();

    router.url = '/association';
    (router.events as Subject<unknown>).next(new NavigationEnd(1, '/accueil', '/association'));
    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('blocks automatic opening while the cookie banner or panel is open', () => {
    const {service, bannerVisible, panelOpen} = createHarness();

    bannerVisible.next(true);
    panelOpen.next(true);
    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('blocks automatic opening while the mobile menu is open', () => {
    const {service} = createHarness();

    service.setMobileMenuOpen(true);
    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('does not open automatically when the tour was already seen', () => {
    window.localStorage.setItem(BOOKS_TOUR_STORAGE_KEY, '1');
    const {service} = createHarness();

    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('does not open automatically when local storage is unavailable', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('storage denied');
    const {service} = createHarness();

    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('does not open automatically during server rendering', () => {
    const {service} = createHarness({platformId: 'server'});

    jasmine.clock().tick(1_000);

    expect(service.isOpen()).toBeFalse();
  });

  it('opens manually at step one, marks the visit as seen, and resets on reopen', () => {
    window.localStorage.setItem(BOOKS_TOUR_STORAGE_KEY, '1');
    const {service} = createHarness({url: '/association'});

    service.open('manual');
    service.next();
    service.open('manual');

    expect(service.isOpen()).toBeTrue();
    expect(service.step()).toBe(0);
    expect(window.localStorage.getItem(BOOKS_TOUR_STORAGE_KEY)).toBe('1');
  });

  it('keeps the step within its bounds and exposes animation control', () => {
    const {service} = createHarness({url: '/association'});
    service.open('manual');

    service.previous();
    service.goTo(20);
    service.next();
    service.goTo(-20);
    service.togglePlaying();

    expect(service.step()).toBe(0);
    expect(service.playing()).toBeFalse();
  });

  it('starts paused when reduced motion is requested', () => {
    spyOn(window, 'matchMedia').and.returnValue({matches: true} as MediaQueryList);
    const {service} = createHarness({url: '/association'});

    service.open('manual');

    expect(service.playing()).toBeFalse();
  });

  it('shows the hint after dismissing an automatic tour', () => {
    const {service} = createHarness();
    service.open('auto');
    service.close('dismiss');

    expect(service.hintVisible()).toBeTrue();
  });

  it('does not show the hint after dismissing a manual tour', () => {
    const {service} = createHarness();
    service.open('manual');
    service.close('dismiss');

    expect(service.hintVisible()).toBeFalse();
  });

  it('dismisses the hint when Escape is pressed', () => {
    const {service} = createHarness();
    service.open('auto');
    service.close('dismiss');

    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));

    expect(service.hintVisible()).toBeFalse();
  });
});
