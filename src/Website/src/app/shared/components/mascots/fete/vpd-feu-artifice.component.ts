import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

@Component({
  selector: 'vpd-feu-artifice',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './vpd-feu-artifice.component.html',
})
export class VpdFeuArtificeComponent {
  @Input() color = '#ffc94a';
  protected readonly angles = Array.from({length: 10}, (_, index) => index * 36);
}
