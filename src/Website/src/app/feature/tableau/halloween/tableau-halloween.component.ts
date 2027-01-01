import {Component, ChangeDetectionStrategy} from '@angular/core';
import {RouterLink} from '@angular/router';
import {VpdChaudronComponent} from './characters/vpd-chaudron.component';
import {VpdCitrouilleComponent} from '../../../shared/components/mascots/vpd-citrouille.component';
import {VpdFantomeComponent} from '../../../shared/components/mascots/vpd-fantome.component';
import {VpdChauveSourisComponent} from '../../../shared/components/mascots/vpd-chauve-souris.component';
import {HalloweenFx} from './halloween-fx';
import {ThemedFlight, ThemedLotoBoard} from '../themed/themed-loto-board';

const BAT_FLIGHTS: {duration: number; delay: number; frames: Keyframe[]}[] = [
  {duration: 1500, delay: 0, frames: [
    {transform: 'translate(-23.1vw,29.6vh) rotate(10deg)'},
    {offset: .35, transform: 'translate(23.1vw,20.7vh) rotate(-6deg)'},
    {offset: .7, transform: 'translate(66.7vw,14vh) rotate(5deg)'},
    {transform: 'translate(120.5vw,6.9vh) rotate(-12deg)'},
  ]},
  {duration: 1700, delay: 100, frames: [
    {transform: 'translate(120.5vw,39.1vh) scaleX(-1)'},
    {offset: .45, transform: 'translate(59vw,29.6vh) scaleX(-1) rotate(-6deg)'},
    {transform: 'translate(-25.6vw,23.2vh) scaleX(-1) rotate(8deg)'},
  ]},
  {duration: 1150, delay: 220, frames: [
    {transform: 'translate(-38.5vw,71.1vh) scale(1.15) rotate(6deg)'},
    {transform: 'translate(123.1vw,48.6vh) scale(1.15) rotate(-14deg)'},
  ]},
  {duration: 1800, delay: 320, frames: [
    {transform: 'translate(-12.8vw,14vh)'},
    {offset: .5, transform: 'translate(48.7vw,4.7vh) rotate(-8deg)'},
    {transform: 'translate(112.8vw,11.4vh)'},
  ]},
  {duration: 1500, delay: 420, frames: [
    {transform: 'translate(120.5vw,17.8vh) scaleX(-1)'},
    {offset: .55, transform: 'translate(41vw,8.3vh) scaleX(-1) rotate(10deg)'},
    {transform: 'translate(-23.1vw,2.8vh) scaleX(-1)'},
  ]},
];

const CANDY_COLORS = [
  ['#ff8c2e', '#ffb347'],
  ['#9bd85a', '#d7f2b0'],
  ['#8b5cc7', '#d2b8f2'],
  ['#f4e8cf', '#ff8c2e'],
] as const;

interface HalloweenCandy {
  index: number;
  kind: 'wrapped' | 'corn' | 'lollipop';
  leftVw: number;
  width: number;
  delayRatio: number;
  duration: number;
  spin: number;
  primary: string;
  secondary: string;
}

interface EndCandy {
  index: number;
  left: number;
  delay: number;
  turn: number;
  color: string;
}

function createCandies(): HalloweenCandy[] {
  return Array.from({length: 40}, (_, index) => {
    const kind = index % 3;
    const duration = 2.3 + ((index * 13) % 10) / 10;
    const colors = CANDY_COLORS[index % CANDY_COLORS.length];
    return {
      index,
      kind: kind === 0 ? 'wrapped' : kind === 1 ? 'corn' : 'lollipop',
      leftVw: ((((index * 73) % 350) + 6) / 390) * 100,
      width: kind === 0 ? 30 : kind === 1 ? 18 : 22,
      delayRatio: ((index * 37) % 100) / 100,
      duration,
      spin: duration * .62,
      primary: colors[0],
      secondary: colors[1],
    };
  });
}

function createEndCandies(): EndCandy[] {
  const colors = ['#ffb347', '#ff8c2e', '#d2b8f2', '#ffc94d', '#9bd85a'];
  return colors.map((color, index) => ({
    index,
    left: [8, 29, 51, 73, 90][index],
    delay: [.1, .5, .25, .4, .8][index],
    turn: [160, -240, 300, -120, 220][index],
    color,
  }));
}

@Component({
  selector: 'app-tableau-halloween',
  standalone: true,
  templateUrl: './tableau-halloween.component.html',
  styleUrl: './tableau-halloween.component.scss',
  imports: [RouterLink, VpdCitrouilleComponent, VpdChauveSourisComponent, VpdFantomeComponent, VpdChaudronComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [HalloweenFx],
})
export class TableauHalloweenComponent extends ThemedLotoBoard {
  protected readonly batSizes = [78, 54, 112, 40, 60];
  protected readonly candies = createCandies();
  protected readonly endCandies = createEndCandies();

  protected cellOutDelay(value: number): string {
    return `${.45 + .164 * ((value - 1) % 10)}s`;
  }

  protected flight(index: number): ThemedFlight | null {
    const flight = BAT_FLIGHTS[index];
    return flight ? {...flight, easing: 'cubic-bezier(.42,0,.58,1)'} : null;
  }
}
