import {Component, Input, ChangeDetectionStrategy} from '@angular/core';
import {RouterLink} from '@angular/router';
import {VpdChauveSourisComponent} from '../../../shared/components/mascots/vpd-chauve-souris.component';
import {VpdCitrouilleComponent} from '../../../shared/components/mascots/vpd-citrouille.component';
import {VpdFantomeComponent} from '../../../shared/components/mascots/vpd-fantome.component';
import {ThemedTodayBanner} from './themed-today-banner';

@Component({
  selector: 'app-today-banner-halloween',
  standalone: true,
  imports: [RouterLink, VpdChauveSourisComponent, VpdCitrouilleComponent, VpdFantomeComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './today-banner-halloween.component.html',
})
export class TodayBannerHalloweenComponent extends ThemedTodayBanner {
  @Input() photoAnnouncement = false;
}
