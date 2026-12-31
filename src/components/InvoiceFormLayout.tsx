import React from 'react';
import {
  Customer,
  Invoice,
  InvoiceFormConfig,
  InvoiceFormFieldArea,
  InvoicePaperSize,
  InvoiceTemplate,
  StoreSettings,
} from '../types/store';
import { formatNumberByPrefs } from '../i18n/engine';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { StoreLogo } from './StoreLogo';

/** Every part of the form design that can be hidden from the designer. */
export const FORM_PARTS: { key: string; label: string }[] = [
  { key: 'storeName', label: 'اسم المحل' },
  { key: 'subtitle', label: 'وصف النشاط' },
  { key: 'owner', label: 'اسم صاحب المحل' },
  { key: 'phones', label: 'هواتف الترويسة' },
  { key: 'address', label: 'عنوان المحل' },
  { key: 'taxNumber', label: 'الرقم الضريبي' },
  { key: 'title', label: 'عنوان الفاتورة' },
  { key: 'titleEn', label: 'العنوان الإنجليزي' },
  { key: 'customerBox', label: 'مربع العميل كله' },
  { key: 'customerName', label: 'اسم العميل' },
  { key: 'customerAddress', label: 'عنوان العميل' },
  { key: 'customerPhone', label: 'هاتف العميل' },
  { key: 'invoiceBox', label: 'مربع بيانات الفاتورة' },
  { key: 'number', label: 'رقم الفاتورة' },
  { key: 'date', label: 'التاريخ' },
  { key: 'time', label: 'الوقت' },
  { key: 'payment', label: 'طريقة الدفع' },
  { key: 'serial', label: 'عمود المسلسل (م)' },
  { key: 'notesBox', label: 'مربع الملاحظات' },
  { key: 'subtotal', label: 'المجموع الفرعي' },
  { key: 'footer', label: 'الشريط السفلي كله' },
  { key: 'slogan', label: 'العبارة السفلية' },
  { key: 'footerPhones', label: 'هواتف الأسفل' },
  { key: 'manager', label: 'توقيع مدير المبيعات' },
  { key: 'ownerSign', label: 'توقيع صاحب المحل' },
  { key: 'cashier', label: 'اسم الكاشير' },
];

export const FORM_TEXTS: { key: keyof NonNullable<InvoiceFormConfig['texts']>; label: string; fallback: string }[] = [
  { key: 'title', label: 'عنوان الفاتورة', fallback: 'فاتورة بيع' },
  { key: 'titleEn', label: 'العنوان الإنجليزي', fallback: 'Sales Invoice' },
  { key: 'owner', label: 'اسم صاحب المحل', fallback: '' },
  { key: 'slogan', label: 'العبارة السفلية', fallback: 'معاً .. لنجاح أكبر' },
  { key: 'manager', label: 'توقيع المدير', fallback: 'مدير المبيعات' },
];

export function createFormTemplate(id: string, base: InvoiceTemplate): InvoiceTemplate {
  return {
    ...base,
    id,
    name: 'نموذج الفاتورة المقسّم',
    docType: 'invoice',
    layoutStyle: 'form',
    formConfig: { hidden: {}, texts: {}, customFields: [], minRows: 14 },
    paperSize: 'a4',
    primaryColor: '#111111',
    fontFamily: 'Cairo',
    fontSize: 13,
    showLogo: true,
    showQrCode: true,
    headerText: '',
    footerText: 'شكراً لاختياركم منتجاتنا',
    columns: { barcode: false, unit: true, quantity: true, price: true, discount: true, tax: true, total: true },
  };
}

