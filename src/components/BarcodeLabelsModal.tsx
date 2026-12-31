import React, { useMemo, useState } from 'react';
import { Barcode, Minus, Plus, Printer, Tag, X } from 'lucide-react';
import { Product } from '../types/store';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useI18n } from '../i18n';

interface BarcodeLabelsModalProps {
  open: boolean;
  products: Product[];
  initialProductId?: string | null;
  storeName: string;
  currency: string;
  onClose: () => void;
}

type LabelMode = 'barcode' | 'shelf';
type LabelSizePreset = '40x25' | '50x30' | '70x40';

const LABEL_SIZE_META: Record<
  LabelSizePreset,
  { labelKey: string; gridCols: string; priceText: string; minHeight: string }
> = {
  '40x25': {
    labelKey: 'barcodeLabels.size40x25',
    gridCols: 'grid-cols-2 sm:grid-cols-3',
    priceText: 'text-xs',
    minHeight: 'min-h-[96px]',
  },
  '50x30': {
    labelKey: 'barcodeLabels.size50x30',
    gridCols: 'grid-cols-2 sm:grid-cols-3',
    priceText: 'text-sm',
    minHeight: 'min-h-[118px]',
  },
  '70x40': {
    labelKey: 'barcodeLabels.size70x40',
    gridCols: 'grid-cols-1 sm:grid-cols-2',
    priceText: 'text-lg',
    minHeight: 'min-h-[145px]',
  },
};

function generateBarcodeBars(code: string): number[] {
  const safe = code || '000000000000';
  const widths: number[] = [2, 1, 2]; // start guard
  for (let i = 0; i < safe.length; i++) {
    const ch = safe.charCodeAt(i);
    widths.push(((ch + i) % 3) + 1);
    widths.push(((ch * 2 + i) % 2) + 1);
    widths.push(((ch + 3) % 3) + 1);
  }
  widths.push(2, 1, 2); // end guard
  return widths;
}

const BarcodeSvg: React.FC<{ code: string; compact?: boolean; ariaLabel: string }> = ({
  code,
  compact = false,
  ariaLabel,
}) => {
  const bars = useMemo(() => generateBarcodeBars(code), [code]);
  let cursor = 4;
  const elements: React.ReactNode[] = [];
  bars.forEach((w, idx) => {
    const px = w * 1.45;
    if (idx % 2 === 0) {
      elements.push(
        <rect
          key={idx}
          x={cursor}
          y={2}
          width={px}
          height={compact ? 24 : 34}
          fill="#0F172A"
        />
      );
    }
    cursor += px;
  });

  return (
    <svg
      viewBox={`0 0 ${Math.max(cursor + 4, 80)} ${compact ? 28 : 38}`}
      className={compact ? 'w-full h-7' : 'w-full h-9'}
      aria-label={ariaLabel}
    >
      {elements}
    </svg>
  );
};

