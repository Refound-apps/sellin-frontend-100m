import { createClient as createJsClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import type { Offer, OfferDetail, ShopOffer } from '@/lib/types';

const R2_PUBLIC_URL = (
  process.env.R2_PUBLIC_URL || 'https://pub-d4238224a90a49f98bf05b686985171f.r2.dev'
).replace(/\/+$/, '');

const MINIO_BASE_URL = (
  process.env.MINIO_BASE_URL || 'http://46.36.36.196:9000'
).replace(/\/+$/, '');

/** Stateless public Supabase client for storefront catalog queries (no cookies required). */
export function createPublicSupabaseClient(): SupabaseClient<Database> {
  return createJsClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}

/**
 * Resolve image URL for browser display.
 * Mirrors backend/ts/services/r2.ts resolveImageUrl exactly.
 */
export function resolveImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('/r2/')) {
    return `${R2_PUBLIC_URL}/${trimmed.replace(/^\/+r2\/?/, '')}`;
  }
  const doubleR2 = trimmed.match(/^https?:\/\/[^/]+\/r2\/(.+)$/i);
  if (doubleR2) {
    return `${R2_PUBLIC_URL}/${doubleR2[1]}`;
  }
  if (trimmed.startsWith('/')) {
    return `${R2_PUBLIC_URL}${trimmed}`;
  }
  if (trimmed.startsWith(MINIO_BASE_URL) || trimmed.includes('46.36.36.196:9000')) {
    const idx = trimmed.indexOf('/prod-budi-app-assets/');
    if (idx !== -1) return `${R2_PUBLIC_URL}${trimmed.slice(idx)}`;
  }
  return trimmed;
}

const IMAGE_KEYS = [
  'preview_image',
  'image2',
  'image3',
  'image4',
  'image5',
  'image6',
  'image7',
  'image8',
  'image9',
  'image10',
  'image11',
  'image12',
  'image13',
  'image14',
  'image15',
  'image16',
  'image17',
  'image18',
  'image19',
  'image20',
] as const;

export function normalizeOfferImages<T extends Record<string, unknown>>(offer: T): T {
  const out: Record<string, unknown> = { ...offer };
  for (const key of IMAGE_KEYS) {
    out[key] = resolveImageUrl(offer[key] as string | null | undefined);
  }
  return out as T;
}

export function collectStoredImages(offer: Record<string, unknown>): string[] {
  const images: string[] = [];
  for (const key of IMAGE_KEYS) {
    const raw = offer[key];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const full = resolveImageUrl(raw.trim());
    if (full && !images.includes(full)) {
      images.push(full);
    }
  }
  return images;
}

/**
 * Split free-text offer search into AND tokens.
 * Mirrors backend/ts/repository/postgres.ts expandOfferSearchTokens exactly.
 */
export function expandOfferSearchTokens(raw: string): string[] {
  let s = raw.trim();
  if (!s) return [];

  const tokens: string[] = [];

  // PCD: 5x100 / 5 x 112 / 5×100
  s = s.replace(/(\d)\s*[x×]\s*(\d{2,3})/gi, (_m, a, b) => {
    tokens.push(`${a}x${b}`);
    return ' ';
  });

  // ET: et 40 / ET40 / ET=40 / ET:40
  s = s.replace(/\bet\s*[=:]?\s*(\d{1,3})\b/gi, (_m, n) => {
    tokens.push(`ET${n}`);
    return ' ';
  });

  // Rim: R18 / R 18
  s = s.replace(/\br\s*(1[4-9]|2[0-1])\b/gi, (_m, n) => {
    tokens.push(`R${n}`);
    return ' ';
  });

  for (const part of s.split(/[\s,;|/]+/)) {
    const t = part.trim();
    if (t.length >= 2) tokens.push(t);
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= 8) break;
  }

  if (out.length === 0 && raw.trim()) {
    out.push(raw.trim());
  }
  return out;
}

/**
 * Phone digit fallback only when the whole query looks like a phone number.
 * Mirrors backend/ts/repository/postgres.ts getLatestOffers.
 */
export function extractPhoneSearchDigits(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('420') && digits.length > 3) {
    digits = digits.slice(3);
  }
  const compact = trimmed.replace(/\s+/g, '');
  const mostlyPhone =
    digits.length >= 6 && digits.length >= Math.ceil(compact.length * 0.7);
  return mostlyPhone ? digits : null;
}

/**
 * Expand a transactions search string into match tokens.
 * Mirrors backend/ts/repository/postgres.ts expandTransactionSearchTokens exactly.
 */
