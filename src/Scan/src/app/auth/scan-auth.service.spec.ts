import {MsalBroadcastService, MsalService} from '@azure/msal-angular';
import {
  AccountInfo,
  AuthenticationResult,
  EventMessage,
  EventType,
  InteractionRequiredAuthError,
  InteractionStatus,
  PublicClientApplication,
} from '@azure/msal-browser';
import {BehaviorSubject, of, Subject, throwError} from 'rxjs';

import {loginRequest} from './msal-config';
import {ScanAuthService, ScanAuthState} from './scan-auth.service';

describe('ScanAuthService', () => {
  it('waits for MSAL interactions to finish before reading the cached account', () => {
    const account = createAccount('benevole@example.org', 'Bénévole', ['Tri']);
    const instance = createMsalInstance([account]);
    const msal = createMsalService(instance, createAccessToken(['Tri']));
    const broadcast = createBroadcastService(InteractionStatus.Startup);

    new ScanAuthService(msal, broadcast.service);

    expect(instance.getActiveAccount).not.toHaveBeenCalled();
    expect(instance.getAllAccounts).not.toHaveBeenCalled();

    broadcast.progress.next(InteractionStatus.None);

    expect(instance.getActiveAccount).toHaveBeenCalled();
    expect(instance.getAllAccounts).toHaveBeenCalled();
  });

  it('publishes the cached account and uses the scan API scope for login', () => {
    const account = createAccount('benevole@example.org', 'Bénévole', ['Tri']);
    const accounts = [account];
    const instance = createMsalInstance(accounts);
    const msal = createMsalService(instance, createAccessToken(['Tri']));
    const broadcast = createBroadcastService();

    const service = new ScanAuthService(msal, broadcast.service);

    expect(service.isAuthenticated).toBeTrue();
    expect(service.isAuthorized).toBeTrue();
    expect(service.canSort).toBeTrue();
    expect(service.canSell).toBeFalse();
    expect(service.authState.status).toBe('authorized');
    expect(service.displayName).toBe('Bénévole');
    expect(instance.setActiveAccount).toHaveBeenCalledOnceWith(account);

    service.login().subscribe();
    service.logout();

    expect(msal.loginRedirect).toHaveBeenCalledOnceWith({
      ...loginRequest,
      redirectStartPage: `${window.location.origin}/`,
    });
    expect(msal.logoutRedirect).toHaveBeenCalledOnceWith();
  });

  it('asks Entra to select an account when several are cached and none is active', () => {
    const firstAccount = createAccount('first@example.org', 'Premier bénévole', ['Tri']);
    const secondAccount = createAccount('second@example.org', 'Second bénévole', ['Caisse']);
    const instance = createMsalInstance([firstAccount, secondAccount]);
    const msal = createMsalService(instance, createAccessToken(['Tri']));
    const service = new ScanAuthService(msal, createBroadcastService().service);

    expect(service.authState.status).toBe('unauthenticated');
    expect(instance.setActiveAccount).not.toHaveBeenCalled();
    expect(msal.acquireTokenSilent).not.toHaveBeenCalled();

    service.login().subscribe();

    expect(msal.loginRedirect).toHaveBeenCalledOnceWith({
      ...loginRequest,
      prompt: 'select_account',
      redirectStartPage: `${window.location.origin}/`,
    });
  });

  it('updates the account when MSAL broadcasts login and logout', () => {
    const initialAccount = createAccount('initial@example.org', 'Initial', ['Tri']);
    const loggedInAccount = createAccount('tri@example.org', 'Tri', ['Tri']);
    const accounts = [initialAccount];
    const instance = createMsalInstance(accounts);
    const msal = createMsalService(instance, createAccessToken(['Tri']));
    const broadcast = createBroadcastService();
    const service = new ScanAuthService(msal, broadcast.service);

    accounts.splice(0, 1, loggedInAccount);
    broadcast.subject.next({
      eventType: EventType.LOGIN_SUCCESS,
      payload: {account: loggedInAccount} as AuthenticationResult,
    } as EventMessage);

    expect(service.displayName).toBe('Tri');
    expect(service.isAuthenticated).toBeTrue();

    accounts.splice(0, 1);
    instance.getActiveAccount.and.returnValue(null);
    broadcast.subject.next({eventType: EventType.LOGOUT_SUCCESS} as EventMessage);

    expect(service.isAuthenticated).toBeFalse();
    expect(service.displayName).toBeNull();
  });

  it('authorizes a caisse account for sales without granting sorting access', () => {
    const account = createAccount('caisse@example.org', 'Caisse', ['Caisse']);
    const instance = createMsalInstance([account]);
    const service = new ScanAuthService(
      createMsalService(instance, createAccessToken(['Caisse'])),
      createBroadcastService().service,
    );

    expect(service.isAuthenticated).toBeTrue();
    expect(service.isAuthorized).toBeTrue();
    expect(service.canSort).toBeFalse();
    expect(service.canSell).toBeTrue();
    expect(service.authState.status).toBe('authorized');
    expect(service.roles).toEqual(['Caisse']);
  });

  it('authorizes a LivresRares account without granting triage or cash access', () => {
    const account = createAccount('rare@example.org', 'Livres rares', ['LivresRares']);
    const instance = createMsalInstance([account]);
    const service = new ScanAuthService(
      createMsalService(instance, createAccessToken(['LivresRares'])),
      createBroadcastService().service,
    );

    expect(service.isAuthenticated).toBeTrue();
    expect(service.isAuthorized).toBeTrue();
    expect(service.canManageRareBooks).toBeTrue();
    expect(service.canSort).toBeFalse();
    expect(service.canSell).toBeFalse();
    expect(service.authState.status).toBe('authorized');
    expect(service.authState.requiredRole).toBe('Tri, Caisse ou Livres rares');
  });

  it('uses API access-token roles instead of cached ID-token roles', () => {
    const account = createAccount('administrator@example.org', 'Administrateur', ['Administration']);
    const instance = createMsalInstance([account]);
    const msal = createMsalService(instance, createAccessToken(['Administration', 'Tri']));

    const service = new ScanAuthService(
      msal,
      createBroadcastService().service,
    );

    expect(msal.acquireTokenSilent).toHaveBeenCalledWith({
      account,
      scopes: loginRequest.scopes,
    });
    expect(service.isAuthorized).toBeTrue();
    expect(service.canSort).toBeTrue();
    expect(service.roles).toEqual(['Administration', 'Tri']);
  });

  it('keeps the cached account in degraded mode when silent token renewal fails', () => {
    const account = createAccount('tri@example.org', 'Tri', ['Tri']);
    const instance = createMsalInstance([account]);
    const broadcast = createBroadcastService();
    const service = new ScanAuthService(
      createMsalService(instance, createAccessToken(['Tri'])),
      broadcast.service,
    );

    broadcast.subject.next({eventType: EventType.ACQUIRE_TOKEN_FAILURE} as EventMessage);

    expect(service.isAuthenticated).toBeTrue();
    expect(service.isAuthorized).toBeFalse();
    expect(service.authState.status).toBe('degraded');
    expect(service.canSort).toBeTrue();
  });

  it('recovers on its own from a transient silent-renewal failure', () => {
    jasmine.clock().install();

    try {
      const account = createAccount('tri@example.org', 'Tri', ['Tri']);
      const instance = createMsalInstance([account]);
      const broadcast = createBroadcastService();
      const msal = createMsalService(instance, createAccessToken(['Tri']));
      msal.acquireTokenSilent.and.returnValues(
        of({accessToken: createAccessToken(['Tri'])} as AuthenticationResult),
        of({accessToken: createAccessToken(['Tri'])} as AuthenticationResult),
      );
      const service = new ScanAuthService(msal, broadcast.service);

      broadcast.subject.next(
        {eventType: EventType.ACQUIRE_TOKEN_FAILURE, error: new Error('network offline')} as unknown as EventMessage,
      );
      expect(service.authState.status).toBe('degraded');

      jasmine.clock().tick(15_000);

      expect(service.authState.status).toBe('authorized');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  describe('when the session can only be restored interactively', () => {
    const reauthenticationKey = 'vpd-scan-reauthentication-attempt';

    beforeEach(() => sessionStorage.removeItem(reauthenticationKey));
    afterEach(() => sessionStorage.removeItem(reauthenticationKey));

    it('redirects straight to sign-in instead of showing the degraded home screen', () => {
      const account = createAccount('tri@example.org', 'Tri', ['Tri']);
      const instance = createMsalInstance([account]);
      const broadcast = createBroadcastService();
      const msal = createMsalService(instance, createAccessToken(['Tri']));
      const service = new ScanAuthService(msal, broadcast.service);

      broadcast.subject.next(
        {eventType: EventType.ACQUIRE_TOKEN_FAILURE, error: interactionRequired()} as unknown as EventMessage,
      );

      expect(service.authState.status).toBe('reauthenticating');
      const {pathname, search, hash} = window.location;
      expect(msal.loginRedirect).toHaveBeenCalledOnceWith({
        ...loginRequest,
        loginHint: 'tri@example.org',
        redirectStartPage: `${window.location.origin}${pathname}${search}${hash}`,
      });
    });

    it('redirects on startup when the cached refresh token has expired', () => {
      const storageKey = 'vpd-scan-local-authorization';
      const account = createAccount('expired@example.org', 'Tri', ['Tri']);
      new ScanAuthService(
        createMsalService(createMsalInstance([account]), createAccessToken(['Tri'])),
        createBroadcastService().service,
      );

      const msal = createMsalService(createMsalInstance([account]), createAccessToken(['Tri']));
      msal.acquireTokenSilent.and.returnValue(throwError(() => interactionRequired()));
      const service = new ScanAuthService(msal, createBroadcastService().service);

      expect(service.authState.status).toBe('reauthenticating');
      expect(msal.loginRedirect).toHaveBeenCalledTimes(1);
      localStorage.removeItem(storageKey);
    });

    it('redirects on startup even when no role was remembered on the device', () => {
      localStorage.removeItem('vpd-scan-local-authorization');
      const account = createAccount('no-local-role@example.org', 'Tri', ['Tri']);
      const msal = createMsalService(createMsalInstance([account]), createAccessToken(['Tri']));
      msal.acquireTokenSilent.and.returnValue(throwError(() => interactionRequired()));

      const service = new ScanAuthService(msal, createBroadcastService().service);

      expect(service.authState.status).toBe('reauthenticating');
      expect(msal.loginRedirect).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        loginHint: 'no-local-role@example.org',
      }));
    });

    it('shows the sign-in screen when the guard stops a second redirect for an unknown role', () => {
      localStorage.removeItem('vpd-scan-local-authorization');
      sessionStorage.setItem(reauthenticationKey, String(Date.now()));
      const account = createAccount('no-local-role@example.org', 'Tri', ['Tri']);
      const msal = createMsalService(createMsalInstance([account]), createAccessToken(['Tri']));
      msal.acquireTokenSilent.and.returnValue(throwError(() => interactionRequired()));

      const service = new ScanAuthService(msal, createBroadcastService().service);

      expect(service.authState.status).toBe('unauthenticated');
      expect(msal.loginRedirect).not.toHaveBeenCalled();
    });

    it('treats a hidden-iframe timeout as a session to restore with a redirect', () => {
      const account = createAccount('tri@example.org', 'Tri', ['Tri']);
      const msal = createMsalService(createMsalInstance([account]), createAccessToken(['Tri']));
      msal.acquireTokenSilent.and.returnValue(throwError(() => ({errorCode: 'monitor_window_timeout'})));

      const service = new ScanAuthService(msal, createBroadcastService().service);

      expect(service.authState.status).toBe('reauthenticating');
      expect(msal.loginRedirect).toHaveBeenCalledTimes(1);
    });

    it('keeps the degraded mode while offline and redirects once back online', () => {
      const onLine = spyOnProperty(navigator, 'onLine').and.returnValue(false);
      const account = createAccount('tri@example.org', 'Tri', ['Tri']);
      const instance = createMsalInstance([account]);
      const broadcast = createBroadcastService();
      const msal = createMsalService(instance, createAccessToken(['Tri']));
      const service = new ScanAuthService(msal, broadcast.service);

      broadcast.subject.next(
        {eventType: EventType.ACQUIRE_TOKEN_FAILURE, error: interactionRequired()} as unknown as EventMessage,
      );

      expect(service.authState.status).toBe('degraded');
      expect(service.canSort).toBeTrue();
      expect(msal.loginRedirect).not.toHaveBeenCalled();

      onLine.and.returnValue(true);
      msal.acquireTokenSilent.and.returnValue(throwError(() => interactionRequired()));
      window.dispatchEvent(new Event('online'));

      expect(service.authState.status).toBe('reauthenticating');
      expect(msal.loginRedirect).toHaveBeenCalledTimes(1);
    });

    it('falls back to the reconnect banner right after an unsuccessful redirect', () => {
      jasmine.clock().install();

      try {
        const account = createAccount('tri@example.org', 'Tri', ['Tri']);
        const instance = createMsalInstance([account]);
        const broadcast = createBroadcastService();
        const msal = createMsalService(instance, createAccessToken(['Tri']));
        const service = new ScanAuthService(msal, broadcast.service);
        sessionStorage.setItem(reauthenticationKey, String(Date.now()));

        broadcast.subject.next(
          {eventType: EventType.ACQUIRE_TOKEN_FAILURE, error: interactionRequired()} as unknown as EventMessage,
        );

        expect(service.authState.status).toBe('degraded');
        expect(msal.loginRedirect).not.toHaveBeenCalled();

        jasmine.clock().tick(60_000);

        expect(msal.acquireTokenSilent).toHaveBeenCalledTimes(1);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('clears the loop guard once a token is acquired again', () => {
      sessionStorage.setItem(reauthenticationKey, String(Date.now()));
      const account = createAccount('tri@example.org', 'Tri', ['Tri']);

      new ScanAuthService(
        createMsalService(createMsalInstance([account]), createAccessToken(['Tri'])),
        createBroadcastService().service,
      );

      expect(sessionStorage.getItem(reauthenticationKey)).toBeNull();
    });

    function interactionRequired(): InteractionRequiredAuthError {
      return new InteractionRequiredAuthError('interaction_required', 'test-correlation-id');
    }
  });

  it('retries immediately once the browser reports it is back online', () => {
    const account = createAccount('tri@example.org', 'Tri', ['Tri']);
    const instance = createMsalInstance([account]);
    const broadcast = createBroadcastService();
    const msal = createMsalService(instance, createAccessToken(['Tri']));
    msal.acquireTokenSilent.and.returnValues(
      of({accessToken: createAccessToken(['Tri'])} as AuthenticationResult),
      of({accessToken: createAccessToken(['Tri'])} as AuthenticationResult),
    );
    const service = new ScanAuthService(msal, broadcast.service);

    broadcast.subject.next(
      {eventType: EventType.ACQUIRE_TOKEN_FAILURE, error: new Error('network offline')} as unknown as EventMessage,
    );
    expect(service.authState.status).toBe('degraded');

    window.dispatchEvent(new Event('online'));

    expect(service.authState.status).toBe('authorized');
  });

  it('restores the local authorization marker after a fresh service instance', () => {
    const storageKey = 'vpd-scan-local-authorization';
    localStorage.removeItem(storageKey);
    const account = createAccount('cached-tri@example.org', 'Tri', ['Tri']);
    const firstInstance = createMsalInstance([account]);
    new ScanAuthService(
      createMsalService(firstInstance, createAccessToken(['Tri'])),
      createBroadcastService().service,
    );

    const secondInstance = createMsalInstance([account]);
    const secondMsal = createMsalService(secondInstance, createAccessToken(['Tri']));
    secondMsal.acquireTokenSilent.and.returnValue(throwError(() => new Error('offline')));
    const rehydrated = new ScanAuthService(secondMsal, createBroadcastService().service);

    expect(rehydrated.authState.status).toBe('degraded');
    expect(rehydrated.canSort).toBeTrue();

    rehydrated.handleServerAuthorizationFailure();

    expect(rehydrated.authState.status).toBe('unauthenticated');
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it('falls back to cached local authorization when silent token acquisition hangs', () => {
    jasmine.clock().install();
    try {
      localStorage.removeItem('vpd-scan-local-authorization');
      const account = createAccount('slow-token@example.org', 'Bénévole', ['Tri']);
      const firstInstance = createMsalInstance([account]);
      new ScanAuthService(
        createMsalService(firstInstance, createAccessToken(['Tri'])),
        createBroadcastService().service,
      );
      const slowInstance = createMsalInstance([account]);
      const msal = createMsalService(slowInstance, createAccessToken(['Tri']));
      msal.acquireTokenSilent.and.returnValue(new Subject<AuthenticationResult>());

      const service = new ScanAuthService(msal, createBroadcastService().service);
      expect(service.authState.status).toBe('degraded');
      expect(service.canSort).toBeTrue();
      expect(service.isAuthorized).toBeFalse();

      jasmine.clock().tick(14_999);
      expect(service.authState.status).toBe('degraded');

      jasmine.clock().tick(1);

      expect(service.authState.status).toBe('degraded');
      expect(service.canSort).toBeTrue();
      expect(service.isAuthorized).toBeFalse();
      expect(msal.loginRedirect).not.toHaveBeenCalled();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  function createBroadcastService(initialStatus: InteractionStatus = InteractionStatus.None): {
    service: MsalBroadcastService;
    subject: Subject<EventMessage>;
    progress: BehaviorSubject<InteractionStatus>;
  } {
    const subject = new Subject<EventMessage>();
    const progress = new BehaviorSubject<InteractionStatus>(initialStatus);
    return {
      service: {
        msalSubject$: subject.asObservable(),
        inProgress$: progress.asObservable(),
      } as MsalBroadcastService,
      subject,
      progress,
    };
  }

  function createMsalService(
    instance: PublicClientApplication,
    accessToken: string,
  ): jasmine.SpyObj<MsalService> & {
    instance: PublicClientApplication;
  } {
    const service = jasmine.createSpyObj<MsalService>(
      'MsalService',
      ['loginRedirect', 'logoutRedirect', 'acquireTokenSilent'],
      {instance},
    ) as jasmine.SpyObj<MsalService> & {instance: PublicClientApplication};
    service.loginRedirect.and.returnValue(of(undefined));
    service.logoutRedirect.and.returnValue(of(undefined));
    service.acquireTokenSilent.and.returnValue(of({accessToken} as AuthenticationResult));
    return service;
  }

  function createAccessToken(roles: string[]): string {
    const encode = (value: object) =>
      btoa(JSON.stringify(value))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
    return `${encode({alg: 'none', typ: 'JWT'})}.${encode({roles})}.signature`;
  }

  function createMsalInstance(accounts: AccountInfo[]): PublicClientApplication & {
    getActiveAccount: jasmine.Spy;
    getAllAccounts: jasmine.Spy;
    setActiveAccount: jasmine.Spy;
  } {
    const instance = {
      getActiveAccount: jasmine.createSpy('getActiveAccount').and.returnValue(null),
      getAllAccounts: jasmine.createSpy('getAllAccounts').and.callFake(() => accounts),
      setActiveAccount: jasmine.createSpy('setActiveAccount'),
    };
    return instance as unknown as PublicClientApplication & {
      getActiveAccount: jasmine.Spy;
      getAllAccounts: jasmine.Spy;
      setActiveAccount: jasmine.Spy;
    };
  }

  function createAccount(username: string, name: string, roles: string[] = []): AccountInfo {
    return {
      homeAccountId: `${username}-home`,
      environment: 'volepapillondamour.ciamlogin.com',
      tenantId: 'b23c80b3-9776-4840-8255-fcbf3b3500fd',
      username,
      localAccountId: `${username}-local`,
      name,
      idTokenClaims: {roles},
    };
  }
});
