export type DraftStatus =
  | 'uploading'
  | 'analyzing'
  | 'ready'
  | 'publishing'
  | 'error'
  | 'published';

export type DraftVertical =
  | 'tires'
  | 'wheels_rims'
  | 'complete_wheels'
  | 'auto_parts'
  | 'electronics'
  | 'tools'
  | 'general';

export type GradingGrade = 'A' | 'B' | 'C';

export type ParameterConfidence = 'verified' | 'estimated' | 'missing';

export interface DraftParameterValue {
  value: string | number | null;
  confidence: ParameterConfidence;
  label?: string;
}

export type DraftParametersMap = Record<string, DraftParameterValue>;

export interface PriceComparable {
  title: string;
  price: number;
  is_own?: boolean;
}

export interface OfferDraft {
  id: string;
  user_id: string;
  bb_email: string;
  batch_id: string | null;
  status: DraftStatus;
  images: string[];
  voice_transcript: string | null;
  vertical: DraftVertical | string | null;
  grading_grade: GradingGrade | null;
  grading_label: string | null;
  condition_notes: string | null;
  parameters: DraftParametersMap;
  needs_check: string[];
  title: string | null;
  description: string | null;
  price: number | null;
  price_unit: 'set' | 'piece' | 'agreement';
  price_agreement: boolean;
  price_comparables: PriceComparable[];
  category_id: number | null;
  marketplace: string[];
  location: string | null;
  zipcode: string | null;
  autorenew_freq: string;
  error_message: string | null;
  published_offer_bb_id: string | null;
  created_at: string;
  updated_at: string;
}

export const BAZOS_TITLE_MAX_LEN = 60;

export const VERTICAL_LABELS: Record<string, string> = {
  tires: 'Pneumatiky',
  wheels_rims: 'Disky / Kola',
  complete_wheels: 'Kompletní kola',
  auto_parts: 'Autodíly',
  electronics: 'Elektronika',
  tools: 'Nářadí a dílna',
  general: 'Ostatní zboží',
};

export const PARAMETER_LABELS: Record<string, string> = {
  brand: 'Značka',
  model: 'Model',
  size: 'Rozměr pneu',
  season: 'Sezóna',
  tread_depth_mm: 'Vzorek (mm)',
  speed_load_index: 'Index',
  dot: 'DOT / Rok',
  quantity: 'Počet kusů',
  rim_type: 'Typ disku',
  pcd: 'Rozteč',
  rim_size: 'Průměr',
  width_et: 'Šířka / ET',
  center_bore: 'Středová díra',
  part_name: 'Název dílu',
  car_brand: 'Značka vozu',
  car_model: 'Model vozu',
  oem_code: 'OEM kód',
  placement: 'Umístění',
  condition: 'Stav',
  color: 'Barva',
  capacity: 'Kapacita / Výkon',
  price: 'Cena',
};

const DEFAULT_R2_PUBLIC_URL = 'https://pub-d4238224a90a49f98bf05b686985171f.r2.dev';

export function getAllowedR2Origin(): string {
  const raw = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || DEFAULT_R2_PUBLIC_URL)
    .trim()
    .replace(/\/+$/, '');
  try {
    return new URL(raw).origin;
  } catch {
    return DEFAULT_R2_PUBLIC_URL;
  }
}

/**
 * Strict SSRF guard: only allows image URLs pointing to our Cloudflare R2 storage
 * (either absolute https://*.r2.dev / NEXT_PUBLIC_R2_PUBLIC_URL or relative /r2/...).
 * Returns normalized absolute HTTPS R2 URL, or null if disallowed.
 */
