import {HttpClient} from '@angular/common/http';
import {ChangeDetectorRef} from '@angular/core';
import {of} from 'rxjs';
import {CatalogAuthService} from '../../core/catalog-auth.service';
import {MediaAdminComponent} from './media-admin.component';

describe('MediaAdminComponent', () => {
  it('keeps unchanged notice attribution and clears it for edited fields', async () => {
    const edition = {id: 'dvd', title: 'Film', kind: 1, quantity: 2, publication: 0};
    const dvd = {discCount: 2, distributor: 'Label', languages: 'fr', subtitles: null, region: null, releaseYear: null};
    const details = {edition, dvd, disc: null, gtins: [], provenance: [1, 4, 5].map(field => ({field, source: 1, noticeId: 'n', fetchedAt: '2026-12-29'}))};
    const request = jasmine.createSpy('request').and.callFake((method: string, url: string) =>
      of(url.endsWith('/dvd') && method === 'GET' ? details : {items: [], hasMore: false}));
    const http = {request} as unknown as HttpClient;
    const auth = {getApiAccessToken: async () => 'test'} as unknown as CatalogAuthService;
    const c = new MediaAdminComponent(http, auth, {markForCheck() {}} as ChangeDetectorRef);
    await c.editEdition('dvd');
    c.title = 'Film corrigé';
    await c.saveEdition();
    const body = request.calls.allArgs().find(args => args[0] === 'PUT')?.[2]?.body as {provenance: {field: number}[]};
    expect(body.provenance.map(p => p.field)).toEqual([4, 5]);
  });

  it('clears format attribution when a custom speed changes', async () => {
    const details = {edition: {id: 'disc', title: 'Disque', kind: 2, quantity: 1}, dvd: null, gtins: [],
      disc: {speed: 5, otherRpm: 24}, provenance: [{field: 8, source: 1, noticeId: 'n', fetchedAt: '2026-12-29'}]};
    const request = jasmine.createSpy('request').and.callFake((method: string, url: string) =>
      of(url.endsWith('/disc') && method === 'GET' ? details : {items: [], hasMore: false}));
    const auth = {getApiAccessToken: async () => 'test'} as unknown as CatalogAuthService;
    const c = new MediaAdminComponent({request} as unknown as HttpClient, auth, {markForCheck() {}} as ChangeDetectorRef);
    await c.editEdition('disc');
    c.disc.otherRpm = 25;
    await c.saveEdition();
    const body = request.calls.allArgs().find(args => args[0] === 'PUT')?.[2]?.body as {provenance: unknown[]};
    expect(body.provenance).toEqual([]);
  });

  it('requires a reason and sends the expected stock for a physical count', async () => {
    const http = jasmine.createSpyObj<HttpClient>('http', ['request']);
    http.request.and.returnValue(of(null));
    const auth = {getApiAccessToken: async () => 'test'} as unknown as CatalogAuthService;
    const c = new MediaAdminComponent(http, auth, {markForCheck() {}} as ChangeDetectorRef);
    c.filterFairId = 'fair';
    c.startCount({id: 'disc', quantity: 3} as never);
    c.physicalCount = 2;
    await c.saveCount();
    expect(http.request).not.toHaveBeenCalled();
    c.countNote = 'Comptage physique';
    await c.saveCount();
    const body = http.request.calls.mostRecent().args[2]?.body;
    expect(body).toEqual(jasmine.objectContaining({quantity: 2, expectedQuantity: 3, fairId: 'fair', note: 'Comptage physique'}));
  });
});
