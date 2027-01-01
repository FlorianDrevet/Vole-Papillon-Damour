import {CommonModule} from '@angular/common';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap} from '@angular/router';
import {of} from 'rxjs';
import {VpdEventModel} from '../../../../shared/models/vpdEvent.model';
import {LotoFacadeService} from '../../../../shared/facades/loto.facade.service';
import {VpdEventsFacadeService} from '../../../../shared/facades/vpd-events.facade.service';
import {LotoPaletteService} from './loto-palette.service';
import {TableauComponent} from './tableau.component';
import {LotoTelecommandeComponent} from './telecommande/loto-telecommande.component';
import {SseClientService} from '../../../../shared/clients/sse-client.service';
import {environment} from '../../../../../environments/environment';
import {liveLoto} from './loto-test-data';

interface TableauTestApi {
  assoEvent: {set(value: VpdEventModel | null): void};
  screen: () => string;
  view: () => {lastNumero: number | null; drawnCount: number};
  controlsVisible: () => boolean;
  palette: () => string;
  onKeydown: (event: KeyboardEvent) => void;
}

describe('TableauComponent keyboard controls', () => {
  let fixture: ComponentFixture<TableauComponent>;
  let component: TableauTestApi;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TableauComponent],
      imports: [CommonModule],
      providers: [
        {provide: ActivatedRoute, useValue: {paramMap: of(convertToParamMap({}))}},
        {provide: VpdEventsFacadeService, useValue: {getEventById$: jasmine.createSpy()}},
        {provide: LotoFacadeService, useValue: {}},
        LotoPaletteService,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(TableauComponent);
    component = fixture.componentInstance as unknown as TableauTestApi;
    component.assoEvent.set({
      id: 'event-1',
      name: 'Loto',
      parties: [],
      currentPartieIndex: 0,
      bingoNumeros: [],
      bingoHasBeenWon: false,
    } as unknown as VpdEventModel);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.removeItem(LotoPaletteService.storageKey);
  });

  it('opens the number grid with G before the first draw, without drawing a number', () => {
    expect(component.screen()).toBe('before');

    component.onKeydown(new KeyboardEvent('keydown', {key: 'g'}));
    fixture.detectChanges();

    expect(component.screen()).toBe('board');
    expect(component.view().lastNumero).toBeNull();
    expect(component.view().drawnCount).toBe(0);
  });

  it('keeps the help bar hidden for a recognized shortcut and shows it for an unknown key', () => {
    component.onKeydown(new KeyboardEvent('keydown', {key: 'p'}));
    fixture.detectChanges();

    expect(component.palette()).toBe('light');
    expect(component.controlsVisible()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.bar')).toBeNull();

    component.onKeydown(new KeyboardEvent('keydown', {key: 'x'}));
    fixture.detectChanges();

    expect(component.controlsVisible()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.bar')).not.toBeNull();
  });

  it('does not block native Enter activation when there is no number to submit', () => {
    const event = new KeyboardEvent('keydown', {key: 'Enter', cancelable: true});

    component.onKeydown(event);

    expect(event.defaultPrevented).toBeFalse();
    expect(component.controlsVisible()).toBeFalse();
  });

  it('applies the high-contrast projection palette after two P presses', () => {
    component.onKeydown(new KeyboardEvent('keydown', {key: 'p'}));
    component.onKeydown(new KeyboardEvent('keydown', {key: 'p'}));
    fixture.detectChanges();

    const viewport = fixture.nativeElement.querySelector('.viewport') as HTMLElement;
    const styles = getComputedStyle(viewport);
    expect(viewport.classList.contains('pal-c')).toBeTrue();
    expect(styles.getPropertyValue('--cell-num').trim()).toBe('#ffffff');
    expect(styles.getPropertyValue('--on').trim()).toBe('#ffe066');
  });

  it('gives the help toolbar room to wrap without compressing its contents', () => {
    component.onKeydown(new KeyboardEvent('keydown', {key: 'x'}));
    fixture.detectChanges();

    const toolbar = fixture.nativeElement.querySelector('.bar') as HTMLElement;
    const styles = getComputedStyle(toolbar);
    expect(parseFloat(styles.width)).toBeGreaterThan(1700);
    expect(styles.flexWrap).toBe('wrap');
  });
});

