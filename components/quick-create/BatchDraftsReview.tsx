'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { LocalUploadItem } from '@/hooks/useIntakeQueue';
import {
  BAZOS_TITLE_MAX_LEN,
  OfferDraft,
  sanitizeBazosTitle,
} from '@/lib/quickCreate';
import type { OfferCategoryItem } from '@/lib/categories';
import AiProductBadge from './AiProductBadge';

const CHANNELS = [
  { id: 'Bazoš', label: 'Bazoš' },
  { id: 'Sbazar', label: 'Sbazar' },
  { id: 'E-shop', label: 'E-shop' },
  { id: 'Facebook', label: 'Facebook' },
  { id: 'Bazoš.sk', label: 'Bazoš.sk' },
];

const QUICK_QTY_OPTIONS = [1, 2, 4];
const QUICK_PCD_OPTIONS = ['5x112', '5x100', '5x120', '5x108', '4x100'];

interface BatchDraftsReviewProps {
  drafts: OfferDraft[];
  localUploads: LocalUploadItem[];
  loading: boolean;
  categories: OfferCategoryItem[];
  isBazosVerified: boolean;
  onOpenCamera: () => void;
  onOpenBazosVerify: () => void;
  onRetryLocalUpload: (localId: string) => void;
  onRemoveLocalUpload: (localId: string) => void;
  onRetryAnalyze: (draftId: string) => Promise<void>;
  onUpdateDraft: (draftId: string, patch: Record<string, unknown>) => Promise<OfferDraft | null>;
  onDeleteDraft: (draftId: string) => Promise<void>;
  onPublishDraft: (
    draftId: string,
    delaySec?: number
  ) => Promise<{ success: boolean; error?: string }>;
}

function formatCzkSimple(value: number) {
  return `${Math.round(value).toLocaleString('cs-CZ')} Kč`;
}

function getDraftValidationIssue(
  draft: OfferDraft,
  isBazosVerified: boolean
): string | null {
  const title = sanitizeBazosTitle(draft.title || '');
  const desc = (draft.description || '').trim();
  const isAgreement = draft.price_agreement || draft.price_unit === 'agreement';

  if (!title) return 'Doplňte název inzerátu.';
  if (!desc) return 'Doplňte popis inzerátu.';
  if (draft.marketplace.includes('Sbazar') && desc.length < 15) {
    return 'Sbazar vyžaduje popis alespoň 15 znaků.';
  }
  if (!isAgreement && (!draft.price || draft.price <= 0)) {
    return 'Zadejte cenu v Kč nebo zvolte Dohodou.';
  }
  if (draft.marketplace.length === 0) {
    return 'Vyberte alespoň jeden prodejní kanál.';
  }
  if (draft.marketplace.includes('Bazoš') && !isBazosVerified) {
    return 'Bazoš vyžaduje ověření telefonu (nebo Bazoš dočasně vypněte).';
  }
  return null;
}

interface DraftCardProps {
  draft: OfferDraft;
  categories: OfferCategoryItem[];
  isBazosVerified: boolean;
  onOpenBazosVerify: () => void;
  onRetryAnalyze: (draftId: string) => Promise<void>;
  onUpdateDraft: (draftId: string, patch: Record<string, unknown>) => Promise<OfferDraft | null>;
  onDeleteDraft: (draftId: string) => Promise<void>;
  onPublishSingle: (draftId: string) => Promise<void>;
  onPreviewImage: (url: string) => void;
  bulkPublishing: boolean;
}

