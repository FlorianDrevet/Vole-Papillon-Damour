import {createConfetti} from './confetti';

describe('createConfetti', () => {
  it('donne 40 confettis déterministes, positionnés en vw', () => {
    const confetti = createConfetti();

    expect(confetti.length).toBe(40);
    expect(createConfetti()).toEqual(confetti);
    expect(confetti.slice(0, 3).map(item => item.kind)).toEqual(['paper', 'star', 'ribbon']);
    expect(confetti.slice(0, 3).map(item => item.width)).toEqual([30, 18, 22]);
    expect(confetti[1].leftVw).toBeCloseTo((73 + 6) / 390 * 100, 5);
    expect(confetti[1].duration).toBeCloseTo(2.6, 5);
    expect(confetti.every(item => item.leftVw > 0 && item.leftVw < 95)).toBeTrue();
  });
});
