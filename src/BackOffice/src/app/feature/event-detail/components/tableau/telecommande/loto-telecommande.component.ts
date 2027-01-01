import {ChangeDetectionStrategy, Component, computed, input, output, signal} from '@angular/core';
import {LotoTableauView} from '@vpd/ui';
import {LiveTableauConnection} from '../../../../../shared/clients/sse-client.service';
import {RegieAction} from '../loto-regie';

const CONNECTION_LABELS: Record<LiveTableauConnection, string> = {
  connecting: 'Connexion…',
  live: 'En direct',
  reconnecting: 'Reconnexion…',
  offline: 'Hors ligne',
  'not-found': 'Hors ligne',
};

/** Télécommande du loto sur téléphone : affiche l'état reçu et émet les actions de la régie. */
@Component({
  selector: 'app-loto-telecommande',
  host: {class: 'loto-remote', '(document:fullscreenchange)': 'syncFullscreen()'},
  templateUrl: './loto-telecommande.component.html',
  // Styles : src/scss/_loto-telecommande.scss.
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LotoTelecommandeComponent {
  readonly view = input.required<LotoTableauView>();
  readonly paused = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly toast = input.required<string | null>();
  readonly connection = input.required<LiveTableauConnection>();
  readonly action = output<RegieAction>();

  /** Safari sur iPhone n'ouvre pas une page en plein écran : le bouton n'y est pas proposé. */
  protected readonly fullscreenAvailable = document.fullscreenEnabled === true;
  protected readonly fullscreen = signal(document.fullscreenElement != null);

  protected readonly connectionLabel = computed(() => CONNECTION_LABELS[this.connection()]);
  protected readonly loading = computed(() => this.view().phase === 'loading');
  protected readonly finished = computed(() => this.view().phase === 'finished');

  protected readonly status = computed(() => {
    const view = this.view();
    switch (view.phase) {
      case 'loading':
        return 'Chargement du tableau…';
      case 'before':
        return 'Le loto n\'a pas commencé';
      case 'finished':
        return 'Loto terminé';
      default:
        return [`Partie ${view.partieNumber} / ${view.partieCount}`, view.lineLabel, view.timesLabel]
          .filter(Boolean)
          .join(' · ');
    }
  });

  /** Le plein écran se quitte aussi par un geste du téléphone, sans passer par le bouton. */
  protected syncFullscreen(): void {
    this.fullscreen.set(document.fullscreenElement != null);
  }
}
