import {ThemedFlight} from '../themed/themed-loto-board';

/** Écran de la maquette sur lequel les trajets sont relevés. */
const SCREEN = {width: 390, height: 844};

interface Path {
  from: [number, number];
  to: [number, number];
  duration: number;
  delay: number;
  scale?: number;
}

const PATHS: Path[] = [
  {from: [-110, 260], to: [480, 60], duration: 1500, delay: 0},
  {from: [470, 330], to: [-130, 190], duration: 1700, delay: 100},
  {from: [-160, 600], to: [490, 400], duration: 1150, delay: 220, scale: 1.15},
  {from: [-70, 120], to: [450, 40], duration: 1800, delay: 320},
  {from: [470, 160], to: [-120, 20], duration: 1500, delay: 420},
];

/** NA-04 · Ligne droite à vitesse constante, orientée dans le sens du trajet à l'écran réel. */
export function shootingStarFlight(index: number, viewportWidth: number, viewportHeight: number): ThemedFlight | null {
  const path = PATHS[index];
  if (!path) {
    return null;
  }
  const point = ([x, y]: [number, number]) => [x * viewportWidth / SCREEN.width, y * viewportHeight / SCREEN.height];
  const [startX, startY] = point(path.from);
  const [endX, endY] = point(path.to);
  const angle = Math.atan2(endY - startY, endX - startX) * 180 / Math.PI;
  const turn = `rotate(${angle.toFixed(2)}deg)${path.scale ? ` scale(${path.scale})` : ''}`;
  return {
    frames: [
      {transform: `translate(${startX.toFixed(1)}px, ${startY.toFixed(1)}px) ${turn}`},
      {transform: `translate(${endX.toFixed(1)}px, ${endY.toFixed(1)}px) ${turn}`},
    ],
    duration: path.duration,
    delay: path.delay,
    easing: 'linear',
  };
}
