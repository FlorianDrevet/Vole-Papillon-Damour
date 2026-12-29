import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { SITE_NAV_ITEMS, getActiveNavUrl, getBreadcrumb, SiteNavItem } from './nav-items';
import {BOOKS_SITE_URL, isBooksLaunchActive} from '../../../shared/books-site/books-site';
import {BooksSiteTourService} from '../../../shared/books-site/books-site-tour.service';

@Component({
  selector: 'app-navigation',
  templateUrl: './navigation.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class NavigationComponent implements OnInit {
  readonly booksTour = inject(BooksSiteTourService);
  readonly navItems: SiteNavItem[] = SITE_NAV_ITEMS;
  readonly booksSiteUrl = `${BOOKS_SITE_URL}/`;
  readonly booksLaunchActive = isBooksLaunchActive(new Date());

  url = signal<string>('');
  activeUrl = signal<string | null>(null);
  crumb = signal<string>('Accueil');

  constructor(private readonly router: Router) {}

  ngOnInit(): void {
    this.url.set(this.router.url);
    this.activeUrl.set(getActiveNavUrl(this.router.url));
    this.crumb.set(getBreadcrumb(this.router.url));

    this.router.events.subscribe(() => {
      this.url.set(this.router.url);
      this.activeUrl.set(getActiveNavUrl(this.router.url));
      this.crumb.set(getBreadcrumb(this.router.url));
    });
  }

  /**
   * Sous-menu neutralisé après un clic : le lien cliqué garde le focus, donc
   * `group-focus-within` (et le survol résiduel) laisseraient le panneau ouvert
   * après la navigation. La neutralisation est levée dès qu'on revient sur la rubrique.
   */
  private readonly suppressedMenu = signal<string | null>(null);

  isMenuSuppressed(itemUrl: string): boolean {
    return this.suppressedMenu() === itemUrl;
  }

  closeMenu(itemUrl: string): void {
    this.suppressedMenu.set(itemUrl);
  }

  releaseMenu(itemUrl: string): void {
    if (this.suppressedMenu() === itemUrl) {
      this.suppressedMenu.set(null);
    }
  }

  /** Surligne la sous-rubrique courante dans le sous-menu déplié. */
  isChildActive(child: SiteNavItem): boolean {
    return this.url().startsWith(child.matchPrefix ?? child.url);
  }
}
