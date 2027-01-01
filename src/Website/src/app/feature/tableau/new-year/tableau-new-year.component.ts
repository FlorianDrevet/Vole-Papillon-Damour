import {ChangeDetectionStrategy, Component, SimpleChanges} from '@angular/core';
import {RouterLink} from '@angular/router';
import {LotoTableauView} from '@vpd/ui';
import {VpdBouleFeteComponent} from '../../../shared/components/mascots/fete/vpd-boule-fete.component';
import {VpdEtoileFilanteComponent} from '../../../shared/components/mascots/fete/vpd-etoile-filante.component';
import {VpdFeuArtificeComponent} from '../../../shared/components/mascots/fete/vpd-feu-artifice.component';
import {VpdPapillonFeteComponent} from '../../../shared/components/mascots/fete/vpd-papillon-fete.component';
import {VpdSeauBullesComponent} from '../../../shared/components/mascots/fete/vpd-seau-bulles.component';
import {eventYear} from '../../../shared/events/event-year';
import {HalloweenFx} from '../halloween/halloween-fx';
import {ThemedFlight, ThemedLotoBoard} from '../themed/themed-loto-board';
import {createConfetti} from './confetti';
import {NewYearFx} from './new-year-fx';
import {shootingStarFlight} from './shooting-stars';

/** Tableau du loto, thème Nouvel An : même logique qu'Halloween, autre décor. */
@Component({
  selector: 'app-tableau-new-year',
  standalone: true,
  templateUrl: './tableau-new-year.component.html',
  styleUrl: './tableau-new-year.component.scss',
  imports: [RouterLink, VpdBouleFeteComponent, VpdPapillonFeteComponent, VpdEtoileFilanteComponent, VpdSeauBullesComponent, VpdFeuArtificeComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [{provide: HalloweenFx, useClass: NewYearFx}],
})
export class TableauNewYearComponent extends ThemedLotoBoard {
  protected override readonly flightSelector = '.shooting';
  protected readonly starSizes = [78, 54, 112, 40, 60];
  protected readonly confetti = createConfetti();
  /** Le quatrième confetti finit en dernier : il retire la pluie de fin. */
  protected readonly endConfetti = [
    {left: 30, width: 30, delay: .1, color: '#ffc94a'},
    {left: 120, width: 18, delay: .5, color: '#ff6f91'},
    {left: 210, width: 30, delay: .25, color: '#63e0c4'},
    {left: 300, width: 18, delay: .8, color: '#fbf3dc'},
    {left: 350, width: 30, delay: .4, color: '#ffe08a'},
  ];

  private previousView: LotoTableauView | null = null;

  override ngOnChanges(changes: SimpleChanges): void {
    const previous = changes['view']?.previousValue as LotoTableauView | undefined;
    const wasFrozen = this.fx.frozenCells() !== null;
    super.ngOnChanges(changes);
    if (previous && !wasFrozen && this.fx.frozenCells() !== null) {
      this.previousView = previous;
    }
  }

  /** Dernier numéro, précédents et compteur : ils restent jusqu'à ce que la grille se vide. */
  protected get board(): LotoTableauView {
    return this.fx.frozenCells() !== null && this.previousView !== null ? this.previousView : this.view;
  }

  protected get year(): string | null {
    return eventYear(this.event);
  }

  /** NA-05 · Colonne par colonne, 0,13 s d'écart. */
  protected cellOutDelay(value: number): string {
    return `${(.30 + .13 * ((value - 1) % 10)).toFixed(2)}s`;
  }

  protected flight(index: number): ThemedFlight | null {
    return shootingStarFlight(index, window.innerWidth, window.innerHeight);
  }
}
