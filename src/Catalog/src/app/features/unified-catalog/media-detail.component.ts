import {Component, OnDestroy, OnInit, ChangeDetectorRef} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {ActivatedRoute, Router, UrlTree} from '@angular/router';
import {Subject, catchError, of, switchMap, takeUntil} from 'rxjs';
import {environment} from '../../../environments/environment';

interface MediaItem { id: string; kind: number; title: string; releaseYear: number | null; artist: string | null;
  label: string | null; catalogueNumber: string | null; speed: number | null; diameter: number | null;
  material: number | null; discCount: number | null; available: boolean; }
interface Details { item: MediaItem; dvd: {distributor: string | null; languages: string | null; subtitles: string | null; region: string | null} | null;
  disc: {country: string | null; editionType: string | null; colour: string | null; otherTitle: string | null; otherRpm: number | null; otherDiameterMm: number | null; otherMaterial: string | null} | null; }

@Component({selector: 'app-media-detail', standalone: false, templateUrl: './media-detail.component.html',
  styleUrl: './media-detail.component.scss'})
export class MediaDetailComponent implements OnInit, OnDestroy {
  details: Details | null = null; loading = true;
  readonly backUrl: UrlTree;
  readonly speeds = ['Inconnue', '33⅓ tours', '45 tours', '78 tours', '16⅔ tours', 'Autre'];
  readonly diameters = ['Inconnu', '17 cm', '25 cm', '30 cm', 'Autre'];
  readonly materials = ['Inconnue', 'Vinyle', 'Gomme-laque', 'Autre'];
  private readonly destroyed = new Subject<void>();
  constructor(private readonly http: HttpClient, private readonly route: ActivatedRoute, private readonly cdr: ChangeDetectorRef,
    router: Router) {
    const requested = route.snapshot.queryParamMap.get('returnTo') ?? '';
    this.backUrl = router.parseUrl(/^\/recherche(?:[?#]|$)/.test(requested) ? requested : '/recherche');
  }
  ngOnInit(): void {
    this.route.paramMap.pipe(switchMap(p => {
      this.loading = true; this.cdr.markForCheck();
      return this.http.get<Details>(environment.apiUrl.replace(/\/$/, '') + '/catalog/media/' + encodeURIComponent(p.get('id') ?? ''))
        .pipe(catchError(() => of(null)));
    }), takeUntil(this.destroyed)).subscribe(d => { this.details = d; this.loading = false; this.cdr.markForCheck(); });
  }
  ngOnDestroy(): void { this.destroyed.next(); this.destroyed.complete(); }
}
