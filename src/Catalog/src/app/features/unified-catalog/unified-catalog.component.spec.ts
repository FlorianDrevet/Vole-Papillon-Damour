import {HttpClient, HttpParams} from '@angular/common/http';
import {ChangeDetectorRef} from '@angular/core';
import {ActivatedRoute, Router, convertToParamMap} from '@angular/router';
import {of} from 'rxjs';
import {UnifiedCatalogComponent} from './unified-catalog.component';

describe('UnifiedCatalogComponent', () => {
  it('sends support and speed to the server and resets the cursor on a new search', () => {
    const http = jasmine.createSpyObj<HttpClient>('http', ['get']);
    http.get.and.returnValue(of({items: [], nextCursor: '4:2', mediaEnabled: true}));
    const router = jasmine.createSpyObj<Router>('router', ['navigate']);
    const route = {queryParamMap: of(convertToParamMap({q: 'jazz', support: '2', vitesse: '3', cursor: '2:1'}))} as ActivatedRoute;
    const c = new UnifiedCatalogComponent(http, route, router, {markForCheck() {}} as ChangeDetectorRef);
    c.ngOnInit();
    const params = (http.get.calls.mostRecent().args[1] as {params: HttpParams}).params;
    expect([params.get('kind'), params.get('speed'), params.get('cursor')]).toEqual(['2', '3', '2:1']);
    c.next();
    expect(router.navigate.calls.mostRecent().args[1]?.queryParams?.['cursor']).toBe('4:2');
    c.kind = '1';
    c.submit();
    expect(router.navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({vitesse: null, cursor: null}));
    c.ngOnDestroy();
  });
});
