import {reduceRegieKey, regieErrorMessage, newlyDrawnNumero} from './loto-regie';
import {VpdEventModel, VpdEventPartieModel} from '../../../../shared/models/vpdEvent.model';
import {PartieTypeEnum} from '../../../../shared/enums/partieType.enum';

describe('reduceRegieKey', () => {
  it('tire le numéro tapé à l’appui sur Entrée', () => {
    let state = reduceRegieKey('', '4');
    state = reduceRegieKey(state.buffer, '2');
    expect(state as unknown).toEqual({buffer: '42', action: null, handled: true});

    expect(reduceRegieKey(state.buffer, 'Enter') as unknown)
      .toEqual({buffer: '', action: {type: 'draw', numero: 42}, handled: true});
  });

  it('recommence la saisie après deux chiffres et refuse un numéro hors 1–90', () => {
    expect(reduceRegieKey('42', '7').buffer).toBe('7');
    expect(reduceRegieKey('95', 'Enter').action).toBeNull();
    expect(reduceRegieKey('0', 'Enter').action).toBeNull();
    expect(reduceRegieKey('', 'Enter').action).toBeNull();
  });

  it('efface un chiffre, ou annule le dernier numéro sans saisie en cours', () => {
    expect(reduceRegieKey('42', 'Backspace') as unknown).toEqual({buffer: '4', action: null, handled: true});
    expect(reduceRegieKey('', 'Backspace') as unknown)
      .toEqual({buffer: '', action: {type: 'undo'}, handled: true});
  });

  it('associe les raccourcis de la barre de régie', () => {
    expect(reduceRegieKey('', 'l').action).toEqual({type: 'line'});
    expect(reduceRegieKey('', 'B').action).toEqual({type: 'bingo'});
    expect(reduceRegieKey('', ' ').action).toEqual({type: 'pause'});
    expect(reduceRegieKey('', 'p').action).toEqual({type: 'palette'});
    expect(reduceRegieKey('', 'F').action).toEqual({type: 'fullscreen'});
    expect(reduceRegieKey('', 'g').action as unknown).toEqual({type: 'grid'});
    expect(reduceRegieKey('4', 'Escape') as unknown).toEqual({buffer: '', action: null, handled: true});
    expect(reduceRegieKey('4', 'x') as unknown).toEqual({buffer: '4', action: null, handled: false});
  });
});

describe('newlyDrawnNumero', () => {
  it('renvoie le numéro ajouté à la partie courante', () => {
    expect(newlyDrawnNumero(loto(0, [partie(0, [4])]), loto(0, [partie(0, [4, 42])]))).toBe(42);
  });

  it('n’annonce rien à l’ouverture ni en changeant d’événement', () => {
    const after = loto(0, [partie(0, [4])]);

    expect(newlyDrawnNumero(null, after)).toBeNull();
    expect(newlyDrawnNumero(loto(0, [partie(0, [])], 'event-2'), after)).toBeNull();
  });

  it('n’annonce rien pour une annulation, y compris vers la partie précédente', () => {
    expect(newlyDrawnNumero(loto(0, [partie(0, [4, 42])]), loto(0, [partie(0, [4])]))).toBeNull();
    expect(newlyDrawnNumero(
      loto(1, [partie(0, [4, 42]), partie(1, [])]),
      loto(0, [partie(0, [4]), partie(1, [])]),
    )).toBeNull();
  });

  it('n’annonce rien pour une ligne gagnée, la fin du loto ou une pause', () => {
    const parties = [partie(0, [4]), partie(1, [])];

    expect(newlyDrawnNumero(loto(0, parties), loto(1, parties))).toBeNull();
    expect(newlyDrawnNumero(loto(1, parties), loto(2, parties))).toBeNull();
    expect(newlyDrawnNumero(loto(0, parties), loto(0, parties))).toBeNull();
  });
});

describe('regieErrorMessage', () => {
  it('signale un numéro déjà sorti (RG-06)', () => {
    expect(regieErrorMessage({type: 'draw', numero: 42}, {response: {status: 409}}, true))
      .toBe('Le numéro 42 est déjà sorti.');
  });

  it('distingue un conflit d’une coupure réseau', () => {
    expect(regieErrorMessage({type: 'line'}, {response: {status: 409}}, false))
      .toBe('Une autre action vient d’être enregistrée sur ce tableau. Réessayez.');
    expect(regieErrorMessage({type: 'undo'}, new Error('Network Error'), false))
      .toBe('L’action n’a pas pu être enregistrée. Vérifiez la connexion et réessayez.');
  });
});

function partie(index: number, lastNumeros: number[]): VpdEventPartieModel {
  return {
    id: `partie-${index}`,
    name: `Partie ${index + 1}`,
    partieType: PartieTypeEnum.STANDARD,
    index,
    pauseAfter: false,
    addedBingoNumber: null,
    lastNumeros,
    liveNumeros: lastNumeros,
    lineParties: [],
    currentLineIndex: 0,
  };
}

function loto(currentPartieIndex: number, parties: VpdEventPartieModel[], id = 'event-1'): VpdEventModel {
  return {id, currentPartieIndex, parties} as unknown as VpdEventModel;
}
