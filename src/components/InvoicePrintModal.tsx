import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { TenantInvoiceTemplateConfig } from '../types/tenantCustomization';
import { formatNumberByPrefs } from '../i18n/engine';
import {
  Download,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Printer,
  QrCode,
  ShieldAlert,
  Usb,
  X,
} from 'lucide-react';
import {
  Customer,
  Invoice,
  InvoicePaperSize,
  InvoiceTemplate,
  StoreSettings,
} from '../types/store';
import {
  buildEscPosReceiptBytes,
  downloadEscPosBinary,
  isWebSerialSupported,
  printViaWebSerial,
} from '../utils/escpos';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { attachInvoiceEInvoiceMetadata } from '../utils/phase9';
import { generateQrDataUrl } from '../utils/qrCode';
import { buildInvoiceWhatsAppMessage } from '../utils/whatsapp';
import { InvoiceHeaderBlock } from './InvoiceHeaderBlock';
import { InvoiceFormLayout } from './InvoiceFormLayout';
import { PAPER_PREVIEW_WIDTH, usePreviewZoom, ZoomControl } from './PreviewZoom';
import { WhatsAppSendModal } from './WhatsAppSendModal';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { printElement } from '../utils/printElement';
import {
  downloadInvoiceAsPdf,
  downloadInvoiceAsPng,
} from '../utils/exportInvoiceFile';

interface InvoicePrintModalProps {
  invoice: Invoice | null;
  settings: StoreSettings;
  template?: InvoiceTemplate;
  templates?: InvoiceTemplate[];
  customers?: Customer[];
  allowInvoiceLogo?: boolean;
  platformBrandName?: string;
  showPoweredByOverride?: boolean;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
  onClose: () => void;
}

