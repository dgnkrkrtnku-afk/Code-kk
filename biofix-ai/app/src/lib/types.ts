export type PlanId = 'free' | 'pro' | 'trainer' | 'biz' | 'org';
export type Level = 'high' | 'medium' | 'low';
export type SolStatus = 'ver' | 'pen' | 'rej';

export interface PlanInfo { usd: number; quota: number; sell: number; teach: boolean; photo: boolean }

export interface Me {
  user: {
    id: string; email: string;
    emailVerified: boolean;
    name: string; plan: PlanId; planUntil: string | null; billing: 'month' | 'year';
    sub: { productId: string; expiresAt: string; autoRenew: boolean } | null;
    points: number;
    ledger: { n: number; why: string; date: string }[]; usedToday: number;
    quotes: { id: string; title: string; seller: string; usd: number; qty: number; msg: string; date: string }[];
    owned: string[];
  };
  plan: PlanInfo;
  plans: Record<PlanId, PlanInfo>;
  pt: { teach: number; verified: number; vote: number; review: number };
  ptPerUsd: number;
  needOk: number;
  fee: number;
  ai: boolean;
  isAdmin: boolean;
  demoPayments: boolean;
  billing: {
    google: boolean;
    packageName: string;
    subs: Record<Exclude<PlanId, 'free'>, string>;
    basePlans: { month: string; year: string };
    packs: { productId: string; points: number }[];
  };
}

export interface AuthResult { token: string; me: Me }

export interface SolutionView {
  id: string; by: string; brand: string; model: string; symptom: string; code: string; steps: string; part: string;
  photo: string; hasPhoto?: boolean; photoNote: string; ok: number; fail: number; date: string;
  ai: { v: 'consistent' | 'conflict' | 'not_covered'; note: string; safe: boolean } | null;
  status: SolStatus; mine: boolean; myVote: 'ok' | 'fail' | null; canDelete: boolean; checking: boolean;
  flagged: boolean; canReview: boolean;
}

export interface Diagnosis {
  summary: string;
  firstAction?: string;
  questions?: string[];
  findings?: Finding[];
  confidence: Level; grounded: boolean;
  causes: { title: string; why: string; likelihood: Level }[];
  steps: { title: string; detail: string; measure: string | null; source: number | null }[];
  parts: { name: string; action: 'check' | 'replace'; code: string | null; note: string; source: number | null }[];
  warnings: string[]; community: number[];
}

export interface Finding { observation: string; meaning: string; status: 'normal' | 'abnormal' | 'unclear' }

export interface Series {
  name: string; unit: string; n: number; min: number; max: number; mean: number; first: number; last: number;
  trend: 'up' | 'down' | 'flat';
}

export interface DataDigest {
  kind: 'log' | 'table'; lines: number; from: string; to: string; errors: number; warnings: number;
  codes: { code: string; count: number; first: string; last: string }[];
  series: Series[];
  repeated: { text: string; count: number }[];
}

export interface Reading { value: string; status: 'ok' | 'low' | 'high' | 'unknown'; deviation: number | null }

export interface Source { title: string; h: string; t: string }

export interface CodeHit { code: string; text: string; device: string; title: string }

export interface Quick { codes: CodeHit[]; sols: SolutionView[]; docs: Source[]; data?: DataDigest | null }

export interface QuickList {
  faults: { id: string; symptom: string; code: string; status: SolStatus }[];
  codes: { code: string; text: string }[];
}

export type StreamEvent =
  | { type: 'quick'; quick: Quick }
  | { type: 'partial'; res: Diagnosis }
  | { type: 'delta'; text: string }
  | { type: 'done'; item: HistoryItem | null }
  | { type: 'error'; error: string }
  | { type: 'ping' };

export interface FilePayload { name: string; mediaType: 'application/pdf' | 'text/plain'; data: string }

export interface DeviceLabel { brand: string; model: string; serial: string; device: string; label: string }

export interface HistoryItem {
  id: string; q: string; dev: string; date: string; res: Diagnosis; done: Record<string, boolean>;
  follow: { q: string; a: string }[]; solIds: string[]; srcs: Source[]; sols: SolutionView[];
  codes?: CodeHit[];
  attached?: { photos: number; file: string };
  data?: DataDigest;
  readings?: Record<string, Reading>;
  stored?: boolean;
}

export interface CourseView {
  id: string; title: string; by: string; cat: 'svc' | 'use'; level: 'b' | 'i' | 'a'; hours: number; usd: number;
  rating: number; n: number; desc: string; lessonCount: number; mine: boolean; owned: boolean; canDelete: boolean;
  lessons?: { t: string; c: string | null }[]; sales?: number;
}

export interface ListingView {
  id: string; cat: 'device' | 'part' | 'cons' | 'acc'; tr: string; en: string; brand: string; model: string; year: number;
  cond: 'new' | 'used' | 'refurb'; usd: number; seller: string; ok: number; c: string; stock: number; reg: string;
  dtr: string; den: string; mine: boolean; rating: { stars: number; n: number } | null;
}

export interface ReviewView {
  id: string; key: string; by: string; stars: number; rel: number; svc: number; use: number; val: number;
  again: boolean; months: 'rv_m1' | 'rv_m2' | 'rv_m3'; buyer: boolean; text: string; mine: boolean;
}

export interface ListingDetail {
  item: ListingView;
  agg: { n: number; stars: number; rel: number; svc: number; use: number; val: number; again: number } | null;
  reviews: ReviewView[];
  knownFixes: number;
}

export interface AdminOverview {
  accounts: { verified: number; pending: number };
  fee: number;
  sales: { courseId: string; title: string; usd: number; fee: number; date: string }[];
  totalSales: number; totalFee: number;
  docs: {
    id: string; title: string; brand: string; model: string; kind: 'sample' | 'manual'; chunks: number;
    codes: number;
    ai: { status: 'running' | 'done' | 'failed'; done: number; total: number } | null;
  }[];
  ai: boolean;
  chunkCount: number; solCount: number; reports: number;
  pendingListings: { id: string; title: string; seller: string; brand: string; model: string }[];
}

export interface ImagePayload { data: string; mediaType: 'image/jpeg'; uri: string }
