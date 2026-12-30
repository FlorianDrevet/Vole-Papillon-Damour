import {NO_ERRORS_SCHEMA, signal, WritableSignal} from '@angular/core';
import {NgOptimizedImage} from '@angular/common';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RouterModule} from '@angular/router';

import {BooksSiteTourService} from '../../../shared/books-site/books-site-tour.service';
import {NavigationComponent} from './navigation.component';

describe('NavigationComponent books site link', () => {
  let hintVisible: WritableSignal<boolean>;
  let dismissHint: jasmine.Spy;

  function createNavigation(): ComponentFixture<NavigationComponent> {
    const fixture = TestBed.createComponent(NavigationComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    hintVisible = signal(false);
    dismissHint = jasmine.createSpy('dismissHint');
    TestBed.configureTestingModule({
      declarations: [NavigationComponent],
      imports: [NgOptimizedImage, RouterModule.forRoot([], {initialNavigation: 'disabled'})],
      providers: [{provide: BooksSiteTourService, useValue: {hintVisible, dismissHint}}],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it('renders the permanent link with its safe new-tab contract and accessible name', () => {
    const fixture = createNavigation();
    const link = fixture.nativeElement.querySelector('a[aria-label="Bourse aux livres (nouvel onglet)"]') as HTMLAnchorElement;

    expect(link).not.toBeNull();
    expect(link.href).toBe('https://livres.volepapillondamour.fr/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('shows the Nouveau badge during the launch and omits it afterward', () => {
    const activeFixture = createNavigation();
    expect(activeFixture.nativeElement.querySelector('.books-site-badge')?.textContent.trim()).toBe('Nouveau');

    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date('2027-01-26T12:00:00+01:00'));
      const expiredFixture = createNavigation();
      expect(expiredFixture.nativeElement.querySelector('.books-site-badge')).toBeNull();
      expiredFixture.destroy();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('shows a dismissible status hint beside the permanent link', () => {
    hintVisible.set(true);
    const fixture = createNavigation();
    const hint = fixture.nativeElement.querySelector('[data-zone="E1-indice"]') as HTMLElement;

    expect(hint.getAttribute('role')).toBe('status');
    expect(hint.textContent).toContain('Le site des livres reste ici.');
    (hint.querySelector('button') as HTMLButtonElement).click();

    expect(dismissHint).toHaveBeenCalled();
  });

  it('does not render a header on the loto dashboard', () => {
    const fixture = createNavigation();
    fixture.componentInstance.url.set('/evenement/123/tableau');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('header')).toBeNull();
  });
});
