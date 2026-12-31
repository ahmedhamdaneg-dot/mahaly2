import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Languages,
  Palette,
  Plus,
  Printer,
  Save,
  Star,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  Invoice,
  InvoiceFontFamily,
  InvoiceHeaderConfig,
  InvoiceHeaderLayout,
  InvoiceLogoSize,
  InvoicePaperSize,
  InvoiceTemplate,
  InvoiceTemplateDocType,
  StoreSettings,
} from '../types/store';
import {
  buildEscPosReceiptBytes,
  downloadEscPosBinary,
} from '../utils/escpos';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import {
  buildEgyptianEInvoiceQrPayload,
  generateEInvoiceUuid,
  generateQrDataUrl,
} from '../utils/qrCode';
import { ConfirmModal } from './ConfirmModal';
import {
  InvoiceHeaderBlock,
  resolveInvoiceHeaderConfig,
} from './InvoiceHeaderBlock';
import { createFormTemplate, InvoiceFormLayout } from './InvoiceFormLayout';
import { InvoiceFormOptions } from './InvoiceFormOptions';
import { PAPER_PREVIEW_WIDTH, usePreviewZoom, ZoomControl } from './PreviewZoom';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { printElement } from '../utils/printElement';

interface InvoiceDesignerViewProps {
  templates: InvoiceTemplate[];
  activeTemplateId: string;
  settings: StoreSettings;
  sampleInvoice?: Invoice;
  allowInvoiceLogo?: boolean;
  onSaveTemplate: (template: InvoiceTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onSetDefaultTemplate: (id: string) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const FONT_OPTIONS: { id: InvoiceFontFamily; label: string }[] = [
  { id: 'Cairo', label: 'Cairo (كايرو)' },
  { id: 'Tajawal', label: 'Tajawal (تجوال)' },
  { id: 'Amiri', label: 'Amiri (أميري)' },
  { id: 'Almarai', label: 'Almarai (المراعي)' },
];

const PAPER_OPTIONS: { id: InvoicePaperSize; label: string; sub: string }[] = [
  { id: 'a4', label: 'ورق A4 مكتبي', sub: 'عرض كامل للتقارير والشركات' },
  { id: 'a5', label: 'ورق A5 نصفي', sub: 'نصف صفحة مكتب مثالي للفواتير' },
  { id: '80mm', label: 'رول حراري 80مم', sub: 'طابعة كاشير قياسية' },
  { id: '58mm', label: 'رول حراري 58مم', sub: 'طابعة كاشير مدمجة' },
];

const DOC_TYPE_OPTIONS: { id: InvoiceTemplateDocType; label: string }[] = [
  { id: 'invoice', label: 'فاتورة بيع / ضريبية' },
  { id: 'receipt', label: 'إيصال قبض / استلام' },
  { id: 'quotation', label: 'عرض سعر للعميل' },
  { id: 'shelf_label', label: 'ملصق رف / تسعيرة' },
];

const COLOR_SWATCHES = [
  '#2563EB',
  '#059669',
  '#0F172A',
  '#0284C7',
  '#7C3AED',
  '#B45309',
  '#DC2626',
];

const HEADER_LAYOUT_OPTIONS: { id: InvoiceHeaderLayout; label: string; sub: string }[] = [
  { id: 'centered', label: 'وسطي رسمي', sub: 'شعار بالمنتصف' },
  { id: 'split', label: 'مقسوم احترافي', sub: 'بيانات يمين ويسار' },
  { id: 'banner', label: 'شريط ملون', sub: 'خلفية بلون الفاتورة' },
  { id: 'compact', label: 'مضغوط حراري', sub: 'مثالي للرول 80/58' },
];

const LOGO_SIZE_OPTIONS: { id: InvoiceLogoSize; label: string }[] = [
  { id: 'sm', label: 'صغير' },
  { id: 'md', label: 'متوسط' },
  { id: 'lg', label: 'كبير' },
];

export const InvoiceDesignerView: React.FC<InvoiceDesignerViewProps> = ({
  templates,
  activeTemplateId,
  settings,
  sampleInvoice,
  allowInvoiceLogo = true,
  onSaveTemplate,
  onDeleteTemplate,
  onSetDefaultTemplate,
  onNotify,
}) => {
  const { t: tUi } = useI18n();
  const [selectedId, setSelectedId] = useState<string>(
    activeTemplateId || templates[0]?.id || ''
  );
  const currentSource = useMemo(
    () => templates.find((t) => t.id === selectedId) || templates[0],
    [templates, selectedId]
  );

  const [draft, setDraft] = useState<InvoiceTemplate>(currentSource);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [sampleQrUrl, setSampleQrUrl] = useState<string>('');

  useEffect(() => {
    if (currentSource) {
      setDraft(currentSource);
    }
  }, [currentSource]);

  const isTemplateDirty = useMemo(
    () =>
      Boolean(
        currentSource && JSON.stringify(draft) !== JSON.stringify(currentSource)
      ),
    [draft, currentSource]
  );

  useUnsavedChangesGuard(isTemplateDirty);

  const demoInvoice: Invoice = useMemo(
    () =>
      sampleInvoice || {
        id: 'sample-inv',
        invoiceNumber: 2480,
        createdAt: new Date().toISOString(),
        customerId: 'c1',
        customerName: 'مؤسسة النهضة للمقاولات',
        items: [
          {
            productId: 'p1',
            barcode: '4230090140520',
            name: 'ماسورة PVC 1 بوصة (الشريف)',
            unit: 'متر',
            sellPrice: 45,
            purchasePrice: 32,
            quantity: 10,
            artwork: 'pvc_pipe',
          },
          {
            productId: 'p5',
            barcode: '4230090108729',
            name: 'خلاط مياه حوض تركي',
            unit: 'قطعة',
            sellPrice: 950,
            purchasePrice: 720,
            quantity: 1,
            artwork: 'faucet',
          },
        ],
        subtotal: 1400,
        discount: 50,
        taxRate: settings.vatRate || 14,
        taxAmount: 189,
        total: 1539,
        paymentMethod: 'cash',
        paidAmount: 1539,
        remainingAmount: 0,
        cashierName: settings.cashierName,
      },
    [sampleInvoice, settings.vatRate, settings.cashierName]
  );

  useEffect(() => {
    let cancelled = false;
    const payload = buildEgyptianEInvoiceQrPayload({
      sellerName: settings.storeName,
      taxNumber: settings.taxNumber || '000-000-000',
      timestampIso: demoInvoice.createdAt,
      totalWithVat: demoInvoice.total,
      vatAmount: demoInvoice.taxAmount || 0,
      invoiceUuid:
        demoInvoice.eInvoiceUuid ||
        generateEInvoiceUuid(demoInvoice.id, demoInvoice.invoiceNumber),
    });
    generateQrDataUrl(payload, 140)
      .then((url) => {
        if (!cancelled) setSampleQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [
    settings.storeName,
    settings.taxNumber,
    demoInvoice.createdAt,
    demoInvoice.total,
    demoInvoice.taxAmount,
    demoInvoice.eInvoiceUuid,
    demoInvoice.id,
    demoInvoice.invoiceNumber,
  ]);

  const handleCreateNew = () => {
    const newTpl: InvoiceTemplate = {
      ...draft,
      id: `tpl-${Date.now()}`,
      name: `قالب مخصص ${templates.length + 1}`,
    };
    onSaveTemplate(newTpl);
    setSelectedId(newTpl.id);
    onNotify('تم إنشاء قالب فاتورة جديد');
  };

  const handleAddFormDesign = () => {
    const tpl = createFormTemplate(`tpl-${Date.now()}`, draft);
    onSaveTemplate(tpl);
    setSelectedId(tpl.id);
    onNotify('تمت إضافة التصميم الجديد. عدّله ثم اضغط «تعيين كافتراضي»');
  };

  const handleDuplicate = () => {
    const copyTpl: InvoiceTemplate = {
      ...draft,
      id: `tpl-${Date.now()}`,
      name: `${draft.name} (نسخة)`,
    };
    onSaveTemplate(copyTpl);
    setSelectedId(copyTpl.id);
    onNotify('تم نسخ القالب بنجاح');
  };

  const handleSave = () => {
    if (!draft.name.trim()) {
      onNotify('يرجى كتابة اسم القالب', 'error');
      return;
    }
    onSaveTemplate(draft);
    onNotify(`تم حفظ قالب "${draft.name}"`);
  };

  const isCompact = draft.paperSize === '80mm' || draft.paperSize === '58mm';
  const activeDocType: InvoiceTemplateDocType = draft.docType || 'invoice';
  const headerCfg = resolveInvoiceHeaderConfig(draft.headerConfig);
  const previewLang: 'ar' | 'en' | 'bilingual' = draft.language || 'ar';
  const previewDir: 'rtl' | 'ltr' = previewLang === 'en' ? 'ltr' : 'rtl';

  const printableRef = useRef<HTMLDivElement | null>(null);
  const { containerRef, zoom, step, reset } = usePreviewZoom(PAPER_PREVIEW_WIDTH[draft.paperSize]);
  const [isPrinting, setIsPrinting] = useState(false);

  const handleTestPrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      const result = await printElement(printableRef.current, {
        paperSize: draft.paperSize,
        dir: previewDir,
        fontFamily: draft.fontFamily,
        title: draft.name || 'طباعة تجريبية',
      });
      if (!result.ok) {
        onNotify(result.error || 'تعذر بدء الطباعة، حاول مرة أخرى', 'error');
      } else if (result.inIframe && !result.dialogOpened) {
        onNotify(
          'تم إرسال أمر الطباعة. إذا لم تظهر نافذة الطابعة داخل المعاينة افتح التطبيق في تبويب مستقل أو استخدم تنزيل ESC/POS.',
          'success'
        );
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const updateHeaderConfig = (patch: Partial<InvoiceHeaderConfig>) => {
    setDraft((prev) => ({
      ...prev,
      headerConfig: {
        ...(prev.headerConfig || {}),
        ...patch,
      },
    }));
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">مصمم الفواتير والقوالب</h1>
          <p className="text-xs text-slate-500">
            تصميم قوالب الفواتير A4 والحرارية 80مم / 58مم مع معاينة حية فورية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={draft.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 bg-white border border-blue-200 rounded-lg font-bold text-slate-800 focus:outline-none focus:border-blue-500"
          >
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} {tpl.id === activeTemplateId ? '★ (الافتراضي)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 px-3 py-2 font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>جديد</span>
          </button>

          <button
            type="button"
            onClick={handleAddFormDesign}
            data-testid="add-form-design"
            className="inline-flex items-center gap-1.5 px-3 py-2 font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>إضافة التصميم المقسّم</span>
          </button>

          <button
            type="button"
            onClick={handleDuplicate}
            className="inline-flex items-center gap-1.5 px-3 py-2 font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>نسخ</span>
          </button>

          {draft.id !== activeTemplateId ? (
            <button
              type="button"
              onClick={() => onSetDefaultTemplate(draft.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
            >
              <Star className="w-3.5 h-3.5" />
              <span>تعيين كافتراضي</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 px-3 py-2 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>القالب الافتراضي</span>
            </span>
          )}

          {templates.length > 1 && (
            <button
              type="button"
              onClick={() => setDeleteTargetId(draft.id)}
              className="inline-flex items-center gap-1 px-3 py-2 font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Controls (Right) + Live Preview (Left) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Controls Column */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-blue-100 p-4 overflow-y-auto desktop-scroll space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">اسم القالب</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع المستند</label>
              <select
                value={activeDocType}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    docType: e.target.value as InvoiceTemplateDocType,
                  })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
              >
                {DOC_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Paper Size */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">مقاس الورق</label>
            <div className="grid grid-cols-2 gap-2">
              {PAPER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, paperSize: opt.id })}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    draft.paperSize === opt.id
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                  }`}
                >
                  <div className="font-bold">{opt.label}</div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      draft.paperSize === opt.id ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {opt.id.toUpperCase()}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Independent Invoice Language (decoupled from UI language) */}
          <div data-testid="invoice-designer-language-section">
            <label className="flex items-center gap-1.5 font-bold text-slate-700 mb-1.5">
              <Languages className="w-3.5 h-3.5 text-blue-600" />
              <span>{tUi('invoice.languageLabel')}</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'ar', label: tUi('invoice.langAr') },
                { id: 'en', label: tUi('invoice.langEn') },
                { id: 'bilingual', label: tUi('invoice.langBilingual') },
              ] as const).map((opt) => {
                const active = (draft.language || 'ar') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`invoice-lang-opt-${opt.id}`}
                    onClick={() => setDraft({ ...draft, language: opt.id })}
                    className={`p-2 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              {tUi('invoice.languageHint')}
            </p>
          </div>

          {/* Font & Size */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع الخط</label>
              <select
                value={draft.fontFamily}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    fontFamily: e.target.value as InvoiceFontFamily,
                  })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                حجم الخط الأساسي ({formatNumber(draft.fontSize)} px)
              </label>
              <input
                type="range"
                min="9"
                max="16"
                step="1"
                value={draft.fontSize}
                onChange={(e) =>
                  setDraft({ ...draft, fontSize: Number(e.target.value) })
                }
                className="w-full mt-2 accent-blue-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Primary Color */}
          <div>
            <label className="flex items-center gap-1.5 font-bold text-slate-700 mb-1.5">
              <Palette className="w-3.5 h-3.5 text-blue-600" />
              <span>اللون الرئيسي للفاتورة</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDraft({ ...draft, primaryColor: c })}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                    draft.primaryColor === c
                      ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                      : ''
                  }`}
                  aria-label={c}
                />
              ))}
              <input
                type="color"
                value={draft.primaryColor}
                onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                className="w-8 h-7 rounded border border-slate-200 cursor-pointer"
              />
            </div>
          </div>

          {/* Header Designer (Layout, Logo Size, Visibility & Custom Overrides) */}
          <div className="space-y-3 pt-2 border-t border-slate-100" data-testid="invoice-header-designer-section">
            <div className="font-bold text-slate-800">
              تصميم ترويسة الفاتورة (الجزء العلوي)
            </div>

            <div className={draft.layoutStyle === 'form' ? 'hidden' : 'grid grid-cols-2 gap-2'}>
              {HEADER_LAYOUT_OPTIONS.map((opt) => {
                const active = headerCfg.layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`invoice-header-layout-${opt.id}`}
                    onClick={() => updateHeaderConfig({ layout: opt.id })}
                    className={`p-2 rounded-xl border text-start transition-all cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    <div className="font-bold">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showLogo}
                  onChange={(e) => setDraft({ ...draft, showLogo: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>إظهار شعار المتجر</span>
              </label>

              {draft.showLogo && (
                <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                  {LOGO_SIZE_OPTIONS.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => updateHeaderConfig({ logoSize: sz.id })}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        headerCfg.logoSize === sz.id
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {([
                { key: 'showStoreName', label: 'اسم المتجر' },
                { key: 'showSubtitle', label: 'الوصف الفرعي' },
                { key: 'showHeaderText', label: 'نص الترويسة' },
                { key: 'showAddress', label: 'العنوان' },
                { key: 'showPhone', label: 'رقم الهاتف' },
                { key: 'showTaxNumber', label: 'الرقم الضريبي' },
              ] as const).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100 cursor-pointer hover:bg-blue-50/50"
                >
                  <input
                    type="checkbox"
                    checked={headerCfg[item.key]}
                    onChange={(e) => updateHeaderConfig({ [item.key]: e.target.checked })}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-semibold text-slate-700 text-[11px]">{item.label}</span>
                </label>
              ))}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                نص الترويسة (Header)
              </label>
              <input
                type="text"
                value={draft.headerText}
                onChange={(e) => setDraft({ ...draft, headerText: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <summary className="font-bold text-slate-700 cursor-pointer select-none">
                تخصيص نصوص الترويسة لهذا القالب فقط (اختياري)
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    اسم المتجر المخصص
                  </label>
                  <input
                    type="text"
                    value={draft.headerConfig?.storeNameOverride || ''}
                    onChange={(e) => updateHeaderConfig({ storeNameOverride: e.target.value })}
                    placeholder={settings.storeName}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    الوصف الفرعي المخصص
                  </label>
                  <input
                    type="text"
                    value={draft.headerConfig?.subtitleOverride || ''}
                    onChange={(e) => updateHeaderConfig({ subtitleOverride: e.target.value })}
                    placeholder={settings.storeSubtitle || ''}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    العنوان المخصص
                  </label>
                  <input
                    type="text"
                    value={draft.headerConfig?.addressOverride || ''}
                    onChange={(e) => updateHeaderConfig({ addressOverride: e.target.value })}
                    placeholder={settings.address || ''}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    الهاتف المخصص
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.headerConfig?.phoneOverride || ''}
                    onChange={(e) => updateHeaderConfig({ phoneOverride: e.target.value })}
                    placeholder={settings.phone || ''}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    الرقم الضريبي المخصص
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.headerConfig?.taxNumberOverride || ''}
                    onChange={(e) => updateHeaderConfig({ taxNumberOverride: e.target.value })}
                    placeholder={settings.taxNumber || ''}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5">
                ترك أي حقل فارغاً يستخدم بيانات المتجر الأساسية تلقائياً دون تعديلها.
              </p>
            </details>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                نص التذييل (Footer)
              </label>
              <textarea
                rows={2}
                value={draft.footerText}
                onChange={(e) => setDraft({ ...draft, footerText: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {draft.layoutStyle === 'form' && (
            <InvoiceFormOptions
              template={draft}
              onChange={(formConfig) => setDraft({ ...draft, formConfig })}
            />
          )}

          {/* Show/Hide Columns */}
          <div className="pt-2 border-t border-slate-100">
            <div className="font-bold text-slate-800 mb-2">
              الأعمدة والبنود الظاهرة في الفاتورة
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'barcode' as const, label: 'عمود الباركود' },
                { key: 'unit' as const, label: 'عمود الوحدة' },
                { key: 'quantity' as const, label: 'عمود الكمية' },
                { key: 'price' as const, label: 'عمود سعر الوحدة' },
                { key: 'discount' as const, label: 'سطر الخصم' },
                { key: 'tax' as const, label: 'سطر الضريبة' },
                { key: 'total' as const, label: 'عمود الإجمالي' },
              ].map((col) => (
                <label
                  key={col.key}
                  className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 cursor-pointer hover:bg-blue-50/50"
                >
                  <input
                    type="checkbox"
                    checked={draft.columns[col.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        columns: {
                          ...draft.columns,
                          [col.key]: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-semibold text-slate-700">{col.label}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 cursor-pointer">
            <input
              type="checkbox"
              data-testid="designer-show-qr"
              checked={draft.showQrCode !== false}
              onChange={(e) => setDraft({ ...draft, showQrCode: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 text-blue-600"
            />
            <span className="font-semibold text-slate-700">إظهار رمز الاستجابة السريعة (QR)</span>
          </label>

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ التعديلات على القالب</span>
            </button>
          </div>
        </div>

        {/* Live Preview Column */}
        <div className="lg:col-span-7 bg-[#F4F8FF] rounded-xl border border-blue-100 p-4 flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <FileText className="w-4 h-4 text-blue-600" />
              <span>
                معاينة حية ({draft.paperSize.toUpperCase()} —{' '}
                {DOC_TYPE_OPTIONS.find((d) => d.id === activeDocType)?.label})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ZoomControl zoom={zoom} step={step} reset={reset} />
              <button
                type="button"
                onClick={() => {
                  const width: '80mm' | '58mm' =
                    draft.paperSize === '58mm' ? '58mm' : '80mm';
                  const bytes = buildEscPosReceiptBytes(
                    demoInvoice,
                    settings,
                    width
                  );
                  downloadEscPosBinary(bytes, `escpos-sample-${width}.prn`);
                  onNotify(`تم تنزيل ملف اختبار ESC/POS (${width})`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>اختبار ESC/POS (.PRN)</span>
              </button>
              <button
                type="button"
                disabled={isPrinting}
                onClick={handleTestPrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isPrinting ? 'جاري تجهيز الطباعة...' : 'طباعة تجريبية'}</span>
              </button>
            </div>
          </div>

          <div ref={containerRef} className="flex-1 overflow-auto desktop-scroll py-2">
            <div className="invoice-zoom w-fit mx-auto" style={{ zoom }}>
            <div
              ref={printableRef}
              id="printable-invoice-designer"
              dir={previewDir}
              data-paper={draft.paperSize}
              style={{
                fontFamily: `'${draft.fontFamily}', 'Cairo', sans-serif`,
                fontSize: `${draft.fontSize}px`,
                width: PAPER_PREVIEW_WIDTH[draft.paperSize],
              }}
              className={`printable-invoice-area bg-white text-slate-900 rounded-xl border border-slate-200 shadow-lg ${
                isCompact ? 'p-3.5 space-y-2.5' : 'p-6 space-y-4'
              } transition-all duration-200`}
            >
              {draft.layoutStyle === 'form' ? (
                <InvoiceFormLayout
                  template={draft}
                  settings={settings}
                  invoice={demoInvoice}
                  qrDataUrl={draft.showQrCode !== false && settings.eInvoiceEnabled !== false ? sampleQrUrl : ''}
                  paper={draft.paperSize}
                  allowLogo={allowInvoiceLogo}
                  currency={settings.currency}
                />
              ) : (
                <>
              {/* Header */}
              <InvoiceHeaderBlock
                template={draft}
                settings={settings}
                allowLogo={allowInvoiceLogo}
                isCompact={isCompact}
                invLang={previewLang}
              />

              {/* Metadata */}
              <div
                className={`grid ${
                  draft.paperSize === '58mm' ? 'grid-cols-1 gap-1' : 'grid-cols-2 gap-1.5'
                } bg-slate-50 p-2.5 rounded-lg border border-slate-100`}
                style={{ fontSize: `${Math.max(9, draft.fontSize - 1)}px` }}
              >
                <div>
                  <span className="opacity-70">رقم الفاتورة: </span>
                  <strong className="tabular-nums">
                    {settings.invoicePrefix}
                    {formatNumber(demoInvoice.invoiceNumber)}
                  </strong>
                </div>
                <div className={draft.paperSize === '58mm' ? '' : 'text-left'}>
                  <span className="opacity-70">التاريخ: </span>
                  <span className="tabular-nums">
                    {formatDateTimeArabic(demoInvoice.createdAt)}
                  </span>
                </div>
                <div>
                  <span className="opacity-70">العميل: </span>
                  <strong>{demoInvoice.customerName}</strong>
                </div>
                <div className={draft.paperSize === '58mm' ? '' : 'text-left'}>
                  <span className="opacity-70">الدفع: </span>
                  <strong style={{ color: draft.primaryColor }}>
                    {demoInvoice.paymentMethod === 'cash' ? 'نقدي' : 'آجل'}
                  </strong>
                </div>
              </div>

              {activeDocType === 'invoice' && (
                <div className="text-center font-extrabold text-black">
                  {previewLang === 'en' ? 'Sales Invoice' : 'فاتورة بيع'}
                </div>
              )}

              {/* Items Table */}
              <table
                className="w-full text-right border-collapse border border-black text-black"
                style={{ fontSize: `${draft.fontSize}px` }}
              >
                <thead>
                  <tr className="bg-black text-white border-b-2 border-black">
                    <th className="py-1.5 px-1.5 text-center border border-black w-7">#</th>
                    <th className="py-1.5 px-2 border border-black">الصنف</th>
                    {draft.columns.barcode && !isCompact && (
                      <th className="py-1.5 px-1.5 text-center border border-black">الباركود</th>
                    )}
                    {draft.columns.unit && !isCompact && (
                      <th className="py-1.5 px-1.5 text-center border border-black">الوحدة</th>
                    )}
                    {draft.columns.quantity && (
                      <th className="py-1.5 px-1.5 text-center border border-black">الكمية</th>
                    )}
                    {draft.columns.price && (
                      <th className="py-1.5 px-1.5 text-center border border-black">السعر</th>
                    )}
                    {draft.columns.total && (
                      <th className="py-1.5 px-2 text-left border border-black">الإجمالي</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {demoInvoice.items.map((item, idx) => (
                    <tr key={idx} className="even:bg-slate-50/70">
                      <td className="py-1.5 px-1.5 text-center text-black tabular-nums border border-black">
                        {formatNumber(idx + 1)}
                      </td>
                      <td className="py-1.5 px-2 font-semibold border border-black">
                        {item.name}
                        {isCompact && (draft.columns.barcode || draft.columns.unit) && (
                          <span className="block text-[0.85em] font-normal">
                            {[draft.columns.unit && item.unit, draft.columns.barcode && item.barcode]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </td>
                      {draft.columns.barcode && !isCompact && (
                        <td className="py-1.5 px-1.5 text-center font-mono text-[0.85em] border border-black">
                          {item.barcode}
                        </td>
                      )}
                      {draft.columns.unit && !isCompact && (
                        <td className="py-1.5 px-1.5 text-center border border-black">{item.unit}</td>
                      )}
                      {draft.columns.quantity && (
                        <td className="py-1.5 px-1.5 text-center tabular-nums border border-black">
                          {formatNumber(item.quantity)}
                        </td>
                      )}
                      {draft.columns.price && (
                        <td className="py-1.5 px-1.5 text-center tabular-nums border border-black">
                          {formatNumber(item.sellPrice)}
                        </td>
                      )}
                      {draft.columns.total && (
                        <td className="py-1.5 px-2 text-left font-bold tabular-nums border border-black">
                          {(item.sellPrice * item.quantity).toFixed(2)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals */}
              <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1">
                <div className="flex justify-between">
                  <span className="opacity-75">المجموع الفرعي:</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(demoInvoice.subtotal, settings.currency)}
                  </span>
                </div>
                {draft.columns.discount && demoInvoice.discount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>الخصم:</span>
                    <span className="font-semibold tabular-nums">
                      -{formatCurrency(demoInvoice.discount, settings.currency)}
                    </span>
                  </div>
                )}
                {draft.columns.tax && (demoInvoice.taxAmount || 0) > 0 && (
                  <div className="flex justify-between" style={{ color: draft.primaryColor }}>
                    <span>ضريبة القيمة المضافة ({formatNumber(demoInvoice.taxRate || 14)}٪):</span>
                    <span className="font-semibold tabular-nums">
                      +{formatCurrency(demoInvoice.taxAmount || 0, settings.currency)}
                    </span>
                  </div>
                )}
                <div
                  className="flex justify-between font-extrabold pt-1.5 border-t border-slate-200"
                  style={{ fontSize: `${draft.fontSize + 2}px` }}
                >
                  <span>الصافي المطلوب:</span>
                  <span className="tabular-nums" style={{ color: draft.primaryColor }}>
                    {formatCurrency(demoInvoice.total, settings.currency)}
                  </span>
                </div>
              </div>

              {/* E-Invoice QR Code & Footer */}
              {draft.showQrCode !== false && settings.eInvoiceEnabled !== false && sampleQrUrl && activeDocType === 'invoice' && (
                <div className="pt-2.5 border-t border-dashed border-slate-300 flex items-center justify-between gap-3">
                  <div className="text-right space-y-0.5 flex-1">
                    <div className="font-bold text-slate-800">
                      رمز الاستجابة السريعة (E-Invoice QR)
                    </div>
                    <div className="text-[10px] text-slate-500">
                      متوافق مع بيانات ضريبة القيمة المضافة والرقم الضريبي للمنشأة
                    </div>
                  </div>
                  <img
                    src={sampleQrUrl}
                    alt="QR Code"
                    className="w-16 h-16 rounded border border-slate-200 bg-white p-0.5 shrink-0"
                  />
                </div>
              )}

              <div
                className="text-center opacity-80 pt-2.5 border-t border-dashed border-slate-300"
                style={{ fontSize: `${Math.max(9, draft.fontSize - 1)}px` }}
              >
                <p>{draft.footerText}</p>
                <p className="mt-1">الكاشير: {demoInvoice.cashierName}</p>
              </div>
                </>
              )}
            </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTargetId)}
        title="حذف قالب الفاتورة"
        message="هل أنت متأكد من حذف هذا القالب؟"
        confirmLabel="حذف القالب"
        onConfirm={() => {
          if (deleteTargetId) {
            onDeleteTemplate(deleteTargetId);
            const remaining = templates.filter((t) => t.id !== deleteTargetId);
            if (remaining[0]) setSelectedId(remaining[0].id);
            setDeleteTargetId(null);
          }
        }}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
};
