import {shootingStarFlight} from './shooting-stars';

const SIZES = [78, 54, 112, 40, 60];

function translate(frame: Keyframe): {x: number; y: number; rotate: number; scale: number} {
  const text = String(frame['transform']);
  const [, x, y] = /translate\((-?[\d.]+)px, ?(-?[\d.]+)px\)/.exec(text)!;
  const [, rotate] = /rotate\((-?[\d.]+)deg\)/.exec(text)!;
  const scale = /scale\(([\d.]+)\)/.exec(text);
  return {x: Number(x), y: Number(y), rotate: Number(rotate), scale: scale ? Number(scale[1]) : 1};
}

describe('shootingStarFlight', () => {
  for (const [width, height] of [[390, 844], [360, 640]]) {
    it(`vole en ligne droite et hors écran à ${width} × ${height}`, () => {
      for (let index = 0; index < 5; index++) {
        const flight = shootingStarFlight(index, width, height)!;
        expect(flight.frames.length).toBe(2);
        expect(flight.easing).toBe('linear');
        const [start, end] = flight.frames.map(translate);
        expect(start.rotate).toBe(end.rotate);
        const angle = Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI;
        expect(start.rotate).toBeCloseTo(angle, 0);
        for (const point of [start, end]) {
          const half = SIZES[index] * point.scale / 2;
          const center = point.x + SIZES[index] / 2;
          expect(center + half < 0 || center - half > width).withContext(`étoile ${index}`).toBeTrue();
        }
      }
    });
  }

  it('garde les durées, délais et échelle de la maquette', () => {
    const flights = [0, 1, 2, 3, 4].map(index => shootingStarFlight(index, 390, 844)!);

    expect(flights.map(flight => flight.duration)).toEqual([1500, 1700, 1150, 1800, 1500]);
    expect(flights.map(flight => flight.delay)).toEqual([0, 100, 220, 320, 420]);
    expect(translate(flights[2].frames[0]).scale).toBe(1.15);
    expect(translate(flights[0].frames[0]).rotate).toBeCloseTo(-18.7, 1);
    expect(shootingStarFlight(5, 390, 844)).toBeNull();
  });
});
