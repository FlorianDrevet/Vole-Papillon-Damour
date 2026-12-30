import {isPlatformBrowser, isPlatformServer} from '@angular/common';
import {afterNextRender, ChangeDetectionStrategy, Component, inject, makeStateKey, PLATFORM_ID, signal, TransferState} from '@angular/core';

import {BOOKS_SITE_URL, booksBannerText, isBooksLaunchActive} from '../../../../shared/books-site/books-site';
import {BooksSiteTourService} from '../../../../shared/books-site/books-site-tour.service';

interface BooksSiteBannerState {
  active: boolean;
  text: string;
}

const BOOKS_SITE_BANNER_STATE = makeStateKey<BooksSiteBannerState>('vpd.books-site-banner');

@Component({
  selector: 'app-books-site-banner',
  templateUrl: './books-site-banner.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class BooksSiteBannerComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  readonly tour = inject(BooksSiteTourService);
  readonly booksSiteUrl = `${BOOKS_SITE_URL}/`;
  readonly active = signal(false);
  readonly text = signal('');

  constructor() {
    const now = new Date();
    const current = this.stateFor(now);
    if (isPlatformServer(this.platformId)) {
      this.transferState.set(BOOKS_SITE_BANNER_STATE, current);
    }

    const initial = isPlatformBrowser(this.platformId) && this.transferState.hasKey(BOOKS_SITE_BANNER_STATE)
      ? this.transferState.get(BOOKS_SITE_BANNER_STATE, current)
      : current;
    if (isPlatformBrowser(this.platformId)) {
      this.transferState.remove(BOOKS_SITE_BANNER_STATE);
    }
    this.active.set(initial.active);
    this.text.set(initial.text);

    if (isPlatformBrowser(this.platformId)) {
      afterNextRender(() => {
        const latest = this.stateFor(new Date());
        this.active.set(latest.active);
        this.text.set(latest.text);
      });
    }
  }

  openTour(): void {
    this.tour.open('manual');
  }

  private stateFor(now: Date): BooksSiteBannerState {
    return {active: isBooksLaunchActive(now), text: booksBannerText(now)};
  }
}