export function expandTransactionSearchTokens(raw: string): string[] {
  const s = raw.trim();
  if (!s) return [];

  const tokens = new Set<string>();
  tokens.add(s);

  const addId = (id: string | undefined | null) => {
    if (id && /^\d{5,}$/.test(id)) tokens.add(id);
  };

  for (const m of s.matchAll(/\/inzerat\/(\d{5,})/gi)) addId(m[1]);
  for (const m of s.matchAll(/[?&](?:id|offer_id)=(\d{5,})/gi)) addId(m[1]);
  for (const m of s.matchAll(/facebook\.com\/marketplace\/item\/(\d{5,})/gi)) addId(m[1]);

  const looksLikeUrl =
    /^https?:\/\//i.test(s) ||
    /\b(?:bazos\.(?:cz|sk)|sbazar\.cz|facebook\.com)\b/i.test(s);

  if (looksLikeUrl) {
    try {
      const href = /^https?:\/\//i.test(s) ? s : `https://${s}`;
      const url = new URL(href);
      const pathNoSlash = url.pathname.replace(/\/+$/, '');
      const pathNoPhp = pathNoSlash.replace(/\.php$/i, '');
      const pathWithPhp = pathNoPhp.endsWith('.php') ? pathNoPhp : `${pathNoPhp}.php`;

      tokens.add(`${url.origin}${pathNoSlash}`);
      tokens.add(`${url.origin}${pathNoPhp}`);
      tokens.add(`${url.origin}${pathWithPhp}`);
      tokens.add(pathNoSlash);
      tokens.add(pathNoPhp);

      const segments = pathNoPhp.split('/').filter(Boolean);
      for (const seg of segments) {
        addId(seg);
        const sbazarId = seg.match(/^(\d{5,})(?:-|$)/)?.[1];
        addId(sbazarId);
      }
    } catch {
      // keep raw + regex-extracted IDs
    }
  }

  return [...tokens].filter((t) => t.length >= 3).slice(0, 12);
}

export async function queryAppOffers(
  supabase: SupabaseClient<Database>,
  params: {
    limit: number;
    offset: number;
    search?: string | null;
    emails?: string[] | null;
    exact_bb_email?: string[] | null;
  }
): Promise<{ data: Offer[]; total: number; limit: number; offset: number }> {
  const searchStr = params.search?.trim() || '';
  const tokens = searchStr ? expandOfferSearchTokens(searchStr) : null;
  const phoneDigits = searchStr ? extractPhoneSearchDigits(searchStr) : null;

  const { data: rpcData, error } = await supabase.rpc('get_app_offers', {
    p_limit: params.limit,
    p_offset: params.offset,
    p_search_tokens: tokens && tokens.length > 0 ? tokens : null,
    p_phone_digits: phoneDigits,
    p_emails: params.emails && params.emails.length > 0 ? params.emails : null,
    p_exact_bb_email:
      params.exact_bb_email && params.exact_bb_email.length > 0
        ? params.exact_bb_email
        : null,
  });

  if (error) {
    throw new Error(error.message);
  }

  const payload = (rpcData || {}) as { data?: Record<string, unknown>[]; total?: number };
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const offers = rows.map((row) => normalizeOfferImages(row) as unknown as Offer);
  const total = Number(payload.total ?? 0);

  return {
    data: offers,
    total,
    limit: params.limit,
    offset: params.offset,
  };
}

export async function queryAppOfferById(
  supabase: SupabaseClient<Database>,
  id: number
): Promise<{ found: boolean; forbidden: boolean; data: Offer | null }> {
  if (!Number.isFinite(id) || id <= 0) {
    return { found: false, forbidden: false, data: null };
  }

  const { data: rpcData, error } = await supabase.rpc('get_app_offer_by_id', {
    p_id: Math.trunc(id),
  });

  if (error) {
    throw new Error(error.message);
  }

  const payload = (rpcData || {}) as {
    found?: boolean;
    forbidden?: boolean;
    data?: Record<string, unknown> | null;
  };

  if (!payload.found) {
    return { found: false, forbidden: false, data: null };
  }
  if (payload.forbidden) {
    return { found: true, forbidden: true, data: null };
  }

  const offer = payload.data
    ? (normalizeOfferImages(payload.data) as unknown as Offer)
    : null;

  return {
    found: true,
    forbidden: false,
    data: offer,
  };
}

export async function queryAppOfferDetails(
  supabase: SupabaseClient<Database>,
  bbOfferId: string
): Promise<{ forbidden: boolean; data: OfferDetail[] }> {
  const { data: rpcData, error } = await supabase.rpc('get_app_offer_details', {
    p_bb_offer_id: bbOfferId,
  });

  if (error) {
    throw new Error(error.message);
  }

  const payload = (rpcData || {}) as {
    forbidden?: boolean;
    data?: Record<string, unknown>[];
  };

  if (payload.forbidden) {
    return { forbidden: true, data: [] };
  }

  const rows = Array.isArray(payload.data) ? payload.data : [];
  const details = rows.map((row) => {
    const autoId = Number(row.id ?? row['auto id'] ?? row.auto_id ?? 0);
    return {
      ...row,
      id: Number.isFinite(autoId) && autoId > 0 ? autoId : row.id,
      'auto id':
        row['auto id'] ?? (Number.isFinite(autoId) && autoId > 0 ? autoId : undefined),
    } as unknown as OfferDetail;
  });

  return { forbidden: false, data: details };
}

