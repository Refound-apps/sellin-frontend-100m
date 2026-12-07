'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { getUsers } from '@/lib/api';
import { fetchOfferCategories, OfferCategoryItem } from '@/lib/categories';
import { resolvePairedUserAccounts } from '@/lib/sellerAccounts';
import { User } from '@/lib/types';
import SellerAccountSwitcher from '@/components/SellerAccountSwitcher';
import BazosVerificationModal from '@/components/accounts/BazosVerificationModal';
import QuickCameraCapture, {
  SubmittedCameraProduct,
} from '@/components/quick-create/QuickCameraCapture';
import BatchDraftsReview from '@/components/quick-create/BatchDraftsReview';
import { useIntakeQueue } from '@/hooks/useIntakeQueue';

const LAST_BB_EMAIL_KEY = 'sellin_last_bb_email';

function QuickCreateContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const autoStartCamera =
    searchParams?.get('start') === 'camera' || searchParams?.get('mode') === 'camera';
  const urlAccountParam = searchParams?.get('account') || searchParams?.get('seller') || null;

  const [cameraOpen, setCameraOpen] = useState(false);
  const autoOpenedRef = useRef(false);
  const batchIdRef = useRef(`batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  // Seller accounts & categories
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [myEmail, setMyEmail] = useState<string | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [selectedSeller, setSelectedSeller] = useState<User | null>(null);
  const [selectedCustomEmail, setSelectedCustomEmail] = useState<string | null>(null);
  const [pairedAccounts, setPairedAccounts] = useState<User[]>([]);
  const [activeBbEmail, setActiveBbEmail] = useState<string>('');
  const [categories, setCategories] = useState<OfferCategoryItem[]>([]);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);

  const activeAccount = useMemo(() => {
    const clean = activeBbEmail.toLowerCase().trim();
    return (
      pairedAccounts.find((a) => a.email.toLowerCase().trim() === clean) ||
      availableUsers.find((a) => a.email.toLowerCase().trim() === clean) ||
      selectedSeller
    );
  }, [activeBbEmail, pairedAccounts, availableUsers, selectedSeller]);

  const isBazosVerified = useMemo(() => {
    return Boolean(
      activeAccount?.bazos_bkod?.trim() || activeAccount?.cookies?.has_bazos_bkod
    );
  }, [activeAccount]);

  const {
    drafts,
    loadingDrafts,
    localUploads,
    analyzingCount,
    readyCount,
    enqueueCapturedProduct,
    retryLocalUpload,
    removeLocalUpload,
    retryAnalyze,
    updateDraft,
    deleteDraft,
    publishDraft,
  } = useIntakeQueue(activeBbEmail || undefined);

  // Load categories
  useEffect(() => {
    let active = true;
    fetchOfferCategories()
      .then((list) => {
        if (active && Array.isArray(list)) setCategories(list);
      })
      .catch((err) => console.error('[quick-create] fetch categories error:', err));
    return () => {
      active = false;
    };
  }, []);

  // Load user & paired accounts
  useEffect(() => {
    let active = true;
    async function loadAccounts() {
      try {
        setLoadingAccounts(true);
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!active) return;

        const userEmail = authUser?.email || null;
        setMyEmail(userEmail);

        let allUsers: User[] = [];
        try {
          allUsers = await getUsers();
          if (active) setAvailableUsers(allUsers);
        } catch (err) {
          console.error('[quick-create] getUsers failed:', err);
        }

        if (allUsers.length === 0 && authUser) {
          const { data: directData } = await supabase
            .from('credential_pg')
            .select('*')
            .or(
              `user_id.eq.${authUser.id},email.ilike.${authUser.email},sbazar_email.ilike.${authUser.email}`
            );
          if (directData && directData.length > 0) {
            allUsers = directData.map((c) => ({
              id: c.id,
              email: c.email,
              role: c.role || 'seller',
              bazos_name: c.bazos_name,
              bazos_email: c.bazos_email,
              sbazar_email: c.sbazar_email,
              facebook_email: c.facebook_email,
              telephone1: c.telephone1,
              telephone2: c.telephone2,
              location: c.location,
              zipcode: c.zipcode,
              zipcode_sk: c.zipcode_sk,
              bazos_bkod: c.bazos_bkod,
              bazos_rewrite: c.bazos_rewrite,
              bazos_top_max: c.bazos_top_max,
              status_cz: c.status_cz,
              status_sk: c.status_sk,
              sbazar_profile: c.sbazar_profile,
              tier: c.tier,
              proxy_ip: c.proxy_ip,
              proxy_ip_sbazar: c.proxy_ip_sbazar,
              created_at: c.created_at,
            }));
            if (active) setAvailableUsers(allUsers);
          }
        }

        if (!active) return;

        let target: User | null = null;
        if (urlAccountParam) {
          const clean = urlAccountParam.toLowerCase().trim();
          target =
            allUsers.find(
              (u) =>
                u.email?.toLowerCase().trim() === clean ||
                u.sbazar_email?.toLowerCase().trim() === clean ||
                u.bazos_email?.toLowerCase().trim() === clean
            ) || null;
        }
        if (!target && userEmail) {
          const clean = userEmail.toLowerCase().trim();
          target =
            allUsers.find(
              (u) =>
                u.email?.toLowerCase().trim() === clean ||
                u.sbazar_email?.toLowerCase().trim() === clean ||
                u.bazos_email?.toLowerCase().trim() === clean
            ) || null;
        }
        if (!target && allUsers.length > 0) {
          target = allUsers[0];
        }

        const authCred = userEmail
          ? allUsers.find((u) => u.email?.toLowerCase().trim() === userEmail.toLowerCase().trim())
          : null;
        setIsAdminUser(authCred?.role === 'admin');
        setSelectedSeller(target);

        const paired = resolvePairedUserAccounts(target || urlAccountParam || userEmail, allUsers);
        setPairedAccounts(paired);

        let lastRemembered: string | null = null;
        try {
          lastRemembered = localStorage.getItem(LAST_BB_EMAIL_KEY);
        } catch {
          // ignore
        }

        const initialEmail =
          (lastRemembered &&
            paired.find((p) => p.email.toLowerCase().trim() === lastRemembered!.toLowerCase().trim())
              ?.email) ||
          paired.find((p) => p.email.toLowerCase() === target?.email?.toLowerCase())?.email ||
          paired[0]?.email ||
          target?.email ||
          userEmail ||
          '';

        setActiveBbEmail(initialEmail);
      } finally {
        if (active) setLoadingAccounts(false);
      }
    }

    void loadAccounts();
    return () => {
      active = false;
    };
  }, [supabase, urlAccountParam]);

  // Auto-open camera when navigated with ?start=camera
  useEffect(() => {
    if (autoStartCamera && !loadingAccounts && activeBbEmail && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setCameraOpen(true);
    }
  }, [autoStartCamera, loadingAccounts, activeBbEmail]);

  const handleSelectSeller = (user: User | null, customEmail?: string) => {
    if (user) {
      setSelectedSeller(user);
      setSelectedCustomEmail(null);
      const paired = resolvePairedUserAccounts(user, availableUsers);
      setPairedAccounts(paired);
      const nextEmail =
        paired.find((p) => p.email.toLowerCase() === user.email.toLowerCase())?.email ||
        paired[0]?.email ||
        user.email;
      setActiveBbEmail(nextEmail);
    } else if (customEmail) {
      setSelectedSeller(null);
      setSelectedCustomEmail(customEmail);
      const paired = resolvePairedUserAccounts(customEmail, availableUsers);
      setPairedAccounts(paired);
      setActiveBbEmail(paired[0]?.email || customEmail);
    }
  };

  const handleSelectPairedAccount = (email: string) => {
    setActiveBbEmail(email);
    try {
      localStorage.setItem(LAST_BB_EMAIL_KEY, email);
    } catch {
      // ignore
    }
  };

  const handleSubmitCameraProduct = (product: SubmittedCameraProduct) => {
    if (!activeBbEmail) return;
    enqueueCapturedProduct({
      photos: product.photos,
      bbEmail: activeBbEmail,
      batchId: batchIdRef.current,
      audioBase64: product.audioBase64,
      audioMimeType: product.audioMimeType,
    });
  };

  const handleOpenCamera = () => {
    batchIdRef.current = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setCameraOpen(true);
  };

  const handleBazosVerifySuccess = (bkod: string) => {
    const clean = activeBbEmail.toLowerCase().trim();
    const updateUser = (u: User): User => {
      if (u.email.toLowerCase().trim() !== clean) return u;
      return {
        ...u,
        bazos_bkod: bkod,
        status_cz: 'OK',
        cookies: {
          has_bazos_bkod: true,
          has_bazos_sk_bkod: Boolean(u.cookies?.has_bazos_sk_bkod),
          has_sbazar_cookie: Boolean(u.cookies?.has_sbazar_cookie),
          has_facebook_cookies: Boolean(u.cookies?.has_facebook_cookies),
          has_proxy: Boolean(u.cookies?.has_proxy),
          has_proxy_sbazar: Boolean(u.cookies?.has_proxy_sbazar),
        },
      };
    };
    setAvailableUsers((prev) => prev.map(updateUser));
    setPairedAccounts((prev) => prev.map(updateUser));
    if (selectedSeller) setSelectedSeller(updateUser(selectedSeller));
  };

  const accountDisplayLabel = activeAccount?.bazos_name || activeBbEmail || '';

  return (
    <main className="mx-auto w-full max-w-5xl px-3.5 py-5 sm:px-6 sm:py-7 pb-24">
      {/* Full-screen In-App Batch Camera */}
      {cameraOpen && (
        <QuickCameraCapture
          onSubmitProduct={handleSubmitCameraProduct}
          onFinish={() => setCameraOpen(false)}
          analyzingCount={analyzingCount}
          readyCount={readyCount}
          accountLabel={accountDisplayLabel}
        />
      )}

      {/* Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              AI Foto Intake
            </span>
            {analyzingCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                <span className="h-2 w-2 animate-spin rounded-full border border-sky-600 border-t-transparent" />
                AI zpracovává ({analyzingCount})
              </span>
            )}
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-slate-950">
            Rychlé focení produktů
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Nafotíte více produktů za sebou — AI na pozadí připraví karty, grading A/B/C i cenu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingAccounts || !activeBbEmail}
            onClick={handleOpenCamera}
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm hover:bg-slate-800 active:scale-95 transition-all disabled:opacity-50"
          >
            <svg className="h-4 w-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.2}
                d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.2}
                d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            <span>Spustit foťák</span>
          </button>

          <Link
            href="/create"
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            Klasický formulář
          </Link>
        </div>
      </div>

      {/* Account Selector Strip (Admin switcher or paired subaccounts) */}
      {(isAdminUser || pairedAccounts.length > 1) && (
        <div className="mb-5 rounded-3xl border border-slate-200/80 bg-white p-3.5 shadow-xs space-y-2.5">
          {isAdminUser && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Prodejce (Admin)
              </span>
              <SellerAccountSwitcher
                currentEmail={selectedSeller?.email || selectedCustomEmail || myEmail}
                myEmail={myEmail}
                onSelectAccount={handleSelectSeller}
              />
            </div>
          )}

          {pairedAccounts.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold text-slate-500">Účet:</span>
              {pairedAccounts.map((acc) => {
                const selected = acc.email.toLowerCase().trim() === activeBbEmail.toLowerCase().trim();
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleSelectPairedAccount(acc.email)}
                    className={`rounded-xl border px-3 py-1 text-xs font-bold transition-all ${
                      selected
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                    }`}
                  >
                    {acc.bazos_name || acc.email}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Drafts Review Feed */}
      <BatchDraftsReview
        drafts={drafts}
        localUploads={localUploads}
        loading={loadingDrafts || loadingAccounts}
        categories={categories}
        isBazosVerified={isBazosVerified}
        onOpenCamera={handleOpenCamera}
        onOpenBazosVerify={() => setVerifyModalOpen(true)}
        onRetryLocalUpload={retryLocalUpload}
        onRemoveLocalUpload={removeLocalUpload}
        onRetryAnalyze={retryAnalyze}
        onUpdateDraft={updateDraft}
        onDeleteDraft={deleteDraft}
        onPublishDraft={publishDraft}
      />

      <BazosVerificationModal
        isOpen={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        onSuccess={handleBazosVerifySuccess}
        credentialId={activeAccount?.id}
        initialPhone={activeAccount?.telephone1 || ''}
        accountEmail={activeAccount?.bazos_email || activeAccount?.email}
        accountName={activeAccount?.bazos_name || ''}
      />
    </main>
  );
}

export default function QuickCreatePage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-950" />
          <p className="mt-3 text-xs font-semibold text-slate-500">Načítám rychlé focení…</p>
        </div>
      }
    >
      <QuickCreateContent />
    </Suspense>
  );
}
