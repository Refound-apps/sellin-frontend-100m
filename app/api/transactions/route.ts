import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveCallerOfferScope } from '@/lib/offerScope';
import { queryAdminTransactions } from '@/lib/supabase/directQueries';

export const dynamic = 'force-dynamic';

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
    if (!isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Přístup odepřen: vyžaduje roli administrátora' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '50', 10) || 50;
    const offset = parseInt(searchParams.get('offset') || '0', 10) || 0;

    const result = await queryAdminTransactions(supabase, {
      limit,
      offset,
      search: searchParams.get('search'),
      marketplace: searchParams.get('marketplace'),
      condition: searchParams.get('condition'),
      autorenew: searchParams.get('autorenew'),
    });

    return NextResponse.json({
      success: true,
      data: result.data,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      stats: result.stats,
    });
  } catch (err: unknown) {
    console.error('Error fetching transactions from Supabase:', err);
    return NextResponse.json(
      { success: false, error: 'Nepodařilo se načíst transakce.' },
      { status: 500 }
    );
  }
}
