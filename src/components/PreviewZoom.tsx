import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { InvoicePaperSize } from '../types/store';

/** Fixed layout width per paper, so zooming and exporting never reflow the design. */
export const PAPER_PREVIEW_WIDTH: Record<InvoicePaperSize, number> = {
  a4: 720,
  a5: 520,
  '80mm': 350,
  '58mm': 260,
};

const clamp = (v: number) => Math.min(2.5, Math.max(0.4, Math.round(v * 100) / 100));

/** Preview-only zoom. Starts fitted to the available width until the user picks a value. */
export function usePreviewZoom(paperWidth: number, ready = true) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [manual, setManual] = useState<number | null>(null);
  const [fit, setFit] = useState(1);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setFit(clamp(Math.min(1, (el.clientWidth - 32) / paperWidth)));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [paperWidth, ready]);

  const zoom = manual ?? fit;
  const step = useCallback((delta: number) => setManual(clamp(zoom + delta)), [zoom]);
  const reset = useCallback(() => setManual(null), []);
  return { containerRef, zoom, step, reset };
}

export const ZoomControl: React.FC<{
  zoom: number;
  step: (delta: number) => void;
  reset: () => void;
}> = ({ zoom, step, reset }) => (
  <div
    className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700"
    data-testid="invoice-zoom-control"
  >
    <span className="text-[10px] text-slate-500">التكبير:</span>
    <button type="button" aria-label="تصغير" onClick={() => step(-0.1)} disabled={zoom <= 0.4}
      className="px-2 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer">-</button>
    <button type="button" title="ملاءمة العرض" onClick={reset} className="tabular-nums min-w-[38px] cursor-pointer">
      {Math.round(zoom * 100)}%
    </button>
    <button type="button" aria-label="تكبير" onClick={() => step(0.1)} disabled={zoom >= 2.5}
      className="px-2 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer">+</button>
  </div>
);
