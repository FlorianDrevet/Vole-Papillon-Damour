import {VpdEventModel} from '../../../../shared/models/vpdEvent.model';
import {PartieTypeEnum} from '../../../../shared/enums/partieType.enum';

/** Loto d'une partie en cours, réduit à ce que lisent le tableau et la télécommande (specs). */
export function liveLoto(
  liveRevision: number,
  lastNumeros: number[],
  changes: Partial<VpdEventModel> = {},
): VpdEventModel {
  return {
    id: 'event-1',
    name: 'Loto',
    currentPartieIndex: 0,
    bingoNumeros: [],
    bingoHasBeenWon: false,
    liveRevision,
    livePaused: false,
    parties: [{
      id: 'partie-1',
      name: 'Partie 1',
      partieType: PartieTypeEnum.STANDARD,
      index: 0,
      pauseAfter: false,
      addedBingoNumber: null,
      lastNumeros,
      liveNumeros: lastNumeros,
      currentLineIndex: 0,
      lineParties: [],
    }],
    ...changes,
  } as unknown as VpdEventModel;
}

export class FakeEventSource {
  static readonly OPEN = 1;
  static readonly instances: FakeEventSource[] = [];

  readyState = 0;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  close = jasmine.createSpy('close');
  private pingListener: (() => void) | null = null;

  constructor(public readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: () => void): void {
    if (type === 'ping') {
      this.pingListener = listener;
    }
  }

  emitOpen(): void {
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
  }

  emitMessage(data: string): void {
    this.onmessage?.({data} as MessageEvent<string>);
  }

  emitPing(): void {
    this.pingListener?.();
  }

  emitError(): void {
    this.readyState = 2;
    this.onerror?.(new Event('error'));
  }
}
