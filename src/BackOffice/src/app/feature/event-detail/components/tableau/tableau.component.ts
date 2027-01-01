import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, HostListener, inject, OnInit, signal, untracked,
} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute} from '@angular/router';
import {buildLotoTableauView, LotoCell} from '@vpd/ui';
import {VpdEventModel} from '../../../../shared/models/vpdEvent.model';
import {LotoFacadeService} from '../../../../shared/facades/loto.facade.service';
import {SseClientService} from '../../../../shared/clients/sse-client.service';
import {environment} from '../../../../../environments/environment';
import {LotoPaletteService} from './loto-palette.service';
import {newlyDrawnNumero, reduceRegieKey, RegieAction, regieErrorMessage} from './loto-regie';

/** Format de référence de la toile : la scène est dessinée en 1920 × 1080 puis mise à l'échelle. */
const STAGE_WIDTH = 1920;
const STAGE_HEIGHT = 1080;
const CONTROLS_IDLE_MS = 3000;
const TOAST_MS = 4000;
/** Écran de téléphone : n'atteint ni un portable tactile ni une tablette, qui projettent. */
const PHONE_QUERY = '(max-width: 600px), (max-height: 500px) and (pointer: coarse)';

/**
 * Tableau du loto projeté en salle (E1), annonces plein écran (E2) et régie discrète
 * (E3) : un seul écran, recopié sur le vidéoprojecteur. Sur un téléphone, la même
 * page devient la télécommande. L'état affiché est celui du direct, partagé.
 */
