import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { queryAppOfferDetails } from '@/lib/supabase/directQueries';

export const dynamic = 'force-dynamic';

/**
 * GET /api/offers/:bbOfferId/details — marketplace detail rows for an offer.
 * Auth required; sellers only for their own / subaccount offers (enforced in DB RPC).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: bbOfferId } = await params;
    if (!bbOfferId) {
      return NextResponse.json({ success: false, error: 'Chybí ID nabídky' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const result = await queryAppOfferDetails(supabase, bbOfferId);
    if (result.forbidden) {
      return NextResponse.json(
        { success: false, error: 'Nemáte přístup k této nabídce' },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, data: result.data });
  } catch (err: unknown) {
    console.error('GET /api/offers/[id]/details error:', err);
    return NextResponse.json(
      { success: false, error: 'Nepodařilo se načíst detaily nabídky.' },
      { status: 500 }
    );
  }
}
