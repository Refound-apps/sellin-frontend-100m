import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { Database, Json } from '@/lib/database.types';
import {
  normalizeDraftRow,
  sanitizeBazosTitle,
  sanitizeImageUrlList,
} from '@/lib/quickCreate';

export const dynamic = 'force-dynamic';

type OfferDraftUpdate = Database['public']['Tables']['offer_drafts']['Update'];

/** GET /api/drafts/[id] — fetch single draft */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('offer_drafts')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ success: false, error: 'Koncept nebyl nalezen.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      draft: normalizeDraftRow(data as unknown as Record<string, unknown>),
    });
  } catch (err: unknown) {
    console.error('[GET /api/drafts/[id]] error:', err);
    return NextResponse.json({ success: false, error: 'Chyba při načítání konceptu.' }, { status: 500 });
  }
}

/** PATCH /api/drafts/[id] — inline edit of draft fields */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Neplatná data.' }, { status: 400 });
    }

    const updates: OfferDraftUpdate = {};

    if (typeof body.title === 'string') {
      updates.title = sanitizeBazosTitle(body.title);
    }
    if (typeof body.description === 'string') {
      updates.description = body.description;
    }
    if (body.price === null || body.price === '') {
      updates.price = null;
    } else if (body.price !== undefined) {
      const parsed = Number(body.price);
      if (Number.isFinite(parsed) && parsed >= 0) {
        updates.price = Math.round(parsed);
      }
    }
    if (
      body.price_unit === 'set' ||
      body.price_unit === 'piece' ||
      body.price_unit === 'agreement'
    ) {
      updates.price_unit = body.price_unit;
      if (body.price_unit === 'agreement') {
        updates.price_agreement = true;
      }
    }
    if (typeof body.price_agreement === 'boolean') {
      updates.price_agreement = body.price_agreement;
    }
    if (typeof body.category_id === 'number' && Number.isInteger(body.category_id)) {
      updates.category_id = body.category_id;
    }
    if (Array.isArray(body.marketplace)) {
      updates.marketplace = body.marketplace.filter(
        (m: unknown): m is string => typeof m === 'string' && m.trim().length > 0
      ) as unknown as Json;
    }
    if (typeof body.location === 'string') {
      updates.location = body.location.trim();
    }
    if (typeof body.zipcode === 'string') {
      updates.zipcode = body.zipcode.trim();
    }
    if (typeof body.autorenew_freq === 'string') {
      updates.autorenew_freq = body.autorenew_freq.trim() || 'Neobnovovat';
    }
    if (body.parameters && typeof body.parameters === 'object' && !Array.isArray(body.parameters)) {
      updates.parameters = body.parameters as unknown as Json;
    }
    if (Array.isArray(body.needs_check)) {
      updates.needs_check = body.needs_check.filter(
        (k: unknown): k is string => typeof k === 'string'
      ) as unknown as Json;
    }
    if (body.grading_grade === 'A' || body.grading_grade === 'B' || body.grading_grade === 'C') {
      updates.grading_grade = body.grading_grade;
    }
    if (typeof body.grading_label === 'string') {
      updates.grading_label = body.grading_label.trim();
    }
    if (Array.isArray(body.images)) {
      const sanitized = sanitizeImageUrlList(body.images, 20);
      if (sanitized.length > 0) {
        updates.images = sanitized as unknown as Json;
      }
    }
    if (
      body.status === 'published' ||
      body.status === 'ready' ||
      body.status === 'error'
    ) {
      updates.status = body.status;
    }
    if (typeof body.published_offer_bb_id === 'string') {
      updates.published_offer_bb_id = body.published_offer_bb_id;
    }
    if (typeof body.error_message === 'string' || body.error_message === null) {
      updates.error_message = body.error_message;
    }

    const { data, error } = await supabase
      .from('offer_drafts')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error || !data) {
      console.error('[PATCH /api/drafts/[id]] error:', error);
      return NextResponse.json(
        { success: false, error: 'Nepodařilo se uložit změny konceptu.' },
        { status: error ? 500 : 404 }
      );
    }

    return NextResponse.json({
      success: true,
      draft: normalizeDraftRow(data as unknown as Record<string, unknown>),
    });
  } catch (err: unknown) {
    console.error('[PATCH /api/drafts/[id]] unexpected error:', err);
    return NextResponse.json({ success: false, error: 'Chyba při ukládání konceptu.' }, { status: 500 });
  }
}

/** DELETE /api/drafts/[id] — delete a draft */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const { error } = await supabase.from('offer_drafts').delete().eq('id', id);
    if (error) {
      console.error('[DELETE /api/drafts/[id]] error:', error);
      return NextResponse.json({ success: false, error: 'Nepodařilo se smazat koncept.' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('[DELETE /api/drafts/[id]] unexpected error:', err);
    return NextResponse.json({ success: false, error: 'Chyba při mazání konceptu.' }, { status: 500 });
  }
}
