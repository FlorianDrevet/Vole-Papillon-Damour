import {AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild} from '@angular/core';
import {ScanSessionSnapshot} from '../offline/scan-offline.model';
import {createScanClientId} from '../offline/scan-client-id';
import {MediaNoticeCandidate, DiscDiameter, DiscMaterial, DiscSpeed, MediaEdition, MediaKind, MediaFair, MediaScanAction, MediaPhysicalCondition, MediaCompleteness, mediaCode, mediaFairIsOpen} from './media-scan.model';
import {MediaScanService} from './media-scan.service';
import {LABEL_PRINTER, LabelPrinter} from '../label-printer/label-printer';
import {Inject} from '@angular/core';

export interface MediaCashSelection { edition: MediaEdition | null; kind: MediaKind; fairId: string; note?: string; }

@Component({
  selector: 'app-media-scan-panel',
  standalone: false,
  templateUrl: './media-scan-panel.component.html',
  styleUrl: './media-scan-panel.component.scss',
})
export class MediaScanPanelComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input() destination: 'tri' | 'cash' = 'tri';
  @Input() raw = '';
  @Input() session: ScanSessionSnapshot | null = null;
  @Output() selected = new EventEmitter<MediaCashSelection>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;

  readonly Kind = MediaKind;
  readonly Speed = DiscSpeed;
  readonly Diameter = DiscDiameter;
  readonly Material = DiscMaterial;
  readonly Completeness = MediaCompleteness;
  readonly conditions = [{id: MediaPhysicalCondition.Good, label: 'Bon état'}, {id: MediaPhysicalCondition.Worn, label: 'Usé'},
    {id: MediaPhysicalCondition.Damaged, label: 'Abîmé'}];
  condition = MediaPhysicalCondition.Good;
  completeness = MediaCompleteness.Complete;
  rejecting = false;
  rejectionNote = '';
  readonly speeds = [{id: 0, label: 'Inconnue'}, {id: 1, label: '33⅓ tours'}, {id: 2, label: '45 tours'},
    {id: 3, label: '78 tours'}, {id: 4, label: '16⅔ tours'}, {id: 5, label: 'Autre'}];
  readonly diameters = [{id: 0, label: 'Inconnu'}, {id: 1, label: '17 cm'}, {id: 2, label: '25 cm'},
    {id: 3, label: '30 cm'}, {id: 4, label: 'Autre'}];
  readonly materials = [{id: 0, label: 'Inconnue'}, {id: 1, label: 'Vinyle'}, {id: 2, label: 'Gomme-laque'}, {id: 3, label: 'Autre'}];
  fairs: MediaFair[] = [];
  fairPage = 1;
  fairHasMore = false;
  fairId = '';
  results: MediaEdition[] = [];
  selectedEdition: MediaEdition | null = null;
  search = '';
  code = '';
  title = '';
  artist = '';
  label = '';
  catalogueNumber = '';
  distributor = '';
  languages = '';
  subtitles = '';
  region = '';
  country = '';
  editionType = '';
  colour = '';
  otherTitle = '';
  year: number | null = null;
  count: number | null = null;
  speed = DiscSpeed.Unknown;
  diameter = DiscDiameter.Unknown;
  material = DiscMaterial.Unknown;
  otherRpm: number | null = null;
  otherDiameter: number | null = null;
  otherMaterial = '';
  kind: MediaKind | null = null;
  creating = false;
  unknownSale = false;
  note = '';
  busy = false;
  message = '';
  error = '';
  notices: MediaNoticeCandidate[] = [];
  noticeMessage = '';
  private noticeSnapshot: Record<number, unknown> = {};
  private noticeCandidate: MediaNoticeCandidate | null = null;
  readonly sources = ['', 'BnF', 'Sudoc', 'DNB', 'UPCitemdb'];
  pendingCount = 0;
  pendingErrors: {operationId: string; error?: string}[] = [];

  constructor(private readonly media: MediaScanService, private readonly cdr: ChangeDetectorRef,
    @Inject(LABEL_PRINTER) private readonly printer: LabelPrinter) {}

  get fair(): MediaFair | undefined { return this.fairs.find(f => f.id === this.fairId); }
  get selectedFairId(): string | null { return this.fair?.id ?? null; }

  async ngOnInit(): Promise<void> {
    this.search = this.raw;
    this.code = mediaCode(this.raw) ?? '';
    const target = this.session?.mode === 'NextFair' ? this.session.targetAssoEventsId : null;
    const previous = await this.media.selectedFair();
    const first = await this.media.fairs(this.destination === 'cash', target ?? undefined);
    this.fairs = first.items.filter(f => this.destination !== 'cash' || mediaFairIsOpen(f));
    this.fairHasMore = first.hasMore;
    if (previous && !target && !this.fairs.some(f => f.id === previous)) {
      const selected = await this.media.fairs(this.destination === 'cash', previous);
      this.fairs = [...selected.items.filter(f => this.destination !== 'cash' || mediaFairIsOpen(f)), ...this.fairs];
    }
    this.fairId = (target ? this.fairs.find(f => f.id === target)?.id : null) ??
      this.fairs.find(f => f.id === previous)?.id ?? (this.fairs.length === 1 ? this.fairs[0].id : '');
    if (this.fairId) await this.changeFair();
    await this.refreshPending();
    this.cdr.markForCheck();
  }

  async moreFairs(): Promise<void> {
    if (!this.fairHasMore || this.busy) return;
    this.busy = true;
    try {
      const page = await this.media.fairs(this.destination === 'cash', undefined, this.fairPage + 1);
      this.fairPage = page.page;
      this.fairHasMore = page.hasMore;
      this.fairs = [...this.fairs, ...page.items.filter(item =>
        (this.destination !== 'cash' || mediaFairIsOpen(item)) && !this.fairs.some(f => f.id === item.id))];
    } finally { this.busy = false; this.cdr.markForCheck(); }
  }

  ngAfterViewInit(): void { this.dialog?.nativeElement.showModal?.(); }
  ngOnDestroy(): void { this.dialog?.nativeElement.close?.(); }

  async changeFair(): Promise<void> {
    this.results = [];
    this.selectedEdition = null;
    if (!this.selectedFairId) return;
    await this.media.selectFair(this.fairId);
    if (navigator.onLine) void this.media.refreshCache().catch(() => undefined);
    if (this.search.trim()) await this.lookup();
    this.cdr.markForCheck();
  }

  async lookup(): Promise<void> {
    if (this.busy || !this.selectedFairId || !this.search.trim()) return;
    this.busy = true;
    this.error = '';
    this.message = '';
    this.creating = this.unknownSale = false;
    this.selectedEdition = null;
    this.code = mediaCode(this.search) ?? '';
    this.results = [];
    try {
      this.results = await this.media.searchLocal(this.search);
      if (this.results.length) {
        if (!navigator.onLine) this.message = 'Stock de la dernière synchronisation.';
      } else if (navigator.onLine) {
        this.results = (await this.media.search(this.search)).items;
      }
      if (this.code && this.results.length === 1) this.select(this.results[0]);
      if (!this.results.length) {
        this.message = 'Aucune fiche correspondante dans le stock.';
        if (this.destination === 'tri' && this.code && !this.code.startsWith('VPD-M-')) this.startCreate();
      }
    } catch {
      this.message = 'Recherche en ligne indisponible. Vous pouvez saisir une fiche.';
    } finally { this.busy = false; this.cdr.markForCheck(); }
  }

  select(item: MediaEdition): void {
    this.selectedEdition = item;
    this.creating = this.unknownSale = false;
    this.error = '';
    this.condition = MediaPhysicalCondition.Good;
    this.completeness = MediaCompleteness.Complete;
    this.rejecting = false; this.rejectionNote = '';
  }

  startCreate(): void {
    this.creating = true;
    this.unknownSale = false;
    this.selectedEdition = null;
    this.kind = null;
    if (this.code.startsWith('VPD-M-')) this.code = '';
    this.title = this.code ? '' : this.search.trim();
    this.artist = this.label = this.catalogueNumber = this.distributor = this.otherMaterial = '';
    this.languages = this.subtitles = this.region = this.country = this.editionType = this.colour = this.otherTitle = '';
    this.year = this.count = this.otherRpm = this.otherDiameter = null;
    this.speed = DiscSpeed.Unknown; this.diameter = DiscDiameter.Unknown; this.material = DiscMaterial.Unknown;
    this.error = ''; this.notices = []; this.noticeMessage = ''; this.noticeCandidate = null;
  }

  chooseKind(kind: MediaKind): void {
    if (this.busy || this.kind === kind) return;
    this.kind = kind;
    this.notices = [];
    this.noticeMessage = '';
    this.noticeCandidate = null;
    if (this.code && navigator.onLine) void this.findNotices();
  }

  editionLine(item: MediaEdition): string {
    const format = item.kind === MediaKind.Dvd ? 'DVD' : 'Disque';
    return [format, item.artist, item.label, item.catalogueNumber, item.releaseYear,
      item.speed ? this.speeds[item.speed]?.label : null,
      item.diameter ? this.diameters[item.diameter]?.label : null,
      item.discCount && item.discCount > 1 ? `${item.discCount} disques` : null].filter(Boolean).join(' · ');
  }

  async findNotices(): Promise<void> {
    if (this.busy || !this.selectedFairId || !this.kind) return;
    this.busy = true; this.notices = []; this.noticeMessage = '';
    try {
      const result = await this.media.notices(this.kind, this.code, this.catalogueNumber, this.title, this.artist);
      this.notices = result.candidates;
      this.noticeMessage = ['Notice trouvée. Vérifiez le support et le pressage.', 'Aucune notice vérifiée.',
        'Plusieurs notices possibles. Vérifiez votre exemplaire.', 'Quota atteint. Saisissez la fiche à la main.',
        'Source indisponible. La saisie reste possible.', 'Recherche trop longue. La saisie reste possible.',
        'Source désactivée.', 'Recherche occupée. Réessayez plus tard.'][result.status] ?? 'Recherche indisponible.';
    } catch { this.noticeMessage = 'Recherche indisponible. La saisie reste possible.'; }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }

  private snapshot(): Record<number, unknown> {
    return {1: this.title, 2: this.year, 3: this.count, 4: this.distributor, 5: this.languages,
      6: this.subtitles, 7: this.region, 8: JSON.stringify([this.speed, this.otherRpm]),
      9: JSON.stringify([this.diameter, this.otherDiameter]), 10: JSON.stringify([this.material, this.otherMaterial]),
      11: this.artist, 12: this.label, 13: this.catalogueNumber, 14: this.country, 15: this.editionType,
      16: this.colour, 17: this.otherTitle};
  }

  useNotice(candidate: MediaNoticeCandidate): void {
    if ((this.kind === MediaKind.Dvd && !candidate.dvd) || (this.kind === MediaKind.Disc && !candidate.disc)) return;
    this.title = candidate.title;
    if (this.kind === MediaKind.Dvd && candidate.dvd) {
      this.distributor = candidate.dvd.distributor ?? ''; this.year = candidate.dvd.releaseYear ?? null;
      this.count = candidate.dvd.discCount ?? null; this.languages = candidate.dvd.languages ?? '';
      this.subtitles = candidate.dvd.subtitles ?? ''; this.region = candidate.dvd.region ?? '';
    }
    if (this.kind === MediaKind.Disc && candidate.disc) {
      const d = candidate.disc;
      this.artist = d.artist ?? ''; this.label = d.label ?? ''; this.catalogueNumber = d.catalogueNumber ?? '';
      this.year = d.releaseYear ?? null; this.count = d.discCount ?? null; this.speed = d.speed;
      this.diameter = d.diameter; this.material = d.material; this.otherRpm = d.otherRpm ?? null;
      this.otherDiameter = d.otherDiameterMm ?? null; this.otherMaterial = d.otherMaterial ?? '';
      this.country = d.country ?? ''; this.editionType = d.editionType ?? '';
      this.colour = d.colour ?? ''; this.otherTitle = d.otherTitle ?? '';
    }
    this.noticeCandidate = candidate; this.noticeSnapshot = this.snapshot(); this.notices = [];
    this.noticeMessage = 'Notice copiée dans le formulaire. Vérifiez les champs avant d’enregistrer.';
  }

  async create(): Promise<void> {
    if (this.busy) return;
    if (!this.selectedFairId || !this.kind || !this.title.trim()) { this.error = 'Choisissez un support et saisissez un titre.'; return; }
    const gtin = this.code ? mediaCode(this.code) : null;
    if (this.code && (!gtin || gtin.startsWith('VPD-M-'))) { this.error = 'Le code commercial est invalide.'; return; }
    if (this.kind === MediaKind.Disc && ((this.speed === DiscSpeed.Other && !this.otherRpm) ||
      (this.diameter === DiscDiameter.Other && !this.otherDiameter) ||
      (this.material === DiscMaterial.Other && !this.otherMaterial.trim()))) {
      this.error = 'Précisez le format « Autre » choisi.'; return;
    }
    const id = createScanClientId();
    const dvd = {discCount: this.count, distributor: this.distributor || null, releaseYear: this.year,
      languages: this.languages || null, subtitles: this.subtitles || null, region: this.region || null};
    const disc = {speed: this.speed, diameter: this.diameter, material: this.material, artist: this.artist || null,
      label: this.label || null, catalogueNumber: this.catalogueNumber || null, discCount: this.count,
      releaseYear: this.year, country: this.country || null, editionType: this.editionType || null,
      colour: this.colour || null, otherTitle: this.otherTitle || null, otherRpm: this.speed === DiscSpeed.Other ? this.otherRpm : null,
      otherDiameterMm: this.diameter === DiscDiameter.Other ? this.otherDiameter : null,
      otherMaterial: this.material === DiscMaterial.Other ? this.otherMaterial : null};
    const item: MediaEdition = {id, reference: 'VPD-M-' + id.replace(/-/g, '').toUpperCase(), kind: this.kind,
      title: this.title.trim(), releaseYear: this.year, artist: this.kind === MediaKind.Disc ? disc.artist : null,
      label: this.kind === MediaKind.Disc ? disc.label : null, catalogueNumber: this.kind === MediaKind.Disc ? disc.catalogueNumber : null,
      speed: this.kind === MediaKind.Disc ? this.speed : null, diameter: this.kind === MediaKind.Disc ? this.diameter : null,
      material: this.kind === MediaKind.Disc ? this.material : null, discCount: this.count, publication: 0, quantity: 0,
      gtins: gtin ? [gtin] : []};
    const fields = this.snapshot();
    const matchingNotice = this.kind === MediaKind.Dvd ? this.noticeCandidate?.dvd : this.noticeCandidate?.disc;
    const provenance = matchingNotice ? this.noticeCandidate!.provenance.filter(p => this.noticeSnapshot[p.field] === fields[p.field]) : [];
    this.busy = true;
    try {
      await this.media.queue({fairId: this.selectedFairId, action: MediaScanAction.Create, title: item.title,
        ...(this.kind === MediaKind.Dvd ? {dvd} : {disc}), gtins: [...item.gtins!],
        provenance }, undefined, item, id);
      this.select(item);
      this.message = 'Fiche interne enregistrée sur cet appareil.';
    } catch { this.error = 'La fiche n’a pas pu être conservée sur cet appareil.'; }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }

  async sort(kept: boolean): Promise<void> {
    if (this.busy) return;
    if (!this.selectedFairId || !this.selectedEdition || !this.session) { this.error = 'Ouvrez une session de tri.'; return; }
    if (kept && this.completeness !== MediaCompleteness.Complete) { this.error = 'Un exemplaire incomplet doit être écarté.'; return; }
    if (!kept && !this.rejectionNote.trim()) { this.error = 'Indiquez le motif du retrait.'; return; }
    this.busy = true;
    try {
      await this.media.queue({fairId: this.selectedFairId, action: kept ? MediaScanAction.Keep : MediaScanAction.Reject,
        editionId: this.selectedEdition.id, kind: this.selectedEdition.kind,
        ...(kept ? {condition: this.condition, completeness: this.completeness} : {note: this.rejectionNote.trim()})}, this.session.clientSessionId);
      this.closed.emit();
    } catch { this.error = 'Le geste n’a pas pu être conservé. Réessayez.'; }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }

  addToCash(): void {
    if (!this.selectedFairId || (!this.selectedEdition && (!this.kind || !this.note.trim()))) return;
    this.selected.emit({edition: this.selectedEdition, kind: this.selectedEdition?.kind ?? this.kind!,
      fairId: this.selectedFairId, note: this.selectedEdition ? undefined : this.note.trim()});
    this.closed.emit();
  }

  async print(): Promise<void> {
    if (!this.selectedEdition) return;
    try {
      if (this.printer.status() !== 'connected') await this.printer.connect();
      await this.printer.print({code: this.selectedEdition.reference, format: 'media', price: null, copies: 1});
      this.message = 'Étiquette imprimée.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'Impression impossible.'; }
    this.cdr.markForCheck();
  }

  async retry(id: string): Promise<void> {
    await this.media.retry(id);
    await this.refreshPending();
    this.message = 'Geste remis en attente de synchronisation.';
    this.cdr.markForCheck();
  }

  private async refreshPending(): Promise<void> {
    const pending = await this.media.pending();
    this.pendingCount = pending.length;
    this.pendingErrors = pending.filter(e => e.status === 'blocked' || e.status === 'rejected');
  }
}
