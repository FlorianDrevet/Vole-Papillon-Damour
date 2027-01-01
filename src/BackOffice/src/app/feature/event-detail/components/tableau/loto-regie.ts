import {VpdEventModel} from '../../../../shared/models/vpdEvent.model';

/** Actions de la régie, déclenchées au clavier ou depuis la barre (E3). */
export type RegieAction =
  | {type: 'draw'; numero: number}
  | {type: 'undo'}
  | {type: 'line'}
  | {type: 'bingo'}
  | {type: 'pause'}
  | {type: 'palette'}
  | {type: 'grid'}
  | {type: 'fullscreen'};

export interface RegieKeyResult {
  /** Chiffres tapés en attente de « Entrée », affichés dans le témoin de saisie. */
  buffer: string;
  action: RegieAction | null;
  /** Distingue une touche de régie reconnue d’une touche sans commande associée. */
  handled: boolean;
}

/**
 * Clavier de la régie : chiffres puis Entrée pour tirer, Retour arrière pour effacer un
 * chiffre ou, sans saisie en cours, annuler le dernier numéro ; L, B, Espace, P, G, F.
 */
export function reduceRegieKey(buffer: string, key: string): RegieKeyResult {
  if (/^[0-9]$/.test(key)) {
    return {buffer: buffer.length >= 2 ? key : buffer + key, action: null, handled: true};
  }

  switch (key) {
    case 'Enter': {
      const numero = Number(buffer);
      return {
        buffer: '',
        action: buffer !== '' && numero >= 1 && numero <= 90 ? {type: 'draw', numero} : null,
        handled: true,
      };
    }
    case 'Escape':
      return {buffer: '', action: null, handled: true};
    case 'Backspace':
      return buffer === ''
        ? {buffer: '', action: {type: 'undo'}, handled: true}
        : {buffer: buffer.slice(0, -1), action: null, handled: true};
    case 'l':
    case 'L':
      return {buffer, action: {type: 'line'}, handled: true};
    case 'b':
    case 'B':
      return {buffer, action: {type: 'bingo'}, handled: true};
    case ' ':
      return {buffer, action: {type: 'pause'}, handled: true};
    case 'p':
    case 'P':
      return {buffer, action: {type: 'palette'}, handled: true};
    case 'g':
    case 'G':
      return {buffer, action: {type: 'grid'}, handled: true};
    case 'f':
    case 'F':
      return {buffer, action: {type: 'fullscreen'}, handled: true};
    default:
      return {buffer, action: null, handled: false};
  }
}

/**
 * Numéro à annoncer entre deux états du tableau : celui qui vient de s'ajouter à la
 * partie courante, saisi ici ou sur un autre appareil. Rien à l'ouverture, en changeant
 * d'événement, après une annulation ou une ligne gagnée.
 */
export function newlyDrawnNumero(before: VpdEventModel | null, after: VpdEventModel | null): number | null {
  if (before === null || after === null || before.id !== after.id) {
    return null;
  }
  const current = after.parties.find(partie => partie.index === after.currentPartieIndex);
  if (current === undefined) {
    return null;
  }
  const previousCount = before.parties.find(partie => partie.index === current.index)?.lastNumeros.length ?? 0;
  return current.lastNumeros.length > previousCount ? current.lastNumeros.at(-1) ?? null : null;
}

/** RG-06 et messages du toast d'erreur (E3). */
export function regieErrorMessage(action: RegieAction, error: unknown, alreadyDrawn: boolean): string {
  if (action.type === 'draw' && alreadyDrawn) {
    return `Le numéro ${action.numero} est déjà sorti.`;
  }
  const status = (error as {response?: {status?: number}} | null)?.response?.status;
  if (status === 409) {
    return 'Une autre action vient d’être enregistrée sur ce tableau. Réessayez.';
  }
  return 'L’action n’a pas pu être enregistrée. Vérifiez la connexion et réessayez.';
}
