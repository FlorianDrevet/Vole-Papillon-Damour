import {isPlatformBrowser} from '@angular/common';
import {
  afterNextRender,
  DestroyRef,
  inject,
  Injectable,
  NgZone,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {NavigationEnd, Router} from '@angular/router';
import {filter, fromEvent, Subscription} from 'rxjs';

import {CookieConsentService} from '../services/cookie-consent.service';
import {isBooksLaunchActive} from './books-site';

export const BOOKS_TOUR_STORAGE_KEY = 'vpd.visite-livres.vue';
export type BooksTourOpenMode = 'auto' | 'manual';
export type BooksTourCloseMode = 'dismiss' | 'cta' | 'navigation';

@Injectable({providedIn: 'root'})
export class BooksSiteTourService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly router = inject(Router);
  private readonly cookies = inject(CookieConsentService);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mutableIsOpen = signal(false);
  private readonly mutableStep = signal(0);
  private readonly mutablePlaying = signal(true);
  private readonly mutableHintVisible = signal(false);
  private readonly mutableMobileMenuOpen = signal(false);
  private readonly subscriptions = new Subscription();
  private autoOpenTimer: ReturnType<typeof setTimeout> | undefined;
  private trackingStarted = false;
  private openMode: BooksTourOpenMode | null = null;

  readonly isOpen = this.mutableIsOpen.asReadonly();
  readonly step = this.mutableStep.asReadonly();
  readonly playing = this.mutablePlaying.asReadonly();
  readonly hintVisible = this.mutableHintVisible.asReadonly();
  readonly mobileMenuOpen = this.mutableMobileMenuOpen.asReadonly();

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearAutoOpenTimer();
      this.subscriptions.unsubscribe();
    });

    if (this.isBrowser) {
      afterNextRender(() => this.startAutoOpenTracking());
    }
  }

  open(mode: BooksTourOpenMode): void {
    if (!this.isBrowser || (mode === 'auto' && !isBooksLaunchActive(new Date()))) {
      return;
    }

    this.clearAutoOpenTimer();
    const stored = this.markAsSeen();
    if (mode === 'auto' && !stored) {
      return;
    }

    this.openMode = mode;
    this.mutableHintVisible.set(false);
    this.mutableStep.set(0);
    this.mutablePlaying.set(!this.prefersReducedMotion());
    this.mutableIsOpen.set(true);
  }

  close(mode: BooksTourCloseMode): void {
    if (!this.mutableIsOpen()) {
      return;
    }

    const shouldShowHint = this.openMode === 'auto'
      && mode === 'dismiss'
      && isBooksLaunchActive(new Date());
    this.openMode = null;
    this.mutableIsOpen.set(false);
    this.mutableStep.set(0);
    this.mutableHintVisible.set(shouldShowHint);
    this.refreshAutoOpenTimer();
  }

  next(): void {
    this.goTo(this.mutableStep() + 1);
  }

  previous(): void {
    this.goTo(this.mutableStep() - 1);
  }

  goTo(step: number): void {
    this.mutableStep.set(Math.min(3, Math.max(0, Math.trunc(step))));
  }

  togglePlaying(): void {
    this.mutablePlaying.update(playing => !playing);
  }

  dismissHint(): void {
    this.mutableHintVisible.set(false);
  }

  setMobileMenuOpen(isOpen: boolean): void {
    this.mutableMobileMenuOpen.set(isOpen);
    this.refreshAutoOpenTimer();
  }

  private startAutoOpenTracking(): void {
    if (!this.isBrowser || this.trackingStarted) {
      return;
    }

    this.trackingStarted = true;
    this.subscriptions.add(this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    ).subscribe(event => {
      this.dismissHint();
      if (!this.isHomeUrl(event.urlAfterRedirects) && this.mutableIsOpen()) {
        this.close('navigation');
      }
      this.refreshAutoOpenTimer();
    }));
    this.subscriptions.add(this.cookies.bannerVisible$.subscribe(() => this.refreshAutoOpenTimer()));
    this.subscriptions.add(this.cookies.panelOpen$.subscribe(() => this.refreshAutoOpenTimer()));
    this.subscriptions.add(fromEvent<KeyboardEvent>(document, 'keydown').subscribe(event => {
      if (event.key === 'Escape' && this.mutableHintVisible()) {
        this.dismissHint();
      }
    }));
    this.refreshAutoOpenTimer();
  }

  private refreshAutoOpenTimer(): void {
    if (!this.trackingStarted || this.mutableIsOpen() || !this.canOpenAutomatically()) {
      this.clearAutoOpenTimer();
      return;
    }
    if (this.autoOpenTimer !== undefined) {
      return;
    }

    this.zone.runOutsideAngular(() => {
      this.autoOpenTimer = setTimeout(() => {
        this.autoOpenTimer = undefined;
        if (this.canOpenAutomatically()) {
          this.zone.run(() => this.open('auto'));
        }
      }, 1_000);
    });
  }

  private canOpenAutomatically(): boolean {
    return this.isBrowser
      && isBooksLaunchActive(new Date())
      && this.isHomeUrl(this.router.url)
      && !this.cookies.bannerVisible$.value
      && !this.cookies.panelOpen$.value
      && !this.mutableMobileMenuOpen()
      && this.hasBeenSeen() === false;
  }

  private isHomeUrl(url: string): boolean {
    const path = url.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    return path === '/accueil';
  }

  /** null means the browser refused storage access, so automatic opening is unsafe. */
  private hasBeenSeen(): boolean | null {
    try {
      return localStorage.getItem(BOOKS_TOUR_STORAGE_KEY) === '1';
    } catch {
      return null;
    }
  }

  private markAsSeen(): boolean {
    try {
      localStorage.setItem(BOOKS_TOUR_STORAGE_KEY, '1');
      return true;
    } catch {
      return false;
    }
  }

  private prefersReducedMotion(): boolean {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  }

  private clearAutoOpenTimer(): void {
    if (this.autoOpenTimer === undefined) {
      return;
    }
    clearTimeout(this.autoOpenTimer);
    this.autoOpenTimer = undefined;
  }
}
