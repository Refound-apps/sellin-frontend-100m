'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';

const DISMISS_KEY = 'prodejomat_pwa_dismissed';
const COOLDOWN_DAYS = 7;

export default function PwaInstallBanner() {
  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [visible, setVisible] = useState(false);
  const [iosModalOpen, setIosModalOpen] = useState(false);

  useEffect(() => {
    setMounted(true);

    // 1. Check if already installed / running in standalone mode
    const inStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://');

    if (inStandalone) {
      setIsStandalone(true);
      return;
    }

    // 2. Check if mobile device
    const ua = window.navigator.userAgent.toLowerCase();
    const mobileDevice = /iphone|ipad|ipod|android|mobile/.test(ua);
    setIsMobile(mobileDevice);

    const iosDevice = /iphone|ipad|ipod/.test(ua) && !(window as any).MSStream;
    setIsIos(iosDevice);

    // 3. Check dismissal cooldown
    const dismissedTime = localStorage.getItem(DISMISS_KEY);
    if (dismissedTime) {
      const elapsedDays = (Date.now() - parseInt(dismissedTime, 10)) / (1000 * 60 * 60 * 24);
      if (elapsedDays < COOLDOWN_DAYS) {
        return;
      }
    }

    // 4. Capture Android beforeinstallprompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // On iOS, if mobile and not standalone and not dismissed, show banner after a gentle delay
    if (iosDevice && mobileDevice) {
      const timer = setTimeout(() => {
        setVisible(true);
      }, 2500);
      return () => clearTimeout(timer);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    setIosModalOpen(false);
    try {
      localStorage.setItem(DISMISS_KEY, Date.now().toString());
    } catch {}
  };

  const handleInstallClick = async () => {
    if (isIos) {
      setIosModalOpen(true);
      return;
    }

    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult?.outcome === 'accepted') {
        setVisible(false);
      }
      setDeferredPrompt(null);
    } else {
      // Fallback for browsers that don't support beforeinstallprompt
      setIosModalOpen(true);
    }
  };

  if (!mounted || isStandalone || !isMobile || !visible) {
    return null;
  }

  return (
    <>
      {/* Floating Bottom Notification Card */}
      <aside
        aria-label="Instalace mobilní aplikace"
        className="fixed bottom-[4.25rem] md:bottom-5 inset-x-3 sm:inset-x-auto sm:right-5 z-40 max-w-md animate-in fade-in slide-in-from-bottom-4 duration-300"
      >
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-[0_12px_36px_-6px_rgba(15,23,42,0.18),0_4px_12px_rgba(15,23,42,0.06)] backdrop-blur-xl ring-1 ring-black/[0.04]">
          {/* Subtle top brand highlight line */}
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-slate-900" />

          <div className="flex items-start gap-3">
            {/* App Icon Preview */}
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white shadow-xs">
              <span className="text-xl font-black tracking-tight">P</span>
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-slate-950 ring-2 ring-white">
                ✓
              </span>
            </div>

            {/* Content */}
            <div className="min-w-0 flex-1 pr-6">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-slate-900">
                  Prodejomat do mobilu
                </span>
                <span className="inline-flex rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800">
                  PWA
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 leading-snug">
                Připněte si aplikaci na plochu pro rychlé focení zboží na dílně bez lišt prohlížeče.
              </p>

              {/* Action buttons */}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 active:scale-95 transition-all touch-manipulation"
                >
                  <svg className="h-3.5 w-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>Přidat na plochu</span>
                </button>

                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
                >
                  Později
                </button>
              </div>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Zavřít upozornění"
              className="absolute right-2 top-2 p-1.5 text-slate-400 hover:text-slate-700 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* iOS / Manual Guide Modal (Když iOS Safari nepodporuje přímý prompt) */}
      {iosModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 animate-in slide-in-from-bottom-6 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-white font-black text-sm">
                  P
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-950">Přidat na plochu iPhonu</h3>
                  <p className="text-[11px] text-slate-500">2 rychlé kroky v Safari</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="py-4 space-y-3">
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3 border border-slate-100">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-800 shadow-2xs font-bold text-xs">
                  1
                </div>
                <div className="text-xs text-slate-700 leading-snug">
                  Klepněte na tlačítko <span className="font-bold text-slate-950">Sdílet</span>{' '}
                  <span className="inline-flex items-center justify-center h-5 w-5 rounded bg-white border border-slate-300 align-middle mx-1 text-slate-800">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                  </span>{' '}
                  v dolní liště prohlížeče Safari.
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3 border border-slate-100">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-800 shadow-2xs font-bold text-xs">
                  2
                </div>
                <div className="text-xs text-slate-700 leading-snug">
                  Sjeďte mírně dolů a vyberte možnost{' '}
                  <span className="font-bold text-slate-950">„Přidat na plochu“</span>{' '}
                  <span className="inline-flex items-center justify-center h-5 w-5 rounded bg-white border border-slate-300 align-middle mx-1 text-slate-800">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                  </span>.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDismiss}
              className="w-full rounded-xl bg-slate-950 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 active:scale-95 transition-all"
            >
              Rozumím, zavřít
            </button>
          </div>
        </div>
      )}
    </>
  );
}
