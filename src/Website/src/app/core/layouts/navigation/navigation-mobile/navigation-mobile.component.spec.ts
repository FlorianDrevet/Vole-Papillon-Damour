import {CommonModule, NgOptimizedImage} from '@angular/common';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RouterModule} from '@angular/router';

import {BooksSiteTourService} from '../../../../shared/books-site/books-site-tour.service';
import {SiteNavItem} from '../nav-items';
import {NavigationMobileComponent} from './navigation-mobile.component';

describe('NavigationMobileComponent books site link', () => {
  let fixture: ComponentFixture<NavigationMobileComponent>;
  let tour: jasmine.SpyObj<BooksSiteTourService>;

  beforeEach(() => {
    tour = jasmine.createSpyObj<BooksSiteTourService>('BooksSiteTourService', ['setMobileMenuOpen']);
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
    card.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.books-site-menu-card')).toBeNull();
    expect(tour.setMobileMenuOpen).toHaveBeenCalledWith(false);
  });
});
