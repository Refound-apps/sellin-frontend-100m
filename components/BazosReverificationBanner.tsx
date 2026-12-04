'use client';

import Link from 'next/link';
import { trackEvent } from '@/lib/analytics';
import type { User } from '@/lib/types';

interface BazosReverificationBannerProps {
  account?: User | null;
  reverifyHref?: string;
  onOpenReverifyModal?: () => void;
  compact?: boolean;
}

export default function BazosReverificationBanner({
  account,
  reverifyHref = '/accounts?open=bazos',
  onOpenReverifyModal,
  compact = false,
}: BazosReverificationBannerProps) {
  const phone = account?.telephone1 || '';
  const sellerName = account?.bazos_name || account?.email || 'Váš prodejní účet';

  const handleCtaClick = () => {
    trackEvent('bazos_reverify_click', {
      account_email: account?.email,
      has_phone: Boolean(phone),
    });
    if (onOpenReverifyModal) {
      onOpenReverifyModal();
    }
  };

  return (
    <div
      className={[
        'rounded-3xl border border-amber-300/90 bg-gradient-to-b from-amber-50/95 via-amber-50/60 to-white shadow-[0_16px_40px_-12px_rgba(245,158,11,0.2),0_2px_10px_rgba(15,23,42,0.02)] ring-1 ring-amber-900/[0.06]',
        compact ? 'p-5' : 'p-6 sm:p-7',
      ].join(' ')}
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        {/* Left Column: Context & Message */}
        <div className="max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-200/90 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-950 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-amber-600 animate-ping" />
              Vyžadováno opětovné ověření · Bazoš.cz
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-semibold text-amber-800">
              Trvá necelou minutu
            </span>
          </div>

          <h3 className="mt-2 text-lg sm:text-2xl font-black tracking-tight text-slate-950">
            Platnost propojení s Bazošem vypršela – ověřte jej znovu přes SMS
          </h3>

          <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Bazoš z bezpečnostních důvodů odhlásil session a před dalším nahráváním nebo obnovováním inzerátů vyžaduje jednorázové potvrzení mobilního čísla.
            Stačí kliknout na tlačítko a opsat kód z SMSky – nabídky se ihned poté začnou znovu automaticky posouvat na první pozice.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-y-2 gap-x-4 text-xs font-medium text-slate-500">
            <span>
              Prodejní profil: <strong className="text-slate-800 font-bold">{sellerName}</strong>
            </span>
            {phone && (
              <>
                <span className="text-slate-300">|</span>
                <span>
                  Ověřovací telefon: <strong className="text-slate-800 font-bold">{phone}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right Column: Hero Action Card */}
        <div className="shrink-0 w-full lg:w-auto">
          <div className="rounded-2xl border border-slate-950 bg-slate-950 p-5 text-white shadow-xl ring-2 ring-amber-500/30 flex flex-col justify-between sm:min-w-[320px]">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                  Jednoduchý krok
                </span>
                <h4 className="text-sm font-bold text-white mt-0.5">
                  Znovu aktivovat Bazoš
                </h4>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-slate-950 font-black text-sm shadow-xs">
                📲
              </span>
            </div>

            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              Zašleme vám SMS s ověřovacím kódem od Bazoše a spojení ihned obnovíme.
            </p>

            {onOpenReverifyModal ? (
              <button
                type="button"
                onClick={handleCtaClick}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-xs sm:text-sm font-black text-slate-950 hover:from-amber-300 hover:to-amber-400 transition-all shadow-md active:scale-[0.98] cursor-pointer"
              >
                <span>📲 Znovu ověřit Bazoš (SMS)</span>
                <span>→</span>
              </button>
            ) : (
              <Link
                href={reverifyHref}
                onClick={handleCtaClick}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-xs sm:text-sm font-black text-slate-950 hover:from-amber-300 hover:to-amber-400 transition-all shadow-md active:scale-[0.98]"
              >
                <span>📲 Znovu ověřit Bazoš (SMS)</span>
                <span>→</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
