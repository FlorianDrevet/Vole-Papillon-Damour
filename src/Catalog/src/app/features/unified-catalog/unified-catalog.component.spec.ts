import {HttpClient, HttpParams} from '@angular/common/http';
import {ChangeDetectorRef} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap} from '@angular/router';
import {of} from 'rxjs';
import {UnifiedCatalogComponent} from './unified-catalog.component';

describe('UnifiedCatalogComponent', () => {
  it('filters by support and speed, resets pagination on submit and retries the current request', () => {
    const http = jasmine.createSpyObj<HttpClient>('http', ['get']);
    http.get.and.returnValue(of({items: [], page: 2, hasMore: true}));
    const router = jasmine.createSpyObj<Router>('router', ['navigate']);
    const params = convertToParamMap({q: 'jazz', support: '2', vitesse: '3', page: '2'});
    const route = {queryParamMap: of(params), snapshot: {queryParamMap: params}} as ActivatedRoute;
    const component = TestBed.runInInjectionContext(() =>
      new UnifiedCatalogComponent(http, route, router, {markForCheck() {}} as ChangeDetectorRef));
    component.ngOnInit();
    const request = (http.get.calls.mostRecent().args[1] as {params: HttpParams}).params;
    expect([request.get('kind'), request.get('speed'), request.get('page')]).toEqual(['2', '3', '2']);
    component.retry();
    expect(http.get).toHaveBeenCalledTimes(2);
    component.support = '1';
    component.submit();
    expect(router.navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({vitesse: null, page: null}));
    component.ngOnDestroy();
  });
});
