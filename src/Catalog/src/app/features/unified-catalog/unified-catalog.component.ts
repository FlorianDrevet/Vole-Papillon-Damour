import {afterNextRender, ChangeDetectorRef, Component, DOCUMENT, inject, Injector, OnDestroy, OnInit} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {ActivatedRoute, Router} from '@angular/router';
import {Subject, catchError, map, merge, of, switchMap, takeUntil} from 'rxjs';
import {environment} from '../../../environments/environment';

interface MediaItem {
  id: string;
  kind: number;
  title: string;
  releaseYear: number | null;
  artist: string | null;
  label: string | null;
  catalogueNumber: string | null;
  speed: number | null;
  diameter: number | null;
  material: number | null;
  discCount: number | null;
  available: boolean;
}

interface MediaPage {
  items: MediaItem[];
  page: number;
  hasMore: boolean;
}

@Component({
  selector: 'app-unified-catalog',
  standalone: false,
  templateUrl: './unified-catalog.component.html',
  styleUrl: './unified-catalog.component.scss',
})
export class UnifiedCatalogComponent implements OnInit, OnDestroy {
  readonly speeds = ['Inconnue', '33⅓ tours', '45 tours', '78 tours', '16⅔ tours', 'Autre'];
  private readonly diameters = ['', '17 cm', '25 cm', '30 cm'];
  private readonly materials = ['', 'vinyle', 'gomme-laque'];
  private readonly destroyed = new Subject<void>();
  private readonly retries = new Subject<void>();
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  page: MediaPage | null = null;
  loading = true;
  failed = false;
  search = '';
  support = '1';
  speed = '';
  exhausted = false;
  currentPage = 1;

  constructor(private readonly http: HttpClient, private readonly route: ActivatedRoute,
    private readonly router: Router, private readonly cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    merge(this.route.queryParamMap, this.retries.pipe(map(() => this.route.snapshot.queryParamMap))).pipe(switchMap(params => {
      const support = params.get('support');
      if (support !== '1' && support !== '2') return of(null);
      this.search = params.get('q') ?? '';
      this.support = support;
      const speed = params.get('vitesse') ?? '';
      this.speed = support === '2' && /^[0-5]$/.test(speed) ? speed : '';
      this.exhausted = params.get('includeExhausted') === 'true';
      const page = Number(params.get('page'));
      this.currentPage = Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
      this.loading = true;
      this.failed = false;
      let request = new HttpParams().set('kind', this.support).set('page', this.currentPage)
        .set('pageSize', 24).set('includeExhausted', this.exhausted);
      if (this.search) request = request.set('search', this.search);
      if (this.speed) request = request.set('speed', this.speed);
      return this.http.get<MediaPage>(environment.apiUrl.replace(/\/$/, '') + '/catalog/media', {params: request})
        .pipe(catchError(() => of(null)));
    }), takeUntil(this.destroyed)).subscribe(page => {
      this.page = page;
      this.failed = !page;
      this.loading = false;
      this.cdr.markForCheck();
      const fragment = this.route.snapshot.fragment;
      if (page && fragment && /^media-[0-9a-f-]{36}$/i.test(fragment)) {
        afterNextRender(() => {
          const result = this.document.getElementById(fragment);
          result?.focus({preventScroll: true});
          result?.scrollIntoView({block: 'nearest'});
        }, {injector: this.injector});
      }
    });
  }

  submit(page = 1): void {
    void this.router.navigate(['/recherche'], {queryParams: {
      q: this.search.trim() || null,
      support: this.support,
      vitesse: this.support === '2' ? this.speed || null : null,
      includeExhausted: this.exhausted ? 'true' : null,
      page: page > 1 ? page : null,
    }});
  }

  retry(): void {
    this.retries.next();
  }

  editionLine(item: MediaItem): string {
    if (item.kind === 1) {
      return ['DVD', item.discCount && item.discCount > 1 ? `coffret de ${item.discCount} disques` : null, item.releaseYear]
        .filter(Boolean).join(' · ');
    }
    return [item.artist || item.label || 'Disque', item.speed ? this.speeds[item.speed] : null,
      this.diameters[item.diameter ?? 0], this.materials[item.material ?? 0], item.catalogueNumber]
      .filter(Boolean).join(' · ');
  }

  returnTo(itemId: string): string {
    return this.router.url.split('#')[0] + '#media-' + itemId;
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
    this.retries.complete();
  }
}
