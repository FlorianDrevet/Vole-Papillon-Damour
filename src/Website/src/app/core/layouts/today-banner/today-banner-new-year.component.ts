import {ChangeDetectionStrategy, Component} from '@angular/core';
import {RouterLink} from '@angular/router';
import {VpdBouleFeteComponent} from '../../../shared/components/mascots/fete/vpd-boule-fete.component';
import {VpdEtoileFilanteComponent} from '../../../shared/components/mascots/fete/vpd-etoile-filante.component';
import {VpdPapillonFeteComponent} from '../../../shared/components/mascots/fete/vpd-papillon-fete.component';
import {eventYear} from '../../../shared/events/event-year';
import {ThemedTodayBanner} from './themed-today-banner';

@Component({
  selector: 'app-today-banner-new-year',
  standalone: true,
  imports: [RouterLink, VpdBouleFeteComponent, VpdPapillonFeteComponent, VpdEtoileFilanteComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './today-banner-new-year.component.html',
  styleUrl: './today-banner-new-year.component.scss',
})
export class TodayBannerNewYearComponent extends ThemedTodayBanner {
  protected get year(): string | null {
    return eventYear(this.today);
  }
}
