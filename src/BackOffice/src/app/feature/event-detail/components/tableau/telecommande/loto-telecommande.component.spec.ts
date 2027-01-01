import {CommonModule} from '@angular/common';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {buildLotoTableauView} from '@vpd/ui';

import {VpdEventModel} from '../../../../../shared/models/vpdEvent.model';
import {RegieAction} from '../loto-regie';
import {liveLoto} from '../loto-test-data';
import {LotoTelecommandeComponent} from './loto-telecommande.component';

describe('LotoTelecommandeComponent', () => {
  let fixture: ComponentFixture<LotoTelecommandeComponent>;
  let actions: RegieAction[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [LotoTelecommandeComponent],
      imports: [CommonModule],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(LotoTelecommandeComponent);
    actions = [];
    fixture.componentInstance.action.subscribe(action => actions.push(action));
    render(liveLoto(1, [25, 42]));
  });

  function render(event: VpdEventModel | null, inputs: Record<string, unknown> = {}): void {
    const all = {
      view: buildLotoTableauView(event),
      paused: false,
      busy: false,
      toast: null,
      connection: 'live',
      ...inputs,
    };
    for (const [name, value] of Object.entries(all)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const cells = () => [...fixture.nativeElement.querySelectorAll('.remote-cell')] as HTMLButtonElement[];
  const buttons = () => [...fixture.nativeElement.querySelectorAll('.remote-action')] as HTMLButtonElement[];
  const labels = () => buttons().map(button => button.textContent?.trim());

  it('affiche les 90 cases avec les états de la toile', () => {
    expect(cells().length).toBe(90);
    expect(cells()[41].classList).toContain('last');
    expect(cells()[24].classList).toContain('on');
    expect(cells()[0].className).toBe('remote-cell');
  });

  it('émet le tirage et les quatre actions', () => {
    cells()[6].click();
    buttons().forEach(button => button.click());

    expect(labels()).toEqual(['Annuler le dernier', 'Ligne gagnée', 'Bingo gagné', 'Pause']);
    expect(actions).toEqual(
      [{type: 'draw', numero: 7}, {type: 'undo'}, {type: 'line'}, {type: 'bingo'}, {type: 'pause'}]);
  });

  it('indique le dernier numéro, la partie et la connexion', () => {
    expect(fixture.nativeElement.querySelector('.remote-last').textContent.trim()).toBe('42');
    expect(text()).toContain('Partie 1 / 1');
    expect(text()).toContain('En direct');

    render(liveLoto(1, []), {connection: 'reconnecting'});
    expect(text()).toContain('Reconnexion…');
    expect(text()).toContain('Le loto n\'a pas commencé');
  });

  it('propose de reprendre pendant la pause et d’annuler un bingo déclaré', () => {
    render(liveLoto(1, [25], {bingoHasBeenWon: true}), {paused: true});

    expect(text()).toContain('Pause affichée à l\'écran');
    expect(labels()).toEqual(['Annuler le dernier', 'Ligne gagnée', 'Annuler le bingo', 'Reprendre']);
  });

  it('ne laisse que l’annulation et la pause quand le loto est terminé', () => {
    render(liveLoto(1, [25], {currentPartieIndex: 1}));

    expect(text()).toContain('Loto terminé');
    expect(cells().every(cell => cell.disabled)).toBeTrue();
    expect(buttons().map(button => button.disabled)).toEqual([false, true, true, false]);
  });

  it('désactive tout pendant un envoi et affiche le message d’erreur', () => {
    render(liveLoto(1, [25]), {busy: true, toast: 'Le numéro 25 est déjà sorti.'});

    expect(cells().every(cell => cell.disabled)).toBeTrue();
    expect(buttons().every(button => button.disabled)).toBeTrue();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('déjà sorti');
  });

  describe('plein écran', () => {
    const button = () => fixture.nativeElement.querySelector('.remote-fullscreen') as HTMLButtonElement | null;

    function recreate(enabled: boolean): void {
      spyOnProperty(document, 'fullscreenEnabled').and.returnValue(enabled);
      fixture.destroy();
      fixture = TestBed.createComponent(LotoTelecommandeComponent);
      fixture.componentInstance.action.subscribe(action => actions.push(action));
      render(liveLoto(1, [25]), {busy: true});
    }

    it('émet l’action, même pendant un envoi, et suit l’état du navigateur', () => {
      recreate(true);
      button()!.click();
      expect(actions).toEqual([{type: 'fullscreen'}]);
      expect(button()!.getAttribute('aria-label')).toBe('Plein écran');

      const element = spyOnProperty(document, 'fullscreenElement').and.returnValue(document.documentElement);
      document.dispatchEvent(new Event('fullscreenchange'));
      fixture.detectChanges();
      expect(button()!.getAttribute('aria-label')).toBe('Quitter le plein écran');

      element.and.returnValue(null);
      document.dispatchEvent(new Event('fullscreenchange'));
      fixture.detectChanges();
      expect(button()!.getAttribute('aria-label')).toBe('Plein écran');
    });

    it('n’affiche pas le bouton quand le navigateur ne le permet pas', () => {
      recreate(false);
      expect(button()).toBeNull();
    });
  });

  it('garde des boutons d’au moins 44 px de haut', () => {
    for (const button of buttons()) {
      expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
  });
});
