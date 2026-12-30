import {CommonModule, NgOptimizedImage} from '@angular/common';
import {NO_ERRORS_SCHEMA, signal, WritableSignal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RouterModule} from '@angular/router';

import {BooksSiteTourService} from '../../../../shared/books-site/books-site-tour.service';
import {SiteNavItem} from '../nav-items';
import {NavigationMobileComponent} from './navigation-mobile.component';

describe('NavigationMobileComponent books site link', () => {
  let fixture: ComponentFixture<NavigationMobileComponent>;
  let tour: jasmine.SpyObj<BooksSiteTourService> & {hintVisible: WritableSignal<boolean>};

  beforeEach(() => {
    tour = Object.assign(
      jasmine.createSpyObj<BooksSiteTourService>('BooksSiteTourService', ['setMobileMenuOpen', 'dismissHint']),
      {hintVisible: signal(false)},
    );
    TestBed.configureTestingModule({
      declarations: [NavigationMobileComponent],
      imports: [CommonModule, NgOptimizedImage, RouterModule.forRoot([], {initialNavigation: 'disabled'})],
      providers: [{provide: BooksSiteTourService, useValue: tour}],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(NavigationMobileComponent);
    fixture.componentRef.setInput('navItems', [
      {url: '/accueil', label: 'Accueil'},
      {
        url: '/association',
        label: "L'association",
        children: [{url: '/association/presentation', label: 'Qui sommes-nous ?'}],
      },
    ] satisfies SiteNavItem[]);
    fixture.componentRef.setInput('crumb', 'Maxence · son quotidien · soins hospitaliers');
    fixture.detectChanges();
  });

  it('keeps the books link visible beside a long truncated breadcrumb with a 44px target', () => {
    const link = fixture.nativeElement.querySelector('.books-site-mobile-link') as HTMLAnchorElement;

    expect(link.href).toBe('https://livres.volepapillondamour.fr/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(link.getAttribute('aria-label')).toBe('Bourse aux livres (nouvel onglet)');
    expect(link.classList.contains('h-11')).toBeTrue();
    expect(fixture.nativeElement.querySelector('.books-site-crumb')?.classList.contains('truncate')).toBeTrue();
  });

  it('keeps the launch badge in normal case at the start of the books link', () => {
    const link = fixture.nativeElement.querySelector('.books-site-mobile-link') as HTMLAnchorElement;
    const badge = link.querySelector('.books-site-badge');

    expect(link.classList.contains('normal-case')).toBeTrue();
    expect(badge).not.toBeNull();
    expect(badge?.classList.contains('absolute')).toBeFalse();
    expect(link.firstElementChild).toBe(badge);
  });

  it('puts a books site card first in the open menu and closes the menu when it is clicked', () => {
    fixture.componentInstance.toggle();
    fixture.detectChanges();
    const nav = fixture.nativeElement.querySelector('nav');
    const card = nav.querySelector('.books-site-menu-card') as HTMLAnchorElement;

    expect(card).not.toBeNull();
    expect(card.href).toBe('https://livres.volepapillondamour.fr/');
    expect(card.target).toBe('_blank');
    expect(card.rel).toBe('noopener noreferrer');
    expect(nav.querySelector('a[href="/association/presentation"]')).not.toBeNull();
    // Un vrai clic ouvrirait le site en ligne dans un nouvel onglet : la page de test passerait
    // en arrière-plan, requestAnimationFrame s'y arrêterait et d'autres specs expireraient.
    card.addEventListener('click', event => event.preventDefault());
    card.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.books-site-menu-card')).toBeNull();
    expect(tour.setMobileMenuOpen).toHaveBeenCalledWith(false);
  });

  it('shows a dismissible status hint beside the permanent mobile link', () => {
    tour.hintVisible.set(true);
    fixture.detectChanges();
    const hint = fixture.nativeElement.querySelector('[data-zone="E1-indice-mobile"]') as HTMLElement;

    expect(hint.getAttribute('role')).toBe('status');
    expect(hint.textContent).toContain('Le site des livres reste ici.');
    (hint.querySelector('button') as HTMLButtonElement).click();

    expect(tour.dismissHint).toHaveBeenCalled();
  });
});
