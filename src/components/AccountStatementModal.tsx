import React, { useMemo } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  Customer,
  Invoice,
  PaymentRecord,
  PurchaseInvoice,
  PurchaseReturn,
  SalesReturn,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';

interface AccountStatementModalProps {
  customer: Customer | null;
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns: PurchaseReturn[];
  payments: PaymentRecord[];
  settings: StoreSettings;
  onClose: () => void;
}

interface StatementRow {
  id: string;
  date: string;
  description: string;
  debit: number; // زيادة في الرصيد المستحق
  credit: number; // سداد / تخفيض
  runningBalance: number;
}

export const AccountStatementModal: React.FC<AccountStatementModalProps> = ({
  customer,
  invoices,
  salesReturns = [],
  purchaseInvoices,
  purchaseReturns,
  payments,
  settings,
  onClose,
}) => {
  const statementRows = useMemo(() => {
    if (!customer) return [];

    const events: Omit<StatementRow, 'runningBalance'>[] = [];
    const isSupplier = customer.type === 'supplier';

    if (isSupplier) {
      purchaseInvoices
        .filter((p) => p.supplierId === customer.id)
        .forEach((p) => {
          events.push({
            id: p.id,
            date: p.date,
            description: `فاتورة شراء #${formatNumber(p.purchaseNumber)} (فاتورة مورد: ${p.supplierInvoiceNumber || '—'})`,
            debit: p.total,
            credit: p.paidAmount,
          });
        });

      purchaseReturns
        .filter(
          (r) =>
            r.supplierId === customer.id &&
            r.settlementMethod === 'reduce_balance'
        )
        .forEach((r) => {
          events.push({
            id: r.id,
            date: r.date,
            description: `مرتجع شراء #${formatNumber(r.returnNumber)} - ${r.reason}`,
            debit: 0,
            credit: r.total,
          });
        });
    } else {
      invoices
        .filter((inv) => inv.customerId === customer.id)
        .forEach((inv) => {
          events.push({
            id: inv.id,
            date: inv.createdAt,
            description: `فاتورة مبيعات #${formatNumber(inv.invoiceNumber)} (${
              inv.paymentMethod === 'cash' ? 'نقدي' : 'آجل'
            })`,
            debit: inv.total,
            credit: inv.paidAmount,
          });
        });

      salesReturns
        .filter(
          (sr) =>
            sr.customerId === customer.id &&
            sr.settlementMethod === 'reduce_balance'
        )
        .forEach((sr) => {
          events.push({
            id: sr.id,
            date: sr.date,
            description: `مرتجع مبيعات #${formatNumber(sr.returnNumber)} - ${sr.reason}`,
            debit: 0,
            credit: sr.total,
          });
        });
    }

    payments
      .filter((pay) => pay.customerId === customer.id)
      .forEach((pay) => {
        events.push({
          id: pay.id,
          date: pay.date,
          description: isSupplier
            ? `سداد دفعة للمورد · ${pay.note}`
            : `تحصيل دفعة نقدية · ${pay.note}`,
          debit: 0,
          credit: pay.amount,
        });
      });

    events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let running = customer.openingBalance || 0;
    const rows: StatementRow[] = [
      {
        id: 'opening',
        date: customer.lastActivity,
        description: 'الرصيد الافتتاحي للحساب',
        debit: running > 0 ? running : 0,
        credit: 0,
        runningBalance: running,
      },
    ];

    events.forEach((ev) => {
      running = Math.max(0, running + ev.debit - ev.credit);
      rows.push({ ...ev, runningBalance: running });
    });

    return rows;
  }, [customer, invoices, salesReturns, purchaseInvoices, purchaseReturns, payments]);

  if (!customer) return null;

  const isSupplier = customer.type === 'supplier';

  const handleExportStatement = () => {
    const rows = statementRows.map((r) => ({
      التاريخ: formatDateTimeArabic(r.date),
      البيان: r.description,
      'مدين / استحقاق': r.debit,
      'دائن / مسدد': r.credit,
      الرصيد: r.runningBalance,
    }));
    exportToExcel(
      rows,
      'كشف حساب',
      `statement-${customer.name}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Top Toolbar */}
        <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            كشف حساب تفصيلي · {customer.name}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportStatement}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة كشف الحساب</span>
            </button>
            <InteractiveIconButton
              onClick={onClose}
              className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
            >
              <X className="w-4 h-4" />
            </InteractiveIconButton>
          </div>
        </div>

        {/* Printable Statement Body */}
        <div className="p-6 overflow-y-auto desktop-scroll text-xs space-y-5 bg-white printable-section">
          {/* Header */}
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <StoreLogo className="w-10 h-10" logoUrl={settings.logoUrl} />
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {settings.storeName}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {settings.address} · ت: {settings.phone}
                </p>
              </div>
            </div>
            <div className="text-left">
              <div className="text-base font-extrabold text-blue-800">
                كشف حساب {isSupplier ? 'مورد' : 'عميل / مقاول'}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                تاريخ الطباعة: {formatDateTimeArabic(new Date().toISOString())}
              </div>
            </div>
          </div>

          {/* Party Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F4F8FF] border border-blue-100 rounded-xl p-3.5">
            <div>
              <div className="text-[11px] text-slate-500">الاسم</div>
              <div className="font-bold text-slate-900 mt-0.5">{customer.name}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">الهاتف</div>
              <div className="font-mono font-bold text-slate-800 tabular-nums mt-0.5">
                {customer.phone}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">الحد الائتماني</div>
              <div className="font-bold text-slate-800 tabular-nums mt-0.5">
                {formatCurrency(customer.creditLimit, settings.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">الرصيد الحالي المستحق</div>
              <div className="font-extrabold text-amber-700 text-sm tabular-nums mt-0.5">
                {formatCurrency(customer.balance, settings.currency)}
              </div>
            </div>
          </div>

          {/* Ledger Table */}
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-bold border-y border-slate-200">
                <th className="py-2.5 px-3">التاريخ</th>
                <th className="py-2.5 px-3">البيان والحركة</th>
                <th className="py-2.5 px-3 text-center">
                  {isSupplier ? 'قيمة التوريد' : 'مدين (فاتورة)'}
                </th>
                <th className="py-2.5 px-3 text-center">
                  {isSupplier ? 'مسدد / مرتجع' : 'دائن (تحصيل)'}
                </th>
                <th className="py-2.5 px-3 text-left">الرصيد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statementRows.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                    {row.id === 'opening' ? 'افتتاحي' : formatDateTimeArabic(row.date)}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-800">
                    {row.description}
                  </td>
                  <td className="py-2.5 px-3 text-center tabular-nums text-slate-800">
                    {row.debit > 0 ? formatCurrency(row.debit, settings.currency) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-center tabular-nums text-emerald-700 font-bold">
                    {row.credit > 0 ? formatCurrency(row.credit, settings.currency) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-left font-extrabold tabular-nums text-blue-800">
                    {formatCurrency(row.runningBalance, settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