function DraftCard({
  draft,
  categories,
  isBazosVerified,
  onOpenBazosVerify,
  onRetryAnalyze,
  onUpdateDraft,
  onDeleteDraft,
  onPublishSingle,
  onPreviewImage,
  bulkPublishing,
}: DraftCardProps) {
  const [titleVal, setTitleVal] = useState(draft.title || '');
  const [priceVal, setPriceVal] = useState(draft.price != null ? String(draft.price) : '');
  const [descVal, setDescVal] = useState(draft.description || '');
  const [expanded, setExpanded] = useState(false);
  const [savingField, setSavingField] = useState(false);

  // Sync local inputs when AI finishes analyzing
  const [lastSyncedAt, setLastSyncedAt] = useState(draft.updated_at);
  if (draft.updated_at !== lastSyncedAt) {
    setLastSyncedAt(draft.updated_at);
    if (draft.title != null && draft.title !== titleVal) setTitleVal(draft.title);
    if (draft.price != null && String(draft.price) !== priceVal) setPriceVal(String(draft.price));
    if (draft.description != null && draft.description !== descVal) setDescVal(draft.description);
  }

  const isAnalyzing = draft.status === 'analyzing' || draft.status === 'uploading';
  const isPublishing = draft.status === 'publishing';
  const isError = draft.status === 'error';

  const isAgreement = draft.price_agreement || draft.price_unit === 'agreement';
  const isWheelOrTire =
    draft.vertical === 'tires' ||
    draft.vertical === 'wheels_rims' ||
    draft.vertical === 'complete_wheels';

  const showQtyQuickFix =
    isWheelOrTire &&
    (draft.needs_check.includes('quantity') ||
      draft.parameters?.quantity?.confidence !== 'verified');

  const showPcdQuickFix =
    (draft.vertical === 'wheels_rims' || draft.vertical === 'complete_wheels') &&
    (draft.needs_check.includes('pcd') || !draft.parameters?.pcd?.value);

  const compPrices = draft.price_comparables.map((c) => c.price).filter((p) => p > 0);
  const compMin = compPrices.length > 0 ? Math.min(...compPrices) : null;
  const compMax = compPrices.length > 0 ? Math.max(...compPrices) : null;
  const compMedian =
    compPrices.length > 0
      ? Math.round(
          [...compPrices].sort((a, b) => a - b)[Math.floor(compPrices.length / 2)] / 100
        ) * 100
      : null;

  const liveDraftForValidation: OfferDraft = {
    ...draft,
    title: titleVal,
    description: descVal,
    price: isAgreement ? 0 : Number(priceVal) || 0,
  };
  const validationIssue =
    draft.status === 'ready'
      ? getDraftValidationIssue(liveDraftForValidation, isBazosVerified)
      : null;

  const commitTitle = async () => {
    const clean = sanitizeBazosTitle(titleVal);
    setTitleVal(clean);
    if (clean !== (draft.title || '')) {
      setSavingField(true);
      await onUpdateDraft(draft.id, { title: clean });
      setSavingField(false);
    }
  };

  const commitPrice = async (explicitPrice?: number) => {
    const num = explicitPrice !== undefined ? explicitPrice : Number(priceVal);
    if (!Number.isFinite(num) || num < 0) return;
    const rounded = Math.round(num);
    setPriceVal(String(rounded));
    const nextNeeds = draft.needs_check.filter((k) => k !== 'price');
    setSavingField(true);
    await onUpdateDraft(draft.id, {
      price: rounded,
      price_agreement: false,
      price_unit: draft.price_unit === 'agreement' ? 'set' : draft.price_unit,
      needs_check: nextNeeds,
    });
    setSavingField(false);
  };

  const commitDescription = async () => {
    if (descVal !== (draft.description || '')) {
      setSavingField(true);
      await onUpdateDraft(draft.id, { description: descVal });
      setSavingField(false);
    }
  };

  const handleQuickQuantity = async (qty: number) => {
    const nextParams = {
      ...draft.parameters,
      quantity: { value: qty, confidence: 'verified' as const },
    };
    const nextNeeds = draft.needs_check.filter((k) => k !== 'quantity');
    const nextUnit = qty === 1 ? 'piece' : 'set';
    await onUpdateDraft(draft.id, {
      parameters: nextParams,
      needs_check: nextNeeds,
      price_unit: isAgreement ? 'agreement' : nextUnit,
    });
  };

  const handleQuickPcd = async (pcd: string) => {
    const nextParams = {
      ...draft.parameters,
      pcd: { value: pcd, confidence: 'verified' as const },
    };
    const nextNeeds = draft.needs_check.filter((k) => k !== 'pcd');
    await onUpdateDraft(draft.id, {
      parameters: nextParams,
      needs_check: nextNeeds,
    });
  };

  const handleToggleChannel = async (channelId: string) => {
    const exists = draft.marketplace.includes(channelId);
    const next = exists
      ? draft.marketplace.filter((m) => m !== channelId)
      : [...draft.marketplace, channelId];
    await onUpdateDraft(draft.id, { marketplace: next });
  };

  const handleSetPriceUnit = async (unit: 'set' | 'piece' | 'agreement') => {
    await onUpdateDraft(draft.id, {
      price_unit: unit,
      price_agreement: unit === 'agreement',
    });
  };

  const currentQty = Number(draft.parameters?.quantity?.value || 0);
  const currentPcd = String(draft.parameters?.pcd?.value || '');

  return (
    <article className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs transition-all">
      {/* Photo strip header */}
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
          {draft.images.slice(0, 5).map((imgUrl, idx) => (
            <button
              key={imgUrl}
              type="button"
              onClick={() => onPreviewImage(imgUrl)}
              className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white active:scale-95 transition-transform"
            >
              <img
                src={imgUrl}
                alt={`Náhled ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              {idx === 0 && (
                <span className="absolute bottom-0.5 left-0.5 rounded bg-slate-950/75 px-1 text-[9px] font-bold text-white">
                  1
                </span>
              )}
            </button>
          ))}
          {draft.images.length > 5 && (
            <span className="flex h-14 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-xs font-extrabold text-slate-700">
              +{draft.images.length - 5}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void onDeleteDraft(draft.id)}
          disabled={isPublishing || bulkPublishing}
          title="Smazat koncept"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-40"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
        </button>
      </div>

      {/* BODY */}
      <div className="p-4 space-y-3.5">
        {isAnalyzing ? (
          <div className="space-y-3 py-1">
            <div className="flex items-center gap-2.5 text-emerald-700">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
              <span className="text-xs font-extrabold">
                AI čte rozměry, hodnotí stav (A/B/C) a oceňuje…
              </span>
            </div>
            <div className="space-y-2 animate-pulse">
              <div className="h-4 w-3/4 rounded-lg bg-slate-100" />
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-full bg-slate-100" />
                <div className="h-5 w-20 rounded-full bg-slate-100" />
                <div className="h-5 w-14 rounded-full bg-slate-100" />
              </div>
              <div className="h-10 w-full rounded-xl bg-slate-100" />
            </div>
          </div>
        ) : isError ? (
          <div className="space-y-3">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-xs font-semibold text-rose-800">
              {draft.error_message || 'AI analýza se nezdařila. Fotografie jsou bezpečně uložené.'}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onRetryAnalyze(draft.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white active:scale-95 transition-transform"
              >
                Zkusit AI analýzu znovu
              </button>
              <Link
                href={`/create?draftId=${draft.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Vyplnit ručně
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Voice transcript badge if spoken */}
            {draft.voice_transcript && (
              <div className="flex items-start gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-950">
                <span className="mt-0.5 shrink-0 font-bold text-emerald-700">Hlasovka:</span>
                <span className="italic">„{draft.voice_transcript}“</span>
              </div>
            )}

            {/* Grading & Parameters */}
            <AiProductBadge
              grade={draft.grading_grade}
              gradeLabel={draft.grading_label}
              conditionNotes={draft.condition_notes}
              vertical={draft.vertical}
              parameters={draft.parameters}
              needsCheck={draft.needs_check}
            />

            {/* 1-tap Quick-Fix Strip for needs_check (Quantity & PCD) */}
            {(showQtyQuickFix || showPcdQuickFix) && (
              <div className="rounded-2xl border border-amber-200/90 bg-amber-50/65 p-3 space-y-2.5">
                {showQtyQuickFix && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-950">
                      Potvrdit počet kusů:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {QUICK_QTY_OPTIONS.map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => void handleQuickQuantity(qty)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
                            currentQty === qty
                              ? 'bg-slate-950 text-white shadow-xs'
                              : 'bg-white text-slate-800 border border-amber-300/80 hover:border-slate-400'
                          }`}
                        >
                          {qty} ks
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showPcdQuickFix && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-950">
                      Rozteč disku (PCD):
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {QUICK_PCD_OPTIONS.map((pcd) => (
                        <button
                          key={pcd}
                          type="button"
                          onClick={() => void handleQuickPcd(pcd)}
                          className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold transition-all active:scale-95 ${
                            currentPcd === pcd
                              ? 'bg-slate-950 text-white'
                              : 'bg-white text-slate-800 border border-amber-300/80 hover:border-slate-400'
                          }`}
                        >
                          {pcd}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Inline Title */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Název inzerátu
                </label>
                <span
                  className={`text-[10px] font-bold tabular-nums ${
                    titleVal.length >= BAZOS_TITLE_MAX_LEN
                      ? 'text-rose-600'
                      : 'text-slate-400'
                  }`}
                >
                  {titleVal.length}/{BAZOS_TITLE_MAX_LEN}
                  {savingField ? ' • ukládám' : ''}
                </span>
              </div>
              <input
                type="text"
                value={titleVal}
                maxLength={BAZOS_TITLE_MAX_LEN}
                onChange={(e) => setTitleVal(e.target.value.slice(0, BAZOS_TITLE_MAX_LEN))}
                onBlur={() => void commitTitle()}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-950 focus:border-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900/5"
                placeholder="Název produktu..."
              />
            </div>

            {/* Inline Price Box + Comparables */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Cena
                  </span>
                  {draft.needs_check.includes('price') && !isAgreement && (
                    <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      zkontrolovat
                    </span>
                  )}
                </div>

                {/* Unit toggle */}
                <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5 text-[11px] font-bold">
                  {(
                    [
                      { id: 'set', label: 'Za sadu' },
                      { id: 'piece', label: 'Za kus' },
                      { id: 'agreement', label: 'Dohodou' },
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => void handleSetPriceUnit(u.id)}
                      className={`rounded-lg px-2 py-1 transition-all ${
                        draft.price_unit === u.id ||
                        (u.id === 'agreement' && isAgreement)
                          ? 'bg-white text-slate-950 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>

              {!isAgreement && (
                <div className="relative">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={50}
                    value={priceVal}
                    onChange={(e) => setPriceVal(e.target.value)}
                    onBlur={() => void commitPrice()}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-12 text-lg font-black text-slate-950 tabular-nums focus:border-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900/5"
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                    Kč
                  </span>
                </div>
              )}

              {/* Historical comparables hint from offer_pg */}
              {!isAgreement && compMin !== null && compMax !== null && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>
                    Podobné v DB:{' '}
                    <strong className="text-slate-900">
                      {compMin === compMax
                        ? formatCzkSimple(compMin)
                        : `${formatCzkSimple(compMin)} – ${formatCzkSimple(compMax)}`}
                    </strong>
                  </span>
                  {compMedian && String(compMedian) !== priceVal && (
                    <button
                      type="button"
                      onClick={() => void commitPrice(compMedian)}
                      className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:border-emerald-300"
                    >
                      Použít {formatCzkSimple(compMedian)}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Compact Channels Selector */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {CHANNELS.map((ch) => {
                  const active = draft.marketplace.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => void handleToggleChannel(ch.id)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition-all active:scale-95 ${
                        active
                          ? 'border-emerald-500/80 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                      <span>{ch.label}</span>
                    </button>
                  );
                })}
              </div>

              {draft.marketplace.includes('Bazoš') && !isBazosVerified && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                  <span className="font-semibold">
                    Bazoš vyžaduje ověření telefonu pro tento účet.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenBazosVerify}
                    className="shrink-0 rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    Ověřit
                  </button>
                </div>
              )}
            </div>

            {/* Expandable Description & Category */}
            <div>
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900"
              >
                <span>{expanded ? '▾ Skrýt popis a kategorii' : '▸ Upravit popis a kategorii'}</span>
              </button>

              {expanded && (
                <div className="mt-2.5 space-y-3 border-t border-slate-100 pt-3">
                  <div>
                    <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Kategorie
                    </label>
                    <select
                      value={draft.category_id || ''}
                      onChange={(e) => {
                        const nextId = parseInt(e.target.value, 10);
                        if (!Number.isNaN(nextId)) {
                          void onUpdateDraft(draft.id, { category_id: nextId });
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.section} › {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Popis inzerátu
                      </label>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {descVal.trim().length} znaků
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      value={descVal}
                      onChange={(e) => setDescVal(e.target.value)}
                      onBlur={() => void commitDescription()}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Error or validation notice */}
            {(draft.error_message || validationIssue) && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                {draft.error_message || validationIssue}
              </div>
            )}

            {/* Action footer */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={isPublishing || bulkPublishing || Boolean(validationIssue)}
                onClick={() => void onPublishSingle(draft.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-xs hover:bg-slate-800 active:scale-[0.99] transition-all disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isPublishing ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Publikuji…</span>
                  </>
                ) : (
                  <span>Publikovat</span>
                )}
              </button>

              <Link
                href={`/create?draftId=${draft.id}`}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95 transition-all"
              >
                Plný formulář
              </Link>
            </div>
          </>
        )}
      </div>
    </article>
  );
}

export default function BatchDraftsReview({
  drafts,
  localUploads,
  loading,
  categories,
  isBazosVerified,
  onOpenCamera,
  onOpenBazosVerify,
  onRetryLocalUpload,
  onRemoveLocalUpload,
  onRetryAnalyze,
  onUpdateDraft,
  onDeleteDraft,
  onPublishDraft,
}: BatchDraftsReviewProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number } | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const publishableDrafts = useMemo(
    () =>
      drafts.filter(
        (d) => d.status === 'ready' && !getDraftValidationIssue(d, isBazosVerified)
      ),
    [drafts, isBazosVerified]
  );

  const handlePublishSingle = async (draftId: string) => {
    setBanner(null);
    const result = await onPublishDraft(draftId, 0);
    if (result.success) {
      setBanner({
        type: 'success',
        text: 'Inzerát byl uložen a odeslán k publikaci na zvolené kanály.',
      });
    } else if (result.error) {
      setBanner({ type: 'error', text: result.error });
    }
  };

  const handlePublishAll = async () => {
    if (publishableDrafts.length === 0 || bulkPublishing) return;
    setBulkPublishing(true);
    setBanner(null);

    let publishedCount = 0;
    let failedCount = 0;
    const total = publishableDrafts.length;

    for (let i = 0; i < total; i++) {
      const draft = publishableDrafts[i];
      setBulkProgress({ current: i + 1, total });
      // Stagger marketplace posting by 90s per item (anti-spam protection for Bazoš/Sbazar)
      const delaySec = i * 90;
      const res = await onPublishDraft(draft.id, delaySec);
      if (res.success) {
        publishedCount++;
      } else {
        failedCount++;
      }
    }

    setBulkPublishing(false);
    setBulkProgress(null);

    if (failedCount === 0) {
      setBanner({
        type: 'success',
        text:
          publishedCount === 1
            ? 'Publikován 1 inzerát.'
            : `Publikováno ${publishedCount} inzerátů — v e-shopu jsou ihned, na bazary jdou postupně po 90 s.`,
      });
    } else {
      setBanner({
        type: 'error',
        text: `Publikováno ${publishedCount} z ${total}. U zbývajících (${failedCount}) zkontrolujte hlášku na kartě.`,
      });
    }
  };

  const hasAnything = localUploads.length > 0 || drafts.length > 0;

  return (
    <div className="space-y-4 pb-28">
      {/* Status Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold opacity-60 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* In-flight local R2 uploads */}
      {localUploads.map((item) => (
        <div
          key={item.localId}
          className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <img
            src={item.previewDataUrl}
            alt="Nahrávám"
            className="h-14 w-14 shrink-0 rounded-xl object-cover border border-slate-200"
          />
          <div className="min-w-0 flex-1">
            {item.stage === 'error' ? (
              <>
                <p className="text-xs font-bold text-rose-700">
                  Nahrání selhalo: {item.error || 'Chyba sítě'}
                </p>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onRetryLocalUpload(item.localId)}
                    className="rounded-lg bg-slate-950 px-3 py-1 text-[11px] font-bold text-white"
                  >
                    Zkusit znovu
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveLocalUpload(item.localId)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600"
                  >
                    Zrušit
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                  <p className="text-xs font-extrabold text-slate-900">
                    {item.stage === 'creating_draft'
                      ? 'Ukládám koncept a spouštím AI…'
                      : `Nahrávám fotky (${item.uploadedPhotos}/${item.totalPhotos})…`}
                  </p>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        12,
                        Math.round((item.uploadedPhotos / Math.max(1, item.totalPhotos)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      ))}

      {/* Loading skeleton */}
      {loading && !hasAnything && (
        <div className="py-16 text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-950" />
          <p className="mt-3 text-xs font-semibold text-slate-500">Načítám rozpracované koncepty…</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !hasAnything && (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.9}
                d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.9}
                d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </div>
          <h3 className="text-base font-black text-slate-950">Zatím nemáte žádné koncepty</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            Spusťte rychlý foťák, nafotíte klidně 5 produktů za sebou bez přerušení a AI z nich
            na pozadí připraví hotové produktové karty včetně gradingu A/B/C a ceny.
          </p>
          <button
            type="button"
            onClick={onOpenCamera}
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-slate-800 active:scale-95 transition-all"
          >
            Spustit rychlý foťák (AI)
          </button>
        </div>
      )}

      {/* Draft Cards List */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {drafts.map((draft) => (
          <DraftCard
            key={draft.id}
            draft={draft}
            categories={categories}
            isBazosVerified={isBazosVerified}
            onOpenBazosVerify={onOpenBazosVerify}
            onRetryAnalyze={onRetryAnalyze}
            onUpdateDraft={onUpdateDraft}
            onDeleteDraft={onDeleteDraft}
            onPublishSingle={handlePublishSingle}
            onPreviewImage={(url) => setPreviewUrl(url)}
            bulkPublishing={bulkPublishing}
          />
        ))}
      </div>

      {/* Sticky Bottom Bulk Action Bar */}
      {publishableDrafts.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(15,23,42,0.1)] backdrop-blur-xl">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-950">
                Připraveno k publikaci: {publishableDrafts.length}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {publishableDrafts.length > 1
                  ? 'Hromadná publikace rozloží bazary po 90 s (anti-spam)'
                  : 'Ihned v e-shopu i ve frontě na bazary'}
              </p>
            </div>

            <button
              type="button"
              disabled={bulkPublishing}
              onClick={() => void handlePublishAll()}
              className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 active:scale-95 transition-all disabled:opacity-60"
            >
              {bulkPublishing && bulkProgress ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>
                    Publikuji {bulkProgress.current}/{bulkProgress.total}…
                  </span>
                </>
              ) : (
                <span>
                  {publishableDrafts.length === 1
                    ? 'Publikovat (1)'
                    : `Publikovat vše (${publishableDrafts.length})`}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Lightbox Image Preview */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewUrl(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white"
          >
            ✕
          </button>
          <img
            src={previewUrl}
            alt="Detail fotografie"
            className="max-h-[88dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