export function normalizeAllowedR2ImageUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const r2Origin = getAllowedR2Origin();

  if (trimmed.startsWith('/r2/')) {
    const pathPart = trimmed.replace(/^\/+r2\/+/, '');
    if (!pathPart || pathPart.includes('..')) return null;
    return `${r2Origin}/${pathPart}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const allowedHost = new URL(r2Origin).hostname.toLowerCase();

    if (host === allowedHost || host.endsWith('.r2.dev')) {
      return parsed.toString();
    }

    // Same-origin /r2/... absolute URLs (e.g. https://app.sellin.cz/r2/...)
    if (
      (host === 'sellin.cz' ||
        host.endsWith('.sellin.cz') ||
        host === 'prodejomat.cz' ||
        host.endsWith('.prodejomat.cz')) &&
      parsed.pathname.startsWith('/r2/')
    ) {
      const pathPart = parsed.pathname.replace(/^\/+r2\/+/, '');
      if (!pathPart || pathPart.includes('..')) return null;
      return `${r2Origin}/${pathPart}`;
    }

    return null;
  } catch {
    return null;
  }
}

export function sanitizeImageUrlList(rawImages: unknown, maxCount = 20): string[] {
  if (!Array.isArray(rawImages)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of rawImages) {
    const raw =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && 'url' in item
          ? (item as { url?: unknown }).url
          : null;
    const normalized = normalizeAllowedR2ImageUrl(raw);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
      if (result.length >= maxCount) break;
    }
  }
  return result;
}

/**
 * Removes emojis / non-BMP symbols that Bazoš rejects in listing titles
 * and clamps length to 60 characters.
 */
export function sanitizeBazosTitle(raw: string): string {
  const stripped = raw
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, '')
    .replace(/[★☆✓✔✕✖•●◆◇▶◀⚡🔥✅⚠️📦📸🚀]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.slice(0, BAZOS_TITLE_MAX_LEN).trim();
}

export function normalizeDraftRow(row: Record<string, unknown>): OfferDraft {
  const images = Array.isArray(row.images)
    ? row.images.filter((x): x is string => typeof x === 'string')
    : [];
  const needsCheck = Array.isArray(row.needs_check)
    ? row.needs_check.filter((x): x is string => typeof x === 'string')
    : [];
  const marketplace = Array.isArray(row.marketplace)
    ? row.marketplace.filter((x): x is string => typeof x === 'string')
    : [];
  const priceComparables = Array.isArray(row.price_comparables)
    ? (row.price_comparables as PriceComparable[]).filter(
        (c) => c && typeof c.title === 'string' && typeof c.price === 'number'
      )
    : [];
  const parameters =
    row.parameters && typeof row.parameters === 'object' && !Array.isArray(row.parameters)
      ? (row.parameters as DraftParametersMap)
      : {};

  const gradeRaw = typeof row.grading_grade === 'string' ? row.grading_grade.toUpperCase() : null;
  const grading_grade: GradingGrade | null =
    gradeRaw === 'A' || gradeRaw === 'B' || gradeRaw === 'C' ? gradeRaw : null;

  const priceUnitRaw = typeof row.price_unit === 'string' ? row.price_unit : 'set';
  const price_unit: 'set' | 'piece' | 'agreement' =
    priceUnitRaw === 'piece' || priceUnitRaw === 'agreement' ? priceUnitRaw : 'set';

  return {
    id: String(row.id),
    user_id: String(row.user_id),
    bb_email: String(row.bb_email || ''),
    batch_id: typeof row.batch_id === 'string' ? row.batch_id : null,
    status: (typeof row.status === 'string' ? row.status : 'analyzing') as DraftStatus,
    images,
    voice_transcript: typeof row.voice_transcript === 'string' ? row.voice_transcript : null,
    vertical: typeof row.vertical === 'string' ? row.vertical : null,
    grading_grade,
    grading_label: typeof row.grading_label === 'string' ? row.grading_label : null,
    condition_notes: typeof row.condition_notes === 'string' ? row.condition_notes : null,
    parameters,
    needs_check: needsCheck,
    title: typeof row.title === 'string' ? row.title : null,
    description: typeof row.description === 'string' ? row.description : null,
    price: typeof row.price === 'number' && Number.isFinite(row.price) ? row.price : null,
    price_unit,
    price_agreement: Boolean(row.price_agreement),
    price_comparables: priceComparables,
    category_id: typeof row.category_id === 'number' ? row.category_id : null,
    marketplace,
    location: typeof row.location === 'string' ? row.location : null,
    zipcode: typeof row.zipcode === 'string' ? row.zipcode : null,
    autorenew_freq:
      typeof row.autorenew_freq === 'string' && row.autorenew_freq.trim()
        ? row.autorenew_freq
        : 'Neobnovovat',
    error_message: typeof row.error_message === 'string' ? row.error_message : null,
    published_offer_bb_id:
      typeof row.published_offer_bb_id === 'string' ? row.published_offer_bb_id : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}
