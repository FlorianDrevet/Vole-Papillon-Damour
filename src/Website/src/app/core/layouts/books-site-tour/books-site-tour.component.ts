import {isPlatformBrowser} from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  effect,
  inject,
  OnDestroy,
  PLATFORM_ID,
  Renderer2,
  signal,
  ViewChild,
} from '@angular/core';

import {BOOKS_TOUR_STEPS} from '../../../shared/books-site/books-site';
import {BooksSiteTourService} from '../../../shared/books-site/books-site-tour.service';

const TOUR_IMAGE_ALTS = [
  'Recherche d’un livre dans le catalogue et affichage des exemplaires disponibles.',
  'Ajout d’un coup de cœur et affichage des suggestions de livres similaires.',
  'Ajout d’un livre à Ma sélection et consultation des dates de la bourse.',
  'Suivi d’un livre et affichage des livres recherchés.',
] as const;

@Component({
  selector: 'app-books-site-tour',
  templateUrl: './books-site-tour.component.html',
  styleUrl: './books-site-tour.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class BooksSiteTourComponent implements AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly renderer = inject(Renderer2);
  private readonly fixedImageLoaded = signal(false);
  private viewReady = false;
  private lastImageStep = 0;
  private returnFocus: HTMLElement | null = null;

  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('stepHeading') private stepHeading?: ElementRef<HTMLHeadingElement>;

  readonly tour = inject(BooksSiteTourService);
  readonly steps = BOOKS_TOUR_STEPS;
  readonly stepIndexes = [0, 1, 2, 3] as const;
  readonly stepTabLabels = ['Rechercher', 'Trouver une idée', 'Préparer ma visite', 'Suivre un livre'] as const;
  readonly activeStep = computed(() => BOOKS_TOUR_STEPS[this.tour.step()]);
  readonly stepNumber = computed(() => this.tour.step() + 1);
  readonly liveAnnouncement = computed(() => `Étape ${this.stepNumber()} sur 4. ${this.activeStep().title}`);
  readonly imageAlt = computed(() => TOUR_IMAGE_ALTS[this.tour.step()]);
  readonly animationVisible = computed(() => this.tour.playing() && this.fixedImageLoaded());
  readonly desktopImageUrl = computed(() => this.imageUrl('ordinateur'));
  readonly mobileImageUrl = computed(() => this.imageUrl('mobile'));
  readonly playLabel = computed(() => this.tour.playing() ? 'Mettre en pause' : 'Lire l’animation');

  constructor() {
    effect(() => {
      const step = this.tour.step();
      if (step !== this.lastImageStep) {
        this.lastImageStep = step;
        this.fixedImageLoaded.set(false);
      }
    });

    effect(() => {
      const isOpen = this.tour.isOpen();
      if (!this.isBrowser || !this.viewReady) {
        return;
      }
      if (isOpen) {
        this.showDialog();
      } else {
        this.hideDialog();
      }
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (this.isBrowser && this.tour.isOpen()) {
      this.showDialog();
    }
  }

  ngOnDestroy(): void {
    if (!this.isBrowser) {
      return;
    }
    const dialog = this.dialog?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    }
    this.renderer.removeClass(document.body, 'no-scroll');
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.tour.close('dismiss');
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.tour.previous();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.tour.next();
    }
  }

  onImageLoad(): void {
    this.fixedImageLoaded.set(true);
  }

  close(mode: 'dismiss' | 'cta'): void {
    this.tour.close(mode);
  }

  private imageUrl(device: 'ordinateur' | 'mobile'): string {
    const suffix = this.animationVisible() ? '' : '-fixe';
    return `/images/bourse-livres/visite-${this.stepNumber()}-${device}${suffix}.v1.webp`;
  }

  private showDialog(): void {
    const dialog = this.dialog?.nativeElement;
    if (!dialog || dialog.open) {
      return;
    }

    const activeElement = document.activeElement;
    this.returnFocus = activeElement instanceof HTMLElement && activeElement !== document.body
      ? activeElement
      : null;
    dialog.showModal();
    this.renderer.addClass(document.body, 'no-scroll');
    this.stepHeading?.nativeElement.focus();
  }

  private hideDialog(): void {
    const dialog = this.dialog?.nativeElement;
    if (!dialog?.open) {
      return;
    }

    dialog.close();
    this.renderer.removeClass(document.body, 'no-scroll');
    this.restoreFocus();
  }

  private restoreFocus(): void {
    const previous = this.returnFocus;
    this.returnFocus = null;
    if (previous?.isConnected) {
      previous.focus();
      return;
    }

    const desktop = window.matchMedia('(min-width: 1200px)').matches;
    const preferredId = desktop ? 'books-site-link-desktop' : 'books-site-link-mobile';
    const fallbackId = desktop ? 'books-site-link-mobile' : 'books-site-link-desktop';
    const target = document.getElementById(preferredId) ?? document.getElementById(fallbackId);
    if (target instanceof HTMLElement) {
      target.focus();
    }
  }
}