export async function queryShopOffers(
  supabase: SupabaseClient<Database>,
  params: {
    emails: string[];
    limit?: number;
    offset?: number;
    search?: string | null;
    type?: string | null;
    season?: string | null;
    width?: string | null;
    profile?: string | null;
    rim?: string | null;
    brand?: string | null;
    pcd?: string | null;
    sort?: string | null;
  }
): Promise<{ data: ShopOffer[]; total: number; limit: number; offset: number }> {
  const limit = Math.min(Math.max(params.limit ?? 24, 1), 200);
  const offset = Math.max(params.offset ?? 0, 0);
  const cleanEmails = (params.emails || [])
    .map((e) => e.toLowerCase().trim())
    .filter(Boolean);

  if (cleanEmails.length === 0) {
    return { data: [], total: 0, limit, offset };
  }

  const searchStr = params.search?.trim() || '';
  const tokens = searchStr ? expandOfferSearchTokens(searchStr) : null;

  const { data: rpcData, error } = await supabase.rpc('get_shop_offers', {
    p_emails: cleanEmails,
    p_limit: limit,
    p_offset: offset,
    p_search_tokens: tokens && tokens.length > 0 ? tokens : null,
    p_type: params.type || null,
    p_season: params.season || null,
    p_width: params.width || null,
    p_profile: params.profile || null,
    p_rim: params.rim || null,
    p_brand: params.brand || null,
    p_pcd: params.pcd || null,
    p_sort: params.sort || 'newest',
  });

  if (error) {
    throw new Error(error.message);
  }

  const payload = (rpcData || {}) as { data?: Record<string, unknown>[]; total?: number };
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const offers = rows.map((row) => normalizeOfferImages(row) as unknown as ShopOffer);
  const total = Number(payload.total ?? 0);

  return { data: offers, total, limit, offset };
}

export async function queryShopOfferById(
  supabase: SupabaseClient<Database>,
  id: number
): Promise<ShopOffer | null> {
  if (!Number.isFinite(id) || id <= 0) return null;

  const { data: rpcData, error } = await supabase.rpc('get_shop_offer_by_id', {
    p_id: Math.trunc(id),
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!rpcData || typeof rpcData !== 'object') return null;
  return normalizeOfferImages(rpcData as Record<string, unknown>) as unknown as ShopOffer;
}

export async function queryAdminTransactions(
  supabase: SupabaseClient<Database>,
  params: {
    limit?: number;
    offset?: number;
    search?: string | null;
    marketplace?: string | null;
    condition?: string | null;
    autorenew?: string | null;
  }
): Promise<{
  data: OfferDetail[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    total: number;
    success: number;
    errors: number;
    autorenewActive: number;
  };
}> {
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
  const offset = Math.max(params.offset ?? 0, 0);
  const searchStr = params.search?.trim() || '';
  const tokens = searchStr ? expandTransactionSearchTokens(searchStr) : null;

  const { data: rpcData, error } = await supabase.rpc('get_admin_transactions', {
    p_limit: limit,
    p_offset: offset,
    p_search_tokens: tokens && tokens.length > 0 ? tokens : null,
    p_marketplace: params.marketplace || null,
    p_condition: params.condition || null,
    p_autorenew: params.autorenew || null,
  });

  if (error) {
    throw new Error(error.message);
  }

  const payload = (rpcData || {}) as {
    data?: Record<string, unknown>[];
    total?: number;
    limit?: number;
    offset?: number;
    stats?: {
      total?: number;
      success?: number;
      errors?: number;
      autorenewActive?: number;
    };
  };

  const rows = (Array.isArray(payload.data) ? payload.data : []).map((row) => ({
    ...row,
    offer_image: resolveImageUrl(row.offer_image as string | null | undefined) ?? null,
  })) as unknown as OfferDetail[];

  return {
    data: rows,
    total: Number(payload.total ?? 0),
    limit: Number(payload.limit ?? limit),
    offset: Number(payload.offset ?? offset),
    stats: {
      total: Number(payload.stats?.total ?? 0),
      success: Number(payload.stats?.success ?? 0),
      errors: Number(payload.stats?.errors ?? 0),
      autorenewActive: Number(payload.stats?.autorenewActive ?? 0),
    },
  };
}
