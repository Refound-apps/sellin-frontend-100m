import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { Database, Json } from '@/lib/database.types';
import { resolveCallerOfferScope } from '@/lib/offerScope';
import { normalizeDraftRow, sanitizeImageUrlList } from '@/lib/quickCreate';

export const dynamic = 'force-dynamic';

type OfferDraftInsert = Database['public']['Tables']['offer_drafts']['Insert'];

const ACTIVE_STATUSES = ['uploading', 'analyzing', 'ready', 'publishing', 'error'];

async function canUseBbEmail(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bbEmail: string,
  isAdmin: boolean,
  allowedEmails: string[]
): Promise<boolean> {
  if (isAdmin) return true;
  if (allowedEmails.includes(bbEmail)) return true;

  const { data } = await supabase
    .from('credential_pg')
    .select('id')
    .ilike('email', bbEmail)
    .limit(1);

  return Boolean(data && data.length > 0);
}

/** GET /api/drafts — list active (non-published) drafts for caller */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const { isAdmin } = await resolveCallerOfferScope(supabase, user);
    const { searchParams } = new URL(request.url);
    const bbEmail = searchParams.get('bb_email')?.toLowerCase().trim() || '';
    const batchId = searchParams.get('batch_id')?.trim() || '';
    const includePublished = searchParams.get('include_published') === '1';

    let query = supabase
      .from('offer_drafts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (!includePublished) {
      query = query.in('status', ACTIVE_STATUSES);
    }

    if (!isAdmin) {
      query = query.eq('user_id', user.id);
    } else if (!bbEmail) {
      // Admin without bb_email filter still defaults to own created drafts so feed stays clean
      query = query.eq('user_id', user.id);
    }

    if (bbEmail) {
      query = query.ilike('bb_email', bbEmail);
    }
    if (batchId) {
      query = query.eq('batch_id', batchId);
    }

    const { data, error } = await query;
    if (error) {
      console.error('[GET /api/drafts] DB error:', error);
      return NextResponse.json(
        { success: false, error: 'Nepodařilo se načíst rozpracované koncepty.' },
        { status: 500 }
      );
    }

    const drafts = (data || []).map((row) =>
      normalizeDraftRow(row as unknown as Record<string, unknown>)
    );

    return NextResponse.json({
      success: true,
      drafts,
      count: drafts.length,
    });
  } catch (err: unknown) {
    console.error('[GET /api/drafts] Unexpected error:', err);
    return NextResponse.json(
      { success: false, error: 'Chyba při načítání konceptů.' },
      { status: 500 }
    );
  }
}

/** POST /api/drafts — create a new persistent draft immediately after R2 upload */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const { isAdmin, allowedEmails } = await resolveCallerOfferScope(supabase, user);
    const body = await request.json().catch(() => null);

    const bbEmail = String(body?.bb_email || '')
      .toLowerCase()
      .trim();
    if (!bbEmail) {
      return NextResponse.json(
        { success: false, error: 'Chybí e-mail účtu prodejce (bb_email).' },
        { status: 400 }
      );
    }

    const allowed = await canUseBbEmail(supabase, bbEmail, isAdmin, allowedEmails);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: 'Nemůžete vytvořit koncept pro cizí účet.' },
        { status: 403 }
      );
    }

    const images = sanitizeImageUrlList(body?.images, 20);
    if (images.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Chybí platné R2 URL fotografií.' },
        { status: 400 }
      );
    }

    // Load defaults from seller's credential + offer_templates
    const scopedName = `bb:${bbEmail}`;
    const [credRes, tplRes] = await Promise.all([
      supabase
        .from('credential_pg')
        .select('location, zipcode')
        .ilike('email', bbEmail)
        .limit(1)
        .maybeSingle(),
      supabase
        .from('offer_templates')
        .select('name, payload')
        .eq('user_id', user.id)
        .in('name', [scopedName, 'default']),
    ]);

    const templates = tplRes.data || [];
    const matchedTemplate =
      templates.find((t) => t.name === scopedName) ||
      templates.find((t) => t.name === 'default') ||
      null;
    const tplPayload =
      matchedTemplate?.payload && typeof matchedTemplate.payload === 'object'
        ? (matchedTemplate.payload as Record<string, unknown>)
        : {};

    const defaultMarketplace = Array.isArray(body?.marketplace)
      ? body.marketplace.filter((m: unknown): m is string => typeof m === 'string')
      : Array.isArray(tplPayload.marketplace) && tplPayload.marketplace.length > 0
        ? tplPayload.marketplace.filter((m: unknown): m is string => typeof m === 'string')
        : ['Bazoš', 'Sbazar', 'E-shop'];

    const defaultLocation =
      (typeof body?.location === 'string' && body.location.trim()) ||
      credRes.data?.location ||
      (typeof tplPayload.location === 'string' && tplPayload.location.trim()) ||
      'Praha';

    const defaultZipcode =
      (typeof body?.zipcode === 'string' && body.zipcode.trim()) ||
      (credRes.data?.zipcode ? String(credRes.data.zipcode) : null) ||
      (tplPayload.zipcode != null ? String(tplPayload.zipcode) : '11000');

    const defaultAutorenew =
      (typeof body?.autorenew_freq === 'string' && body.autorenew_freq.trim()) ||
      (typeof tplPayload.autorenew_freq === 'string' && tplPayload.autorenew_freq.trim()) ||
      'Neobnovovat';

    const insertRow: OfferDraftInsert = {
      user_id: user.id,
      bb_email: bbEmail,
      batch_id: typeof body?.batch_id === 'string' ? body.batch_id.trim() || null : null,
      status: 'analyzing',
      images: images as unknown as Json,
      marketplace: defaultMarketplace as unknown as Json,
      location: defaultLocation,
      zipcode: defaultZipcode,
      autorenew_freq: defaultAutorenew,
    };

    const { data: created, error: insertErr } = await supabase
      .from('offer_drafts')
      .insert(insertRow)
      .select('*')
      .single();

    if (insertErr || !created) {
      console.error('[POST /api/drafts] Insert error:', insertErr);
      return NextResponse.json(
        { success: false, error: 'Nepodařilo se uložit koncept do databáze.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        draft: normalizeDraftRow(created as unknown as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error('[POST /api/drafts] Unexpected error:', err);
    return NextResponse.json(
      { success: false, error: 'Chyba při vytváření konceptu.' },
      { status: 500 }
    );
  }
}
