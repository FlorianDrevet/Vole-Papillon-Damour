import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {LotoEventSnapshot, LotoPartieSnapshot} from '@vpd/ui';
import {HalloweenPreferences} from '../../../shared/components/mascots/halloween-preferences';
import {NewYearFx} from './new-year-fx';

function partie(index: number, lastNumeros: number[]): LotoPartieSnapshot {
  return {
    id: `partie-${index + 1}`, name: `Partie ${index + 1}`, partieType: 'Standard', index, pauseAfter: false,
    lastNumeros, liveNumeros: lastNumeros, currentLineIndex: 0,
    lineParties: [{index: 0, numberLine: 'OneLine', lots: [{id: 'lot-1', name: 'Panier garni', isWon: null}]}],
  };
}

function loto(currentPartieIndex: number, firstNumeros: number[]): LotoEventSnapshot {
  return {
    id: 'loto-1', name: 'Loto', parties: [partie(0, firstNumeros), partie(1, [])],
    currentPartieIndex, bingoNumeros: [], bingoHasBeenWon: false,
  };
}

describe('NewYearFx', () => {
  let fx: NewYearFx;

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2027-01-03T14:00:00Z'));
    TestBed.configureTestingModule({
      providers: [
        NewYearFx,
        {provide: HalloweenPreferences, useValue: {calm: signal(false), visible: signal(true), visibleSince: signal(Date.now() - 4000)}},
      ],
    });
    fx = TestBed.inject(NewYearFx);
  });

  afterEach(() => jasmine.clock().uninstall());

  it('garde la grille figée 2,3 s à la partie suivante (NA-05)', () => {
    fx.accept(loto(0, [18]));
    fx.accept(loto(1, [18]));

    jasmine.clock().tick(2299);
    expect(fx.frozenCells()).not.toBeNull();
    jasmine.clock().tick(1);
    expect(fx.frozenCells()).toBeNull();
  });

  it('laisse un nouveau numéro actif 2,15 s', () => {
    fx.accept(loto(0, [18]));
    fx.accept(loto(0, [18, 27]));

    jasmine.clock().tick(2149);
    expect(fx.moment()?.kind).toBe('numero');
    jasmine.clock().tick(1);
    expect(fx.moment()).toBeNull();
  });
});