@Component({
  selector: 'app-tableau',
  templateUrl: './tableau.component.html',
  // Styles : src/scss/_loto-projection.scss.
  host: {class: 'loto-projection'},
  providers: [SseClientService],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class TableauComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sse = inject(SseClientService);
  private readonly lotoFacade = inject(LotoFacadeService);
  protected readonly paletteService = inject(LotoPaletteService);

  protected readonly shortUrl = 'volepapillondamour.fr/loto';
  protected readonly assoEvent = this.sse.eventAsso;
  protected readonly connection = this.sse.connection;
  protected readonly view = computed(() => buildLotoTableauView(this.assoEvent()));
  protected readonly paused = computed(() => this.assoEvent()?.livePaused === true);
  protected readonly phone = signal(false);
  protected readonly announcedNumero = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly toast = signal<string | null>(null);
  protected readonly controlsVisible = signal(false);
  protected readonly boardPreviewVisible = signal(false);
  protected readonly cursorVisible = signal(true);
  protected readonly keyBuffer = signal('');
  protected readonly stageScale = signal(1);
  protected readonly palette = this.paletteService.palette;

  /** Écran affiché : les annonces (E2) passent devant le tableau (E1). */
  protected readonly screen = computed(() => {
    const phase = this.view().phase;
    if (phase === 'loading') {
      return 'loading';
    }
    if (this.announcedNumero() !== null) {
      return 'numero';
    }
    if (this.paused()) {
      return 'pause';
    }
    return phase === 'playing' || (phase === 'before' && this.boardPreviewVisible()) ? 'board' : phase;
  });

  private announceTimer: ReturnType<typeof setTimeout> | undefined;
  private controlsTimer: ReturnType<typeof setTimeout> | undefined;
  private cursorTimer: ReturnType<typeof setTimeout> | undefined;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private previousState: VpdEventModel | null = null;

  constructor() {
    effect(() => {
      const state = this.assoEvent();
      untracked(() => this.onStateChanged(state));
    });
  }

  ngOnInit(): void {
    this.watchPhoneScreen();
    this.updateStageScale();
    this.showCursor();
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const id = params.get('id');
        if (id !== null) {
          this.boardPreviewVisible.set(false);
          this.stopAnnouncing();
          this.previousState = null;
          void this.sse.init(id);
        }
      });
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.announceTimer);
      clearTimeout(this.controlsTimer);
      clearTimeout(this.cursorTimer);
      clearTimeout(this.toastTimer);
    });
  }

  @HostListener('window:resize')
  updateStageScale(): void {
    this.stageScale.set(Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT));
  }

  /** Le mouvement de la souris révèle le curseur sans ouvrir l'aide clavier. */
  @HostListener('document:mousemove')
  showCursor(): void {
    this.cursorVisible.set(true);
    clearTimeout(this.cursorTimer);
    this.cursorTimer = setTimeout(() => this.cursorVisible.set(false), CONTROLS_IDLE_MS);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const currentBuffer = this.keyBuffer();
    const result = reduceRegieKey(currentBuffer, event.key);
    if (result.action !== null || result.buffer !== currentBuffer) {
      event.preventDefault();
    }
    if (result.handled) {
      this.hideControls();
    } else {
      this.showControls();
    }
    this.keyBuffer.set(result.buffer);
    if (result.action !== null) {
      void this.run(result.action);
    }
  }

  /** La barre d'aide aux touches suit l'activité clavier et non le mouvement du pointeur. */
  private showControls(): void {
    this.controlsVisible.set(true);
    clearTimeout(this.controlsTimer);
    this.controlsTimer = setTimeout(() => this.controlsVisible.set(false), CONTROLS_IDLE_MS);
  }

  private hideControls(): void {
    clearTimeout(this.controlsTimer);
    this.controlsVisible.set(false);
  }

  protected onCellClicked(cell: LotoCell): void {
    void this.run({type: 'draw', numero: cell.value});
  }

  protected async run(action: RegieAction): Promise<void> {
    switch (action.type) {
      case 'palette':
        this.paletteService.toggle();
        return;
      case 'grid':
        if (this.view().phase === 'before') {
          this.boardPreviewVisible.update(visible => !visible);
        }
        return;
      case 'fullscreen':
        await this.toggleFullscreen();
        return;
    }

    const event = this.assoEvent();
    if (event === null || this.busy()) {
      return;
    }
    const alreadyDrawn = action.type === 'draw' && this.view().cells[action.numero - 1].state !== 'idle';
    if (alreadyDrawn) {
      this.showToast(regieErrorMessage(action, null, true));
      return;
    }

    this.busy.set(true);
    try {
      this.sse.accept(await this.send(event, action));
    } catch (error) {
      this.showToast(regieErrorMessage(action, error, false));
    } finally {
      this.busy.set(false);
    }
  }

  private send(event: VpdEventModel, action: RegieAction): Promise<VpdEventModel> {
    switch (action.type) {
      case 'draw':
        return this.lotoFacade.postNumberToPartie$(event.id, action.numero);
      case 'undo':
        return this.lotoFacade.deleteRollBack$(event.id);
      case 'line':
        return this.lotoFacade.postWin$(event.id);
      case 'pause':
        return this.lotoFacade.putPause$(event.id, !event.livePaused);
      default:
        return this.lotoFacade.postBingoWin$(event.id, !event.bingoHasBeenWon);
    }
  }

  /**
   * L'annonce se déduit de deux états successifs : un tirage local ou distant suit le
   * même chemin et n'est annoncé qu'une fois. Une pause interrompt l'annonce.
   */
  private onStateChanged(state: VpdEventModel | null): void {
    const before = this.previousState;
    this.previousState = state;
    const numero = newlyDrawnNumero(before, state);
    if (numero !== null) {
      this.announce(numero);
    } else if (state?.livePaused && !before?.livePaused) {
      this.stopAnnouncing();
    }
  }

  /** RG-07 : le numéro occupe l'écran ~2 s ; une nouvelle saisie remplace l'annonce. */
  private announce(numero: number): void {
    clearTimeout(this.announceTimer);
    this.announcedNumero.set(numero);
    this.announceTimer = setTimeout(() => this.announcedNumero.set(null), environment.time_numero_modal);
  }

  private stopAnnouncing(): void {
    clearTimeout(this.announceTimer);
    this.announcedNumero.set(null);
  }

  private watchPhoneScreen(): void {
    const query = window.matchMedia(PHONE_QUERY);
    const onChange = (event: MediaQueryListEvent) => this.phone.set(event.matches);
    this.phone.set(query.matches);
    query.addEventListener('change', onChange);
    this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(null), TOAST_MS);
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      this.showToast('Le plein écran n’est pas disponible dans ce navigateur.');
    }
  }
}
