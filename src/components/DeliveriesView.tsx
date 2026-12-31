import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eraser,
  FileSignature,
  MapPin,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  Customer,
  DeliveryOrder,
  DeliveryStatus,
  Invoice,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface DeliveriesViewProps {
  deliveries: DeliveryOrder[];
  invoices: Invoice[];
  customers: Customer[];
  settings: StoreSettings;
  nextDeliveryNumber: number;
  initialInvoiceId?: string | null;
  onCreateDelivery: (
    payload: Omit<DeliveryOrder, 'id' | 'deliveryNumber' | 'createdAt' | 'createdBy'>
  ) => void;
  onUpdateDelivery: (delivery: DeliveryOrder) => void;
  onDeleteDelivery: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const STATUS_META: Record<
  DeliveryStatus,
  { labelKey: string; className: string }
> = {
  new: {
    labelKey: 'deliveries.statusNew',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  in_transit: {
    labelKey: 'deliveries.statusInTransit',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  delivered: {
    labelKey: 'deliveries.statusDelivered',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export const DeliveriesView: React.FC<DeliveriesViewProps> = ({
  deliveries,
  invoices,
  customers,
  settings,
  nextDeliveryNumber,
  initialInvoiceId = null,
  onCreateDelivery,
  onUpdateDelivery,
  onDeleteDelivery,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryStatus>('all');
  const [search, setSearch] = useState('');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [signModalDelivery, setSignModalDelivery] = useState<DeliveryOrder | null>(null);

  useUnsavedChangesGuard(createModalOpen || Boolean(signModalDelivery));
  const [receiptDelivery, setReceiptDelivery] = useState<DeliveryOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeliveryOrder | null>(null);

  const [formState, setFormState] = useState<{
    invoiceId: string;
    address: string;
    driverName: string;
    driverPhone: string;
    deliveryCost: string;
    recordCostAsExpense: boolean;
    scheduledDate: string;
    notes: string;
  }>({
    invoiceId: invoices[0]?.id || '',
    address: '',
    driverName: '',
    driverPhone: '',
    deliveryCost: '50',
    recordCostAsExpense: true,
    scheduledDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Signature pad state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasSignedStroke, setHasSignedStroke] = useState(false);
  const [receiverNameInput, setReceiverNameInput] = useState('');
  const [signNotesInput, setSignNotesInput] = useState('');

  const applyInvoiceDefaults = (invId: string) => {
    const inv = invoices.find((i) => i.id === invId);
    const cust = inv?.customerId
      ? customers.find((c) => c.id === inv.customerId)
      : undefined;
    setFormState((prev) => ({
      ...prev,
      invoiceId: invId,
      address: cust?.address || prev.address || '',
    }));
  };

  useEffect(() => {
    if (initialInvoiceId) {
      applyInvoiceDefaults(initialInvoiceId);
      setCreateModalOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInvoiceId]);

  const filteredDeliveries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...deliveries]
      .filter((d) => {
        if (statusFilter !== 'all' && d.status !== statusFilter) return false;
        if (!q) return true;
        return (
          String(d.deliveryNumber).includes(q) ||
          String(d.invoiceNumber).includes(q) ||
          d.customerName.toLowerCase().includes(q) ||
          d.driverName.toLowerCase().includes(q) ||
          d.address.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.deliveryNumber - a.deliveryNumber);
  }, [deliveries, statusFilter, search]);

  const stats = useMemo(() => {
    return {
      total: deliveries.length,
      newCount: deliveries.filter((d) => d.status === 'new').length,
      inTransitCount: deliveries.filter((d) => d.status === 'in_transit').length,
      deliveredCount: deliveries.filter((d) => d.status === 'delivered').length,
      totalCost: deliveries.reduce((s, d) => s + (d.deliveryCost || 0), 0),
    };
  }, [deliveries]);

  const openNewDeliveryModal = () => {
    const defaultInvId = invoices[0]?.id || '';
    const inv = invoices.find((i) => i.id === defaultInvId);
    const cust = inv?.customerId
      ? customers.find((c) => c.id === inv.customerId)
      : undefined;
    setFormState({
      invoiceId: defaultInvId,
      address: cust?.address || '',
      driverName: '',
      driverPhone: '',
      deliveryCost: '50',
      recordCostAsExpense: true,
      scheduledDate: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const inv = invoices.find((i) => i.id === formState.invoiceId);
    if (!inv) {
      onNotify(t('deliveries.errSelectInvoice'), 'error');
      return;
    }
    if (!formState.address.trim()) {
      onNotify(t('deliveries.errEnterAddress'), 'error');
      return;
    }
    if (!formState.driverName.trim()) {
      onNotify(t('deliveries.errEnterDriver'), 'error');
      return;
    }
    const cust = inv.customerId
      ? customers.find((c) => c.id === inv.customerId)
      : undefined;

    onCreateDelivery({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerId: inv.customerId,
      customerName: inv.customerName,
      customerPhone: cust?.phone,
      address: formState.address.trim(),
      driverName: formState.driverName.trim(),
      driverPhone: formState.driverPhone.trim() || undefined,
      deliveryCost: Math.max(0, Number(formState.deliveryCost) || 0),
      recordCostAsExpense: formState.recordCostAsExpense,
      status: 'new',
      scheduledDate: formState.scheduledDate,
      notes: formState.notes.trim() || undefined,
    });
    setCreateModalOpen(false);
  };

  // Signature pad initialization
  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const openSignModal = (delivery: DeliveryOrder) => {
    setSignModalDelivery(delivery);
    setReceiverNameInput(delivery.receiverName || delivery.customerName || '');
    setSignNotesInput(delivery.notes || '');
    setHasSignedStroke(false);
    setTimeout(initCanvas, 30);
  };

  const getPointerPos = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPointerPos(e, canvas);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSignedStroke(true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  const handleConfirmSignedDelivery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!signModalDelivery) return;
    if (!receiverNameInput.trim()) {
      onNotify(t('deliveries.errEnterReceiver'), 'error');
      return;
    }
    const canvas = canvasRef.current;
    const sigUrl =
      hasSignedStroke && canvas
        ? canvas.toDataURL('image/png')
        : signModalDelivery.signatureDataUrl;
    if (!sigUrl) {
      onNotify(t('deliveries.errSignRequired'), 'error');
      return;
    }

    const updated: DeliveryOrder = {
      ...signModalDelivery,
      status: 'delivered',
      deliveredAt: new Date().toISOString(),
      receiverName: receiverNameInput.trim(),
      signatureDataUrl: sigUrl,
      notes: signNotesInput.trim() || signModalDelivery.notes,
    };
    onUpdateDelivery(updated);
    setSignModalDelivery(null);
    setReceiptDelivery(updated);
  };

  const handleExportExcel = () => {
    const rows = filteredDeliveries.map((d) => ({
      [t('deliveries.colOrderNum')]: d.deliveryNumber,
      [t('deliveries.colInvoice')]: d.invoiceNumber,
      [t('deliveries.colCustomerAddress')]: d.customerName,
      [t('deliveries.addressLabel')]: d.address,
      [t('deliveries.colDriver')]: d.driverName,
      [t('deliveries.colCost')]: d.deliveryCost,
      [t('deliveries.colStatus')]: t(STATUS_META[d.status].labelKey),
      [t('deliveries.colScheduleDate')]: d.scheduledDate,
      [t('deliveries.colReceiver')]: d.receiverName || '—',
    }));
    exportToExcel(rows, t('deliveries.sheetName'), 'deliveries.xlsx', dir === 'rtl');
    onNotify(t('deliveries.exportSuccess'));
  };

  const linkedInvoiceForReceipt = useMemo(() => {
    if (!receiptDelivery) return null;
    return invoices.find((i) => i.id === receiptDelivery.invoiceId) || null;
  }, [receiptDelivery, invoices]);

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('deliveries.title')}</h1>
          <p className="text-xs text-slate-500">{t('deliveries.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('deliveries.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={openNewDeliveryModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t('deliveries.newOrderBtn', { num: formatNumber(nextDeliveryNumber) })}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs tabular-nums">
        <div className="bg-white rounded-xl border border-blue-100 p-3">
          <div className="text-slate-500">{t('deliveries.kpiTotal')}</div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatNumber(stats.total)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3">
          <div className="text-slate-500">{t('deliveries.kpiNew')}</div>
          <div className="text-lg font-extrabold text-slate-700 mt-0.5">
            {formatNumber(stats.newCount)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3">
          <div className="text-slate-500">{t('deliveries.kpiInTransit')}</div>
          <div className="text-lg font-extrabold text-amber-700 mt-0.5">
            {formatNumber(stats.inTransitCount)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3">
          <div className="text-slate-500">{t('deliveries.kpiDelivered')}</div>
          <div className="text-lg font-extrabold text-emerald-600 mt-0.5">
            {formatNumber(stats.deliveredCount)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3 col-span-2 lg:col-span-1">
          <div className="text-slate-500">{t('deliveries.kpiTotalCost')}</div>
          <div className="text-lg font-extrabold text-blue-700 mt-0.5">
            {formatCurrency(stats.totalCost, currency)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', labelKey: 'deliveries.filterAll' },
                { id: 'new', labelKey: 'deliveries.filterNew' },
                { id: 'in_transit', labelKey: 'deliveries.filterInTransit' },
                { id: 'delivered', labelKey: 'deliveries.filterDelivered' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 font-bold rounded-md cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(f.labelKey)}
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('deliveries.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Deliveries Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-3 text-start">{t('deliveries.colOrderNum')}</th>
                <th className="py-2.5 px-3 text-start">{t('deliveries.colInvoice')}</th>
                <th className="py-2.5 px-3 text-start">{t('deliveries.colCustomerAddress')}</th>
                <th className="py-2.5 px-3 text-start">{t('deliveries.colDriver')}</th>
                <th className="py-2.5 px-3 text-start">{t('deliveries.colCost')}</th>
                <th className="py-2.5 px-3 text-start">{t('deliveries.colDate')}</th>
                <th className="py-2.5 px-3 text-center">{t('deliveries.colStatus')}</th>
                <th className="py-2.5 px-3 text-center">{t('deliveries.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    {t('deliveries.empty')}
                  </td>
                </tr>
              ) : (
                filteredDeliveries.map((d) => {
                  const statusInfo = STATUS_META[d.status];
                  return (
                    <tr key={d.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-3 font-bold text-blue-700 tabular-nums">
                        DLV-#{formatNumber(d.deliveryNumber)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-800 tabular-nums">
                        #{formatNumber(d.invoiceNumber)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{d.customerName}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[220px]">{d.address}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{d.driverName}</div>
                        {d.driverPhone && (
                          <div className="text-[10px] text-slate-500 font-mono tabular-nums inline-flex items-center gap-0.5">
                            <Phone className="w-2.5 h-2.5" />
                            {d.driverPhone}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums font-bold text-slate-800">
                        {formatCurrency(d.deliveryCost, currency)}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-500">
                        <div>{formatDateArabic(d.scheduledDate)}</div>
                        {d.deliveredAt && (
                          <div className="text-[10px] text-emerald-600">
                            {t('deliveries.deliveredPrefix', { date: formatDateArabic(d.deliveredAt) })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${statusInfo.className}`}
                        >
                          {t(statusInfo.labelKey)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          {d.status === 'new' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDelivery({ ...d, status: 'in_transit' })
                              }
                              className="px-2.5 py-1 text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white rounded-md cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Truck className="w-3 h-3" />
                              <span>{t('deliveries.actionInTransit')}</span>
                            </button>
                          )}
                          {d.status !== 'delivered' && (
                            <button
                              type="button"
                              onClick={() => openSignModal(d)}
                              className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <FileSignature className="w-3 h-3" />
                              <span>{t('deliveries.actionSignDeliver')}</span>
                            </button>
                          )}
                          <InteractiveIconButton
                            onClick={() => setReceiptDelivery(d)}
                            title={t('deliveries.actionPrintTitle')}
                            className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </InteractiveIconButton>
                          <InteractiveIconButton
                            onClick={() => setDeleteTarget(d)}
                            title={t('deliveries.actionDeleteTitle')}
                            rippleColor="bg-rose-400/40"
                            className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </InteractiveIconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Delivery Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('deliveries.createTitle', { num: formatNumber(nextDeliveryNumber) })}
              </h3>
              <InteractiveIconButton
                onClick={() => setCreateModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('deliveries.linkedInvoiceLabel')}
                </label>
                <select
                  required
                  value={formState.invoiceId}
                  onChange={(e) => applyInvoiceDefaults(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      #{formatNumber(inv.invoiceNumber)} — {inv.customerName} (
                      {formatCurrency(inv.total, currency)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.addressLabel')}</label>
                <input
                  type="text"
                  required
                  value={formState.address}
                  onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                  placeholder={t('deliveries.addressPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.driverNameLabel')}</label>
                  <input
                    type="text"
                    required
                    value={formState.driverName}
                    onChange={(e) => setFormState({ ...formState, driverName: e.target.value })}
                    placeholder={t('deliveries.driverNamePlaceholder')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.driverPhoneLabel')}</label>
                  <input
                    type="text"
                    value={formState.driverPhone}
                    onChange={(e) => setFormState({ ...formState, driverPhone: e.target.value })}
                    placeholder="010..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('deliveries.costLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5"
                    value={formState.deliveryCost}
                    onChange={(e) =>
                      setFormState({ ...formState, deliveryCost: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.dateLabel')}</label>
                  <input
                    type="date"
                    value={formState.scheduledDate}
                    onChange={(e) =>
                      setFormState({ ...formState, scheduledDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.recordCostAsExpense}
                  onChange={(e) =>
                    setFormState({ ...formState, recordCostAsExpense: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                <span className="font-semibold text-slate-700">
                  {t('deliveries.recordExpenseLabel')}
                </span>
              </label>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.notesLabel')}</label>
                <input
                  type="text"
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder={t('deliveries.notesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('deliveries.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('deliveries.createSubmitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signature Capture Modal */}
      {signModalDelivery && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('deliveries.signTitle', { num: formatNumber(signModalDelivery.deliveryNumber) })}
              </h3>
              <InteractiveIconButton
                onClick={() => setSignModalDelivery(null)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleConfirmSignedDelivery} className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">{signModalDelivery.customerName}</div>
                <div className="text-slate-500 mt-0.5">{signModalDelivery.address}</div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.receiverNameLabel')}</label>
                <input
                  type="text"
                  required
                  value={receiverNameInput}
                  onChange={(e) => setReceiverNameInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    {t('deliveries.signatureLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      initCanvas();
                      setHasSignedStroke(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    <Eraser className="w-3 h-3" />
                    <span>{t('deliveries.clearSignature')}</span>
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={420}
                  height={160}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-40 border-2 border-dashed border-blue-300 rounded-xl bg-white touch-none cursor-crosshair"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('deliveries.signNotesLabel')}</label>
                <input
                  type="text"
                  value={signNotesInput}
                  onChange={(e) => setSignNotesInput(e.target.value)}
                  placeholder={t('deliveries.signNotesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSignModalDelivery(null)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('deliveries.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t('deliveries.confirmSignBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Signed Delivery Receipt Modal */}
      {receiptDelivery && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                {t('deliveries.receiptTitle', { num: formatNumber(receiptDelivery.deliveryNumber) })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('deliveries.printReceiptBtn')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setReceiptDelivery(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="printable-section p-6 overflow-y-auto text-xs space-y-4">
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{settings.storeName}</h2>
                  <p className="text-slate-500">{settings.address} · {settings.phone}</p>
                </div>
                <div className="text-end">
                  <div className="inline-block px-3 py-1 rounded-lg bg-blue-50 text-blue-800 font-extrabold text-sm">
                    {t('deliveries.receiptBadge')}
                  </div>
                  <div className="font-bold text-slate-800 mt-1 tabular-nums">
                    {t('deliveries.receiptRefLine', {
                      orderNum: formatNumber(receiptDelivery.deliveryNumber),
                      invNum: formatNumber(receiptDelivery.invoiceNumber),
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500">{t('deliveries.receiptCustomer')}</span>{' '}
                  <strong className="text-slate-900">{receiptDelivery.customerName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('deliveries.receiptDriver')}</span>{' '}
                  <strong className="text-slate-900">{receiptDelivery.driverName}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">{t('deliveries.receiptAddress')}</span>{' '}
                  <strong className="text-slate-900">{receiptDelivery.address}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('deliveries.receiptStatus')}</span>{' '}
                  <strong className="text-emerald-700">{t(STATUS_META[receiptDelivery.status].labelKey)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('deliveries.receiptDate')}</span>{' '}
                  <strong className="tabular-nums">
                    {receiptDelivery.deliveredAt
                      ? formatDateTimeArabic(receiptDelivery.deliveredAt)
                      : formatDateArabic(receiptDelivery.scheduledDate)}
                  </strong>
                </div>
              </div>

              {linkedInvoiceForReceipt && (
                <div>
                  <div className="font-bold text-slate-800 mb-1.5">{t('deliveries.shippedItemsTitle')}</div>
                  <table className="w-full text-start border-collapse border border-slate-200">
                    <thead className="bg-slate-100 text-slate-700 font-bold">
                      <tr>
                        <th className="py-1.5 px-2.5 border border-slate-200 text-start">{t('deliveries.colItem')}</th>
                        <th className="py-1.5 px-2.5 border border-slate-200 text-center">{t('deliveries.colQty')}</th>
                        <th className="py-1.5 px-2.5 border border-slate-200 text-start">{t('deliveries.colUnit')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linkedInvoiceForReceipt.items.map((it) => (
                        <tr key={`${it.productId}-${it.unit}`}>
                          <td className="py-1.5 px-2.5 border border-slate-200 font-semibold">
                            {it.name}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-200 text-center tabular-nums font-bold">
                            {formatNumber(it.quantity)}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-200">{it.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 pt-3 items-center">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">{t('deliveries.receiptReceiverName')}</div>
                  <div className="font-extrabold text-sm text-slate-900 mt-1">
                    {receiptDelivery.receiverName || t('deliveries.awaitingReceipt')}
                  </div>
                  {receiptDelivery.notes && (
                    <div className="text-[11px] text-slate-500 mt-1">
                      {t('deliveries.receiptNotesPrefix', { notes: receiptDelivery.notes })}
                    </div>
                  )}
                </div>
                <div className="p-2 rounded-xl border border-slate-200 text-center bg-white">
                  <div className="text-[11px] text-slate-500 mb-1">{t('deliveries.receiptSignatureTitle')}</div>
                  {receiptDelivery.signatureDataUrl ? (
                    <img
                      src={receiptDelivery.signatureDataUrl}
                      alt={t('deliveries.receiptSignatureAlt')}
                      className="h-20 mx-auto object-contain"
                    />
                  ) : (
                    <div className="h-20 flex items-center justify-center text-slate-300 border-t border-dashed border-slate-200">
                      {t('deliveries.notSignedYet')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('deliveries.deleteTitle')}
        message={
          deleteTarget
            ? t('deliveries.deleteMessage', { num: formatNumber(deleteTarget.deliveryNumber) })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteDelivery(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