export const BarcodeLabelsModal: React.FC<BarcodeLabelsModalProps> = ({
  open,
  products,
  initialProductId = null,
  storeName,
  currency,
  onClose,
}) => {
  const { t, dir } = useI18n();
  const [labelMode, setLabelMode] = useState<LabelMode>('barcode');
  const [labelSize, setLabelSize] = useState<LabelSizePreset>('50x30');
  const [counts, setCounts] = useState<Record<string, number>>(() => {
    if (initialProductId) {
      return { [initialProductId]: 4 };
    }
    const initial: Record<string, number> = {};
    products.slice(0, 6).forEach((p) => {
      initial[p.id] = 1;
    });
    return initial;
  });

  const productsRef = React.useRef(products);
  productsRef.current = products;

  React.useEffect(() => {
    if (!open) return;
    if (initialProductId) {
      setCounts({ [initialProductId]: 4 });
    } else {
      const next: Record<string, number> = {};
      productsRef.current.slice(0, 6).forEach((p) => {
        next[p.id] = 1;
      });
      setCounts(next);
    }
  }, [open, initialProductId]);

  const labelsToPrint = useMemo(() => {
    const list: Product[] = [];
    products.forEach((p) => {
      const qty = counts[p.id] || 0;
      for (let i = 0; i < qty; i++) {
        list.push(p);
      }
    });
    return list;
  }, [products, counts]);

  if (!open) return null;

  const sizeMeta = LABEL_SIZE_META[labelSize];

  return (
    <div dir={dir} className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {labelMode === 'shelf' ? (
              <Tag className="w-5 h-5 text-emerald-600" />
            ) : (
              <Barcode className="w-5 h-5 text-blue-600" />
            )}
            <h3 className="text-sm font-bold text-slate-900">
              {labelMode === 'shelf'
                ? t('barcodeLabels.titleShelf')
                : t('barcodeLabels.titleBarcode')}{' '}
              {t('barcodeLabels.labelCount', { count: formatNumber(labelsToPrint.length) })}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setLabelMode('barcode')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  labelMode === 'barcode'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600'
                }`}
              >
                {t('barcodeLabels.modeBarcode')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLabelMode('shelf');
                  if (labelSize === '40x25') setLabelSize('70x40');
                }}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  labelMode === 'shelf'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600'
                }`}
              >
                {t('barcodeLabels.modeShelf')}
              </button>
            </div>

            <select
              value={labelSize}
              onChange={(e) => setLabelSize(e.target.value as LabelSizePreset)}
              aria-label={t('barcodeLabels.sizeAria')}
              className="px-2.5 py-1.5 text-[11px] font-bold bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              {(Object.keys(LABEL_SIZE_META) as LabelSizePreset[]).map((sz) => (
                <option key={sz} value={sz}>
                  {t(LABEL_SIZE_META[sz].labelKey)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={labelsToPrint.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-lg cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{t('barcodeLabels.printBtn')}</span>
            </button>
            <InteractiveIconButton
              onClick={onClose}
              className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
            >
              <X className="w-4 h-4" />
            </InteractiveIconButton>
          </div>
        </div>

        {/* Body: Start selector, End print preview */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="no-print lg:col-span-5 border-e border-slate-100 p-4 overflow-y-auto desktop-scroll space-y-2">
            <div className="text-xs font-bold text-slate-700 mb-2">
              {t('barcodeLabels.selectHint')}
            </div>
            {products.map((p) => {
              const qty = counts[p.id] || 0;
              return (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">{p.name}</div>
                    <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {p.barcode} · {formatCurrency(p.sellPrice, currency)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCounts((prev) => ({
                          ...prev,
                          [p.id]: Math.max(0, (prev[p.id] || 0) - 1),
                        }))
                      }
                      className="w-7 h-7 rounded-md border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-7 text-center font-bold tabular-nums">
                      {formatNumber(qty)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCounts((prev) => ({
                          ...prev,
                          [p.id]: (prev[p.id] || 0) + 1,
                        }))
                      }
                      className="w-7 h-7 rounded-md border border-slate-200 flex items-center justify-center hover:bg-blue-50 text-blue-700 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7 p-5 overflow-y-auto desktop-scroll bg-slate-50 printable-section">
            {labelsToPrint.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 py-16">
                {t('barcodeLabels.emptyPreview')}
              </div>
            ) : (
              <div className={`grid ${sizeMeta.gridCols} gap-3`}>
                {labelsToPrint.map((item, idx) =>
                  labelMode === 'shelf' ? (
                    <div
                      key={`${item.id}-${idx}`}
                      className={`bg-white border-2 border-slate-800 rounded-xl p-3 flex flex-col justify-between break-inside-avoid ${sizeMeta.minHeight}`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
                        <span className="text-[10px] font-bold text-slate-500 truncate">
                          {storeName}
                        </span>
                        {item.location && (
                          <span className="text-[10px] font-bold text-blue-700">
                            {item.location}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 leading-snug line-clamp-2 my-1">
                        {item.name}
                      </div>
                      <div className="flex items-baseline justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                        <span className="text-[10px] font-bold text-slate-600">
                          {t('barcodeLabels.perUnit', { unit: item.unit })}
                        </span>
                        <span
                          className={`font-black text-emerald-700 tabular-nums ${sizeMeta.priceText}`}
                        >
                          {formatCurrency(item.sellPrice, currency)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex-1">
                          <BarcodeSvg
                            code={item.barcode}
                            compact
                            ariaLabel={t('barcodeLabels.barcodeAria', { code: item.barcode })}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-slate-500">
                          {item.barcode}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={`${item.id}-${idx}`}
                      className={`bg-white border border-slate-300 rounded-lg p-2.5 text-center flex flex-col items-center justify-between break-inside-avoid ${sizeMeta.minHeight}`}
                    >
                      <div className="text-[10px] font-extrabold text-blue-800 truncate w-full">
                        {storeName}
                      </div>
                      <div className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-2 my-1">
                        {item.name}
                      </div>
                      <BarcodeSvg
                        code={item.barcode}
                        ariaLabel={t('barcodeLabels.barcodeAria', { code: item.barcode })}
                      />
                      <div className="w-full flex items-center justify-between text-[10px] mt-1 pt-1 border-t border-slate-100">
                        <span className="font-mono text-slate-500 tabular-nums">
                          {item.barcode}
                        </span>
                        <span className="font-extrabold text-emerald-700 tabular-nums">
                          {formatCurrency(item.sellPrice, currency)}
                        </span>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
