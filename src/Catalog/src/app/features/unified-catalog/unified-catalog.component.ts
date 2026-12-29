import {ChangeDetectorRef, Component, OnDestroy, OnInit} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {ActivatedRoute, Router} from '@angular/router';
import {Subject, catchError, of, switchMap, takeUntil} from 'rxjs';
import {environment} from '../../../environments/environment';

interface CatalogItem { kind: 0 | 1 | 2; id: string; title: string; subtitle: string | null; year: number | null;
  edition: string | null; coverUrl: string | null; speed: number | null; available: boolean; }
interface CatalogPage { items: CatalogItem[]; nextCursor: string | null; mediaEnabled: boolean; }
const speeds = ['Inconnue', '33⅓ tours', '45 tours', '78 tours', '16⅔ tours', 'Autre'];

@Component({selector: 'app-unified-catalog', standalone: false, templateUrl: './unified-catalog.component.html',
  styleUrl: './unified-catalog.component.scss'})
export class UnifiedCatalogComponent implements OnInit, OnDestroy {
  private readonly destroyed = new Subject<void>();
  private readonly previous: (string | null)[] = [];
  private readonly loads = new Subject<HttpParams>();
  page: CatalogPage | null = null; enabled: boolean | null = null; loading = true; failed = false;
  search = ''; kind = ''; speed = ''; sort = 'recent'; exhausted = false; cursor: string | null = null;
  readonly speeds = speeds;
  constructor(private readonly http: HttpClient, private readonly route: ActivatedRoute, private readonly router: Router, private readonly cdr: ChangeDetectorRef) {}
  ngOnInit(): void {
    this.loads.pipe(switchMap(params => {
      this.loading = true; this.failed = false;
      return this.http.get<CatalogPage>(environment.apiUrl.replace(/\/$/, '') + '/catalog/items', {params})
        .pipe(catchError(() => of(null)));
    }), takeUntil(this.destroyed)).subscribe(page => {
      this.loading = false; this.failed = !page; this.page = page; this.enabled = page?.mediaEnabled ?? false; this.cdr.markForCheck();
    });
    this.route.queryParamMap.pipe(takeUntil(this.destroyed)).subscribe(p => {
      this.search = p.get('q') ?? ''; this.kind = p.get('support') ?? ''; this.speed = p.get('vitesse') ?? '';
      this.sort = p.get('tri') === 'oldest' ? 'oldest' : 'recent'; this.exhausted = p.get('epuise') === '1';
      this.cursor = p.get('cursor');
      let params = new HttpParams().set('sort', this.sort).set('includeExhausted', this.exhausted).set('pageSize', 25);
      if (this.search) params = params.set('search', this.search);
      if (this.kind) params = params.set('kind', this.kind);
      if (this.speed && this.kind === '2') params = params.set('speed', this.speed);
      if (this.cursor) params = params.set('cursor', this.cursor);
      this.loads.next(params);
    });
  }
  ngOnDestroy(): void { this.destroyed.next(); this.destroyed.complete(); }
  submit(): void { this.previous.length = 0; this.navigate(null); }
  next(): void {
    if (!this.page?.nextCursor) return;
    this.previous.push(this.cursor); this.navigate(this.page.nextCursor);
  }
  back(): void { this.navigate(this.previous.pop() ?? null); }
  get canBack(): boolean { return this.cursor !== null; }
  private navigate(cursor: string | null): void {
    void this.router.navigate(['/catalogue'], {queryParams: {q: this.search.trim() || null, support: this.kind || null,
      vitesse: this.kind === '2' ? this.speed || null : null, tri: this.sort === 'recent' ? null : this.sort,
      epuise: this.exhausted ? '1' : null, cursor}});
  }
  support(kind: number): string { return ['Livre', 'DVD', 'Disque'][kind] ?? ''; }
}