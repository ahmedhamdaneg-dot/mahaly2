import React, { useMemo, useState } from 'react';
import { Copy, FileSignature, MessageCircle, Printer, X } from 'lucide-react';
import {
  ContractTemplateVariables,
  LegalDocumentRecord,
} from '../types/legal';
import {
  MarketingPlanItem,
  MarketingSiteConfig,
  SaaSClientRecord,
} from '../types/marketing';
import {
  buildClientContractVariables,
  buildContractWhatsAppUrl,
  LEGAL_DRAFT_NOTICE,
  renderContractTemplate,
} from '../utils/legal';
import { LegalDraftBanner } from './LegalDraftBanner';

export interface ClientContractModalProps {
  client: SaaSClientRecord;
  contractDoc: LegalDocumentRecord;
  plans: MarketingPlanItem[];
  siteConfig: MarketingSiteConfig;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ClientContractModal: React.FC<ClientContractModalProps> = ({
  client,
  contractDoc,
  plans,
  siteConfig,
  onClose,
  onNotify,
}) => {
  const initialVars = useMemo(
    () => buildClientContractVariables(client, plans, siteConfig),
    [client, plans, siteConfig]
  );

  const [vars, setVars] = useState<ContractTemplateVariables>(initialVars);

  const renderedText = useMemo(
    () => renderContractTemplate(contractDoc.content, vars),
    [contractDoc.content, vars]
  );

  const whatsappUrl = useMemo(
    () =>
      buildContractWhatsAppUrl({
        rawPhone: client.whatsapp || client.phone,
        clientStoreName: vars.clientStoreName,
        planName: vars.planName,
        planPrice: vars.planPrice,
        planCurrency: vars.planCurrency,
        contractNumber: vars.contractNumber,
        startDate: vars.startDate,
        endDate: vars.endDate,
        providerName: vars.providerName,
      }),
    [client.whatsapp, client.phone, vars]
  );

  const handlePrintPdf = () => {
    // Print cleanly via window.print() using dedicated print-only container (no raw HTML injection)
    const printWin = window.open('', '_blank', 'width=900,height=750');
    if (!printWin) {
      window.print();
      return;
    }
    const doc = printWin.document;
    doc.documentElement.setAttribute('dir', 'rtl');
    doc.documentElement.setAttribute('lang', 'ar');
    doc.title = `${contractDoc.title} - ${vars.clientStoreName}`;

    const style = doc.createElement('style');
    style.textContent = `
      @page { size: A4; margin: 18mm; }
      body { font-family: 'Cairo', 'Tahoma', Arial, sans-serif; color: #0f172a; line-height: 1.85; font-size: 12.5px; direction: rtl; padding: 0; margin: 0; }
      .banner { border: 1.5px solid #d97706; background: #fffbeb; color: #92400e; padding: 10px 14px; border-radius: 8px; font-weight: bold; margin-bottom: 16px; }
      .header { border-bottom: 2px solid #1e293b; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: baseline; }
      h1 { font-size: 20px; margin: 0; }
      .meta { font-size: 11px; color: #475569; }
      .body-text { white-space: pre-wrap; font-size: 12.5px; }
      .sign-grid { display: flex; gap: 24px; margin-top: 28px; page-break-inside: avoid; }
      .sign-box { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; min-height: 100px; }
      .sign-title { font-weight: bold; margin-bottom: 8px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 4px; }
    `;
    doc.head.appendChild(style);

    const banner = doc.createElement('div');
    banner.className = 'banner';
    banner.textContent = LEGAL_DRAFT_NOTICE;
    doc.body.appendChild(banner);

    const header = doc.createElement('div');
    header.className = 'header';
    const h1 = doc.createElement('h1');
    h1.textContent = contractDoc.title;
    const meta = doc.createElement('div');
    meta.className = 'meta';
    meta.textContent = `إصدار القالب: v${contractDoc.currentVersion} · رقم العقد: ${vars.contractNumber}`;
    header.appendChild(h1);
    header.appendChild(meta);
    doc.body.appendChild(header);

    const contentEl = doc.createElement('div');
    contentEl.className = 'body-text';
    contentEl.textContent = renderedText.replace(`${LEGAL_DRAFT_NOTICE}\n\n`, '');
    doc.body.appendChild(contentEl);

    const signGrid = doc.createElement('div');
    signGrid.className = 'sign-grid';

    const box1 = doc.createElement('div');
    box1.className = 'sign-box';
    const b1Title = doc.createElement('div');
    b1Title.className = 'sign-title';
    b1Title.textContent = `الطرف الأول (مقدم الخدمة): ${vars.providerName}`;
    const b1Body = doc.createElement('div');
    b1Body.textContent = `التوقيع والختم:\n\n\nالتاريخ: ${vars.contractDate}`;
    b1Body.style.whiteSpace = 'pre-wrap';
    box1.appendChild(b1Title);
    box1.appendChild(b1Body);

    const box2 = doc.createElement('div');
    box2.className = 'sign-box';
    const b2Title = doc.createElement('div');
    b2Title.className = 'sign-title';
    b2Title.textContent = `الطرف الثاني (العميل): ${vars.clientStoreName}`;
    const b2Body = doc.createElement('div');
    b2Body.textContent = `الممثل: ${vars.clientContactName}\nالتوقيع والختم:\n\nالتاريخ: ${vars.contractDate}`;
    b2Body.style.whiteSpace = 'pre-wrap';
    box2.appendChild(b2Title);
    box2.appendChild(b2Body);

    signGrid.appendChild(box1);
    signGrid.appendChild(box2);
    doc.body.appendChild(signGrid);

    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(renderedText);
      onNotify('تم نسخ نص العقد بنجاح.', 'success');
    } catch {
      onNotify('تعذر النسخ التلقائي — يمكنك التحديد والنسخ يدوياً.', 'error');
    }
  };

