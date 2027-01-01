import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

export type EtoileFilanteMood = 'vol' | 'dort';

@Component({
  selector: 'vpd-etoile-filante',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './vpd-etoile-filante.component.html',
})
export class VpdEtoileFilanteComponent {
  @Input() size = 96;
  @Input() mood: EtoileFilanteMood = 'vol';
  private static nextInstance = 0;
  readonly instanceId = VpdEtoileFilanteComponent.nextInstance++;

  get height(): number {
    return Math.round(this.size * 40 / 96);
  }
}