describe('TableauComponent shared live state', () => {
  let fixture: ComponentFixture<TableauComponent>;
  let sse: SseClientService;
  let lotoFacade: jasmine.SpyObj<LotoFacadeService>;
  let phone: boolean;
  let onMediaChange: (event: {matches: boolean}) => void;
  let mediaQuery: string;

  beforeEach(async () => {
    phone = false;
    spyOn(window, 'matchMedia').and.callFake((query: string) => {
      mediaQuery = query;
      return {
        matches: phone,
        addEventListener: (_: string, listener: typeof onMediaChange) => onMediaChange = listener,
        removeEventListener: () => undefined,
      } as unknown as MediaQueryList;
    });
    lotoFacade = jasmine.createSpyObj<LotoFacadeService>(
      'LotoFacadeService', ['postNumberToPartie$', 'putPause$']);
    await TestBed.configureTestingModule({
      declarations: [TableauComponent, LotoTelecommandeComponent],
      imports: [CommonModule],
      providers: [
        {provide: ActivatedRoute, useValue: {paramMap: of(convertToParamMap({}))}},
        {provide: VpdEventsFacadeService, useValue: {getEventById$: jasmine.createSpy()}},
        {provide: LotoFacadeService, useValue: lotoFacade},
        LotoPaletteService,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    jasmine.clock().install();
  });

  afterEach(() => {
    fixture.destroy();
    jasmine.clock().uninstall();
  });

  function open(state: VpdEventModel): void {
    fixture = TestBed.createComponent(TableauComponent);
    sse = fixture.debugElement.injector.get(SseClientService);
    receive(state);
  }

  function receive(state: VpdEventModel): void {
    sse.accept(state);
    fixture.detectChanges();
  }

  function elapse(): void {
    jasmine.clock().tick(environment.time_numero_modal);
    fixture.detectChanges();
  }

  const element = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  const announced = () => element('.announce')?.textContent?.trim() ?? null;
  const run = (action: unknown) =>
    (fixture.componentInstance as unknown as {run: (a: unknown) => Promise<void>}).run(action);

  it('n’annonce rien à l’ouverture', () => {
    open(liveLoto(1, [25]));

    expect(announced()).toBeNull();
    expect(element('.board')).not.toBeNull();
  });

  it('annonce une seule fois un tirage reçu du flux, la réponse locale n’en ajoute pas', async () => {
    open(liveLoto(1, [25]));
    lotoFacade.postNumberToPartie$.and.resolveTo(liveLoto(2, [25, 42]));
    const pending = run({type: 'draw', numero: 42});
    receive(liveLoto(2, [25, 42]));
    expect(announced()).toBe('42');
    elapse();

    await pending;
    fixture.detectChanges();

    expect(announced()).toBeNull();
  });

  it('annonce un tirage saisi sur cet appareil', async () => {
    open(liveLoto(1, []));
    lotoFacade.postNumberToPartie$.and.resolveTo(liveLoto(2, [7]));

    await run({type: 'draw', numero: 7});
    fixture.detectChanges();

    expect(announced()).toBe('7');
  });

  it('n’annonce rien pour une annulation', () => {
    open(liveLoto(1, [25, 42]));

    receive(liveLoto(2, [25]));

    expect(announced()).toBeNull();
  });

  it('suit la pause lancée ailleurs, qui interrompt l’annonce', () => {
    open(liveLoto(1, [25]));
    receive(liveLoto(2, [25, 42]));

    receive(liveLoto(3, [25, 42], {livePaused: true}));

    expect(announced()).toBeNull();
    expect(element('.pause-title')).not.toBeNull();
    receive(liveLoto(4, [25, 42]));
    expect(element('.board')).not.toBeNull();
  });

  it('envoie la pause au serveur et affiche sa réponse', async () => {
    open(liveLoto(1, [25]));
    lotoFacade.putPause$.and.resolveTo(liveLoto(2, [25], {livePaused: true}));

    await run({type: 'pause'});
    fixture.detectChanges();

    expect(lotoFacade.putPause$).toHaveBeenCalledOnceWith('event-1', true);
    expect(element('.pause-title')).not.toBeNull();
  });

  it('affiche un message quand la pause est refusée, sans changer l’écran', async () => {
    open(liveLoto(1, [25]));
    lotoFacade.putPause$.and.rejectWith({response: {status: 409}});

    await run({type: 'pause'});
    fixture.detectChanges();

    expect(element('.toast')?.textContent).toContain('Une autre action vient');
    expect(element('.board')).not.toBeNull();
  });

  it('n’annonce rien en changeant d’événement', () => {
    open(liveLoto(1, [25]));

    sse.eventAsso.set(liveLoto(1, [3, 4], {id: 'event-2'}));
    fixture.detectChanges();

    expect(announced()).toBeNull();
  });

  it('affiche la télécommande sur un écran de téléphone et suit ses changements', () => {
    open(liveLoto(1, [25]));
    expect(mediaQuery).toBe('(max-width: 600px), (max-height: 500px) and (pointer: coarse)');
    expect(element('app-loto-telecommande')).toBeNull();

    onMediaChange({matches: true});
    fixture.detectChanges();

    expect(element('app-loto-telecommande')).not.toBeNull();
    expect(element('.stage')).toBeNull();
  });

  it('exécute les actions de la télécommande', () => {
    phone = true;
    open(liveLoto(1, [25]));
    lotoFacade.postNumberToPartie$.and.resolveTo(liveLoto(2, [25, 42]));

    (fixture.nativeElement.querySelectorAll('.remote-cell')[41] as HTMLButtonElement).click();

    expect(lotoFacade.postNumberToPartie$).toHaveBeenCalledOnceWith('event-1', 42);
  });
});