  const updateField = (key: keyof ContractTemplateVariables, val: string) => {
    setVars((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`توليد عقد للعميل ${client.storeName}`}
      data-testid="client-contract-modal"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-5xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
              <FileSignature className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                توليد عقد اشتراك — {client.storeName}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                مملوء تلقائياً من بيانات العميل · قالب العقد{' '}
                <span dir="ltr" className="font-mono font-bold">v{contractDoc.currentVersion}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <LegalDraftBanner text={LEGAL_DRAFT_NOTICE} />

          {/* Quick Editable Variables */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                رقم العقد
              </label>
              <input
                type="text"
                dir="ltr"
                value={vars.contractNumber}
                onChange={(e) => updateField('contractNumber', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                اسم مقدم الخدمة
              </label>
              <input
                type="text"
                value={vars.providerName}
                onChange={(e) => updateField('providerName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                قيمة الاشتراك ({vars.planCurrency})
              </label>
              <input
                type="text"
                value={vars.planPrice}
                onChange={(e) => updateField('planPrice', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                المحكمة المختصة
              </label>
              <input
                type="text"
                value={vars.competentCourt}
                onChange={(e) => updateField('competentCourt', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                السجل التجاري / الضريبي
              </label>
              <input
                type="text"
                value={vars.providerCommercialReg}
                onChange={(e) => updateField('providerCommercialReg', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                عدد الأجهزة المصرح بها
              </label>
              <input
                type="text"
                value={vars.maxDevices}
                onChange={(e) => updateField('maxDevices', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                بداية الاشتراك
              </label>
              <input
                type="date"
                value={vars.startDate}
                onChange={(e) => updateField('startDate', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                نهاية الاشتراك
              </label>
              <input
                type="date"
                value={vars.endDate}
                onChange={(e) => updateField('endDate', e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          {/* Printable Preview */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-5 sm:p-7 text-xs sm:text-[13px] leading-8 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
            {renderedText}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            إغلاق
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>نسخ النص</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>إرسال واتساب</span>
            </a>
            <button
              type="button"
              onClick={handlePrintPdf}
              data-testid="contract-print-pdf-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer transition"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / تصدير PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
