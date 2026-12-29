import {Component, inject, PLATFORM_ID} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {NavigationEnd, Router} from '@angular/router';
import {BehaviorSubject, Subject} from 'rxjs';

import {CookieConsentService} from '../../../shared/services/cookie-consent.service';
import {BooksSiteTourService} from '../../../shared/books-site/books-site-tour.service';
import {SharedModule} from '../../../shared/shared.module';
import {BooksSiteTourComponent} from './books-site-tour.component';

@Component({template: '<app-books-site-tour />', standalone: false})
class BooksTourComponentHost {
  readonly tour = inject(BooksSiteTourService);
}

describe('BooksSiteTourComponent', () => {
  let fixture: ComponentFixture<BooksTourComponentHost>;
  let service: BooksSiteTourService;

  beforeEach(() => {
    window.localStorage.clear();
    const router = {url: '/association', events: new Subject<unknown>()};
    const cookies = {
      bannerVisible$: new BehaviorSubject(true),
      panelOpen$: new BehaviorSubject(false),
    };

    TestBed.configureTestingModule({
      declarations: [BooksSiteTourComponent, BooksTourComponentHost],
      imports: [SharedModule],
      providers: [
        BooksSiteTourService,
        {provide: Router, useValue: router},
        {provide: CookieConsentService, useValue: cookies},
        {provide: PLATFORM_ID, useValue: 'browser'},
      ],
    });
    fixture = TestBed.createComponent(BooksTourComponentHost);
    fixture.detectChanges();
    service = fixture.componentInstance.tour;
  });

  afterEach(() => {
    fixture.destroy();
    document.body.classList.remove('no-scroll');
  });

  it('does not request a tour image before the dialog opens', () => {
    expect(fixture.nativeElement.querySelector('img')).toBeNull();

    service.open('manual');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('dialog')?.open).toBeTrue();
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
  });

  it('shows all approved step text and destinations with the account status', () => {
    service.open('manual');
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;

    expect(dialog.textContent).toContain('Cherchez votre livre avant de venir.');
    expect(dialog.textContent).toContain('Sans compte');
    expect(dialog.querySelector('a[href="https://livres.volepapillondamour.fr/"]')).not.toBeNull();

    service.goTo(3);
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Avec un compte gratuit');
    expect(dialog.querySelector('a[href="https://livres.volepapillondamour.fr/compte"]')).not.toBeNull();
  });

  it('disables the arrows at each end and handles the left and right keys', () => {
    service.open('manual');
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const previous = dialog.querySelector('[aria-label="Étape précédente"]') as HTMLButtonElement;
    const next = dialog.querySelector('[aria-label="Étape suivante"]') as HTMLButtonElement;

    expect(previous.disabled).toBeTrue();
    next.click();
    expect(service.step()).toBe(1);
    dialog.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}));
    expect(service.step()).toBe(0);
    service.goTo(3);
    fixture.detectChanges();
    expect(next.disabled).toBeTrue();
  });

  it('keeps animation pause while navigating between steps', () => {
    service.open('manual');
    service.togglePlaying();
    service.next();
    fixture.detectChanges();

    expect(service.playing()).toBeFalse();
    expect(fixture.nativeElement.querySelector('[aria-label="Lire l’animation"]')).not.toBeNull();
  });

  it('closes on Escape and returns focus to the manual trigger', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    service.open('manual');
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;

    dialog.dispatchEvent(new Event('cancel', {cancelable: true}));
    fixture.detectChanges();

    expect(service.isOpen()).toBeFalse();
    expect(document.body.classList.contains('no-scroll')).toBeFalse();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('closes on the close and later buttons and removes no-scroll', fakeAsync(() => {
    service.open('manual');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Fermer la visite"]').click();
    fixture.detectChanges();
    expect(service.isOpen()).toBeFalse();
    expect(document.body.classList.contains('no-scroll')).toBeFalse();

    service.open('manual');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.books-tour-later').click();
    tick();
    fixture.detectChanges();
    expect(service.isOpen()).toBeFalse();
    expect(document.body.classList.contains('no-scroll')).toBeFalse();
  }));
});