const money = (v: number) =>
  formatNumberByPrefs(v, undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Props {
  template: InvoiceTemplate;
  settings: StoreSettings;
  invoice: Invoice;
  customer?: Customer | null;
  qrDataUrl?: string;
  paper: InvoicePaperSize;
  logoUrl?: string;
  allowLogo?: boolean;
  currency: string;
  poweredBy?: string;
}

export const InvoiceFormLayout: React.FC<Props> = ({
  template, settings, invoice, customer, qrDataUrl, paper, logoUrl, allowLogo = true, currency, poweredBy,
}) => {
  const cfg = template.formConfig || {};
  const header = template.headerConfig || {};
  const lang = template.language || 'ar';
  const lbl = (ar: string, en: string) => (lang === 'en' ? en : lang === 'bilingual' ? `${ar} / ${en}` : ar);
  const show = (key: string) => !cfg.hidden?.[key];
  const text = (key: (typeof FORM_TEXTS)[number]['key']) =>
    cfg.texts?.[key]?.trim() || FORM_TEXTS.find((t) => t.key === key)!.fallback;
  const compact = paper === '80mm' || paper === '58mm';
  const cols = template.columns;

  const storeName = header.storeNameOverride?.trim() || settings.storeName;
  const subtitle = header.subtitleOverride?.trim() || settings.storeSubtitle;
  const address = header.addressOverride?.trim() || settings.address;
  const phones = header.phoneOverride?.trim() || settings.phone;
  const taxNumber = header.taxNumberOverride?.trim() || settings.taxNumber;
  const owner = text('owner');
  const date = new Date(invoice.createdAt);
  const locale = lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn';

  const box = 'border-2 border-black rounded-xl';
  const cell = `border border-black ${compact ? 'px-px' : 'px-1'} py-1`;
  const extra = (area: InvoiceFormFieldArea) =>
    (cfg.customFields || [])
      .filter((f) => f.area === area && (f.label || f.value))
      .map((f) => (
        <Line key={f.id} label={f.label} value={f.value} />
      ));

  // Unit moves under the item name on narrow rolls so nothing is lost.
  const columns = [
    show('serial') && { key: 'n', head: lbl('م', '#'), width: '7%', render: (_: Invoice['items'][number], i: number) => formatNumber(i + 1) },
    {
      key: 'name', head: lbl('الصنف', 'Item'), width: undefined,
      render: (item: Invoice['items'][number]) => (
        <>
          {item.name}
          {compact && (cols.unit || cols.barcode) && (
            <span className="block text-[0.85em] font-normal">
              {[cols.unit && item.unit, cols.barcode && item.barcode].filter(Boolean).join(' · ')}
            </span>
          )}
        </>
      ),
    },
    !compact && cols.barcode && { key: 'b', head: lbl('الباركود', 'Barcode'), width: '17%', render: (it: Invoice['items'][number]) => it.barcode },
    !compact && cols.unit && { key: 'u', head: lbl('الوحدة', 'Unit'), width: '11%', render: (it: Invoice['items'][number]) => it.unit },
    cols.quantity && { key: 'q', head: lbl('الكمية', 'Qty'), width: '11%', render: (it: Invoice['items'][number]) => formatNumber(it.quantity) },
    cols.price && { key: 'p', head: lbl('السعر', 'Price'), width: compact ? '19%' : '13%', render: (it: Invoice['items'][number]) => money(it.sellPrice) },
    cols.total && { key: 't', head: lbl('الإجمالي', 'Total'), width: compact ? '22%' : '15%', render: (it: Invoice['items'][number]) => money(it.sellPrice * it.quantity) },
  ].filter(Boolean) as {
    key: string; head: string; width?: string;
    render: (item: Invoice['items'][number], i: number) => React.ReactNode;
  }[];

  const emptyRows = compact ? 0 : Math.max(0, (cfg.minRows ?? 14) - invoice.items.length);
  const hasCustomer = show('customerBox');
  const hasInfo = show('invoiceBox');
  const side = compact ? 'flex-col' : 'flex-row';

  return (
    <div className="space-y-2 text-black">
      {/* Header: store details + logo */}
      <div className={`${box} rounded-none p-2 flex ${compact ? 'flex-col-reverse' : 'flex-row-reverse'} items-center gap-3`}>
        <div className="flex-1 text-center leading-snug">
          {show('storeName') && <div className="font-extrabold text-[1.9em] leading-tight">{storeName}</div>}
          {show('subtitle') && subtitle && <div>{subtitle}</div>}
          {show('owner') && owner && <div className="font-bold text-[1.15em]">{owner}</div>}
          {show('phones') && phones && <div className="font-bold" dir="ltr">{phones}</div>}
          {show('address') && address && <div>{address}</div>}
          {show('taxNumber') && taxNumber && <div>{lbl('الرقم الضريبي', 'Tax No.')}: {taxNumber}</div>}
          {template.headerText && <div className="font-bold">{template.headerText}</div>}
        </div>
        {template.showLogo && allowLogo && (
          <StoreLogo className={compact ? 'w-20 h-20 object-contain' : 'w-40 h-24 object-contain'} logoUrl={logoUrl ?? settings.logoUrl} />
        )}
      </div>

      {show('title') && (
        <div className="text-center">
          <div className={`${box} inline-block rounded-full px-8 py-1 leading-tight`}>
            <div className="font-extrabold text-[1.55em]">
              {lang === 'en' ? text('titleEn') : invoice.invoiceTypeCode === 'B2B' && settings.eInvoiceEnabled !== false && !cfg.texts?.title ? 'فاتورة بيع ضريبية' : text('title')}
            </div>
            {show('titleEn') && lang !== 'en' && <div className="font-bold text-[0.85em]">{text('titleEn')}</div>}
          </div>
        </div>
      )}

      {(hasCustomer || hasInfo) && (
        <div className={`flex ${side} gap-2 items-stretch`}>
          {hasCustomer && (
            <div className={`${box} flex-1 p-2`}>
              <div className="text-center font-extrabold border-b border-black mb-1">{lbl('العميل', 'Customer')}</div>
              {show('customerName') && <Line label={lbl('العميل', 'Name')} value={invoice.customerName} />}
              {show('customerAddress') && <Line label={lbl('العنوان', 'Address')} value={customer?.address} />}
              {show('customerPhone') && <Line label={lbl('الهاتف', 'Phone')} value={customer?.phone} ltr />}
              {(invoice.customerTaxNumber || customer?.taxNumber) && (
                <Line label={lbl('الرقم الضريبي', 'Tax No.')} value={invoice.customerTaxNumber || customer?.taxNumber} />
              )}
              {extra('customer')}
            </div>
          )}
          {hasInfo && (
            <div className={`${box} flex-1 p-2`}>
              {show('number') && <Line label={lbl('رقم الفاتورة', 'Invoice No.')} value={`${settings.invoicePrefix || ''}${formatNumber(invoice.invoiceNumber)}`} />}
              {show('date') && <Line label={lbl('التاريخ', 'Date')} value={date.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' })} />}
              {show('time') && <Line label={lbl('الوقت', 'Time')} value={date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} />}
              {show('payment') && <Line label={lbl('الدفع', 'Payment')} value={invoice.paymentMethod === 'cash' ? lbl('نقدي', 'Cash') : lbl('آجل', 'Credit')} />}
              {invoice.projectName && <Line label={lbl('المشروع', 'Project')} value={invoice.projectName} />}
              {extra('invoice')}
            </div>
          )}
        </div>
      )}

      <table className={`w-full table-fixed border-collapse border-2 border-black text-center ${compact ? 'text-[0.78em]' : ''}`}>
        <thead>
          <tr className="font-extrabold">
            {columns.map((c) => <th key={c.key} className={cell} style={{ width: c.width }}>{c.head}</th>)}
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.key} className={`${cell} break-words ${c.key === 'name' ? 'text-start font-semibold' : 'tabular-nums'}`}>
                  {c.render(item, i)}
                </td>
              ))}
            </tr>
          ))}
          {Array.from({ length: emptyRows }, (_, i) => (
            <tr key={`empty-${i}`}>
              {columns.map((c) => <td key={c.key} className={cell}>{'\u00a0'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Notes + totals (totals are always kept) */}
      <div className={`flex ${side} gap-2 items-stretch`}>
        <div className={`${box} flex-1 p-2`}>
          {show('subtotal') && <Line label={lbl('المجموع الفرعي', 'Subtotal')} value={money(invoice.subtotal)} />}
          {cols.discount && invoice.discount > 0 && <Line label={lbl('الخصم', 'Discount')} value={money(invoice.discount)} />}
          {cols.tax && (invoice.taxAmount || 0) > 0 && (
            <Line label={`${lbl('ضريبة القيمة المضافة', 'VAT')} (${formatNumber(invoice.taxRate || settings.vatRate)}%)`} value={money(invoice.taxAmount || 0)} />
          )}
          {(invoice.deliveryFee || 0) > 0 && <Line label={lbl('التوصيل', 'Delivery')} value={money(invoice.deliveryFee || 0)} />}
          {extra('totals')}
          <div className="flex justify-between gap-2 border-t-2 border-black pt-1 font-extrabold text-[1.2em]">
            <span>{lbl('الصافي المطلوب', 'Net Total')}:</span>
            <span className="tabular-nums">{formatCurrency(invoice.total, currency)}</span>
          </div>
          {invoice.paymentMethod === 'credit' && (
            <>
              <Line label={lbl('المدفوع', 'Paid')} value={money(invoice.paidAmount)} />
              <Line label={lbl('المتبقي', 'Remaining')} value={money(invoice.remainingAmount)} />
            </>
          )}
        </div>
        {show('notesBox') && (
          <div className={`${box} flex-1 p-2 text-center`}>
            <div className="font-extrabold border-b border-black mb-1">{lbl('ملاحظات', 'Notes')}</div>
            {invoice.notes && <div>{invoice.notes}</div>}
            <div className="font-bold">{template.footerText}</div>
            {extra('notes')}
          </div>
        )}
      </div>

      {show('footer') && (
        <div className={`${box} rounded-none p-2 flex ${side} items-center gap-2`}>
          <div className={`${compact ? 'w-full' : 'w-[30%]'} space-y-1`}>
            {show('manager') && <Line label={text('manager')} />}
            {show('ownerSign') && owner && <Line label={owner} />}
            {extra('footer')}
          </div>
          <div className="flex-1 text-center">
            {show('slogan') && <div className="font-extrabold text-[1.6em]">{text('slogan')}</div>}
            {show('footerPhones') && phones && <div className="font-bold" dir="ltr">{phones}</div>}
          </div>
          {qrDataUrl && (
            <div className="text-center text-[0.75em] font-bold">
              <img src={qrDataUrl} alt="QR" className="w-20 h-20 mx-auto" />
              {lbl('امسح الكود للتحقق', 'Scan to verify')}
            </div>
          )}
        </div>
      )}

      {(show('cashier') || poweredBy) && (
        <div className="flex justify-between gap-2 text-[0.75em]">
          <span>{show('cashier') ? `${lbl('الكاشير', 'Cashier')}: ${invoice.cashierName}` : ''}</span>
          <span>{poweredBy ? `${lbl('مدعوم من', 'Powered by')} ${poweredBy}` : ''}</span>
        </div>
      )}
    </div>
  );
};

/** "label: value" with a dotted line that stays blank for handwriting when empty. */
const Line: React.FC<{ label: string; value?: React.ReactNode; ltr?: boolean }> = ({ label, value, ltr }) => (
  <div className="flex items-end gap-1">
    <span className="font-bold shrink-0">{label}:</span>
    <span className="flex-1 min-w-0 border-b border-dotted border-black break-words">
      <span dir={ltr ? 'ltr' : undefined}>{value || '\u00a0'}</span>
    </span>
  </div>
);
