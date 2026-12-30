import {ActivatedRoute, Router, convertToParamMap} from '@angular/router';
import {TestBed} from '@angular/core/testing';
import {BehaviorSubject} from 'rxjs';
import {CatalogSearchShellComponent} from './catalog-search-shell.component';
import {CatalogSupportSelectorComponent} from './catalog-support-selector.component';

describe('Recherche par support', () => {
  it('shows the three supported formats with books initially selected', () => {
    TestBed.configureTestingModule({
      imports: [CatalogSupportSelectorComponent],
      providers: [
        {provide: Router, useValue: jasmine.createSpyObj<Router>('router', ['navigate'])},
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap({})}}},
      ],
    });
    const fixture = TestBed.createComponent(CatalogSupportSelectorComponent);
    fixture.detectChanges();
    expect(getComputedStyle(fixture.nativeElement).display).not.toBe('none');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>);
    expect(buttons.map(button => button.textContent?.trim())).toEqual(['Livres', 'DVD', 'Vinyles']);
    expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    fixture.destroy();
  });

  it('uses books for missing or unknown supports and preserves legacy search links', () => {
    const params = new BehaviorSubject(convertToParamMap({q: 'jazz', support: 'all', epuise: '1'}));
    const route = {queryParamMap: params, snapshot: {routeConfig: {path: 'catalogue'}}} as unknown as ActivatedRoute;
    const router = jasmine.createSpyObj<Router>('router', ['navigate']);
    const shell = new CatalogSearchShellComponent(route, router);
    shell.ngOnInit();
    expect(shell.support).toBe('0');
    expect(router.navigate).toHaveBeenCalledWith(['/recherche'], {
      queryParams: {q: 'jazz', support: 'all', includeExhausted: 'true'}, replaceUrl: true,
    });
    params.next(convertToParamMap({support: '2'}));
    expect(shell.support).toBe('2');
    shell.ngOnDestroy();
  });

  it('keeps the query and availability when changing support and resets the page', () => {
    const route = {snapshot: {queryParamMap: convertToParamMap({includeExhausted: 'true', page: '4'})}} as ActivatedRoute;
    const router = jasmine.createSpyObj<Router>('router', ['navigate']);
    const selector = new CatalogSupportSelectorComponent(router, route);
    selector.query = '  jazz  ';
    selector.select('2');
    expect(router.navigate).toHaveBeenCalledWith(['/recherche'], {
      queryParams: {q: 'jazz', support: '2', includeExhausted: 'true'},
    });
  });
});
