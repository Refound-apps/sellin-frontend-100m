import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { sendSlackMessage } from '@/lib/slack';

export const dynamic = 'force-dynamic';

const MAX_AGE_MS = 15 * 60 * 1000;

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const trial = Boolean(body?.trial);
    const plan = typeof body?.plan === 'string' && body.plan.trim() ? body.plan.trim() : null;

    if (!userId || !email || !email.includes('@')) {
      return NextResponse.json({ error: 'Missing userId or email' }, { status: 400 });
    }

    const admin = createAdminClient();
    if (!admin) {
      console.error('[notify/signup] missing Supabase service role');
      return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
    }

    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data?.user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const user = data.user;
    const userEmail = (user.email || '').trim().toLowerCase();
    if (userEmail !== email) {
      return NextResponse.json({ error: 'Email mismatch' }, { status: 403 });
    }

    const createdAt = user.created_at ? new Date(user.created_at).getTime() : 0;
    if (!createdAt || Date.now() - createdAt > MAX_AGE_MS) {
      return NextResponse.json({ error: 'Signup too old' }, { status: 403 });
    }

    const bits = [email];
    if (trial) bits.push('trial 7 dní');
    if (plan) bits.push(`plán: ${plan}`);

    const text = `Nová registrace: ${bits.join(' · ')}`;
    const sent = await sendSlackMessage(text);

    return NextResponse.json({ ok: true, sent });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[notify/signup]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
