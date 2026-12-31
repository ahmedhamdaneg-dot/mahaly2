import React, { useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  Lock,
  Play,
  Printer,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  CashierShift,
  Invoice,
  ReceiptVoucher,
  SalesReturn,
  StoreSettings,
} from '../types/store';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';

interface CashierShiftsViewProps {
  shifts: CashierShift[];
  invoices: Invoice[];
  salesReturns: SalesReturn[];
  receiptVouchers: ReceiptVoucher[];
  currentUserName: string;
  nextShiftNumber: number;
  settings: StoreSettings;
  onOpenShift: (openingCash: number, note: string) => void;
  onCloseShift: (
    shiftId: string,
    actualCountedCash: number,
    adjustTreasury: boolean,
    note: string
  ) => void;
  onDeleteShift: (id: string) => void;
  canOpenCashDrawer?: boolean;
  canDeleteShift?: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CashierShiftsView: React.FC<CashierShiftsViewProps> = ({
  shifts,
  invoices,
  salesReturns,
  receiptVouchers,
  currentUserName,
  nextShiftNumber,
  settings,
  onOpenShift,
  onCloseShift,
  onDeleteShift,
  canOpenCashDrawer = true,
  canDeleteShift = true,
  onNotify,
}) => {
  const currency = settings.currency;
  const [openingCash, setOpeningCash] = useState('1000');
  const [openNote, setOpenNote] = useState('');
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [actualCounted, setActualCounted] = useState('');
  const [adjustTreasury, setAdjustTreasury] = useState(true);
  const [closeNote, setCloseNote] = useState('');
  const [viewShift, setViewShift] = useState<CashierShift | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CashierShift | null>(null);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'open') || null,
    [shifts]
  );

  // Compute live metrics during the active shift window
  const activeMetrics = useMemo(() => {
    if (!activeShift) return null;
    const fromTime = new Date(activeShift.openedAt).getTime();

    const shiftInvoices = invoices.filter(
      (i) => new Date(i.createdAt).getTime() >= fromTime
    );
    const cashSalesTotal = shiftInvoices
      .filter((i) => i.paymentMethod === 'cash')
      .reduce((s, i) => s + i.total, 0) +
      shiftInvoices
        .filter((i) => i.paymentMethod === 'credit')
        .reduce((s, i) => s + i.paidAmount, 0);

    const creditSalesTotal = shiftInvoices
      .filter((i) => i.paymentMethod === 'credit')
      .reduce((s, i) => s + i.remainingAmount, 0);

    const cashReturnsTotal = salesReturns
      .filter(
        (r) =>
          r.settlementMethod === 'cash_refund' &&
          new Date(r.date).getTime() >= fromTime
      )
      .reduce((s, r) => s + r.total, 0);

    const receiptsCashTotal = receiptVouchers
      .filter(
        (v) => v.method === 'cash' && new Date(v.date).getTime() >= fromTime
      )
      .reduce((s, v) => s + v.amount, 0);

    const expectedCash = Number(
      (
        activeShift.openingCash +
        cashSalesTotal +
        receiptsCashTotal -
        cashReturnsTotal
      ).toFixed(2)
    );

    return {
      invoicesCount: shiftInvoices.length,
      cashSalesTotal,
      creditSalesTotal,
      cashReturnsTotal,
      receiptsCashTotal,
      expectedCash,
    };
  }, [activeShift, invoices, salesReturns, receiptVouchers]);

  const handleOpen = (e: React.FormEvent) => {
    e.preventDefault();
    const cash = Math.max(0, Number(openingCash) || 0);
    onOpenShift(cash, openNote.trim());
    setOpenNote('');
  };

  const handleClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    const counted = Number(actualCounted);
    if (Number.isNaN(counted) || counted < 0) {
      onNotify('يرجى إدخال المبلغ الفعلي المعدود بشكل صحيح', 'error');
      return;
    }
    onCloseShift(activeShift.id, counted, adjustTreasury, closeNote.trim());
    setCloseModalOpen(false);
    setCloseNote('');
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">ورديات الكاشير وتسليم الدرج</h1>
          <p className="text-xs text-slate-500">
            فتح الوردية برصيد بداية، تتبع مبيعات الكاش والآجل ومرتجعات الكاش والتحصيلات، وإغلاق الوردية بتقرير Z ومطابقة الدرج
          </p>
        </div>

        {activeShift && activeMetrics && (
          <button
            type="button"
            onClick={() => {
              setActualCounted(String(activeMetrics.expectedCash));
              setCloseModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>إغلاق الوردية الحالية #{formatNumber(activeShift.shiftNumber)}</span>
          </button>
        )}
      </div>

      {/* Active Shift Card or Open New Shift Card */}
      {activeShift && activeMetrics ? (
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-4 shadow-[0_2px_12px_rgba(16,185,129,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  الوردية المفتوحة #{formatNumber(activeShift.shiftNumber)} — {activeShift.cashierName}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  فتحت في: {formatDateTimeArabic(activeShift.openedAt)} · فواتير الوردية:{' '}
                  {formatNumber(activeMetrics.invoicesCount)}
                </div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-extrabold">
              نشطة الآن
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="bg-slate-50 rounded-xl p-3">
              <div className="text-slate-500 font-semibold">عهدة بداية الوردية</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-1">
                {formatCurrency(activeShift.openingCash, currency)}
              </div>
            </div>
            <div className="bg-emerald-50/70 rounded-xl p-3">
              <div className="text-emerald-700 font-semibold">مبيعات نقدية</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums mt-1">
                +{formatCurrency(activeMetrics.cashSalesTotal, currency)}
              </div>
            </div>
            <div className="bg-blue-50/70 rounded-xl p-3">
              <div className="text-blue-700 font-semibold">تحصيل قبض نقدي</div>
              <div className="text-base font-extrabold text-blue-700 tabular-nums mt-1">
                +{formatCurrency(activeMetrics.receiptsCashTotal, currency)}
              </div>
            </div>
            <div className="bg-rose-50/70 rounded-xl p-3">
              <div className="text-rose-700 font-semibold">مرتجعات نقدية</div>
              <div className="text-base font-extrabold text-rose-700 tabular-nums mt-1">
                -{formatCurrency(activeMetrics.cashReturnsTotal, currency)}
              </div>
            </div>
            <div className="bg-amber-50/70 rounded-xl p-3">
              <div className="text-amber-700 font-semibold">مبيعات آجلة (معلومة)</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums mt-1">
                {formatCurrency(activeMetrics.creditSalesTotal, currency)}
              </div>
            </div>
            <div className="bg-blue-600 text-white rounded-xl p-3">
              <div className="text-blue-100 font-semibold">المتوقع بالدرج الآن</div>
              <div className="text-base font-extrabold tabular-nums mt-1">
                {formatCurrency(activeMetrics.expectedCash, currency)}
              </div>
            </div>
          </div>
        </div>
      ) : canOpenCashDrawer ? (
        <form
          onSubmit={handleOpen}
          className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-end gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 ml-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                فتح وردية جديدة #{formatNumber(nextShiftNumber)}
              </div>
              <div className="text-[11px] text-slate-500">الكاشير: {currentUserName}</div>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              الرصيد الافتتاحي بالدرج ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="w-40 px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
            />
          </div>

          <div className="flex-1 min-w-[200px]">
            <label className="block font-bold text-slate-700 mb-1">ملاحظة الوردية (اختياري)</label>
            <input
              type="text"
              value={openNote}
              onChange={(e) => setOpenNote(e.target.value)}
              placeholder="مثال: الوردية الصباحية"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-lg shadow-sm cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>بدء الوردية</span>
          </button>
        </form>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs font-bold text-amber-800">
          لا تملك صلاحية فتح درج الكاشير أو بدء وردية جديدة.
        </div>
      )}

      {/* Shifts History Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 font-bold text-sm text-slate-900">
          سجل الورديات السابقة
        </div>
        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-right border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4">الوردية</th>
                <th className="py-2.5 px-4">الكاشير</th>
                <th className="py-2.5 px-4">الفتح / الإغلاق</th>
                <th className="py-2.5 px-4">رصيد البداية</th>
                <th className="py-2.5 px-4">المبيعات النقدية</th>
                <th className="py-2.5 px-4">المتوقع بالدرج</th>
                <th className="py-2.5 px-4">الفعلي / الفرق</th>
                <th className="py-2.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    لا توجد ورديات مسجلة بعد.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => (
                  <tr key={s.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                      #{formatNumber(s.shiftNumber)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{s.cashierName}</td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                      <div>فتح: {formatDateTimeArabic(s.openedAt)}</div>
                      {s.closedAt && (
                        <div className="text-[11px]">إغلاق: {formatDateTimeArabic(s.closedAt)}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {formatCurrency(s.openingCash, currency)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(s.cashSalesTotal, currency)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(s.expectedCash, currency)}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {s.status === 'open' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                          مفتوحة
                        </span>
                      ) : (
                        <div>
                          <div className="font-bold">
                            {formatCurrency(s.actualCountedCash || 0, currency)}
                          </div>
                          <div
                            className={`text-[11px] font-bold ${
                              (s.difference || 0) === 0
                                ? 'text-emerald-700'
                                : (s.difference || 0) > 0
                                ? 'text-blue-700'
                                : 'text-rose-600'
                            }`}
                          >
                            {(s.difference || 0) === 0
                              ? 'مطابق'
                              : (s.difference || 0) > 0
                              ? `زيادة +${formatCurrency(s.difference || 0, currency)}`
                              : `عجز ${formatCurrency(s.difference || 0, currency)}`}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-center gap-1">
                        <InteractiveIconButton
                          onClick={() => setViewShift(s)}
                          title="معاينة وطباعة تقرير Z"
                          className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </InteractiveIconButton>
                        {s.status === 'closed' && canDeleteShift && (
                          <InteractiveIconButton
                            onClick={() => setDeleteTarget(s)}
                            title="حذف السجل"
                            rippleColor="bg-rose-400/40"
                            className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </InteractiveIconButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Close Shift Modal */}
      {closeModalOpen && activeShift && activeMetrics && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                إغلاق الوردية #{formatNumber(activeShift.shiftNumber)} وتسليم الدرج
              </h3>
              <InteractiveIconButton
                onClick={() => setCloseModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleClose} className="p-5 space-y-3 text-xs">
              <div className="bg-blue-50 border border-blue-100 p-3 rounded-xl flex justify-between">
                <span className="font-semibold text-slate-700">النقدية المتوقعة بالدرج:</span>
                <span className="font-extrabold text-blue-800 text-sm tabular-nums">
                  {formatCurrency(activeMetrics.expectedCash, currency)}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  النقدية الفعلية المعدودة بالدرج ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  value={actualCounted}
                  onChange={(e) => setActualCounted(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>

              <div className="flex justify-between bg-slate-50 p-2.5 rounded-lg">
                <span className="text-slate-600">الفرق (عجز / زيادة):</span>
                <span
                  className={`font-extrabold tabular-nums ${
                    (Number(actualCounted) || 0) - activeMetrics.expectedCash < 0
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(
                    (Number(actualCounted) || 0) - activeMetrics.expectedCash,
                    currency
                  )}
                </span>
              </div>

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adjustTreasury}
                  onChange={(e) => setAdjustTreasury(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>تسوية العجز/الزيادة تلقائياً في الخزينة</span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات التسليم</label>
                <input
                  type="text"
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="اختياري..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCloseModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                >
                  اعتماد الإغلاق وإصدار التقرير
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Z-Report Modal */}
      {viewShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                تقرير إغلاق وردية (Z-Report) #{formatNumber(viewShift.shiftNumber)}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewShift(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="p-6 printable-section space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <StoreLogo logoUrl={settings.logoUrl} className="w-9 h-9" />
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{settings.storeName}</div>
                    <div className="text-slate-500">تقرير وردية كاشير #{formatNumber(viewShift.shiftNumber)}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl">
                <div className="flex justify-between">
                  <span className="text-slate-500">الكاشير:</span>
                  <span className="font-bold">{viewShift.cashierName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">وقت الفتح:</span>
                  <span className="tabular-nums">{formatDateTimeArabic(viewShift.openedAt)}</span>
                </div>
                {viewShift.closedAt && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">وقت الإغلاق:</span>
                    <span className="tabular-nums">{formatDateTimeArabic(viewShift.closedAt)}</span>
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                <div className="py-2 flex justify-between">
                  <span>عهدة البداية:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(viewShift.openingCash, currency)}</span>
                </div>
                <div className="py-2 flex justify-between text-emerald-700">
                  <span>(+) مبيعات نقدية:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(viewShift.cashSalesTotal, currency)}</span>
                </div>
                <div className="py-2 flex justify-between text-blue-700">
                  <span>(+) تحصيلات قبض نقدي:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(viewShift.receiptsCashTotal, currency)}</span>
                </div>
                <div className="py-2 flex justify-between text-rose-700">
                  <span>(-) مرتجعات نقدية:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(viewShift.cashReturnsTotal, currency)}</span>
                </div>
                <div className="py-2 flex justify-between text-amber-700">
                  <span>مبيعات آجلة بالوردية:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(viewShift.creditSalesTotal, currency)}</span>
                </div>
                <div className="py-2 flex justify-between font-extrabold text-slate-900">
                  <span>النقدية المتوقعة بالدرج:</span>
                  <span className="tabular-nums">{formatCurrency(viewShift.expectedCash, currency)}</span>
                </div>
                {viewShift.status === 'closed' && (
                  <>
                    <div className="py-2 flex justify-between font-extrabold text-blue-700">
                      <span>النقدية الفعلية المعدودة:</span>
                      <span className="tabular-nums">{formatCurrency(viewShift.actualCountedCash || 0, currency)}</span>
                    </div>
                    <div className="py-2 flex justify-between font-extrabold">
                      <span>الفرق (عجز / زيادة):</span>
                      <span className="tabular-nums">{formatCurrency(viewShift.difference || 0, currency)}</span>
                    </div>
                  </>
                )}
              </div>
              {viewShift.note && <div className="text-[11px] text-slate-500">ملاحظة: {viewShift.note}</div>}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="حذف سجل وردية"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف سجل الوردية #${deleteTarget.shiftNumber}؟`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteShift(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
