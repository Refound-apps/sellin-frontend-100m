import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { backendFetch } from '@/lib/backend';
import type { Database } from '@/lib/database.types';
import { resolveCallerOfferScope } from '@/lib/offerScope';
import {
  normalizeDraftRow,
  sanitizeBazosTitle,
  sanitizeImageUrlList,
} from '@/lib/quickCreate';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type OfferDraftUpdate = Database['public']['Tables']['offer_drafts']['Update'];

/**
 * POST /api/drafts/[id]/publish
 * Atomically transitions draft ready -> publishing -> published so double-clicks
 * or concurrent bulk publish requests can never create duplicate listings.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const rawDelay = Number(body?.run_after_delay_sec);
    const runAfterDelaySec =
      Number.isFinite(rawDelay) && rawDelay > 0 ? Math.min(Math.round(rawDelay), 3600) : 0;

    // Atomic lock: only transition if currently 'ready' (prevents duplicate publish)
    const lockUpdate: OfferDraftUpdate = {
      status: 'publishing',
      error_message: null,
    };

    const { data: lockedRow, error: lockErr } = await supabase
      .from('offer_drafts')
      .update(lockUpdate)
      .eq('id', id)
      .eq('status', 'ready')
      .select('*')
      .maybeSingle();

    if (lockErr) {
      console.error('[publish draft] Lock error:', lockErr);
      return NextResponse.json(
        { success: false, error: 'Nepodařilo se uzamknout koncept k publikaci.' },
        { status: 500 }
      );
    }

    if (!lockedRow) {
      const { data: existing } = await supabase
        .from('offer_drafts')
        .select('id, status')
        .eq('id', id)
        .maybeSingle();

      if (!existing) {
        return NextResponse.json({ success: false, error: 'Koncept nebyl nalezen.' }, { status: 404 });
      }
      if (existing.status === 'published') {
        return NextResponse.json(
          { success: false, error: 'Tento koncept už byl publikován.' },
          { status: 409 }
        );
      }
      if (existing.status === 'publishing') {
        return NextResponse.json(
          { success: false, error: 'Publikace tohoto konceptu právě probíhá.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { success: false, error: 'Koncept ještě není připravený k publikaci.' },
        { status: 409 }
      );
    }

    const draft = normalizeDraftRow(lockedRow as unknown as Record<string, unknown>);

    const revertToReady = async (message: string) => {
      const revert: OfferDraftUpdate = {
        status: 'ready',
        error_message: message,
      };
      await supabase.from('offer_drafts').update(revert).eq('id', id);
    };

    // Scope check for bb_email
    const { isAdmin, allowedEmails } = await resolveCallerOfferScope(supabase, user);
    const bbEmail = draft.bb_email.toLowerCase().trim();
    if (!isAdmin && !allowedEmails.includes(bbEmail)) {
      const { data: credCheck } = await supabase
        .from('credential_pg')
        .select('id')
        .ilike('email', bbEmail)
        .limit(1);
      if (!credCheck || credCheck.length === 0) {
        await revertToReady('Nemáte oprávnění publikovat na tento účet prodejce.');
        return NextResponse.json(
          { success: false, error: 'Nemáte oprávnění publikovat na tento účet prodejce.' },
          { status: 403 }
        );
      }
    }

    // Validation guards before sending to backend
    const title = sanitizeBazosTitle(draft.title || '');
    const description = (draft.description || '').trim();
    const images = sanitizeImageUrlList(draft.images, 20);
    const marketplace = draft.marketplace.filter((m) => m.trim().length > 0);
    const isAgreement = Boolean(draft.price_agreement || draft.price_unit === 'agreement');
    const finalPrice = isAgreement ? 0 : Number(draft.price || 0);

    if (!title) {
      await revertToReady('Vyplňte název inzerátu.');
      return NextResponse.json({ success: false, error: 'Vyplňte název inzerátu.' }, { status: 400 });
    }
    if (!description) {
      await revertToReady('Vyplňte popis inzerátu.');
      return NextResponse.json({ success: false, error: 'Vyplňte popis inzerátu.' }, { status: 400 });
    }
    if (marketplace.includes('Sbazar') && description.length < 15) {
      await revertToReady('Popis pro Sbazar musí mít alespoň 15 znaků.');
      return NextResponse.json(
        { success: false, error: 'Popis pro Sbazar musí mít alespoň 15 znaků.' },
        { status: 400 }
      );
    }
    if (!isAgreement && (!Number.isFinite(finalPrice) || finalPrice <= 0)) {
      await revertToReady('Zadejte platnou cenu v Kč nebo zvolte Dohodou.');
      return NextResponse.json(
        { success: false, error: 'Zadejte platnou cenu v Kč nebo zvolte Dohodou.' },
        { status: 400 }
      );
    }
    if (marketplace.length === 0) {
      await revertToReady('Vyberte alespoň jeden prodejní kanál.');
      return NextResponse.json(
        { success: false, error: 'Vyberte alespoň jeden prodejní kanál.' },
        { status: 400 }
      );
    }
    if (images.length === 0) {
      await revertToReady('Koncept neobsahuje žádné fotografie.');
      return NextResponse.json(
        { success: false, error: 'Koncept neobsahuje žádné fotografie.' },
        { status: 400 }
      );
    }

    if (!process.env.INTERNAL_API_SECRET) {
      const msg = 'Chybí INTERNAL_API_SECRET na serveru.';
      await revertToReady(msg);
      return NextResponse.json({ success: false, error: msg }, { status: 500 });
    }

    // Resolve exact category object from offer_category table
    let categoryPayload = [
      {
        bazos_category: 'Ostatní;Ostatní',
        bazos_sk_category: 'Ostatné;Ostatné',
        sbazar_category: 'Ostatní;Ostatní',
        facebook_category: 'Ostatní;Ostatní',
      },
    ];

    if (draft.category_id) {
      const { data: catRow } = await supabase
        .from('offer_category')
        .select('bazos, bazossk, sbazar, facebook')
        .eq('id', draft.category_id)
        .maybeSingle();

      if (catRow) {
        categoryPayload = [
          {
            bazos_category: catRow.bazos || 'Ostatní;Ostatní',
            bazos_sk_category: catRow.bazossk || catRow.bazos || 'Ostatné;Ostatné',
            sbazar_category: catRow.sbazar || 'Ostatní;Ostatní',
            facebook_category: catRow.facebook || 'Ostatní;Ostatní',
          },
        ];
      }
    }

    const createPayload: Record<string, unknown> = {
      title,
      description,
      price: finalPrice,
      price_agreement: isAgreement,
      location: draft.location || undefined,
      zipcode: draft.zipcode || undefined,
      bb_email: bbEmail,
      marketplace,
      autorenew_freq: draft.autorenew_freq || 'Neobnovovat',
      images: images.map((url) => ({ url })),
      preview_image: images[0] || null,
      state: 'app_create',
      category: categoryPayload,
    };

    for (let i = 1; i < 20; i++) {
      createPayload[`image${i + 1}`] = images[i] || null;
    }

    if (runAfterDelaySec > 0) {
      createPayload.run_after_delay_sec = runAfterDelaySec;
    }

    const backendRes = await backendFetch('/api/offers/create', {
      method: 'POST',
      body: JSON.stringify(createPayload),
    });

    const data = await backendRes.json().catch(() => null);
    if (!backendRes.ok || !data?.success) {
      const errMsg =
        data?.error ||
        data?.message ||
        `Publikace selhala (HTTP ${backendRes.status}).`;
      await revertToReady(errMsg);
      return NextResponse.json({ success: false, error: errMsg }, { status: backendRes.status || 502 });
    }

    const publishedOfferId = String(data?.data?._id || data?.data?.bb_id || '');
    const doneUpdate: OfferDraftUpdate = {
      status: 'published',
      error_message: null,
      published_offer_bb_id: publishedOfferId || null,
    };

    const { data: finalRow } = await supabase
      .from('offer_drafts')
      .update(doneUpdate)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    return NextResponse.json({
      success: true,
      message: data?.message || 'Inzerát byl publikován.',
      published_offer_bb_id: publishedOfferId || null,
      run_after_delay_sec: runAfterDelaySec,
      draft: finalRow
        ? normalizeDraftRow(finalRow as unknown as Record<string, unknown>)
        : { ...draft, status: 'published', published_offer_bb_id: publishedOfferId || null },
    });
  } catch (err: unknown) {
    console.error('[POST /api/drafts/[id]/publish] error:', err);
    const revert: OfferDraftUpdate = {
      status: 'ready',
      error_message: err instanceof Error ? err.message : 'Neočekávaná chyba při publikaci.',
    };
    await supabase.from('offer_drafts').update(revert).eq('id', id);
    return NextResponse.json(
      { success: false, error: revert.error_message },
      { status: 500 }
    );
  }
}
