import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

export type PapillonFeteMood = 'coucou' | 'lanterne' | 'course';

@Component({
  selector: 'vpd-papillon-fete',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './vpd-papillon-fete.component.html',
})
export class VpdPapillonFeteComponent {
  @Input() size = 180;
  @Input() mood: PapillonFeteMood = 'coucou';

  get height(): number {
    return Math.round(this.size * 124 / 160);
  }
}
