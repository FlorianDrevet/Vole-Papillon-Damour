import {CommonModule} from '@angular/common';
import {makeStateKey, NO_ERRORS_SCHEMA, PLATFORM_ID, TransferState} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RouterModule} from '@angular/router';

import {BooksSiteTourService} from '../../../../shared/books-site/books-site-tour.service';
import {PillButtonComponent} from '../../../../shared/components/pill-button/pill-button.component';
import {BooksSiteBannerComponent} from './books-site-banner.component';

describe('BooksSiteBannerComponent', () => {
  let tour: jasmine.SpyObj<BooksSiteTourService>;

  beforeEach(async () => {
    tour = jasmine.createSpyObj<BooksSiteTourService>('BooksSiteTourService', ['open']);
    await TestBed.configureTestingModule({
      declarations: [BooksSiteBannerComponent, PillButtonComponent],
      imports: [CommonModule, RouterModule.forRoot([], {initialNavigation: 'disabled'})],
      providers: [{provide: BooksSiteTourService, useValue: tour}],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  function renderAt(date: string): ComponentFixture<BooksSiteBannerComponent> {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date(date));
      const fixture = TestBed.createComponent(BooksSiteBannerComponent);
      fixture.detectChanges();
      return fixture;
    } finally {
      jasmine.clock().uninstall();
    }
  }

  it('uses the before-fair copy on January 19 in Paris', () => {
    const fixture = renderAt('2027-01-19T22:59:00Z');

    expect(fixture.nativeElement.textContent).toContain('avant la prochaine bourse');
    expect(fixture.nativeElement.textContent).toContain('du 20 au 25 janvier 2027 à Andrézieux-Bouthéon');
  });

  it('uses the in-progress copy from January 20 through the launch', () => {
    const fixture = renderAt('2027-01-20T12:00:00Z');

    expect(fixture.nativeElement.textContent).toContain('préparez votre visite à la bourse');
    expect(fixture.nativeElement.textContent).not.toContain('avant la prochaine bourse');
  });

  it('hides the launch banner on January 26 in Paris', () => {
    const fixture = renderAt('2027-01-26T12:00:00Z');

    expect(fixture.nativeElement.querySelector('[data-zone="E3-encart"]')).toBeNull();
  });

  it('opens the tour in manual mode from the always-available review button', () => {
    const fixture = renderAt('2027-01-20T12:00:00Z');
    const button = fixture.nativeElement.querySelector('[data-zone="E3-revoir-visite"]') as HTMLButtonElement;

    expect(button.textContent).toContain('Faire la visite guidée');
    button.click();

    expect(tour.open).toHaveBeenCalledWith('manual');
  });

  it('opens the books catalogue in a safe new tab', () => {
    const fixture = renderAt('2027-01-20T12:00:00Z');
    const link = fixture.nativeElement.querySelector('[data-zone="E3-cta"] a') as HTMLAnchorElement;

    expect(link.href).toBe('https://livres.volepapillondamour.fr/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(link.textContent).toContain('(nouvel onglet)');
  });

  it('shows the fixed first-step screenshot as a lazy decorative preview', () => {
    const fixture = renderAt('2027-01-20T12:00:00Z');
    const preview = fixture.nativeElement.querySelector('[data-zone="E3-encart"] img') as HTMLImageElement;

    expect(preview.getAttribute('src')).toBe('/images/bourse-livres/visite-1-ordinateur-fixe.v1.webp');
    expect(preview.getAttribute('width')).toBe('800');
    expect(preview.getAttribute('height')).toBe('500');
    expect(preview.alt).toBe('');
    expect(preview.loading).toBe('lazy');
  });

  it('transfers the server-rendered Paris launch state to the browser', () => {
    const key = makeStateKey<{active: boolean; text: string}>('vpd.books-site-banner');
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date('2027-01-20T12:00:00Z'));
      TestBed.overrideProvider(PLATFORM_ID, {useValue: 'server'});
      const fixture = TestBed.createComponent(BooksSiteBannerComponent);
      fixture.detectChanges();

      expect(TestBed.inject(TransferState).get(key, {active: false, text: ''}).active).toBeTrue();
      expect(TestBed.inject(TransferState).get(key, {active: false, text: ''}).text).toContain('visite à la bourse');
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
