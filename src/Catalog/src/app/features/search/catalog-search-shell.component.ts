import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {Subject, takeUntil} from 'rxjs';

@Component({
  selector: 'app-catalog-search-shell',
  standalone: false,
  template: `
    <app-catalog-search-page *ngIf="support === '0'"></app-catalog-search-page>
    <app-catalog-search-page *ngIf="support !== '0'" [mediaSearch]="true"></app-catalog-search-page>
  `,
})
export class CatalogSearchShellComponent implements OnInit, OnDestroy {
  support = '0';
  private readonly destroyed = new Subject<void>();

  constructor(private readonly route: ActivatedRoute, private readonly router: Router) {}

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntil(this.destroyed)).subscribe(params => {
      const requested = params.get('support');
      this.support = requested === '1' || requested === '2' ? requested : '0';
      if (this.route.snapshot.routeConfig?.path === 'catalogue') {
        const query = params.keys.reduce<Record<string, string>>((result, key) => {
          const value = params.get(key);
          if (value !== null) result[key] = value;
          return result;
        }, {});
        if (query['epuise'] === '1' && !query['includeExhausted']) query['includeExhausted'] = 'true';
        delete query['epuise'];
        void this.router.navigate(['/recherche'], {queryParams: query, replaceUrl: true});
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }
}
