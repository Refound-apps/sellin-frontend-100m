'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { compressImageFile } from '@/lib/compressImage';
import type { CapturedPhoto } from '@/hooks/useIntakeQueue';

const MAX_PHOTOS_PER_PRODUCT = 20;
const MAX_CAPTURE_DIMENSION = 1440;
const MAX_VOICE_SECONDS = 15;

export interface SubmittedCameraProduct {
  photos: CapturedPhoto[];
  audioBase64: string | null;
  audioMimeType: string | null;
}

interface QuickCameraCaptureProps {
  onSubmitProduct: (product: SubmittedCameraProduct) => void;
  onFinish: () => void;
  analyzingCount: number;
  readyCount: number;
  accountLabel?: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return '';
}

export default function QuickCameraCapture({
  onSubmitProduct,
  onFinish,
  analyzingCount,
  readyCount,
  accountLabel,
}: QuickCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Camera state
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [flashActive, setFlashActive] = useState(false);

  // Batch & photos state
  const [productNumber, setProductNumber] = useState(1);
  const [submittedInSession, setSubmittedInSession] = useState(0);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Voice note state
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceNote, setVoiceNote] = useState<{
    base64: string;
    mimeType: string;
    durationSec: number;
  } | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);

  useEffect(() => {
    setVoiceSupported(
      typeof window !== 'undefined' &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== 'undefined'
    );
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCameraStream = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCameraStream();
      setCameraState('loading');
      setCameraError(null);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraState('fallback');
        setCameraError('Prohlížeč nepodporuje živý náhled kamery. Použijte tlačítka níže.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps?.torch));
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('ready');
      } catch (err: unknown) {
        console.warn('[QuickCameraCapture] Camera unavailable:', err);
        setCameraState('fallback');
        setCameraError(
          'Přístup ke kameře není povolen nebo kamera není dostupná. Můžete použít systémový foťák nebo galerii.'
        );
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    void startCameraStream(facingMode);
    return () => {
      stopCameraStream();
    };
  }, [facingMode, startCameraStream, stopCameraStream]);

  // Cleanup audio recording on unmount
  const stopVoiceRecordingInternal = useCallback(async (): Promise<{
    base64: string;
    mimeType: string;
    durationSec: number;
  } | null> => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsRecording(false);
      return voiceNote;
    }

    const capturedDuration = Math.max(1, recordingSec);

    return new Promise((resolve) => {
      recorder.onstop = async () => {
        try {
          const rawMime = (recorder.mimeType || 'audio/webm').split(';')[0].trim();
          const blob = new Blob(audioChunksRef.current, { type: rawMime });
          audioChunksRef.current = [];
          if (audioStreamRef.current) {
            audioStreamRef.current.getTracks().forEach((t) => t.stop());
            audioStreamRef.current = null;
          }
          setIsRecording(false);

          if (blob.size > 0 && blob.size <= 1.5 * 1024 * 1024) {
            const base64 = await blobToBase64(blob);
            const note = {
              base64,
              mimeType: rawMime,
              durationSec: capturedDuration,
            };
            setVoiceNote(note);
            resolve(note);
            return;
          }
          resolve(null);
        } catch {
          setIsRecording(false);
          resolve(null);
        }
      };

      try {
        recorder.stop();
      } catch {
        setIsRecording(false);
        resolve(null);
      }
    });
  }, [recordingSec, voiceNote]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleToggleVoice = async () => {
    if (isRecording) {
      await stopVoiceRecordingInternal();
      return;
    }

    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = audioStream;
      audioChunksRef.current = [];

      const mime = pickSupportedAudioMime();
      const recorder = mime
        ? new MediaRecorder(audioStream, { mimeType: mime, audioBitsPerSecond: 32000 })
        : new MediaRecorder(audioStream);

      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      setVoiceNote(null);
      setRecordingSec(0);
      setIsRecording(true);
      recorder.start(250);

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(25);
      }

      let sec = 0;
      voiceTimerRef.current = setInterval(() => {
        sec += 1;
        setRecordingSec(sec);
        if (sec >= MAX_VOICE_SECONDS) {
          void stopVoiceRecordingInternal();
        }
      }, 1000);
    } catch (err) {
      console.warn('[QuickCameraCapture] Mic unavailable:', err);
      showToast('Mikrofon není povolený — pokračujte focením.');
    }
  };

  const handleCaptureFrame = () => {
    if (cameraState !== 'ready' || !videoRef.current) return;
    if (photos.length >= MAX_PHOTOS_PER_PRODUCT) {
      showToast(`Maximum je ${MAX_PHOTOS_PER_PRODUCT} fotek na produkt.`);
      return;
    }

    const video = videoRef.current;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    // Immediate downscale to <= 1440px and release canvas memory right away (prevents iOS Safari RAM crash)
    let targetW = vw;
    let targetH = vh;
    if (vw > MAX_CAPTURE_DIMENSION || vh > MAX_CAPTURE_DIMENSION) {
      const ratio = Math.min(MAX_CAPTURE_DIMENSION / vw, MAX_CAPTURE_DIMENSION / vh);
      targetW = Math.max(1, Math.round(vw * ratio));
      targetH = Math.max(1, Math.round(vh * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

    // Free backing store immediately
    canvas.width = 0;
    canvas.height = 0;

    setFlashActive(true);
    setTimeout(() => setFlashActive(false), 120);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(35);
    }

    const photo: CapturedPhoto = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dataUrl,
      filename: `product_${productNumber}_${photos.length + 1}.jpg`,
    };
    setPhotos((prev) => [...prev, photo].slice(0, MAX_PHOTOS_PER_PRODUCT));
  };

  const handleFilesAdded = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_PHOTOS_PER_PRODUCT - photos.length;
    if (remaining <= 0) {
      showToast(`Maximum je ${MAX_PHOTOS_PER_PRODUCT} fotek na produkt.`);
      return;
    }

    const selected = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name))
      .slice(0, remaining);

    if (selected.length === 0) return;

    setProcessingFiles(true);
    try {
      const added: CapturedPhoto[] = [];
      for (const file of selected) {
        try {
          const compressed = await compressImageFile(file);
          added.push({
            id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dataUrl: compressed.data,
            filename: compressed.filename,
          });
        } catch (err) {
          console.warn('[QuickCameraCapture] Compress failed:', err);
        }
      }
      if (added.length > 0) {
        setPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS_PER_PRODUCT));
        showToast(
          added.length === 1
            ? 'Fotografie přidána k produktu.'
            : `Přidáno ${added.length} fotografií.`
        );
      }
    } finally {
      setProcessingFiles(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleNextProduct = async () => {
    if (photos.length === 0) {
      showToast('Vyfoťte nebo vyberte alespoň 1 fotku produktu.');
      return;
    }

    const activeVoice = isRecording ? await stopVoiceRecordingInternal() : voiceNote;
    const currentPhotos = [...photos];
    const currentNum = productNumber;

    // Immediately reset viewfinder for next item (non-blocking)
    setPhotos([]);
    setVoiceNote(null);
    setRecordingSec(0);
    setProductNumber((n) => n + 1);
    setSubmittedInSession((n) => n + 1);

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([30, 40, 30]);
    }

    onSubmitProduct({
      photos: currentPhotos,
      audioBase64: activeVoice?.base64 || null,
      audioMimeType: activeVoice?.mimeType || null,
    });

    showToast(`Produkt #${currentNum} odeslán do AI na pozadí`);
  };

  const handleFinishSession = async () => {
    if (photos.length > 0) {
      const activeVoice = isRecording ? await stopVoiceRecordingInternal() : voiceNote;
      onSubmitProduct({
        photos: [...photos],
        audioBase64: activeVoice?.base64 || null,
        audioMimeType: activeVoice?.mimeType || null,
      });
      setPhotos([]);
      setVoiceNote(null);
    } else if (isRecording) {
      await stopVoiceRecordingInternal();
    }
    stopCameraStream();
    onFinish();
  };

  const totalPendingOrReady = analyzingCount + readyCount;

  const helperText =
    photos.length === 0
      ? '1. fotka: vyfoťte celý produkt v popředí'
      : photos.length === 1
        ? '2. fotka: přibližte rozměr pneu, ET nebo štítek'
        : 'Přidejte další detail nebo ťukněte na „Další produkt“';

  return (
    <div className="fixed inset-0 z-[60] flex h-[100dvh] w-full flex-col bg-slate-950 text-white select-none overflow-hidden">
      {/* Hidden native inputs for Macro/Flash & Gallery */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
      />

      {/* TOP BAR */}
      <div className="relative z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/55 to-transparent px-3.5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={() => void handleFinishSession()}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md active:scale-95 transition-transform"
        >
          <span>←</span>
          <span>Zpět</span>
        </button>

        {/* Live batch pill */}
        <div className="flex flex-col items-center min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 border border-white/15 px-3 py-1 backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-extrabold tracking-tight">
              Produkt #{productNumber}
            </span>
            <span className="text-white/40">|</span>
            <span className="text-xs font-semibold text-white/85 tabular-nums">
              {photos.length}/{MAX_PHOTOS_PER_PRODUCT}
            </span>
          </div>
          {(submittedInSession > 0 || totalPendingOrReady > 0) && (
            <span className="mt-0.5 text-[10px] font-semibold text-emerald-300/95 truncate max-w-[180px]">
              {analyzingCount > 0 ? `${analyzingCount} AI zpracovává` : ''}
              {analyzingCount > 0 && readyCount > 0 ? ' • ' : ''}
              {readyCount > 0 ? `${readyCount} hotovo` : ''}
            </span>
          )}
        </div>

        {/* Done / Go to Drafts button */}
        <button
          type="button"
          onClick={() => void handleFinishSession()}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-sm active:scale-95 transition-all ${
            photos.length > 0 || totalPendingOrReady > 0
              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              : 'bg-white/15 text-white backdrop-blur-md'
          }`}
        >
          <span>Hotovo</span>
          {(totalPendingOrReady + (photos.length > 0 ? 1 : 0)) > 0 && (
            <span className="inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-slate-950/20 px-1 text-[10px] font-black">
              {totalPendingOrReady + (photos.length > 0 ? 1 : 0)}
            </span>
          )}
        </button>
      </div>

      {/* VIEWFINDER AREA */}
      <div className="relative flex-1 overflow-hidden bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${cameraState === 'ready' ? 'opacity-100' : 'opacity-0'}`}
        />

        {/* Shutter flash feedback */}
        {flashActive && (
          <div className="pointer-events-none absolute inset-0 z-30 bg-white/75 transition-opacity" />
        )}

        {/* Framing guide (subtle corners) */}
        {cameraState === 'ready' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
            <div className="relative h-64 w-64 sm:h-80 sm:w-80 opacity-45">
              <div className="absolute left-0 top-0 h-7 w-7 border-l-2 border-t-2 border-white rounded-tl-xl" />
              <div className="absolute right-0 top-0 h-7 w-7 border-r-2 border-t-2 border-white rounded-tr-xl" />
              <div className="absolute bottom-0 left-0 h-7 w-7 border-b-2 border-l-2 border-white rounded-bl-xl" />
              <div className="absolute bottom-0 right-0 h-7 w-7 border-b-2 border-r-2 border-white rounded-br-xl" />
            </div>
          </div>
        )}

        {/* Contextual 1-line hint & camera tools */}
        {cameraState === 'ready' && (
          <>
            <div className="pointer-events-none absolute top-2 inset-x-4 flex justify-center">
              <div className="rounded-full bg-black/55 px-3.5 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-md text-center">
                {helperText}
              </div>
            </div>

            {/* Right side quick tools: Torch (only if supported) + Flip + Native Macro */}
            <div className="absolute right-3 top-14 z-20 flex flex-col gap-2">
              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  aria-label="Přepnout svítilnu"
                  className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md active:scale-95 transition-all ${
                    torchOn
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-white/20 bg-black/50 text-white'
                  }`}
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    />
                  </svg>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                aria-label="Přepnout kameru"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md active:scale-95 transition-all"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
              </button>

              {/* 1-tap Native Camera for iOS Macro / Flash */}
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                title="Systémový foťák (makro a blesk pro DOT / ET kódy)"
                className="flex flex-col items-center justify-center rounded-2xl border border-white/25 bg-black/55 px-2 py-1.5 text-[9px] font-bold text-white backdrop-blur-md active:scale-95 transition-all"
              >
                <svg className="h-4 w-4 mb-0.5 text-amber-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                </svg>
                <span>Makro</span>
              </button>
            </div>
          </>
        )}

        {/* Loading state */}
        {cameraState === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
            <p className="text-sm font-semibold text-white/85">Spouštím fotoaparát…</p>
          </div>
        )}

        {/* Fallback if live camera blocked or desktop without webcam */}
        {cameraState === 'fallback' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/10 text-white">
              <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </div>
            <div className="max-w-xs space-y-1">
              <p className="text-base font-bold text-white">Přidejte fotky produktu #{productNumber}</p>
              <p className="text-xs text-slate-400">{cameraError}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 active:scale-95 transition-transform"
              >
                <span>Vyfotit telefonem</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white active:scale-95 transition-transform"
              >
                <span>Vybrat z galerie</span>
              </button>
            </div>
          </div>
        )}

        {/* Toast overlay */}
        {toast && (
          <div className="pointer-events-none absolute bottom-4 inset-x-4 z-30 flex justify-center">
            <div className="rounded-2xl bg-emerald-500/95 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg backdrop-blur-md">
              {toast}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM CONTROLS PANEL */}
      <div className="relative z-20 bg-slate-950/95 border-t border-white/10 px-3.5 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl space-y-2.5">
        {/* Filmstrip of captured photos for current product */}
        {photos.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {photos.map((photo, idx) => (
              <div
                key={photo.id}
                className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-slate-900"
              >
                <img
                  src={photo.dataUrl}
                  alt={`Fotka ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute bottom-0.5 left-0.5 rounded bg-emerald-500 px-1 text-[9px] font-black text-slate-950">
                    1
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(photo.id)}
                  aria-label="Smazat fotku"
                  className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-[10px] font-bold text-white"
                >
                  ✕
                </button>
              </div>
            ))}
            {processingFiles && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-white/25 bg-white/5">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
              </div>
            )}
          </div>
        )}

        {/* Optional Voice Note Bar (3-15s) */}
        {voiceSupported && (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/5 border border-white/10 px-3 py-1.5">
            {isRecording ? (
              <div className="flex flex-1 items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <span className="text-xs font-bold text-rose-300 tabular-nums">
                    Nahrávám hlasovku 0:{String(recordingSec).padStart(2, '0')} / 0:{MAX_VOICE_SECONDS}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleVoice()}
                  className="rounded-xl bg-rose-500 px-3 py-1 text-xs font-extrabold text-white active:scale-95"
                >
                  Stop
                </button>
              </div>
            ) : voiceNote ? (
              <div className="flex flex-1 items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-xs font-bold">
                    Hlasovka uložena ({voiceNote.durationSec}s) — AI ji přepíše
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceNote(null)}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80 hover:text-white"
                >
                  Smazat
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleToggleVoice()}
                className="flex flex-1 items-center justify-between gap-2 text-left active:opacity-80"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-emerald-300">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.2}
                        d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                      />
                    </svg>
                  </span>
                  <span className="truncate text-[11px] font-medium text-white/80">
                    Hlasovka (volitelné): např. „4 ks, 5x112, vzorek 6 mm, 4500 Kč“
                  </span>
                </div>
                <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-white">
                  Nahrát
                </span>
              </button>
            )}
          </div>
        )}

        {/* Main Thumb-Ergonomic Shutter Row */}
        <div className="grid grid-cols-3 items-center gap-2 pt-0.5">
          {/* Left: Gallery picker */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={processingFiles}
              className="flex flex-col items-center justify-center rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2 text-white active:scale-95 transition-transform"
            >
              <svg className="h-5 w-5 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.9}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <span className="text-[10px] font-bold">Galerie</span>
            </button>
          </div>

          {/* Center: Big Rapid Shutter */}
          <div className="flex items-center justify-center">
            {cameraState === 'ready' ? (
              <button
                type="button"
                onClick={handleCaptureFrame}
                disabled={photos.length >= MAX_PHOTOS_PER_PRODUCT}
                aria-label="Vyfotit snímek"
                className="flex h-[70px] w-[70px] items-center justify-center rounded-full border-4 border-white p-1 active:scale-90 transition-transform disabled:opacity-40"
              >
                <span className="h-full w-full rounded-full bg-white" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                aria-label="Vyfotit systémovým fotoaparátem"
                className="flex h-[70px] w-[70px] items-center justify-center rounded-full border-4 border-emerald-400 p-1 active:scale-90 transition-transform"
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-emerald-400 text-slate-950 font-black text-xs">
                  Foto
                </span>
              </button>
            )}
          </div>

          {/* Right: + Další produkt (Batch Next) */}
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => void handleNextProduct()}
              disabled={photos.length === 0}
              className={`flex flex-col items-center justify-center rounded-2xl px-3 py-2 text-center transition-all active:scale-95 ${
                photos.length > 0
                  ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-md shadow-emerald-500/20'
                  : 'bg-white/10 text-white/40 border border-white/10 cursor-not-allowed'
              }`}
            >
              <span className="text-sm font-black leading-none">+ Další</span>
              <span className="mt-0.5 text-[10px] font-bold opacity-85">produkt</span>
            </button>
          </div>
        </div>

        {accountLabel && (
          <p className="text-center text-[10px] font-medium text-white/45 truncate">
            Účet: {accountLabel}
          </p>
        )}
      </div>
    </div>
  );
}
