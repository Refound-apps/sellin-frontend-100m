'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadSingleImageToR2 } from '@/lib/api';
import type { OfferDraft } from '@/lib/quickCreate';

export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  filename: string;
}

export interface LocalUploadItem {
  localId: string;
  batchId: string;
  bbEmail: string;
  previewDataUrl: string;
  totalPhotos: number;
  uploadedPhotos: number;
  hasVoice: boolean;
  stage: 'uploading' | 'creating_draft' | 'error';
  error?: string;
  photos: CapturedPhoto[];
  audioBase64?: string | null;
  audioMimeType?: string | null;
}

export interface EnqueueProductInput {
  photos: CapturedPhoto[];
  bbEmail: string;
  batchId: string;
  audioBase64?: string | null;
  audioMimeType?: string | null;
  marketplace?: string[];
  location?: string;
  zipcode?: string;
  autorenewFreq?: string;
}

async function uploadWithRetry(
  photo: CapturedPhoto,
  retries = 2
): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await uploadSingleImageToR2({
        data: photo.dataUrl,
        filename: photo.filename,
      });
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Nahrání fotografie selhalo.');
}

export function useIntakeQueue(bbEmailFilter?: string) {
  const [drafts, setDrafts] = useState<OfferDraft[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const [localUploads, setLocalUploads] = useState<LocalUploadItem[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshDrafts = useCallback(async () => {
    try {
      const qs = bbEmailFilter ? `?bb_email=${encodeURIComponent(bbEmailFilter)}` : '';
      const res = await fetch(`/api/drafts${qs}`, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (mountedRef.current && json?.success && Array.isArray(json.drafts)) {
        setDrafts(json.drafts);
      }
    } catch (err) {
      console.error('[useIntakeQueue] refreshDrafts error:', err);
    } finally {
      if (mountedRef.current) {
        setLoadingDrafts(false);
      }
    }
  }, [bbEmailFilter]);

  useEffect(() => {
    setLoadingDrafts(true);
    void refreshDrafts();
  }, [refreshDrafts]);

  // Poll while any DB draft is still analyzing or publishing
  const hasInFlightDbDrafts = drafts.some(
    (d) => d.status === 'analyzing' || d.status === 'uploading' || d.status === 'publishing'
  );

  useEffect(() => {
    if (!hasInFlightDbDrafts) return;
    const timer = setInterval(() => {
      void refreshDrafts();
    }, 2500);
    return () => clearInterval(timer);
  }, [hasInFlightDbDrafts, refreshDrafts]);

  // Guard accidental page close ONLY while local R2 uploads are in flight
  const hasActiveLocalUploads = localUploads.some(
    (u) => u.stage === 'uploading' || u.stage === 'creating_draft'
  );

  useEffect(() => {
    if (!hasActiveLocalUploads) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Probíhá nahrávání fotografií. Opravdu chcete stránku opustit?';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasActiveLocalUploads]);

  const runLocalItemPipeline = useCallback(
    async (
      item: LocalUploadItem,
      defaults?: {
        marketplace?: string[];
        location?: string;
        zipcode?: string;
        autorenewFreq?: string;
      }
    ) => {
      try {
        const uploadedUrls: string[] = [];

        for (let i = 0; i < item.photos.length; i++) {
          const url = await uploadWithRetry(item.photos[i]);
          uploadedUrls.push(url);
          if (mountedRef.current) {
            setLocalUploads((prev) =>
              prev.map((u) =>
                u.localId === item.localId
                  ? { ...u, uploadedPhotos: i + 1 }
                  : u
              )
            );
          }
        }

        if (mountedRef.current) {
          setLocalUploads((prev) =>
            prev.map((u) =>
              u.localId === item.localId ? { ...u, stage: 'creating_draft' } : u
            )
          );
        }

        // Persist draft in Supabase immediately so reload/crash never loses photos
        const createRes = await fetch('/api/drafts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bb_email: item.bbEmail,
            batch_id: item.batchId,
            images: uploadedUrls,
            marketplace: defaults?.marketplace,
            location: defaults?.location,
            zipcode: defaults?.zipcode,
            autorenew_freq: defaults?.autorenewFreq,
          }),
        });

        const createJson = await createRes.json().catch(() => null);
        if (!createRes.ok || !createJson?.success || !createJson?.draft) {
          throw new Error(createJson?.error || 'Nepodařilo se uložit koncept.');
        }

        const createdDraft: OfferDraft = createJson.draft;

        // Remove from localUploads and insert into DB drafts list immediately
        if (mountedRef.current) {
          setLocalUploads((prev) => prev.filter((u) => u.localId !== item.localId));
          setDrafts((prev) => [createdDraft, ...prev.filter((d) => d.id !== createdDraft.id)]);
        }

        // Trigger AI Vision (+ optional audio) analysis on server
        const aiRes = await fetch('/api/ai/analyze-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            draftId: createdDraft.id,
            audioBase64: item.audioBase64 || undefined,
            audioMimeType: item.audioMimeType || undefined,
          }),
        });

        const aiJson = await aiRes.json().catch(() => null);
        if (mountedRef.current && aiJson?.draft) {
          setDrafts((prev) =>
            prev.map((d) => (d.id === createdDraft.id ? aiJson.draft : d))
          );
        } else {
          // Refresh to pick up error status saved by server
          void refreshDrafts();
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Nahrání produktu selhalo.';
        if (mountedRef.current) {
          setLocalUploads((prev) =>
            prev.map((u) =>
              u.localId === item.localId
                ? { ...u, stage: 'error', error: message }
                : u
            )
          );
        }
      }
    },
    [refreshDrafts]
  );

  const enqueueCapturedProduct = useCallback(
    (input: EnqueueProductInput) => {
      if (input.photos.length === 0) return;

      const localId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const item: LocalUploadItem = {
        localId,
        batchId: input.batchId,
        bbEmail: input.bbEmail,
        previewDataUrl: input.photos[0].dataUrl,
        totalPhotos: input.photos.length,
        uploadedPhotos: 0,
        hasVoice: Boolean(input.audioBase64),
        stage: 'uploading',
        photos: input.photos,
        audioBase64: input.audioBase64 || null,
        audioMimeType: input.audioMimeType || null,
      };

      setLocalUploads((prev) => [item, ...prev]);

      // Fire-and-forget background pipeline on page level (survives view switches)
      void runLocalItemPipeline(item, {
        marketplace: input.marketplace,
        location: input.location,
        zipcode: input.zipcode,
        autorenewFreq: input.autorenewFreq,
      });
    },
    [runLocalItemPipeline]
  );

  const retryLocalUpload = useCallback(
    (localId: string) => {
      const target = localUploads.find((u) => u.localId === localId);
      if (!target) return;
      const resetItem: LocalUploadItem = {
        ...target,
        stage: 'uploading',
        uploadedPhotos: 0,
        error: undefined,
      };
      setLocalUploads((prev) =>
        prev.map((u) => (u.localId === localId ? resetItem : u))
      );
      void runLocalItemPipeline(resetItem);
    },
    [localUploads, runLocalItemPipeline]
  );

  const removeLocalUpload = useCallback((localId: string) => {
    setLocalUploads((prev) => prev.filter((u) => u.localId !== localId));
  }, []);

  const retryAnalyze = useCallback(
    async (draftId: string) => {
      setDrafts((prev) =>
        prev.map((d) =>
          d.id === draftId ? { ...d, status: 'analyzing', error_message: null } : d
        )
      );
      try {
        const res = await fetch('/api/ai/analyze-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ draftId }),
        });
        const json = await res.json().catch(() => null);
        if (mountedRef.current && json?.draft) {
          setDrafts((prev) => prev.map((d) => (d.id === draftId ? json.draft : d)));
        } else {
          await refreshDrafts();
        }
      } catch {
        await refreshDrafts();
      }
    },
    [refreshDrafts]
  );

  const updateDraft = useCallback(
    async (draftId: string, patch: Record<string, unknown>): Promise<OfferDraft | null> => {
      // Optimistic local merge
      setDrafts((prev) =>
        prev.map((d) => (d.id === draftId ? ({ ...d, ...patch } as OfferDraft) : d))
      );

      try {
        const res = await fetch(`/api/drafts/${draftId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success && json?.draft) {
          if (mountedRef.current) {
            setDrafts((prev) => prev.map((d) => (d.id === draftId ? json.draft : d)));
          }
          return json.draft as OfferDraft;
        }
      } catch (err) {
        console.error('[useIntakeQueue] updateDraft failed:', err);
      }
      return null;
    },
    []
  );

  const deleteDraft = useCallback(async (draftId: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
    try {
      await fetch(`/api/drafts/${draftId}`, { method: 'DELETE' });
    } catch (err) {
      console.error('[useIntakeQueue] deleteDraft failed:', err);
    }
  }, []);

  const publishDraft = useCallback(
    async (
      draftId: string,
      runAfterDelaySec = 0
    ): Promise<{ success: boolean; error?: string }> => {
      setDrafts((prev) =>
        prev.map((d) =>
          d.id === draftId ? { ...d, status: 'publishing', error_message: null } : d
        )
      );
      try {
        const res = await fetch(`/api/drafts/${draftId}/publish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ run_after_delay_sec: runAfterDelaySec }),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          if (mountedRef.current) {
            setDrafts((prev) => prev.filter((d) => d.id !== draftId));
          }
          return { success: true };
        }
        const errMsg = json?.error || 'Publikace se nezdařila.';
        if (mountedRef.current) {
          setDrafts((prev) =>
            prev.map((d) =>
              d.id === draftId ? { ...d, status: 'ready', error_message: errMsg } : d
            )
          );
        }
        return { success: false, error: errMsg };
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : 'Chyba sítě při publikaci.';
        if (mountedRef.current) {
          setDrafts((prev) =>
            prev.map((d) =>
              d.id === draftId ? { ...d, status: 'ready', error_message: errMsg } : d
            )
          );
        }
        return { success: false, error: errMsg };
      }
    },
    []
  );

  const analyzingCount =
    localUploads.filter((u) => u.stage !== 'error').length +
    drafts.filter((d) => d.status === 'analyzing' || d.status === 'uploading').length;
  const readyCount = drafts.filter((d) => d.status === 'ready').length;

  return {
    drafts,
    loadingDrafts,
    localUploads,
    analyzingCount,
    readyCount,
    hasActiveLocalUploads,
    refreshDrafts,
    enqueueCapturedProduct,
    retryLocalUpload,
    removeLocalUpload,
    retryAnalyze,
    updateDraft,
    deleteDraft,
    publishDraft,
  };
}
