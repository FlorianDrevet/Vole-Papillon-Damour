import { isPlatformBrowser } from '@angular/common';
import { Component, effect, inject, input, PLATFORM_ID, Renderer2, signal, ChangeDetectionStrategy } from '@angular/core';
import {BOOKS_SITE_URL, isBooksLaunchActive} from '../../../../shared/books-site/books-site';
import {BooksSiteTourService} from '../../../../shared/books-site/books-site-tour.service';
import { SiteNavItem } from '../nav-items';

@Component({
  selector: 'app-navigation-mobile',
  templateUrl: './navigation-mobile.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class NavigationMobileComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly booksTour = inject(BooksSiteTourService);
  readonly booksSiteUrl = `${BOOKS_SITE_URL}/`;
  readonly booksLaunchActive = isBooksLaunchActive(new Date());

  navItems = input.required<SiteNavItem[]>();
  activeUrl = input<string | null>(null);
  currentUrl = input<string>('');
  crumb = input<string>('Accueil');

  isOpen = signal(false);

  constructor(private readonly renderer: Renderer2) {
    effect(() => {
      const isMenuOpen = this.isOpen();
      this.booksTour.setMobileMenuOpen(isMenuOpen);
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      if (isMenuOpen) {
        this.renderer.addClass(globalThis.document.body, 'no-scroll');
      } else {
        this.renderer.removeClass(globalThis.document.body, 'no-scroll');
      }
    });
  }

  toggle(): void {
    this.isOpen.set(!this.isOpen());
  }

  close(): void {
    this.isOpen.set(false);
  }

  /** Surligne la sous-rubrique courante dans la liste dépliée sous son parent. */
  isChildActive(child: SiteNavItem): boolean {
    return this.currentUrl().startsWith(child.matchPrefix ?? child.url);
  }
}
