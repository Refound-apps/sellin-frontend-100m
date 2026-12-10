import { NextRequest, NextResponse } from 'next/server';
import {
  collectStoredImages,
  createPublicSupabaseClient,
  queryShopOfferById,
} from '@/lib/supabase/directQueries';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const numericId = parseInt(id, 10);
    if (!Number.isFinite(numericId) || numericId <= 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const supabase = createPublicSupabaseClient();
    const offer = await queryShopOfferById(supabase, numericId);

    if (!offer) {
      return NextResponse.json({ success: true, data: [] });
    }

    const images = collectStoredImages(offer as unknown as Record<string, unknown>);
    return NextResponse.json({
      success: true,
      data: images,
    });
  } catch (err: unknown) {
    console.error('Error fetching images for offer:', err);
    return NextResponse.json(
      { success: false, error: 'Nepodařilo se načíst obrázky nabídky.', data: [] },
      { status: 500 }
    );
  }
}
