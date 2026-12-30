import {CommonModule} from '@angular/common';
import {HttpClient, HttpHeaders, HttpParams} from '@angular/common/http';
import {ChangeDetectorRef, Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {firstValueFrom} from 'rxjs';
import {environment} from '../../../environments/environment';
import {CatalogAuthService} from '../../core/catalog-auth.service';

interface Page<T> { items: T[]; page: number; hasMore: boolean; }
interface Fair { id: string; name: string; dateStart: string; }
interface Edition {
  id: string; reference: string; kind: number; title: string; releaseYear: number | null;
  artist: string | null; label: string | null; catalogueNumber: string | null;
  speed: number | null; diameter: number | null; material: number | null;
  discCount: number | null; publication: number; quantity: number;
}
interface Dvd { discCount: number | null; distributor: string | null; languages: string | null; subtitles: string | null; region: string | null; releaseYear: number | null; }
interface Disc {
  speed: number; diameter: number; material: number; artist: string | null; label: string | null;
  catalogueNumber: string | null; country: string | null; discCount: number | null; otherRpm: number | null;
  otherDiameterMm: number | null; otherMaterial: string | null; editionType: string | null; colour: string | null;
  otherTitle: string | null; releaseYear: number | null;
}
interface Provenance { field: number; source: number; noticeId: string; fetchedAt: string; }
interface Details { edition: Edition; dvd: Dvd | null; disc: Disc | null; gtins: string[]; provenance: Provenance[]; }
interface Discrepancy { saleMovementId: string; kind: number; editionId: string | null; remainingQuantity: number; status: number; note: string | null; occurredAt: string; }
interface Movement { id: string; kind: number; editionId: string | null; type: number; quantity: number; note: string | null; occurredAt: string;
  editionTitle: string | null; fairName: string | null; }

const blankDvd = (): Dvd => ({discCount: null, distributor: null, languages: null, subtitles: null, region: null, releaseYear: null});
const blankDisc = (): Disc => ({speed: 0, diameter: 0, material: 0, artist: null, label: null, catalogueNumber: null,
  country: null, discCount: null, otherRpm: null, otherDiameterMm: null, otherMaterial: null, editionType: null,
  colour: null, otherTitle: null, releaseYear: null});

@Component({selector: 'app-media-admin', standalone: true, imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './media-admin.component.html', styleUrl: './media-admin.component.scss'})
export class MediaAdminComponent implements OnInit {
  readonly tabs = [{id: 'stock' as const, label: 'Fonds'}, {id: 'preparations' as const, label: 'Préparations'},
    {id: 'count' as const, label: 'Comptage'}, {id: 'journal' as const, label: 'Journal'}, {id: 'discrepancies' as const, label: 'Écarts'}];
  readonly speeds = ['Inconnue', '33⅓ tours', '45 tours', '78 tours', '16⅔ tours', 'Autre'];
  readonly diameters = ['Inconnu', '17 cm', '25 cm', '30 cm', 'Autre'];
  readonly materials = ['Inconnue', 'Vinyle', 'Gomme-laque', 'Autre'];
  readonly movementLabels = ['', 'Entrée', 'Retrait', 'Correction', 'Vente', 'Rapprochement', 'Annulation', 'Rejet', 'Préparation', 'Mise en rayon', 'Préparation annulée'];
  tab: 'stock' | 'preparations' | 'count' | 'journal' | 'discrepancies' = 'stock';
  busy = false; error = ''; message = ''; ready = false;
  page = 1; hasMore = false; search = ''; kind: number | null = null;
  editions: Edition[] = []; fairs: Fair[] = []; fairPage = 1; fairHasMore = false;
  filterFairId = ''; selectedPreparation = ''; destinationFairId = ''; preparationNote = '';
  private readonly preparationOperations = new Map<string, {operationId: string; newPreparationId?: string}>();
  resolveSearch = ''; resolutionMatches: Edition[] = []; resolutionKind: number | null = null;
  private original: Details | null = null; publication = 0;
  movements: Movement[] = []; preparations: Movement[] = []; discrepancies: Discrepancy[] = [];
  editing = false; editionId = ''; title = ''; editKind = 1; gtins = ''; dvd = blankDvd(); disc = blankDisc();
  countEdition: Edition | null = null; physicalCount = 0; countNote = '';
  stockQuantity = 0; stockExpected = 0; note = ''; resolveEdition = ''; selectedDiscrepancy = '';
  constructor(private readonly http: HttpClient, public readonly auth: CatalogAuthService, private readonly cdr: ChangeDetectorRef) {}
  async ngOnInit(): Promise<void> {
    await this.auth.initialize();
    this.ready = this.auth.isAdministrator();
    if (this.ready) await this.changeTab('stock');
    this.cdr.markForCheck();
  }
  async login(): Promise<void> { await this.auth.login('/administration/medias'); }
  private async request<T>(method: string, path: string, body?: unknown, params?: Record<string, string | number>): Promise<T> {
    const token = await this.auth.getApiAccessToken();
    return await firstValueFrom(this.http.request<T>(method, environment.apiUrl.replace(/\/$/, '') + path, {
      body, headers: new HttpHeaders({Authorization: 'Bearer ' + token}), params: new HttpParams({fromObject: params ?? {}})
    }));
  }
  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true; this.error = ''; this.message = '';
    try { await action(); } catch { this.error = 'Opération impossible. Vérifiez la connexion, les droits et les données saisies.'; }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }
  async changeTab(tab: typeof this.tab): Promise<void> {
    this.tab = tab; this.page = 1; this.editing = false; this.countEdition = null;
    await this.load();
  }
  async load(): Promise<void> {
    await this.run(async () => {
      const params: Record<string, string | number> = {page: this.page, pageSize: 25};
      if (this.kind) params['kind'] = this.kind;
      if (this.filterFairId && this.tab !== 'stock') params['fairId'] = this.filterFairId;
      if (this.tab === 'stock') {
        if (this.search.trim()) params['search'] = this.search.trim();
        const p = await this.request<Page<Edition>>('GET', '/administration/media', undefined, params);
        this.editions = p.items; this.hasMore = p.hasMore;
      } else if (this.tab === 'count') {
        if (!this.fairs.length) await this.loadFairsCore();
        if (!this.filterFairId) { this.editions = []; this.hasMore = false; return; }
        params['fairId'] = this.filterFairId;
        const p = await this.request<Page<Edition>>('GET', '/administration/media', undefined, params);
        this.editions = p.items; this.hasMore = p.hasMore;
      } else {
        if (!this.fairs.length) await this.loadFairsCore();
        const path = this.tab === 'journal' ? 'movements' : this.tab;
        const p = await this.request<Page<Movement | Discrepancy>>('GET', '/administration/media/' + path, undefined, params);
        this.hasMore = p.hasMore;
        if (this.tab === 'journal') this.movements = p.items as Movement[];
        if (this.tab === 'preparations') this.preparations = p.items as Movement[];
        if (this.tab === 'discrepancies') this.discrepancies = p.items as Discrepancy[];
      }
    });
  }
  async movePage(delta: number): Promise<void> { this.page = Math.max(1, this.page + delta); await this.load(); }
  private async loadFairsCore(): Promise<void> {
    const p = await this.request<Page<Fair>>('GET', '/administration/media/fairs', undefined, {page: this.fairPage, pageSize: 25});
    this.fairs = p.items; this.fairHasMore = p.hasMore;
  }
  async moveFairPage(delta: number): Promise<void> {
    this.fairPage = Math.max(1, this.fairPage + delta); await this.run(() => this.loadFairsCore());
  }
  async selectFair(): Promise<void> {
    this.page = 1; this.countEdition = null; await this.load();
  }
  async releasePreparation(id: string): Promise<void> {
    const key = 'release:' + id;
    const operation = this.preparationOperations.get(key) ?? {operationId: crypto.randomUUID()};
    this.preparationOperations.set(key, operation);
    let completed = false;
    await this.run(async () => {
      await this.request('POST', '/administration/media/preparations/' + id + '/release', operation);
      this.preparationOperations.delete(key); completed = true;
    });
    if (completed) { this.selectedPreparation = ''; await this.load(); this.message = 'Mise en rayon enregistrée.'; this.cdr.markForCheck(); }
  }
  async changePreparation(id: string): Promise<void> {
    if (!this.preparationNote.trim()) return;
    const note = this.preparationNote.trim();
    const key = JSON.stringify([id, this.destinationFairId, note]);
    const operation = this.preparationOperations.get(key) ?? {operationId: crypto.randomUUID(),
      ...(this.destinationFairId ? {newPreparationId: crypto.randomUUID()} : {})};
    this.preparationOperations.set(key, operation);
    let completed = false;
    await this.run(async () => {
      await this.request('POST', '/administration/media/preparations/' + id + '/change', {
        ...operation, destinationFairId: this.destinationFairId || null, note});
      this.preparationOperations.delete(key); completed = true;
    });
    if (completed) { this.selectedPreparation = ''; await this.load(); this.message = 'Préparation mise à jour.'; this.cdr.markForCheck(); }
  }
  newEdition(): void {
    this.editionId = ''; this.title = ''; this.editKind = 1; this.gtins = ''; this.dvd = blankDvd(); this.disc = blankDisc();
    this.note = ''; this.original = null; this.publication = 0; this.editing = true; this.error = ''; this.message = '';
  }
  async openEdition(id: string): Promise<void> {
    this.tab = 'stock'; this.page = 1;
    await this.editEdition(id);
  }
  async editEdition(id: string): Promise<void> {
    await this.run(async () => {
      const d = await this.request<Details>('GET', '/administration/media/' + id);
      this.editionId = id; this.title = d.edition.title; this.editKind = d.edition.kind; this.gtins = d.gtins.join(', ');
      this.original = d; this.publication = d.edition.publication;
      this.dvd = d.dvd ? {...d.dvd} : blankDvd(); this.disc = d.disc ? {...d.disc} : blankDisc();
      this.note = ''; this.stockQuantity = this.stockExpected = d.edition.quantity; this.editing = true;
    });
  }
  private fields(title: string, dvd: Dvd | null, disc: Disc | null): Record<number, unknown> {
    return {1: title, 2: dvd?.releaseYear ?? disc?.releaseYear, 3: dvd?.discCount ?? disc?.discCount, 4: dvd?.distributor,
      5: dvd?.languages, 6: dvd?.subtitles, 7: dvd?.region,
      8: JSON.stringify([disc?.speed, disc?.otherRpm]), 9: JSON.stringify([disc?.diameter, disc?.otherDiameterMm]),
      10: JSON.stringify([disc?.material, disc?.otherMaterial]),
      11: disc?.artist, 12: disc?.label, 13: disc?.catalogueNumber, 14: disc?.country, 15: disc?.editionType, 16: disc?.colour, 17: disc?.otherTitle};
  }
  async saveEdition(): Promise<void> {
    if (!this.title.trim()) { this.error = 'Le titre est obligatoire.'; return; }
    await this.run(async () => {
      const id = this.editionId || crypto.randomUUID();
      const before = this.original ? this.fields(this.original.edition.title, this.original.dvd, this.original.disc) : {};
      const after = this.fields(this.title.trim(), this.editKind === 1 ? this.dvd : null, this.editKind === 2 ? this.disc : null);
      const provenance = this.original?.provenance.filter(p => before[p.field] === after[p.field]) ?? [];
      const body = {id, title: this.title.trim(), dvd: this.editKind === 1 ? this.dvd : null,
        disc: this.editKind === 2 ? this.disc : null, gtins: this.gtins.split(/[,;\s]+/).filter(Boolean), provenance};
      await this.request(this.editionId ? 'PUT' : 'POST', '/administration/media' + (this.editionId ? '/' + id : ''), body);
      this.editing = false; this.message = 'Fiche enregistrée.';
      const p = await this.request<Page<Edition>>('GET', '/administration/media', undefined, {page: 1, pageSize: 25});
      this.editions = p.items; this.hasMore = p.hasMore; this.page = 1;
    });
  }
  async publish(published: boolean): Promise<void> {
    if (!this.editionId) return;
    await this.run(async () => {
      await this.request('PUT', '/administration/media/' + this.editionId + '/publication', {published});
      this.publication = published ? 1 : 2; this.message = published ? 'Fiche publiée.' : 'Fiche masquée.';
    });
  }
  async correctStock(): Promise<void> {
    if (!this.editionId || !this.note.trim() || !Number.isInteger(this.stockQuantity) || this.stockQuantity < 0) return;
    await this.run(async () => {
      await this.request('POST', '/administration/media/' + this.editionId + '/stock', {
        operationId: crypto.randomUUID(), type: 3, quantity: this.stockQuantity, note: this.note.trim(), fairId: null, expectedQuantity: this.stockExpected});
      this.stockExpected = this.stockQuantity; this.note = ''; this.message = 'Stock corrigé et journalisé.';
    });
  }
  startCount(e: Edition): void { this.countEdition = e; this.physicalCount = e.quantity; this.countNote = ''; }
  async saveCount(): Promise<void> {
    const e = this.countEdition;
    if (!e || !this.filterFairId || !this.countNote.trim() || !Number.isInteger(this.physicalCount) || this.physicalCount < 0) return;
    await this.run(async () => {
      await this.request('POST', '/administration/media/' + e.id + '/stock', {operationId: crypto.randomUUID(),
        type: 3, quantity: this.physicalCount, expectedQuantity: e.quantity, fairId: this.filterFairId, note: this.countNote.trim()});
      e.quantity = this.physicalCount; this.countEdition = null; this.message = 'Comptage enregistré.';
    });
  }
  async findResolution(kind: number): Promise<void> {
    if (!this.resolveSearch.trim()) return;
    await this.run(async () => {
      const p = await this.request<Page<Edition>>('GET', '/administration/media', undefined, {kind, search: this.resolveSearch.trim(), pageSize: 25});
      this.resolutionMatches = p.items;
    });
  }
  async resolve(id: string, voided: boolean): Promise<void> {
    if (!this.note.trim() || (!voided && !this.resolveEdition.trim())) return;
    await this.run(async () => {
      const path = voided ? '/administration/media/sales/' + id + '/void' : '/administration/media/discrepancies/' + id + '/resolve';
      await this.request('POST', path, {operationId: crypto.randomUUID(), editionId: this.resolveEdition.trim(), note: this.note.trim()});
      this.discrepancies = this.discrepancies.filter(d => d.saleMovementId !== id);
      this.selectedDiscrepancy = ''; this.note = ''; this.message = 'Écart traité.';
    });
  }
}
