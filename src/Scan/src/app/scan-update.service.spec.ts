import {EMPTY} from 'rxjs';
import {SwUpdate} from '@angular/service-worker';
import {environment} from '../environments/environment';
import {ScanUpdateService} from './scan-update.service';

describe('ScanUpdateService', () => {
  let originalProduction: boolean;
  let originalAppVersion: string;
  let fetchSpy: jasmine.Spy<typeof fetch>;

  function createSwUpdate(isEnabled: boolean, updateCheck: Promise<boolean> = Promise.resolve(false)): SwUpdate {
    return {
      isEnabled,
      versionUpdates: EMPTY,
      checkForUpdate: jasmine.createSpy('checkForUpdate').and.returnValue(updateCheck),
    } as unknown as SwUpdate;
  }

  function createVersionResponse(appVersion: string): Response {
    return {
      ok: true,
      status: 200,
      json: async () => ({appVersion}),
    } as Response;
  }

  beforeEach(() => {
    originalProduction = environment.production;
    originalAppVersion = environment.appVersion;
    environment.production = true;
    environment.appVersion = 'loaded-build';
  });

  afterEach(() => {
    environment.production = originalProduction;
    environment.appVersion = originalAppVersion;
  });

  it('ProductionWithoutServiceWorker_WhenServerHasDifferentBuild_MarksUpdateAvailable', async () => {
    const swUpdate = createSwUpdate(false);
    fetchSpy = spyOn(window, 'fetch').and.returnValue(Promise.resolve(createVersionResponse('remote-build')));

    const service = new ScanUpdateService(swUpdate);
    await service.checkForUpdate();

    expect(fetchSpy).toHaveBeenCalledWith('/version.json', jasmine.objectContaining({
      cache: 'no-store',
      signal: jasmine.any(AbortSignal),
    }));
    expect(service.state()).toBe('available');
  });

  it('ProductionWithServiceWorkerCheckFailure_WhenServerBuildMatches_MarksAppUpToDate', async () => {
    const swUpdate = createSwUpdate(true, Promise.reject(new Error('Service worker check failed.')));
    fetchSpy = spyOn(window, 'fetch').and.returnValue(Promise.resolve(createVersionResponse('loaded-build')));

    const service = new ScanUpdateService(swUpdate);
    await service.checkForUpdate();

    expect(fetchSpy).toHaveBeenCalledWith('/version.json', jasmine.objectContaining({cache: 'no-store'}));
    expect(service.state()).toBe('up-to-date');
  });

  it('DevelopmentWithoutServiceWorker_WhenCheckingForUpdate_RemainsUnsupported', async () => {
    environment.production = false;
    const swUpdate = createSwUpdate(false);
    fetchSpy = spyOn(window, 'fetch');

    const service = new ScanUpdateService(swUpdate);
    await service.checkForUpdate();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(service.state()).toBe('unsupported');
  });
});
