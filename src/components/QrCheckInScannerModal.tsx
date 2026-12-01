import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImageUp,
  Keyboard,
  QrCode,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import jsQR from 'jsqr';
import type { Appointment, Language } from '../types/sehati';
import { t } from '../data/i18n';
import { extractPassCode, type CheckInScanResult } from '../utils/qrPass';

export interface QuickPassCandidate {
  passCode: string;
  label: string;
  sublabel: string;
}

interface QrCheckInScannerModalProps {
  lang: Language;
  appointments: Appointment[];
  extraCandidates?: QuickPassCandidate[];
  onVerifyPassCode: (rawCode: string) => CheckInScanResult;
  onClose: () => void;
}

type ScannerTab = 'camera' | 'upload' | 'manual';

export function QrCheckInScannerModal({
  lang,
  appointments,
  extraCandidates = [],
  onVerifyPassCode,
  onClose,
}: QrCheckInScannerModalProps) {
  const dict = t(lang);
  const c = dict.clinicConsole;

  const [activeTab, setActiveTab] = useState<ScannerTab>('camera');
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [cameraRetryTick, setCameraRetryTick] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [scanResult, setScanResult] = useState<CheckInScanResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onVerifyPassCodeRef = useRef(onVerifyPassCode);
  onVerifyPassCodeRef.current = onVerifyPassCode;

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedPayload = useCallback(
    (rawPayload: string) => {
      const extracted = extractPassCode(rawPayload);
      if (!extracted) return;
      stopCamera();
      const result = onVerifyPassCodeRef.current(extracted);
      setScanResult(result);
    },
    [stopCamera],
  );

  // Live Camera Loop
  useEffect(() => {
    if (activeTab !== 'camera' || scanResult !== null) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraState('starting');

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) setCameraState('unavailable');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        video.srcObject = stream;
        await video.play();

        if (!cancelled) {
          setCameraState('ready');
        }

        let lastScanTime = 0;
        const scanFrame = (timestamp: number) => {
          if (cancelled) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (
            v &&
            canvas &&
            v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            timestamp - lastScanTime >= 120
          ) {
            lastScanTime = timestamp;
            const rawWidth = v.videoWidth || 640;
            const rawHeight = v.videoHeight || 480;
            if (rawWidth > 0 && rawHeight > 0) {
              const scale = Math.min(1, 720 / Math.max(rawWidth, rawHeight));
              const width = Math.max(1, Math.round(rawWidth * scale));
              const height = Math.max(1, Math.round(rawHeight * scale));
              if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, width, height);
                const imageData = ctx.getImageData(0, 0, width, height);
                const code = jsQR(imageData.data, imageData.width, imageData.height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (code?.data) {
                  handleDecodedPayload(code.data);
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        if (!cancelled) {
          setCameraState('unavailable');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [activeTab, cameraRetryTick, scanResult, handleDecodedPayload, stopCamera]);

  // Escape key close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, stopCamera]);

  const handleUploadImage = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setUploadError(c.scannerUploadDecodeError);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current ?? document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || canvas.width === 0 || canvas.height === 0) {
          setUploadError(c.scannerUploadDecodeError);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded?.data) {
          setUploadError(c.scannerUploadDecodeError);
          return;
        }
        handleDecodedPayload(decoded.data);
      };
      img.onerror = () => setUploadError(c.scannerUploadDecodeError);
      img.src = dataUrl;
    };
    reader.onerror = () => setUploadError(c.scannerUploadDecodeError);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDecodedPayload(manualCode);
  };

  const handleResetScan = () => {
    setScanResult(null);
    setUploadError(null);
    setManualCode('');
  };

  const upcomingCandidates: QuickPassCandidate[] = [
    ...appointments
      .filter((apt) => apt.status === 'upcoming')
      .map((apt) => ({
        passCode: apt.passCode,
        label: apt.doctorName[lang],
        sublabel: `${apt.date} · ${apt.time}`,
      })),
    ...extraCandidates,
  ];

  // Deduplicate by passCode
  const uniqueCandidates = upcomingCandidates.filter(
    (item, idx, arr) =>
      arr.findIndex((other) => other.passCode.toUpperCase() === item.passCode.toUpperCase()) ===
      idx,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-5 shadow-2xl sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                {c.scannerTitle}
              </h3>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                {c.scannerSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={dict.actions.close}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Offscreen canvas for frame / image decoding */}
        <canvas ref={canvasRef} className="hidden" />

        {scanResult ? (
          <div className="mt-5 space-y-4">
            <div
              className={`rounded-2xl border p-5 ${
                scanResult.outcome === 'completed_now'
                  ? 'border-[#14B8A6]/50 bg-[#ECFDF5] dark:border-teal-800 dark:bg-teal-950/40'
                  : scanResult.outcome === 'already_completed'
                    ? 'border-slate-200 bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800'
                    : 'border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30'
              }`}
            >
              <div className="flex items-start gap-3">
                {scanResult.outcome === 'completed_now' ||
                scanResult.outcome === 'already_completed' ? (
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                ) : (
                  <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div
                    className={`text-sm font-bold ${
                      scanResult.outcome === 'completed_now'
                        ? 'text-[#0F766E] dark:text-teal-200'
                        : scanResult.outcome === 'already_completed'
                          ? 'text-[#0F172A] dark:text-white'
                          : 'text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {scanResult.outcome === 'completed_now'
                      ? c.scannerStatusCompletedNow
                      : scanResult.outcome === 'already_completed'
                        ? c.scannerStatusAlreadyCompleted
                        : scanResult.outcome === 'cancelled'
                          ? c.scannerStatusCancelled
                          : c.scannerStatusNotFound}
                  </div>

                  <div className="font-data text-xs font-bold text-[#0F172A] dark:text-slate-200">
                    {c.scannerPassCodeLabel}: {scanResult.passCode}
                  </div>

                  {(scanResult.patientName || scanResult.doctorName) && (
                    <div className="space-y-0.5 pt-1 text-xs text-[#475569] dark:text-slate-300">
                      {scanResult.patientName && (
                        <div className="font-semibold text-[#0F172A] dark:text-white">
                          {scanResult.patientName}
                        </div>
                      )}
                      {scanResult.doctorName && <div>{scanResult.doctorName}</div>}
                      {scanResult.clinicName && <div>{scanResult.clinicName}</div>}
                      {(scanResult.date || scanResult.time) && (
                        <div className="font-data">
                          {[scanResult.date, scanResult.time].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={handleResetScan}
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>{c.scannerScanNext}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
              >
                {dict.actions.close}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Mode Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#CBD5E1] bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('camera')}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'camera'
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Camera className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>{c.scannerTabCamera}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'upload'
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <ImageUp className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>{c.scannerTabUpload}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('manual')}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'manual'
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Keyboard className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>{c.scannerTabManual}</span>
              </button>
            </div>

            {/* Camera Tab */}
            {activeTab === 'camera' && (
              <div className="space-y-3">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${
                      cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {/* Crisp Static Corner Framing Brackets */}
                  {cameraState === 'ready' && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-10">
                      <div className="relative h-44 w-44">
                        <span className="absolute top-0 left-0 h-7 w-7 rounded-tl-xl border-t-4 border-l-4 border-[#14B8A6]" />
                        <span className="absolute top-0 right-0 h-7 w-7 rounded-tr-xl border-t-4 border-r-4 border-[#14B8A6]" />
                        <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-[#14B8A6]" />
                        <span className="absolute right-0 bottom-0 h-7 w-7 rounded-br-xl border-r-4 border-b-4 border-[#14B8A6]" />
                      </div>
                    </div>
                  )}

                  {cameraState === 'starting' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-xs font-medium text-slate-200">
                      <Camera className="h-8 w-8 text-[#14B8A6]" />
                      <span>{c.scannerStartingCamera}</span>
                    </div>
                  )}

                  {cameraState === 'unavailable' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900 p-6 text-center">
                      <AlertCircle className="h-8 w-8 text-amber-400" />
                      <p className="max-w-xs text-xs leading-relaxed text-slate-200">
                        {c.scannerCameraUnavailable}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCameraRetryTick((n) => n + 1)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{c.scannerRetryCamera}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('upload')}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E]"
                        >
                          <ImageUp className="h-3.5 w-3.5" />
                          <span>{c.scannerTabUpload}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {cameraState === 'ready' && (
                  <p className="text-center text-xs font-medium text-[#475569] dark:text-slate-300">
                    {c.scannerCameraReady}
                  </p>
                )}
              </div>
            )}

            {/* Upload QR Image Tab */}
            {activeTab === 'upload' && (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-10 text-center transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-[#14B8A6] dark:hover:bg-teal-950/30"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                    <ImageUp className="h-6 w-6" />
                  </div>
                  <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {c.scannerUploadPrompt}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-slate-400">
                    {c.scannerUploadHint}
                  </div>
                </button>

                {uploadError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
              </div>
            )}

            {/* Manual Pass Code Tab */}
            {activeTab === 'manual' && (
              <form onSubmit={handleManualSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="manual-pass-code"
                    className="mb-1.5 block text-xs font-semibold text-[#0F172A] dark:text-slate-200"
                  >
                    {c.scannerManualLabel}
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="manual-pass-code"
                      type="text"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      placeholder={c.scannerManualPlaceholder}
                      className="font-data min-h-[46px] flex-1 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-sm font-semibold text-[#0F172A] uppercase placeholder:normal-case focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[46px] items-center justify-center whitespace-nowrap rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                    >
                      {c.scannerVerifyBtn}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Quick Upcoming Pass Shortcuts for instant check-in */}
            {uniqueCandidates.length > 0 && (
              <div className="border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-[#475569] dark:text-slate-400">
                  {c.scannerQuickPasses}
                </div>
                <div className="space-y-1.5">
                  {uniqueCandidates.slice(0, 4).map((cand) => (
                    <button
                      key={cand.passCode}
                      type="button"
                      onClick={() => handleDecodedPayload(cand.passCode)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-start transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5] dark:border-slate-800 dark:bg-slate-800/70 dark:hover:border-[#14B8A6] dark:hover:bg-teal-950/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-[#0F172A] dark:text-white">
                          {cand.label}
                        </div>
                        <div className="font-data truncate text-[11px] text-[#475569] dark:text-slate-400">
                          {cand.sublabel}
                        </div>
                      </div>
                      <span className="font-data shrink-0 rounded-lg bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-slate-200 dark:bg-slate-900 dark:text-[#14B8A6] dark:ring-slate-700">
                        {cand.passCode}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
