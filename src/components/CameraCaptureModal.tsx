import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
}

const MAX_DIMENSION = 640;
const MAX_DATA_URL_LENGTH = 235000;

function compressVideoFrameToDataUrl(video: HTMLVideoElement): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = Math.min(1, MAX_DIMENSION / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, width, height);

  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return dataUrl;
    }
  }
  return canvas.toDataURL('image/jpeg', 0.3);
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedUrl, setCapturedUrl] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [starting, setStarting] = useState<boolean>(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setErrorMsg('');
      setStarting(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setErrorMsg(
          'المتصفح لا يدعم فتح الكاميرا مباشرة. يمكنك استخدام التصوير عبر كاميرا الجهاز.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setErrorMsg(
          'تعذر الوصول إلى الكاميرا. تأكد من السماح للمتصفح باستخدام الكاميرا أو توصيلها.'
        );
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedUrl('');
      setErrorMsg('');
      return;
    }
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [open, facingMode, startCamera, stopStream]);

  if (!open) return null;

  const handleTakePhoto = () => {
    if (!videoRef.current) return;
    const dataUrl = compressVideoFrameToDataUrl(videoRef.current);
    if (!dataUrl) {
      setErrorMsg('تعذر التقاط الصورة، حاول مرة أخرى.');
      return;
    }
    setCapturedUrl(dataUrl);
    stopStream();
  };

  const handleRetake = () => {
    setCapturedUrl('');
    void startCamera(facingMode);
  };

  const handleConfirm = () => {
    if (!capturedUrl) return;
    onCapture(capturedUrl);
    onClose();
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        onCapture(dataUrl);
        onClose();
      }
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMsg('تعذر قراءة الصورة الملتقطة.');
    };
    img.src = objectUrl;
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
            <Camera className="w-4 h-4 text-blue-600" />
            <span>التقاط صورة الصنف بالكاميرا</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {errorMsg ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold text-center space-y-3">
              <p>{errorMsg}</p>
              <input
                ref={fallbackInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFallbackFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>فتح كاميرا الجهاز / اختيار صورة</span>
              </button>
            </div>
          ) : capturedUrl ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center max-h-72">
              <img
                src={capturedUrl}
                alt="الصورة الملتقطة"
                className="max-h-72 w-auto object-contain"
              />
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center min-h-[240px] max-h-72">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-72 object-cover"
              />
              {starting && (
                <div className="absolute inset-0 bg-slate-900/60 text-white text-xs font-bold flex items-center justify-center">
                  جاري تشغيل الكاميرا...
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {capturedUrl ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>إعادة التصوير</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>اعتماد الصورة</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                  }
                  disabled={Boolean(errorMsg)}
                  className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  title="تبديل الكاميرا (أمامية / خلفية)"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>تبديل الكاميرا</span>
                </button>
                <button
                  type="button"
                  onClick={handleTakePhoto}
                  disabled={starting || Boolean(errorMsg)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Camera className="w-4 h-4" />
                  <span>التقاط الصورة</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