/** Line amounts are shown without the currency; the totals below carry it. */
const formatAmount = (value: number) =>
  formatNumberByPrefs(value, undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  invoice,
  settings,
  template,
  templates,
  customers = [],
  allowInvoiceLogo = true,
  platformBrandName = 'المخزن الشامل',
  showPoweredByOverride,
  onNotify,
  onClose,
}) => {
  const {
    config: tenantConfig,
    isGroupLocked,
    t,
    formatDate,
  } = useTenantCustomization();
  // The store's own designer is the only source of the invoice design.
  const ownerInvTpl = null as TenantInvoiceTemplateConfig | null;
  const isInvoiceLocked = false;
  const showPoweredBy =
    showPoweredByOverride !== undefined
      ? showPoweredByOverride
      : tenantConfig?.brandingPermissions?.showPoweredBy !== undefined
        ? tenantConfig.brandingPermissions.showPoweredBy
        : tenantConfig?.invoiceTemplate?.showPoweredBy !== false;
  const effectivePrefix =
    (ownerInvTpl?.invoicePrefix && ownerInvTpl.invoicePrefix.trim()) ||
    settings.invoicePrefix ||
    '#';

  const [selectedTplId, setSelectedTplId] = useState<string>(template?.id || '');
  const [paperOverride, setPaperOverride] = useState<InvoicePaperSize | ''>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const saved = localStorage.getItem('almakhzan_last_print_paper_v1');
      if (saved === 'a4' || saved === 'a5' || saved === '80mm' || saved === '58mm') {
        return saved;
      }
    } catch {
      // ignore
    }
    return '';
  });
  const [fontSizeOverride, setFontSizeOverride] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = Number(localStorage.getItem('almakhzan_print_font_size_v1'));
      return Number.isFinite(raw) && raw >= 7 && raw <= 16 ? raw : null;
    } catch {
      return null;
    }
  });
  const updateFontSizeOverride = (next: number | null) => {
    setFontSizeOverride(next);
    try {
      if (next === null) {
        localStorage.removeItem('almakhzan_print_font_size_v1');
      } else {
        localStorage.setItem('almakhzan_print_font_size_v1', String(next));
      }
    } catch {
      // ignore
    }
  };
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const printableRef = useRef<HTMLDivElement | null>(null);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [printingThermal, setPrintingThermal] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [exportingType, setExportingType] = useState<'pdf' | 'png' | null>(null);

  const handleSelectPaperSize = (nextSize: InvoicePaperSize) => {
    setPaperOverride(nextSize);
    try {
      localStorage.setItem('almakhzan_last_print_paper_v1', nextSize);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    // Paper size only resizes: the chosen design stays the same on every size.
    if (template?.id) setSelectedTplId(template.id);
  }, [template?.id, invoice?.id]);

  const matchedCustomer = useMemo(() => {
    if (!invoice?.customerId) return null;
    return customers.find((c) => c.id === invoice.customerId) || null;
  }, [customers, invoice?.customerId]);

  const enrichedInvoice = useMemo(() => {
    if (!invoice) return null;
    return attachInvoiceEInvoiceMetadata(invoice, settings, matchedCustomer);
  }, [invoice, settings, matchedCustomer]);

  useEffect(() => {
    let cancelled = false;
    if (!enrichedInvoice?.eInvoiceQrPayload || settings.eInvoiceEnabled === false) {
      setQrDataUrl('');
      return;
    }
    generateQrDataUrl(enrichedInvoice.eInvoiceQrPayload, 160)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [enrichedInvoice?.eInvoiceQrPayload, settings.eInvoiceEnabled]);

  const previewPaper: InvoicePaperSize =
    paperOverride ||
    (templates?.find((tpl) => tpl.id === selectedTplId) || template)?.paperSize ||
    settings.printerPaperDefault ||
    'a4';
  const { containerRef, zoom, step, reset } = usePreviewZoom(
    PAPER_PREVIEW_WIDTH[previewPaper],
    Boolean(invoice)
  );

  if (!invoice || !enrichedInvoice) return null;

  const baseTpl: InvoiceTemplate =
    templates?.find((t) => t.id === selectedTplId) ||
    template || {
      id: 'fallback',
      name: 'الافتراضي',
      fontFamily: 'Cairo',
      fontSize: 12,
      primaryColor: '#2563EB',
      showLogo: true,
      headerText: '',
      footerText: settings.invoiceFooter,
      paperSize: settings.printerPaperDefault || 'a4',
      columns: {
        barcode: false,
        unit: true,
        quantity: true,
        price: true,
        discount: true,
        tax: true,
        total: true,
      },
    };

  const activePaperSize: InvoicePaperSize = isInvoiceLocked && ownerInvTpl
    ? ownerInvTpl.paperSize
    : paperOverride || ownerInvTpl?.paperSize || baseTpl.paperSize || settings.printerPaperDefault || 'a4';
  const activeTpl: InvoiceTemplate = ownerInvTpl
    ? {
        ...baseTpl,
        fontFamily: ownerInvTpl.fontFamily,
        fontSize: ownerInvTpl.fontSize,
        primaryColor: ownerInvTpl.primaryColor,
        showLogo: ownerInvTpl.showLogo,
        headerText: ownerInvTpl.headerText || baseTpl.headerText,
        footerText: ownerInvTpl.footerText || baseTpl.footerText,
        paperSize: activePaperSize,
        columns: { ...ownerInvTpl.columns },
      }
    : {
        ...baseTpl,
        paperSize: activePaperSize,
      };
  const effectiveLogoUrl = ownerInvTpl?.logoUrl?.trim() || settings.logoUrl;
  const showQrEffective =
    activeTpl.showQrCode !== false &&
    settings.eInvoiceEnabled !== false &&
    (ownerInvTpl ? ownerInvTpl.showQrCode : true) &&
    Boolean(qrDataUrl);

  const isCompact = activePaperSize === '80mm' || activePaperSize === '58mm';
  const isDenseLayout = isCompact || activePaperSize === 'a5';
  // Scale the designed font size to the chosen paper.
  const paperScale: Record<InvoicePaperSize, number> = { a4: 1, a5: 0.85, '80mm': 0.8, '58mm': 0.72 };
  const scaledSize =
    (activeTpl.fontSize * paperScale[activePaperSize]) / paperScale[baseTpl.paperSize || 'a4'];
  const defaultPaperFontSize = Math.min(16, Math.max(8, Math.round(scaledSize * 2) / 2));
  const effectiveFontSize = fontSizeOverride ?? defaultPaperFontSize;

  const modalMaxWidth =
    activePaperSize === 'a4'
      ? 'max-w-3xl'
      : activePaperSize === 'a5'
      ? 'max-w-xl'
      : 'max-w-lg';

  const handlePrint = async () => {
    if (isPrinting) return;
    const invLang = activeTpl.language || 'ar';
    const invDir: 'rtl' | 'ltr' = invLang === 'en' ? 'ltr' : 'rtl';
    setIsPrinting(true);
    try {
      const result = await printElement(printableRef.current, {
        paperSize: activePaperSize,
        dir: invDir,
        fontFamily: activeTpl.fontFamily,
        title: `invoice-${enrichedInvoice.invoiceNumber}`,
      });
      if (!result.ok) {
        onNotify?.(result.error || 'تعذر بدء الطباعة، حاول مرة أخرى', 'error');
      } else {
        if (result.inIframe && !result.dialogOpened) {
          onNotify?.(
            'تم إرسال أمر الطباعة. إذا لم تظهر نافذة الطابعة داخل المعاينة افتح التطبيق في تبويب مستقل أو استخدم .PRN / حراري USB.',
            'success'
          );
        }
        onClose();
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const handleThermalEscPos = async (downloadOnly: boolean) => {
    const thermalWidth: '80mm' | '58mm' =
      activePaperSize === '58mm' ? '58mm' : '80mm';
    const bytes = buildEscPosReceiptBytes(
      enrichedInvoice,
      settings,
      thermalWidth
    );
    if (downloadOnly || !isWebSerialSupported()) {
      downloadEscPosBinary(
        bytes,
        `invoice-${enrichedInvoice.invoiceNumber}-${thermalWidth}.prn`
      );
      onNotify?.(
        downloadOnly
          ? `تم تنزيل ملف الطباعة الحرارية ESC/POS (${thermalWidth})`
          : 'المتصفح الحالي لا يدعم USB المباشر — تم تنزيل ملف .prn للطابعة الحرارية',
        'success'
      );
      return;
    }
    setPrintingThermal(true);
    try {
      await printViaWebSerial(bytes);
      onNotify?.('تم إرسال الفاتورة إلى الطابعة الحرارية عبر USB بنجاح', 'success');
      onClose();
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'تعذر الاتصال بالطابعة الحرارية',
        'error'
      );
    } finally {
      setPrintingThermal(false);
    }
  };

  const handleExportPdf = async () => {
    if (!printableRef.current || exportingType) return;
    setExportingType('pdf');
    try {
      await downloadInvoiceAsPdf(
        printableRef.current,
        activePaperSize,
        `invoice-${enrichedInvoice.invoiceNumber}`
      );
      onNotify?.('تم تحميل الفاتورة بصيغة PDF بنجاح', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'تعذر تصدير الفاتورة PDF',
        'error'
      );
    } finally {
      setExportingType(null);
    }
  };

  const handleExportPng = async () => {
    if (!printableRef.current || exportingType) return;
    setExportingType('png');
    try {
      await downloadInvoiceAsPng(
        printableRef.current,
        `invoice-${enrichedInvoice.invoiceNumber}`
      );
      onNotify?.('تم تحميل الفاتورة كصورة PNG بنجاح', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'تعذر تصدير الفاتورة كصورة',
        'error'
      );
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        className={`bg-white rounded-2xl border border-blue-100 shadow-2xl w-full ${modalMaxWidth} overflow-hidden flex flex-col max-h-[92vh]`}
      >
        {/* Top Bar with Prominent Red Close Button */}
        <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 tabular-nums">
              معاينة {t('invoice', 'الفاتورة')} {effectivePrefix}
              {formatNumber(enrichedInvoice.invoiceNumber)}
            </h3>
            {isInvoiceLocked && (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                القالب مقفل من المالك
              </span>
            )}
            {templates && templates.length > 0 && !isInvoiceLocked && (
              <select
                value={baseTpl.id}
                onChange={(e) => {
                  setSelectedTplId(e.target.value);
                  setPaperOverride('');
                }}
                aria-label="قالب الفاتورة"
                className="px-2.5 py-1 text-[11px] font-bold bg-white border border-blue-200 rounded-lg text-slate-700"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.paperSize.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
            <div
              className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 gap-0.5"
              role="group"
              aria-label="مقاس الورق"
              data-testid="invoice-paper-size-select"
            >
              {(
                [
                  { id: 'a4', label: 'A4 قياسي' },
                  { id: 'a5', label: 'A5 (نصف A4)' },
                  { id: '80mm', label: 'حراري 80mm' },
                  { id: '58mm', label: 'حراري 58mm' },
                ] as { id: InvoicePaperSize; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectPaperSize(opt.id)}
                  data-testid={`paper-size-${opt.id}`}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                    activePaperSize === opt.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الطباعة"
            title="إغلاق"
            data-testid="invoice-modal-close-btn"
            className="w-11 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white shadow-md flex items-center justify-center shrink-0 transition-all cursor-pointer"
          >
            <X className="w-7 h-7 stroke-[2.75]" />
          </button>
        </div>

        {/* Modal Actions Toolbar (hidden during print) */}
        <div className="no-print px-5 py-2.5 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <ZoomControl zoom={zoom} step={step} reset={reset} />
            <div
              className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700"
              title="تصغير أو تكبير خط الفاتورة"
            >
              <span className="text-[10px] text-slate-500">الخط:</span>
              <button
                type="button"
                onClick={() =>
                  updateFontSizeOverride(
                    Math.max(7, Number((effectiveFontSize - 0.5).toFixed(1)))
                  )
                }
                disabled={effectiveFontSize <= 7}
                className="px-1.5 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
              >
                -
              </button>
              <span className="tabular-nums min-w-[34px] text-center">
                {effectiveFontSize}px
              </span>
              <button
                type="button"
                onClick={() =>
                  updateFontSizeOverride(
                    Math.min(16, Number((effectiveFontSize + 0.5).toFixed(1)))
                  )
                }
                disabled={effectiveFontSize >= 16}
                className="px-1.5 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
              >
                +
              </button>
            </div>
            <button
              type="button"
              onClick={() => setWhatsappOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>واتساب</span>
            </button>
            <button
              type="button"
              disabled={printingThermal}
              onClick={() => handleThermalEscPos(false)}
              title="طباعة حرارية مباشرة USB (ESC/POS)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
            >
              <Usb className="w-3.5 h-3.5 text-blue-600" />
              <span>حراري USB</span>
            </button>
            <button
              type="button"
              onClick={() => handleThermalEscPos(true)}
              title="تنزيل أمر طباعة ESC/POS (.prn)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span>.PRN</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingType)}
              onClick={handleExportPdf}
              data-testid="download-invoice-pdf-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{exportingType === 'pdf' ? 'جاري...' : 'تحميل PDF'}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingType)}
              onClick={handleExportPng}
              data-testid="download-invoice-png-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{exportingType === 'png' ? 'جاري...' : 'تحميل صورة'}</span>
            </button>
            <button
              type="button"
              disabled={isPrinting}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isPrinting ? 'جاري التجهيز...' : 'طباعة'}</span>
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        {(() => {
          const invLang = activeTpl.language || 'ar';
          const lbl = (arText: string, enText: string) =>
            invLang === 'en' ? enText : invLang === 'bilingual' ? `${arText} / ${enText}` : arText;
          const invDir = invLang === 'en' ? 'ltr' : 'rtl';
          const invCurrency = invLang === 'en' ? 'EGP' : settings.currency;
          return (
        <div ref={containerRef} className="overflow-auto desktop-scroll p-4 bg-slate-50/70">
          <div className="invoice-zoom w-fit mx-auto" style={{ zoom }}>
          <div
            ref={printableRef}
            id="printable-invoice-modal"
            dir={invDir}
            data-invoice-lang={invLang}
            data-paper={activePaperSize}
            style={{
              fontFamily:
                invLang === 'en'
                  ? `'Inter', '${activeTpl.fontFamily}', 'Cairo', sans-serif`
                  : `'${activeTpl.fontFamily}', 'Cairo', sans-serif`,
              fontSize: `${effectiveFontSize}px`,
              width: PAPER_PREVIEW_WIDTH[activePaperSize],
            }}
            className={`printable-invoice-area ${
              isDenseLayout ? 'p-3 space-y-2' : 'p-4 space-y-2.5'
            } text-slate-800 bg-white rounded-xl border border-slate-200 shadow-xs`}
          >
            {activeTpl.layoutStyle === 'form' ? (
              <InvoiceFormLayout
                template={activeTpl}
                settings={settings}
                invoice={enrichedInvoice}
                customer={matchedCustomer}
                qrDataUrl={showQrEffective ? qrDataUrl : ''}
                paper={activePaperSize}
                logoUrl={effectiveLogoUrl}
                allowLogo={allowInvoiceLogo}
                currency={invCurrency}
                poweredBy={showPoweredBy ? platformBrandName : undefined}
              />
            ) : (
              <>
            {/* Store Header */}
            <InvoiceHeaderBlock
              template={{ ...activeTpl, fontSize: effectiveFontSize }}
              settings={settings}
              logoUrl={effectiveLogoUrl}
              allowLogo={allowInvoiceLogo}
              isCompact={isCompact}
              invLang={invLang}
            />

            {/* Invoice Metadata */}
            <div
              className={`grid ${
                activePaperSize === '58mm'
                  ? 'grid-cols-1 gap-0.5'
                  : 'grid-cols-2 gap-y-0.5'
              } bg-slate-50 p-2 rounded-lg border border-slate-100`}
              style={{ fontSize: `${Math.max(8, effectiveFontSize - 0.5)}px` }}
            >
              <div>
                <span className="text-slate-500">
                  {invLang === 'en'
                    ? 'Invoice No.: '
                    : invLang === 'bilingual'
                      ? `رقم ${t('invoice', 'الفاتورة')} / Invoice No.: `
                      : `رقم ${t('invoice', 'الفاتورة')}: `}
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {effectivePrefix}
                  {formatNumber(enrichedInvoice.invoiceNumber)}
                </span>
              </div>
              <div className={activePaperSize === '58mm' ? '' : 'text-end'}>
                <span className="text-slate-500">{lbl('التاريخ', 'Date')}: </span>
                <span className="font-semibold tabular-nums">
                  {tenantConfig?.defaults?.calendarType === 'hijri'
                    ? formatDate(enrichedInvoice.createdAt)
                    : formatDateTimeArabic(enrichedInvoice.createdAt)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">{lbl('العميل', 'Customer')}: </span>
                <span className="font-bold text-slate-900">
                  {enrichedInvoice.customerName}
                </span>
              </div>
              <div className={activePaperSize === '58mm' ? '' : 'text-end'}>
                <span className="text-slate-500">{lbl('طريقة الدفع', 'Payment')}: </span>
                <span
                  className="font-bold"
                  style={{ color: activeTpl.primaryColor }}
                >
                  {enrichedInvoice.paymentMethod === 'cash'
                    ? lbl('نقدي (مدفوع)', 'Cash (Paid)')
                    : lbl('آجل على الحساب', 'Credit')}
                </span>
              </div>
              {(enrichedInvoice.customerTaxNumber || matchedCustomer?.taxNumber) && (
                <div>
                  <span className="text-slate-500">{lbl('الرقم الضريبي للعميل', 'Customer Tax No.')}: </span>
                  <span className="font-mono font-bold text-slate-800">
                    {enrichedInvoice.customerTaxNumber ||
                      matchedCustomer?.taxNumber}
                  </span>
                </div>
              )}
              {matchedCustomer?.commercialRegister && (
                <div className={activePaperSize === '58mm' ? '' : 'text-end'}>
                  <span className="text-slate-500">{lbl('سجل تجاري', 'CR No.')}: </span>
                  <span className="font-mono font-semibold text-slate-800">
                    {matchedCustomer.commercialRegister}
                  </span>
                </div>
              )}
            </div>

            {/* Document type */}
            <div
              className="text-center font-extrabold text-black"
              style={{ fontSize: `${effectiveFontSize + 1}px` }}
              data-testid="invoice-document-type"
            >
              {settings.eInvoiceEnabled !== false && enrichedInvoice.invoiceTypeCode === 'B2B'
                ? lbl('فاتورة بيع ضريبية', 'Tax Sales Invoice')
                : lbl('فاتورة بيع', 'Sales Invoice')}
            </div>

            {/* Items Table */}
            <table
              className="w-full text-start border-collapse border border-black text-black leading-tight"
              style={{ fontSize: `${effectiveFontSize}px` }}
            >
              <thead>
                <tr className="bg-black text-white font-bold">
                  <th className="py-1 px-1 text-center border border-black w-6">
                    #
                  </th>
                  <th className="py-1 px-1.5 text-start border border-black">
                    {invLang === 'en'
                      ? 'Item'
                      : invLang === 'bilingual'
                        ? `${t('product', 'الصنف')} / Item`
                        : t('product', 'الصنف')}
                  </th>
                  {activeTpl.columns.barcode && !isCompact && (
                    <th className="py-1 px-1 text-center border border-black">
                      {lbl('الباركود', 'Barcode')}
                    </th>
                  )}
                  {activeTpl.columns.unit && !isCompact && (
                    <th className="py-1 px-1 text-center border border-black">
                      {lbl('الوحدة', 'Unit')}
                    </th>
                  )}
                  {activeTpl.columns.quantity && (
                    <th className="py-1 px-1 text-center border border-black">
                      {lbl('الكمية', 'Qty')}
                    </th>
                  )}
                  {activeTpl.columns.price && (
                    <th className="py-1 px-1 text-center border border-black">
                      {lbl('السعر', 'Price')}
                    </th>
                  )}
                  {activeTpl.columns.total && (
                    <th className="py-1 px-1.5 text-end border border-black">
                      {lbl('الإجمالي', 'Total')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {enrichedInvoice.items.map((item, idx) => (
                  <tr key={idx} className="even:bg-slate-50/70">
                    <td className="py-0.5 px-1 text-center text-black tabular-nums border border-black">
                      {formatNumber(idx + 1)}
                    </td>
                    <td className="py-0.5 px-1.5 font-semibold text-black text-start border border-black">
                      {item.name}
                      {isCompact && (activeTpl.columns.barcode || activeTpl.columns.unit) && (
                        <span className="block text-[0.85em] font-normal">
                          {[activeTpl.columns.unit && item.unit, activeTpl.columns.barcode && item.barcode]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </td>
                    {activeTpl.columns.barcode && !isCompact && (
                      <td className="py-0.5 px-1 text-center font-mono text-[0.85em] text-black border border-black">
                        {item.barcode}
                      </td>
                    )}
                    {activeTpl.columns.unit && !isCompact && (
                      <td className="py-0.5 px-1 text-center text-black border border-black">
                        {item.unit}
                      </td>
                    )}
                    {activeTpl.columns.quantity && (
                      <td className="py-0.5 px-1 text-center tabular-nums text-black border border-black">
                        {formatNumber(item.quantity)}
                      </td>
                    )}
                    {activeTpl.columns.price && (
                      <td className="py-0.5 px-1 text-center tabular-nums text-black border border-black whitespace-nowrap">
                        {formatAmount(item.sellPrice)}
                      </td>
                    )}
                    {activeTpl.columns.total && (
                      <td className="py-0.5 px-1.5 text-end font-bold tabular-nums text-black border border-black whitespace-nowrap">
                        {formatAmount(item.sellPrice * item.quantity)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">{lbl('المجموع الفرعي', 'Subtotal')}:</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrency(enrichedInvoice.subtotal, invCurrency)}
                </span>
              </div>
              {activeTpl.columns.discount && enrichedInvoice.discount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>{lbl('الخصم', 'Discount')}:</span>
                  <span className="font-semibold tabular-nums">
                    -{formatCurrency(enrichedInvoice.discount, invCurrency)}
                  </span>
                </div>
              )}
              {activeTpl.columns.tax && (enrichedInvoice.taxAmount || 0) > 0 && (
                <div
                  className="flex justify-between"
                  style={{ color: activeTpl.primaryColor }}
                >
                  <span>
                    {lbl('ضريبة القيمة المضافة', 'VAT')} (
                    {formatNumber(enrichedInvoice.taxRate || settings.vatRate)}%):
                  </span>
                  <span className="font-semibold tabular-nums">
                    +
                    {formatCurrency(
                      enrichedInvoice.taxAmount || 0,
                      invCurrency
                    )}
                  </span>
                </div>
              )}
              <div
                className="flex justify-between font-extrabold text-slate-900 pt-1 border-t border-slate-200"
                style={{ fontSize: `${effectiveFontSize + 1.5}px` }}
              >
                <span>{lbl('الصافي المطلوب', 'Net Total')}:</span>
                <span
                  className="tabular-nums"
                  style={{ color: activeTpl.primaryColor }}
                >
                  {formatCurrency(enrichedInvoice.total, invCurrency)}
                </span>
              </div>
              {enrichedInvoice.paymentMethod === 'credit' && (
                <div className="flex justify-between text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded">
                  <span>
                    {lbl('المدفوع', 'Paid')}:{' '}
                    {formatCurrency(enrichedInvoice.paidAmount, invCurrency)}
                  </span>
                  <span className="font-bold">
                    {lbl('المتبقي آجل', 'Remaining')}:{' '}
                    {formatCurrency(
                      enrichedInvoice.remainingAmount,
                      invCurrency
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* E-Invoice QR Code & Reference */}
            {showQrEffective && (
              <div className="pt-2 border-t border-dashed border-slate-300 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1 flex-1 min-w-[140px]">
                  <div className="inline-flex items-center gap-1 font-bold text-slate-800 text-[11px]">
                    <QrCode className="w-3.5 h-3.5 text-blue-600" />
                    <span>{lbl('رمز الفاتورة الإلكترونية (TLV QR)', 'E-Invoice QR Code (TLV)')}</span>
                  </div>
                  {enrichedInvoice.eInvoiceUuid && (
                    <div
                      dir="ltr"
                      className="font-mono text-[9px] text-slate-500 break-all"
                    >
                      UUID: {enrichedInvoice.eInvoiceUuid}
                    </div>
                  )}
                  <div className="flex items-start gap-1 text-[9px] text-amber-700 leading-snug">
                    <ShieldAlert className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>
                      {lbl(
                        'جاهز للطباعة والتحقق الضريبي المحلي (TLV QR) — الربط الرسمي يتطلب التوقيع الإلكتروني وبوابة مصلحة الضرائب (ETA).',
                        'Ready for local print and TLV QR verification — official filing requires digital signature and ETA portal integration.'
                      )}
                    </span>
                  </div>
                </div>
                <img
                  src={qrDataUrl}
                  alt={lbl('رمز الفاتورة الإلكترونية QR', 'E-Invoice QR Code')}
                  data-testid="invoice-einvoice-qr"
                  className={`${
                    isDenseLayout ? 'w-14 h-14' : 'w-20 h-20'
                  } rounded-lg border border-slate-200 bg-white p-0.5 shrink-0`}
                />
              </div>
            )}

            <div
              className="text-center text-slate-500 pt-2 border-t border-dashed border-slate-300"
              style={{ fontSize: `${Math.max(8, effectiveFontSize - 1)}px` }}
            >
              <p>{activeTpl.footerText || settings.invoiceFooter}</p>
              <p className="mt-1">{lbl('الكاشير', 'Cashier')}: {enrichedInvoice.cashierName}</p>
              {showPoweredBy && (
                <p className="mt-1 text-[10px] text-slate-400">
                  {lbl('مدعوم من', 'Powered by')} {platformBrandName}
                </p>
              )}
            </div>
              </>
            )}
          </div>
          </div>
        </div>
          );
        })()}
      </div>

      <WhatsAppSendModal
        open={whatsappOpen}
        title={`إرسال الفاتورة #${formatNumber(
          enrichedInvoice.invoiceNumber
        )} عبر واتساب`}
        initialPhone={matchedCustomer?.phone || ''}
        initialMessage={buildInvoiceWhatsAppMessage(enrichedInvoice, settings)}
        onClose={() => setWhatsappOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
