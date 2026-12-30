import {normalizeBookCode} from '../scanner/isbn.util';
import {parseMemberCredential} from '../offline/scan-member-card';

export enum MediaKind { Dvd = 1, Disc = 2 }
export enum MediaScanAction { Create = 1, Keep, Reject, Sale, Void }
export enum DiscSpeed { Unknown, Rpm33, Rpm45, Rpm78, Rpm16, Other }
export enum DiscDiameter { Unknown, Cm17, Cm25, Cm30, Other }
export enum DiscMaterial { Unknown, Vinyl, Shellac, Other }
export enum MediaPhysicalCondition { Good = 1, Worn, Damaged }
export enum MediaCompleteness { Complete = 1, Incomplete }

export interface DvdDetails {
  discCount?: number | null;
  distributor?: string | null;
  languages?: string | null;
  subtitles?: string | null;
  region?: string | null;
  releaseYear?: number | null;
}

export interface DiscDetails {
  speed: DiscSpeed;
  diameter: DiscDiameter;
  material: DiscMaterial;
  artist?: string | null;
  label?: string | null;
  catalogueNumber?: string | null;
  country?: string | null;
  discCount?: number | null;
  otherRpm?: number | null;
  otherDiameterMm?: number | null;
  otherMaterial?: string | null;
  editionType?: string | null;
  colour?: string | null;
  otherTitle?: string | null;
  releaseYear?: number | null;
}

export interface MediaEdition {
  id: string;
  reference: string;
  kind: MediaKind;
  title: string;
  releaseYear: number | null;
  artist: string | null;
  label: string | null;
  catalogueNumber: string | null;
  speed: DiscSpeed | null;
  diameter: DiscDiameter | null;
  material: DiscMaterial | null;
  discCount: number | null;
  publication: number;
  quantity: number;
  gtins?: readonly string[];
}

export interface MediaFair {
  id: string;
  name: string;
  dateStart: string;
  isOpen: boolean;
  opensAt?: string | null;
  closesAt?: string | null;
}

export function mediaFairIsOpen(fair: MediaFair, now = Date.now()): boolean {
  if (!fair.opensAt || !fair.closesAt) return fair.isOpen;
  return Date.parse(fair.opensAt) <= now && now < Date.parse(fair.closesAt);
}

export interface MediaPage<T> { items: T[]; page: number; pageSize: number; hasMore: boolean; }
export interface MediaCachePage { items: MediaEdition[]; removed: string[]; cursor: string; hasMore: boolean; }

export interface MediaFieldProvenance { field: number; source: number; noticeId: string; fetchedAt: string; }
export interface MediaNoticeCandidate { title: string; dvd: DvdDetails | null; disc: DiscDetails | null;
  source: number; noticeId: string; fetchedAt: string; provenance: MediaFieldProvenance[]; }
export interface MediaNoticeResult { status: number; candidates: MediaNoticeCandidate[]; }

export interface MediaScanRequest {
  operationId: string;
  windowId?: string;
  fairId?: string;
  condition?: MediaPhysicalCondition;
  completeness?: MediaCompleteness;
  occurredAt: string;
  action: MediaScanAction;
  editionId?: string;
  kind?: MediaKind;
  sessionId?: string;
  checkoutPassageId?: string;
  targetFairId?: string;
  title?: string;
  dvd?: DvdDetails;
  disc?: DiscDetails;
  gtins?: string[];
  note?: string;
  saleId?: string;
  provenance?: MediaFieldProvenance[];
}

export interface MediaOutboxEntry {
  operationId: string;
  ownerId: string;
  clientSessionId?: string;
  queuedAt: string;
  request: MediaScanRequest;
  status: 'pending' | 'sending' | 'synced' | 'rejected' | 'blocked';
  serverEditionId?: string;
  error?: string;
}

export function mediaCode(input: string): string | null {
  const raw = input.trim();
  if (parseMemberCredential(raw) || normalizeBookCode(raw)) return null;
  if (/^VPD-M-[0-9a-f]{32}$/i.test(raw)) return raw.toUpperCase();
  let code = raw.replace(/[\s-]/g, '');
  if (/^\d{12}$/.test(code)) code = '0' + code;
  if (!/^\d{13}$/.test(code) || /^0+$/.test(code)) return null;
  const sum = [...code.slice(0, 12)].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  return (10 - sum % 10) % 10 === Number(code[12]) ? code : null;
}

export function orderMediaOutbox(entries: readonly MediaOutboxEntry[]): MediaOutboxEntry[] {
  const rank = (action: MediaScanAction) => action === MediaScanAction.Create ? 0 : action === MediaScanAction.Void ? 2 : 1;
  return [...entries].sort((a, b) => rank(a.request.action) - rank(b.request.action) ||
    a.queuedAt.localeCompare(b.queuedAt) || a.operationId.localeCompare(b.operationId));
}
