import {TestBed} from '@angular/core/testing';

import {SseClientService} from './sse-client.service';
import {VpdEventsFacadeService} from '../facades/vpd-events.facade.service';
import {FakeEventSource, liveLoto} from '../../feature/event-detail/components/tableau/loto-test-data';

describe('SseClientService', () => {
  const originalEventSource = globalThis.EventSource;
  let events: jasmine.SpyObj<VpdEventsFacadeService>;
  let service: SseClientService;

  beforeEach(() => {
    FakeEventSource.instances.length = 0;
    spyOn(console, 'error');
    (globalThis as unknown as {EventSource: unknown}).EventSource = FakeEventSource;
    events = jasmine.createSpyObj<VpdEventsFacadeService>('VpdEventsFacadeService', ['getEventById$']);
    events.getEventById$.and.resolveTo(liveLoto(1, [25]));
    TestBed.configureTestingModule({
      providers: [SseClientService, {provide: VpdEventsFacadeService, useValue: events}],
    });
    service = TestBed.inject(SseClientService);
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2027-01-01T15:00:00Z'));
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    jasmine.clock().uninstall();
    globalThis.EventSource = originalEventSource;
  });

  const source = (index: number) => FakeEventSource.instances[index];
  const numbers = () => service.eventAsso()?.parties[0].lastNumeros;

  it('affiche l’état lu à l’ouverture puis suit le flux de l’événement', async () => {
    await service.init('event-1');
    expect(numbers()).toEqual([25]);
    expect(source(0).url).toContain('/asso-events/event-1/tableau/sse');

    source(0).emitOpen();
    source(0).emitMessage(JSON.stringify(liveLoto(2, [25, 42])));

    expect(service.connection()).toBe('live');
    expect(numbers()).toEqual([25, 42]);
  });

  it('ignore un état de révision inférieure ou égale à l’état affiché', async () => {
    events.getEventById$.and.resolveTo(liveLoto(5, [25, 42]));
    await service.init('event-1');
    const shown = service.eventAsso();

    service.accept(liveLoto(4, [25]));
    service.accept(liveLoto(5, [25, 42]));

    expect(service.eventAsso()).toBe(shown);
    service.accept(liveLoto(6, [25, 42, 7]));
    expect(numbers()).toEqual([25, 42, 7]);
  });

  it('ignore la réponse tardive d’un autre événement', async () => {
    await service.init('event-1');

    service.accept(liveLoto(9, [3], {id: 'event-2'}));

    expect(service.eventAsso()?.id).toBe('event-1');
  });

  it('garde le dernier état sur un message illisible', async () => {
    await service.init('event-1');

    source(0).emitMessage('{malformed-json');

    expect(numbers()).toEqual([25]);
    expect(console.error).toHaveBeenCalled();
  });

  it('signale un événement introuvable sans ouvrir de flux', async () => {
    events.getEventById$.and.rejectWith({response: {status: 404}});

    await service.init('unknown');

    expect(service.connection()).toBe('not-found');
    expect(FakeEventSource.instances.length).toBe(0);
  });

  it('se reconnecte avec un délai croissant et affiche « Reconnexion… » après 5 s', async () => {
    await service.init('event-1');
    source(0).emitOpen();
    source(0).emitError();
    expect(source(0).close).toHaveBeenCalled();

    jasmine.clock().tick(500);
    expect(FakeEventSource.instances.length).toBe(2);
    source(1).emitError();
    jasmine.clock().tick(999);
    expect(FakeEventSource.instances.length).toBe(2);
    jasmine.clock().tick(1);
    expect(FakeEventSource.instances.length).toBe(3);

    jasmine.clock().tick(3500);
    expect(service.connection()).toBe('reconnecting');

    source(2).emitOpen();
    expect(service.connection()).toBe('live');
  });

  it('relance un flux muet après 35 s, chaque ping réarmant le délai', async () => {
    await service.init('event-1');
    source(0).emitOpen();

    jasmine.clock().tick(34_000);
    source(0).emitPing();
    jasmine.clock().tick(34_000);
    expect(FakeEventSource.instances.length).toBe(1);

    jasmine.clock().tick(1000);
    expect(source(0).close).toHaveBeenCalled();
    expect(FakeEventSource.instances.length).toBe(2);

    jasmine.clock().tick(35_000);
    expect(FakeEventSource.instances.length).toBe(3);
  });

  it('au retour au premier plan, rouvre le flux seulement après 20 s de silence', async () => {
    spyOnProperty(document, 'visibilityState').and.returnValue('visible');
    await service.init('event-1');
    source(0).emitOpen();

    jasmine.clock().tick(19_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(FakeEventSource.instances.length).toBe(1);

    jasmine.clock().tick(1000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(source(0).close).toHaveBeenCalled();
    expect(FakeEventSource.instances.length).toBe(2);
  });

  it('affiche « Hors ligne » puis rouvre le flux au retour du réseau', async () => {
    await service.init('event-1');
    source(0).emitOpen();

    window.dispatchEvent(new Event('offline'));
    expect(service.connection()).toBe('offline');

    window.dispatchEvent(new Event('online'));
    expect(FakeEventSource.instances.length).toBe(2);
  });

  it('ferme le flux précédent en changeant d’événement et à la destruction', async () => {
    await service.init('event-1');
    events.getEventById$.and.resolveTo(liveLoto(1, [], {id: 'event-2'}));

    await service.init('event-2');
    expect(source(0).close).toHaveBeenCalled();
    expect(source(1).url).toContain('/asso-events/event-2/tableau/sse');

    service.ngOnDestroy();
    expect(source(1).close).toHaveBeenCalled();
    jasmine.clock().tick(60_000);
    expect(FakeEventSource.instances.length).toBe(2);
  });
});
