import {ChangeDetectorRef} from '@angular/core';
import {LabelPrinter} from '../label-printer/label-printer';
import {MediaScanPanelComponent} from './media-scan-panel.component';
import {MediaNoticeCandidate, MediaKind} from './media-scan.model';
import {MediaScanService} from './media-scan.service';

describe('MediaScanPanelComponent', () => {
  it('uses the scanned code to open its single matching edition', async () => {
    const media = jasmine.createSpyObj<MediaScanService>('MediaScanService', ['searchLocal']);
    const edition = {id: 'edition', title: 'Une traversée', kind: MediaKind.Dvd} as NonNullable<MediaScanPanelComponent['selectedEdition']>;
    media.searchLocal.and.resolveTo([edition]);
    const panel = new MediaScanPanelComponent(media, {markForCheck() {}} as ChangeDetectorRef, {} as LabelPrinter);
    panel.fairs = [{id: 'fair', name: 'Bourse', dateStart: '', isOpen: true}];
    panel.fairId = 'fair';
    panel.search = '4006381333931';
    await panel.lookup();
    expect(panel.selectedEdition).toBe(edition);
  });
  it('keeps provenance only for fields left unchanged when saving a notice', async () => {
    const media = jasmine.createSpyObj<MediaScanService>('MediaScanService', ['queue']);
    media.queue.and.resolveTo('operation');
    const panel = new MediaScanPanelComponent(media, {markForCheck: () => {}} as ChangeDetectorRef, {} as LabelPrinter);
    panel.fairs = [{id: 'fair', name: 'Bourse', dateStart: '', isOpen: true}];
    panel.fairId = 'fair';
    panel.kind = MediaKind.Dvd;
    const candidate: MediaNoticeCandidate = {
      title: 'Film', dvd: {distributor: 'Edition', languages: 'fr'}, disc: null, source: 1, noticeId: 'notice',
      fetchedAt: '2026-12-29T00:00:00Z', provenance: [1, 4, 5].map(field => ({
        field, source: 1, noticeId: 'notice', fetchedAt: '2026-12-29T00:00:00Z',
      })),
    };
    panel.useNotice(candidate);
    panel.title = 'Film corrigé';
    await panel.create();
    const request = media.queue.calls.mostRecent().args[0];
    expect(request.provenance?.map(p => p.field)).toEqual([4, 5]);
    expect(request.dvd?.languages).toBe('fr');
  });
});
