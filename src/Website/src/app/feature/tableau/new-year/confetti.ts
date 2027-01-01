const COLORS = [
  ['#ffc94a', '#ffe08a'],
  ['#63e0c4', '#b9f3e6'],
  ['#ff6f91', '#ffc0cf'],
  ['#fbf3dc', '#ffc94a'],
] as const;

export interface Confetto {
  index: number;
  kind: 'paper' | 'star' | 'ribbon';
  leftVw: number;
  width: number;
  delayRatio: number;
  duration: number;
  spin: number;
  primary: string;
  secondary: string;
}

/** Pluie de confettis de la maquette : 26 affichés pour une ligne, 40 au bingo. */
export function createConfetti(): Confetto[] {
  return Array.from({length: 40}, (_, index) => {
    const kind = index % 3;
    const duration = 2.3 + ((index * 13) % 10) / 10;
    const [primary, secondary] = COLORS[index % COLORS.length];
    return {
      index,
      kind: kind === 0 ? 'paper' : kind === 1 ? 'star' : 'ribbon',
      leftVw: ((((index * 73) % 350) + 6) / 390) * 100,
      width: kind === 0 ? 30 : kind === 1 ? 18 : 22,
      delayRatio: ((index * 37) % 100) / 100,
      duration,
      spin: duration * .62,
      primary,
      secondary,
    };
  });
}
