import {NO_ERRORS_SCHEMA, signal, WritableSignal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, ParamMap} from '@angular/router';
import {Subject, throwError} from 'rxjs';

import {AuthSessionService} from '../../shared/auth/auth-session.service';
import {LoginComponent} from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: any;
  let authSession: jasmine.SpyObj<AuthSessionService>;
  let authenticated: WritableSignal<boolean>;
  let route: {snapshot: {queryParamMap: ParamMap}};

  beforeEach(async () => {
    authenticated = signal(false);
    authSession = jasmine.createSpyObj<AuthSessionService>(
      'AuthSessionService',
      ['login', 'logout', 'resetSession'],
      {
        isAuthenticated: authenticated,
        displayName: signal('Marie Dupont'),
        email: signal('marie@example.test'),
        initials: signal('MD'),
        isKeycloak: false,
      },
    );
    authSession.login.and.returnValue(new Subject<void>());
    route = {
      snapshot: {queryParamMap: convertToParamMap({})},
    };

    await TestBed.configureTestingModule({
      declarations: [LoginComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        {provide: AuthSessionService, useValue: authSession},
        {provide: ActivatedRoute, useValue: route},
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
  });

  it('starts the Entra redirect login', () => {
    component.onLoginClick();

    expect(authSession.login).toHaveBeenCalled();
  });

  it('keeps a recovery message on screen when the redirect cannot start', () => {
    authSession.login.and.returnValue(throwError(() => new Error('interaction_in_progress')));

    component.onLoginClick();

    expect(component.hasFailed()).toBeTrue();
  });

  it('offers same-account reauthentication after the API rejects a cached session', () => {
    authenticated.set(true);
    route.snapshot = {
      ...route.snapshot,
      queryParamMap: convertToParamMap({raison: 'session', returnUrl: '/evenement/42'}),
    };
    fixture.detectChanges();

    const reconnectButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Se reconnecter'));

    expect(reconnectButton).toBeTruthy();
    expect(reconnectButton?.classList.contains('w-full')).toBeTrue();
    expect(reconnectButton?.classList.contains('min-h-11')).toBeTrue();
    expect(reconnectButton?.classList.contains('focus-visible:ring-2')).toBeTrue();
    reconnectButton?.click();
    expect(authSession.login.calls.mostRecent().args).toEqual(['/evenement/42', 'login']);
  });

  it('shows a provider-neutral sign-in action and avoids viewport gutters in split panels', () => {
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const signInButton = host.querySelector('button[type="button"]');
    const panels = Array.from(host.querySelectorAll('section'));

    expect(signInButton?.textContent?.trim()).toBe('Connexion');
    expect(host.textContent).not.toContain('Microsoft');
    expect(panels.every(panel => !panel.classList.contains('px-shell'))).toBeTrue();
  });

  it('offers the caisse APK download before signing in', () => {
    fixture.detectChanges();

    const downloadLink = fixture.nativeElement.querySelector('a[download]') as HTMLAnchorElement | null;

    expect(downloadLink?.getAttribute('href')).toBe('/apks/caisse-app-v1.4.apk');
    expect(downloadLink?.getAttribute('download')).toBe('caisse-app-v1.4.apk');
    expect(downloadLink?.textContent).toContain('Télécharger la caisse Android');
  });
});
