import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** GET /api/categories — logged-in sellers (create form). */
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('offer_category')
      .select('id, bazos, sbazar, facebook, bazossk')
      .order('id', { ascending: true });

    if (error) {
      console.error('GET /api/categories Supabase error:', error);
      return NextResponse.json(
        { success: false, error: 'Nepodařilo se načíst kategorie.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: data || [],
    });
  } catch (err: unknown) {
    console.error('GET /api/categories error:', err);
    return NextResponse.json(
      { success: false, error: 'Nepodařilo se načíst kategorie.' },
      { status: 500 }
    );
  }
}
