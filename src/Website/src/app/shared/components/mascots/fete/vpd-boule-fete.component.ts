import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

export type BouleFeteMood = 'idle' | 'sourire' | 'rire' | 'dort' | 'salut';

@Component({
  selector: 'vpd-boule-fete',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './vpd-boule-fete.component.html',
})
export class VpdBouleFeteComponent {
  @Input() size = 220;
  @Input() mood: BouleFeteMood = 'idle';
  private static nextInstance = 0;
  readonly instanceId = VpdBouleFeteComponent.nextInstance++;

  get height(): number {
    return Math.round(this.size * 146 / 160);
  }
}
