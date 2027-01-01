import {isPlatformBrowser} from '@angular/common';
import {AfterViewChecked, Directive, effect, ElementRef, inject, Input, OnChanges, PLATFORM_ID, SimpleChanges, ViewChild} from '@angular/core';
import {LotoCell, LotoEventSnapshot, LotoTableauView} from '@vpd/ui';
import {LiveTableauConnection} from '../../../shared/clients/sse-client.service';
import {HalloweenPreferences} from '../../../shared/components/mascots/halloween-preferences';
import {VpdEventModel} from '../../../shared/models/vpdEvent.model';
import {HalloweenFx} from '../halloween/halloween-fx';

export interface ThemedFlight {
  frames: Keyframe[];
  duration: number;
  delay: number;
  easing: string;
}

/** Logique commune aux tableaux habillés : moments en direct, mode calme et pause. */
@Directive()
export abstract class ThemedLotoBoard implements OnChanges, AfterViewChecked {
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly preferences = inject(HalloweenPreferences);
  protected readonly fx = inject(HalloweenFx);
  @Input({required: true}) view!: LotoTableauView;
  @Input({required: true}) event!: VpdEventModel | null;
  @Input({required: true}) connection!: LiveTableauConnection;
  @ViewChild('fxLayer') private fxLayer?: ElementRef<HTMLElement>;

  protected readonly tombTilts = [-2, 1.5, -1, 2, -1.5];
  protected finishedCandyPlayed = false;
  protected readonly flightSelector: string = '.bat';
  private lastFlightsKey: 'a' | 'b' | null = null;

  protected abstract flight(index: number): ThemedFlight | null;

  constructor() {
    effect(() => {
      if (this.preferences.calm()) {
        this.fx.cancelCurrent();
      }
      if (this.preferences.visible()) {
        this.fx.resumeAnimations();
      } else {
        this.fx.pauseAnimations();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['view'] && this.view?.phase === 'finished' && this.preferences.calm()) {
      this.finishedCandyPlayed = true;
    }
    if (changes['event']) {
      this.fx.accept(this.event as LotoEventSnapshot | null);
    }
  }

  ngAfterViewChecked(): void {
    const moment = this.fx.moment();
    const key = this.fx.animationKey();
    if (!isPlatformBrowser(this.platformId) || (moment?.kind !== 'numero' && moment?.kind !== 'bingo') || key === this.lastFlightsKey) {
      return;
    }

    this.lastFlightsKey = key;
    queueMicrotask(() => this.playFlights(key));
  }

  protected toggleCalm(): void {
    this.preferences.toggleCalm();
    if (this.preferences.calm()) {
      this.fx.cancelCurrent();
      if (this.view?.phase === 'finished') {
        this.finishedCandyPlayed = true;
      }
    }
  }

  protected markFinishedCandyPlayed(): void {
    this.finishedCandyPlayed = true;
  }

  protected shouldShowFx(): boolean {
    return this.view?.phase === 'playing'
      && (this.fx.moment() !== null || this.fx.interrupting())
      && (!this.view.intermission || this.shouldDeferIntermission());
  }

  protected shouldDeferIntermission(): boolean {
    if (!this.view?.intermission) {
      return false;
    }
    const moment = this.fx.moment();
    return this.fx.interrupting() || moment?.kind === 'partie'
      || (moment?.kind === 'line' && moment.endsPartie);
  }

  protected isUndoCell(value: number, key: 'a' | 'b'): boolean {
    const moment = this.fx.moment();
    return moment?.kind === 'undo' && moment.value === value && this.fx.animationKey() === key;
  }

  protected lineLotName(): string | null {
    const moment = this.fx.moment();
    return moment?.kind === 'line' ? moment.lotName : null;
  }

  protected isLineEndingPartie(): boolean {
    const moment = this.fx.moment();
    return moment?.kind === 'line' && moment.endsPartie;
  }

  protected displayCells(): LotoCell[] {
    return this.fx.frozenCells() ?? this.view.cells;
  }

  protected shouldFadeCell(cell: LotoCell): boolean {
    if (this.fx.frozenCells() === null || cell.state === 'idle') {
      return false;
    }
    const moment = this.fx.moment();
    return moment?.kind === 'partie'
      || (moment?.kind === 'line' && moment.endsPartie && this.fx.momentPhase() === 'ghost');
  }

  private playFlights(key: 'a' | 'b'): void {
    const moment = this.fx.moment();
    if ((moment?.kind !== 'numero' && moment?.kind !== 'bingo')
      || this.fx.animationKey() !== key || this.preferences.calm()) {
      return;
    }

    const elements = this.fxLayer?.nativeElement.querySelectorAll<HTMLElement>(this.flightSelector);
    if (!elements) {
      return;
    }

    Array.from(elements).forEach((element, index) => {
      const flight = this.flight(index);
      if (!flight || typeof element.animate !== 'function') {
        return;
      }
      const animation = element.animate(flight.frames, {
        duration: flight.duration,
        delay: flight.delay,
        easing: flight.easing,
        fill: 'both',
      });
      this.fx.registerAnimation(animation);
    });
  }
}
