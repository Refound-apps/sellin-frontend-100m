import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { constrainEmailsToAllowed, resolveCallerOfferScope } from '@/lib/offerScope';
import { queryAppOffers } from '@/lib/supabase/directQueries';

export const dynamic = 'force-dynamic';

function parseEmailList(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => e.toLowerCase().trim())
    .filter(Boolean);
}

/**
 * GET /api/offers
 * - Seller: always scoped to own accounts + sbazar-linked subaccounts
 * - Admin: all offers (optional emails / exact_bb_email filter)
 */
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

    const { isAdmin, allowedEmails } = await resolveCallerOfferScope(supabase, user);
    const { searchParams } = new URL(request.url);

    const requestedEmails = parseEmailList(
      searchParams.get('emails') || searchParams.get('email')
    );
    const exactRaw =
      searchParams.get('exact_bb_email') ||
      (searchParams.get('exact') === 'true' || searchParams.get('exact') === '1'
        ? searchParams.get('emails')
        : null);
    const requestedExact = parseEmailList(exactRaw);

    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10) || 50, 1), 100);
    const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10) || 0, 0);
    const search = searchParams.get('search')?.trim() || null;

    let emails: string[] | null = null;
    let exactEmails: string[] | null = null;

    if (isAdmin) {
      if (requestedExact.length > 0) {
        exactEmails = requestedExact;
      } else if (requestedEmails.length > 0) {
        emails = requestedEmails;
      }
    } else {
      if (allowedEmails.length === 0) {
        return NextResponse.json({
          success: true,
          data: [],
          total: 0,
          limit,
          offset,
        });
      }

      if (requestedExact.length > 0) {
        const exact = constrainEmailsToAllowed(requestedExact, allowedEmails);
        if (exact.length === 0) {
          return NextResponse.json({
            success: true,
            data: [],
            total: 0,
            limit,
            offset,
          });
        }
        exactEmails = exact;
      } else {
        const scoped = constrainEmailsToAllowed(requestedEmails, allowedEmails);
        if (scoped.length === 0) {
          return NextResponse.json({
            success: true,
            data: [],
            total: 0,
            limit,
            offset,
          });
        }
        emails = scoped;
      }
    }

    const result = await queryAppOffers(supabase, {
      limit,
      offset,
      search,
      emails,
      exact_bb_email: exactEmails,
    });

    return NextResponse.json({
      success: true,
      data: result.data,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  } catch (err: unknown) {
    console.error('Error fetching offers from Supabase:', err);
    return NextResponse.json(
      { success: false, error: 'Nepodařilo se načíst inzeráty.' },
      { status: 500 }
    );
  }
}
