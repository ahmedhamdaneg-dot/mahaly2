import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Keyboard, ScanLine, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

interface BarcodeDetectorInstance {
  detect: (
    source: HTMLVideoElement
  ) => Promise<Array<{ rawValue?: string; format?: string }>>;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  title,
  onDetected,
  onClose,
}) => {
  const { t, dir } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [lastScanned, setLastScanned] = useState('');

  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let rafId = 0;

    const stopStream = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
    };

    const startCamera = async () => {
      setCameraError('');
      setLastScanned('');

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(tRef.current('barcodeScanner.errNoMedia'));
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorInstance;
          }
        ).BarcodeDetector;

        if (!DetectorCtor) {
          setCameraError(tRef.current('barcodeScanner.errNoDetector'));
          return;
        }

        const detector = new DetectorCtor({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'qr_code'],
        });

        let lastTriggerTime = 0;
        const tick = async () => {
          if (cancelled) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              const hit = codes.find((c) => c.rawValue && c.rawValue.trim());
              if (hit?.rawValue) {
                const code = hit.rawValue.trim();
                const now = Date.now();
                if (now - lastTriggerTime > 1200) {
                  lastTriggerTime = now;
                  setLastScanned(code);
                  onDetectedRef.current(code);
                }
              }
            } catch {
              // ignore transient frame decode error
            }
          }
          rafId = requestAnimationFrame(() => void tick());
        };
        rafId = requestAnimationFrame(() => void tick());
      } catch {
        if (!cancelled) {
          setCameraError(tRef.current('barcodeScanner.errDenied'));
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    setLastScanned(trimmed);
    onDetected(trimmed);
    setManualCode('');
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-slate-900 text-sm">
            <Camera className="w-4 h-4 text-blue-600" />
            <span>{title || t('barcodeScanner.defaultTitle')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-200">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {cameraActive && (
              <div className="pointer-events-none absolute inset-6 border-2 border-emerald-400/80 rounded-xl flex items-center justify-center">
                <ScanLine className="w-8 h-8 text-emerald-400/75" />
              </div>
            )}
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-slate-300 gap-2">
                <Camera className="w-8 h-8 text-slate-400" />
                <span className="text-[11px] leading-relaxed">
                  {cameraError || t('barcodeScanner.startingCamera')}
                </span>
              </div>
            )}
          </div>

          {cameraError && cameraActive && (
            <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
              {cameraError}
            </div>
          )}

          {lastScanned && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t('barcodeScanner.capturedLabel')}</span>
              <span className="font-mono tabular-nums" dir="ltr">
                {lastScanned}
              </span>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="flex items-center gap-1.5 font-bold text-slate-700">
              <Keyboard className="w-3.5 h-3.5 text-blue-600" />
              <span>{t('barcodeScanner.manualLabel')}</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                dir="ltr"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t('barcodeScanner.manualPlaceholder')}
                className="flex-1 px-3 py-2.5 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('barcodeScanner.addBtn')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
