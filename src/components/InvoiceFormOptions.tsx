import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { InvoiceFormConfig, InvoiceFormFieldArea, InvoiceTemplate } from '../types/store';
import { FORM_PARTS, FORM_TEXTS } from './InvoiceFormLayout';

const AREAS: { id: InvoiceFormFieldArea; label: string }[] = [
  { id: 'customer', label: 'مربع العميل' },
  { id: 'invoice', label: 'بيانات الفاتورة' },
  { id: 'totals', label: 'الإجماليات' },
  { id: 'notes', label: 'الملاحظات' },
  { id: 'footer', label: 'الأسفل' },
];
const input = 'w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500';

/** Show / hide / add controls for the boxed "form" design. */
export const InvoiceFormOptions: React.FC<{
  template: InvoiceTemplate;
  onChange: (config: InvoiceFormConfig) => void;
}> = ({ template, onChange }) => {
  const cfg = template.formConfig || {};
  const fields = cfg.customFields || [];
  const patch = (p: Partial<InvoiceFormConfig>) => onChange({ ...cfg, ...p });
  const setField = (id: string, p: Partial<(typeof fields)[number]>) =>
    patch({ customFields: fields.map((f) => (f.id === id ? { ...f, ...p } : f)) });

  return (
    <div className="space-y-3 pt-2 border-t border-slate-100" data-testid="invoice-form-options">
      <div className="font-bold text-slate-800">إظهار / إخفاء أجزاء التصميم</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {FORM_PARTS.map((part) => (
          <label key={part.key} className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100 cursor-pointer">
            <input
              type="checkbox"
              data-testid={`form-part-${part.key}`}
              checked={!cfg.hidden?.[part.key]}
              onChange={(e) => patch({ hidden: { ...cfg.hidden, [part.key]: !e.target.checked } })}
            />
            <span className="font-semibold text-[11px]">{part.label}</span>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {FORM_TEXTS.map((t) => (
          <label key={t.key} className="block">
            <span className="block text-[10px] font-bold text-slate-600 mb-0.5">{t.label}</span>
            <input
              className={input}
              data-testid={`form-text-${t.key}`}
              value={cfg.texts?.[t.key] || ''}
              placeholder={t.fallback}
              onChange={(e) => patch({ texts: { ...cfg.texts, [t.key]: e.target.value } })}
            />
          </label>
        ))}
        <label className="block">
          <span className="block text-[10px] font-bold text-slate-600 mb-0.5">عدد سطور الجدول (A4 / A5)</span>
          <input
            type="number" min={0} max={30} className={input}
            value={cfg.minRows ?? 14}
            onChange={(e) => patch({ minRows: Math.min(30, Math.max(0, Number(e.target.value) || 0)) })}
          />
        </label>
      </div>

      <div className="font-bold text-slate-800">سطور إضافية</div>
      {fields.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center gap-1.5">
          <select className={`${input} !w-auto`} value={f.area} onChange={(e) => setField(f.id, { area: e.target.value as InvoiceFormFieldArea })}>
            {AREAS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
          <input className={`${input} !w-28 flex-1`} placeholder="العنوان" value={f.label} onChange={(e) => setField(f.id, { label: e.target.value })} />
          <input className={`${input} !w-28 flex-1`} placeholder="القيمة (أو فاضي للكتابة باليد)" value={f.value} onChange={(e) => setField(f.id, { value: e.target.value })} />
          <button type="button" aria-label="حذف السطر" onClick={() => patch({ customFields: fields.filter((x) => x.id !== f.id) })} className="p-1.5 rounded-lg text-rose-600 bg-rose-50 cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        data-testid="form-add-field"
        onClick={() => patch({ customFields: [...fields, { id: `f-${Date.now()}`, area: 'customer', label: '', value: '' }] })}
        className="inline-flex items-center gap-1 px-3 py-1.5 font-bold text-blue-700 bg-blue-50 rounded-lg cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> إضافة سطر
      </button>
    </div>
  );
};
