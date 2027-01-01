import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

@Component({
  selector: 'vpd-seau-bulles',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './vpd-seau-bulles.component.html',
})
export class VpdSeauBullesComponent {
  @Input() size = 200;

  get height(): number {
    return Math.round(this.size * 150 / 160);
  }
}
