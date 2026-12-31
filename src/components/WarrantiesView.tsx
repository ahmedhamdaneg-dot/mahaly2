import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import {
  Customer,
  Invoice,
  Product,
  StoreSettings,
  WarrantyClaim,
  WarrantyClaimStatus,
  WarrantyRecord,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatDateArabic, formatDateTimeArabic, formatNumber } from '../utils/formatters';
import { computeWarrantyExpiry, getWarrantyStatus } from '../utils/phase8';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface WarrantiesViewProps {
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaim[];
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  settings: StoreSettings;
  nextWarrantyClaimNumber: number;
  onAddWarranty: (payload: Omit<WarrantyRecord, 'id' | 'createdAt'>) => void;
  onUpdateWarranty: (warranty: WarrantyRecord) => void;
  onCreateClaim: (
    payload: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'openedAt' | 'createdBy'>
  ) => void;
  onUpdateClaim: (claim: WarrantyClaim) => void;
  onDeleteClaim: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const CLAIM_STATUS_META: Record<
  WarrantyClaimStatus,
  { labelKey: string; className: string }
> = {
  new: {
    labelKey: 'warranties.claimStatusNew',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  sent_to_supplier: {
    labelKey: 'warranties.claimStatusSent',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  replaced: {
    labelKey: 'warranties.claimStatusReplaced',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  repaired: {
    labelKey: 'warranties.claimStatusRepaired',
    className: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  rejected: {
    labelKey: 'warranties.claimStatusRejected',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const WarrantiesView: React.FC<WarrantiesViewProps> = ({
  warranties,
  warrantyClaims,
  products,
  customers,
  invoices,
  settings,
  nextWarrantyClaimNumber,
  onAddWarranty,
  onUpdateWarranty,
  onCreateClaim,
  onUpdateClaim,
  onDeleteClaim,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const [tab, setTab] = useState<'records' | 'claims'>('records');
  const [search, setSearch] = useState('');
  const [recordFilter, setRecordFilter] = useState<'all' | 'active' | 'expired'>('all');
  const [claimFilter, setClaimFilter] = useState<'all' | WarrantyClaimStatus>('all');

  const getLocalizedWarrantyLabel = (daysRemaining: number) => {
    if (daysRemaining < 0) return t('warranties.statusExpired');
    if (daysRemaining <= 30) {
      return t('warranties.statusExpiringSoon', { days: formatNumber(daysRemaining) });
    }
    return t('warranties.statusActive');
  };

  // Add manual warranty card modal
  const [addWarrantyOpen, setAddWarrantyOpen] = useState(false);
  const [wForm, setWForm] = useState<{
    invoiceId: string;
    productId: string;
    serialNumber: string;
    warrantyMonths: string;
    startDate: string;
  }>({
    invoiceId: invoices[0]?.id || '',
    productId: products.find((p) => (p.warrantyMonths || 0) > 0)?.id || products[0]?.id || '',
    serialNumber: '',
    warrantyMonths: '12',
    startDate: new Date().toISOString().slice(0, 10),
  });

  // Serial quick edit
  const [editingSerialId, setEditingSerialId] = useState<string | null>(null);
  const [serialDraft, setSerialDraft] = useState('');

  // Add claim modal
  const [claimModalOpen, setClaimModalOpen] = useState(false);

  useUnsavedChangesGuard(addWarrantyOpen || claimModalOpen);
  const [claimForm, setClaimForm] = useState<{
    warrantyId: string;
    productId: string;
    customerName: string;
    customerPhone: string;
    supplierId: string;
    invoiceNumber: string;
    issueDescription: string;
  }>({
    warrantyId: '',
    productId: products[0]?.id || '',
    customerName: '',
    customerPhone: '',
    supplierId: customers.find((c) => c.type === 'supplier')?.id || '',
    invoiceNumber: '',
    issueDescription: '',
  });

  // Print receipt for claim
  const [printClaim, setPrintClaim] = useState<WarrantyClaim | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WarrantyClaim | null>(null);

  const suppliers = useMemo(
    () => customers.filter((c) => c.type === 'supplier'),
    [customers]
  );

  const filteredWarranties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warranties.filter((w) => {
      const st = getWarrantyStatus(w);
      if (recordFilter === 'active' && !st.active) return false;
      if (recordFilter === 'expired' && st.active) return false;
      if (!q) return true;
      return (
        w.productName.toLowerCase().includes(q) ||
        w.customerName.toLowerCase().includes(q) ||
        String(w.invoiceNumber).includes(q) ||
        (w.serialNumber || '').toLowerCase().includes(q)
      );
    });
  }, [warranties, search, recordFilter]);

  const filteredClaims = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...warrantyClaims]
      .filter((c) => {
        if (claimFilter !== 'all' && c.status !== claimFilter) return false;
        if (!q) return true;
        return (
          String(c.claimNumber).includes(q) ||
          c.productName.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.issueDescription.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.claimNumber - a.claimNumber);
  }, [warrantyClaims, search, claimFilter]);

  const stats = useMemo(() => {
    const activeWarranties = warranties.filter((w) => getWarrantyStatus(w).active).length;
    const openClaims = warrantyClaims.filter(
      (c) => c.status === 'new' || c.status === 'sent_to_supplier'
    ).length;
    const replacedOrRepaired = warrantyClaims.filter(
      (c) => c.status === 'replaced' || c.status === 'repaired'
    ).length;
    return { activeWarranties, openClaims, replacedOrRepaired };
  }, [warranties, warrantyClaims]);

  const handleAddWarrantySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const inv = invoices.find((i) => i.id === wForm.invoiceId);
    const prod = products.find((p) => p.id === wForm.productId);
    if (!inv || !prod) {
      onNotify(t('warranties.errSelectInvProd'), 'error');
      return;
    }
    const months = Math.max(1, Number(wForm.warrantyMonths) || prod.warrantyMonths || 12);
    const cust = inv.customerId
      ? customers.find((c) => c.id === inv.customerId)
      : undefined;
    const sup = prod.supplierId
      ? suppliers.find((s) => s.id === prod.supplierId)
      : undefined;

    onAddWarranty({
      productId: prod.id,
      productName: prod.name,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerId: inv.customerId,
      customerName: inv.customerName,
      customerPhone: cust?.phone,
      supplierId: sup?.id,
      supplierName: sup?.name,
      serialNumber: wForm.serialNumber.trim() || undefined,
      warrantyMonths: months,
      startDate: wForm.startDate,
      expiryDate: computeWarrantyExpiry(wForm.startDate, months),
    });
    setAddWarrantyOpen(false);
    setWForm((prev) => ({ ...prev, serialNumber: '' }));
  };

  const openClaimFromWarranty = (w: WarrantyRecord) => {
    setClaimForm({
      warrantyId: w.id,
      productId: w.productId,
      customerName: w.customerName,
      customerPhone: w.customerPhone || '',
      supplierId: w.supplierId || suppliers[0]?.id || '',
      invoiceNumber: String(w.invoiceNumber),
      issueDescription: '',
    });
    setClaimModalOpen(true);
  };

  const handleCreateClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === claimForm.productId);
    if (!prod) {
      onNotify(t('warranties.errSelectProd'), 'error');
      return;
    }
    if (!claimForm.customerName.trim() || !claimForm.issueDescription.trim()) {
      onNotify(t('warranties.errCustomerIssue'), 'error');
      return;
    }
    const sup = suppliers.find((s) => s.id === claimForm.supplierId);
    const matchedWarranty = warranties.find((w) => w.id === claimForm.warrantyId);

    onCreateClaim({
      warrantyId: matchedWarranty?.id,
      productId: prod.id,
      productName: prod.name,
      invoiceId: matchedWarranty?.invoiceId,
      invoiceNumber:
        Number(claimForm.invoiceNumber) || matchedWarranty?.invoiceNumber || undefined,
      customerId: matchedWarranty?.customerId || null,
      customerName: claimForm.customerName.trim(),
      customerPhone: claimForm.customerPhone.trim() || undefined,
      supplierId: sup?.id,
      supplierName: sup?.name,
      issueDescription: claimForm.issueDescription.trim(),
      status: 'new',
    });
    setClaimModalOpen(false);
    setTab('claims');
  };

  const handleExportExcel = () => {
    if (tab === 'records') {
      const rows = filteredWarranties.map((w) => {
        const st = getWarrantyStatus(w);
        return {
          [t('warranties.colItem')]: w.productName,
          [t('warranties.labelInvoiceNum')]: w.invoiceNumber,
          [t('warranties.colCustomer')]: w.customerName,
          [t('warranties.labelSerial')]: w.serialNumber || '—',
          [t('warranties.colDurationMonths')]: w.warrantyMonths,
          [t('warranties.colStartDate')]: w.startDate,
          [t('warranties.colExpiryDate')]: w.expiryDate,
          [t('warranties.colStatus')]: getLocalizedWarrantyLabel(st.daysRemaining),
        };
      });
      exportToExcel(rows, t('warranties.sheetRecords'), 'warranties-records.xlsx', dir === 'rtl');
    } else {
      const rows = filteredClaims.map((c) => ({
        [t('warranties.colClaimNum')]: c.claimNumber,
        [t('warranties.colItem')]: c.productName,
        [t('warranties.colCustomer')]: c.customerName,
        [t('warranties.colSupplier')]: c.supplierName || '—',
        [t('warranties.colIssue')]: c.issueDescription,
        [t('warranties.colStatus')]: t(CLAIM_STATUS_META[c.status].labelKey),
        [t('warranties.colOpenDate')]: formatDateArabic(c.openedAt),
      }));
      exportToExcel(rows, t('warranties.sheetClaims'), 'warranty-claims.xlsx', dir === 'rtl');
    }
    onNotify(t('warranties.exportSuccess'));
  };

  const dateArrow = dir === 'rtl' ? '←' : '→';

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('warranties.title')}</h1>
          <p className="text-xs text-slate-500">{t('warranties.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('warranties.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddWarrantyOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t('warranties.addCardBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setClaimForm({
                warrantyId: '',
                productId: products[0]?.id || '',
                customerName: '',
                customerPhone: '',
                supplierId: suppliers[0]?.id || '',
                invoiceNumber: '',
                issueDescription: '',
              });
              setClaimModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t('warranties.newClaimBtn', { num: formatNumber(nextWarrantyClaimNumber) })}</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
        <div className="bg-white rounded-xl border border-blue-100 p-3 flex items-center justify-between">
          <div>
            <div className="text-slate-500">{t('warranties.kpiActive')}</div>
            <div className="text-lg font-extrabold text-emerald-600 mt-0.5">
              {formatNumber(stats.activeWarranties)}
            </div>
          </div>
          <ShieldCheck className="w-6 h-6 text-emerald-500 opacity-75" />
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3 flex items-center justify-between">
          <div>
            <div className="text-slate-500">{t('warranties.kpiOpenClaims')}</div>
            <div className="text-lg font-extrabold text-amber-700 mt-0.5">
              {formatNumber(stats.openClaims)}
            </div>
          </div>
          <ShieldAlert className="w-6 h-6 text-amber-500 opacity-75" />
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3 flex items-center justify-between">
          <div>
            <div className="text-slate-500">{t('warranties.kpiResolved')}</div>
            <div className="text-lg font-extrabold text-blue-700 mt-0.5">
              {formatNumber(stats.replacedOrRepaired)}
            </div>
          </div>
          <Wrench className="w-6 h-6 text-blue-500 opacity-75" />
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('records')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'records'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('warranties.tabRecords', { count: formatNumber(warranties.length) })}
            </button>
            <button
              type="button"
              onClick={() => setTab('claims')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'claims'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('warranties.tabClaims', { count: formatNumber(warrantyClaims.length) })}
            </button>
          </div>

          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('warranties.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {tab === 'records' ? (
          <select
            value={recordFilter}
            onChange={(e) =>
              setRecordFilter(e.target.value as 'all' | 'active' | 'expired')
            }
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
          >
            <option value="all">{t('warranties.filterAllRecords')}</option>
            <option value="active">{t('warranties.filterActive')}</option>
            <option value="expired">{t('warranties.filterExpired')}</option>
          </select>
        ) : (
          <select
            value={claimFilter}
            onChange={(e) =>
              setClaimFilter(e.target.value as 'all' | WarrantyClaimStatus)
            }
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
          >
            <option value="all">{t('warranties.filterAllClaims')}</option>
            <option value="new">{t('warranties.filterNew')}</option>
            <option value="sent_to_supplier">{t('warranties.filterSent')}</option>
            <option value="replaced">{t('warranties.filterReplaced')}</option>
            <option value="repaired">{t('warranties.filterRepaired')}</option>
            <option value="rejected">{t('warranties.filterRejected')}</option>
          </select>
        )}
      </div>

      {/* Main Content Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto desktop-scroll">
          {tab === 'records' ? (
            <table className="w-full text-start border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colItem')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colInvoice')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colCustomer')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colSerial')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colDuration')}</th>
                  <th className="py-2.5 px-3 text-center">{t('warranties.colStatus')}</th>
                  <th className="py-2.5 px-3 text-center">{t('warranties.colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {filteredWarranties.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      {t('warranties.emptyRecords')}
                    </td>
                  </tr>
                ) : (
                  filteredWarranties.map((w) => {
                    const st = getWarrantyStatus(w);
                    return (
                      <tr key={w.id} className="hover:bg-blue-50/30">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          <div>{w.productName}</div>
                          {w.supplierName && (
                            <div className="text-[10px] font-normal text-slate-400">
                              {t('warranties.supplierPrefix', { name: w.supplierName })}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-blue-700">
                          #{formatNumber(w.invoiceNumber)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{w.customerName}</div>
                          {w.customerPhone && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              {w.customerPhone}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {editingSerialId === w.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={serialDraft}
                                onChange={(e) => setSerialDraft(e.target.value)}
                                className="w-28 px-2 py-0.5 border border-blue-300 rounded text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateWarranty({
                                    ...w,
                                    serialNumber: serialDraft.trim() || undefined,
                                  });
                                  setEditingSerialId(null);
                                }}
                                className="px-2 py-0.5 bg-blue-600 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                {t('warranties.saveBtn')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSerialId(w.id);
                                setSerialDraft(w.serialNumber || '');
                              }}
                              className="text-slate-600 hover:text-blue-700 underline decoration-dashed cursor-pointer"
                            >
                              {w.serialNumber || t('warranties.enterSerial')}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          <div>{t('warranties.monthsCount', { count: formatNumber(w.warrantyMonths) })}</div>
                          <div className="text-[10px] text-slate-400">
                            {w.startDate} {dateArrow} {w.expiryDate}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                              st.active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {getLocalizedWarrantyLabel(st.daysRemaining)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => openClaimFromWarranty(w)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>{t('warranties.openClaimBtn')}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-start border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colClaimNum')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colItemCustomer')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colSupplier')}</th>
                  <th className="py-2.5 px-3 text-start">{t('warranties.colIssue')}</th>
                  <th className="py-2.5 px-3 text-center">{t('warranties.colStatus')}</th>
                  <th className="py-2.5 px-3 text-center">{t('warranties.colFollowUp')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      {t('warranties.emptyClaims')}
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((claim) => {
                    const meta = CLAIM_STATUS_META[claim.status];
                    return (
                      <tr key={claim.id} className="hover:bg-blue-50/30">
                        <td className="py-2.5 px-3 font-bold text-blue-700 tabular-nums">
                          WRN-#{formatNumber(claim.claimNumber)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{claim.productName}</div>
                          <div className="text-[11px] text-slate-500">
                            {claim.customerName}
                            {claim.invoiceNumber
                              ? t('warranties.invoiceInline', { num: formatNumber(claim.invoiceNumber) })
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 font-semibold">
                          {claim.supplierName || t('warranties.unspecifiedSupplier')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[240px]">
                          <div>{claim.issueDescription}</div>
                          {claim.resolutionNote && (
                            <div className="text-[10px] text-emerald-700 mt-0.5">
                              {t('warranties.resultPrefix', { note: claim.resolutionNote })}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${meta.className}`}
                          >
                            {t(meta.labelKey)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            {claim.status === 'new' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateClaim({
                                    ...claim,
                                    status: 'sent_to_supplier',
                                  })
                                }
                                className="px-2 py-1 text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white rounded cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Truck className="w-3 h-3" />
                                <span>{t('warranties.actionSendSupplier')}</span>
                              </button>
                            )}
                            {(claim.status === 'new' ||
                              claim.status === 'sent_to_supplier') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateClaim({
                                      ...claim,
                                      status: 'replaced',
                                      resolvedAt: new Date().toISOString(),
                                      resolutionNote: t('warranties.defaultReplacedNote'),
                                    })
                                  }
                                  className="px-2 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{t('warranties.actionReplace')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateClaim({
                                      ...claim,
                                      status: 'repaired',
                                      resolvedAt: new Date().toISOString(),
                                      resolutionNote: t('warranties.defaultRepairedNote'),
                                    })
                                  }
                                  className="px-2 py-1 text-[11px] font-bold bg-teal-600 hover:bg-teal-700 text-white rounded cursor-pointer whitespace-nowrap"
                                >
                                  {t('warranties.actionRepair')}
                                </button>
                              </>
                            )}
                            <InteractiveIconButton
                              onClick={() => setPrintClaim(claim)}
                              title={t('warranties.printReceiptTitle')}
                              className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                            <InteractiveIconButton
                              onClick={() => setDeleteTarget(claim)}
                              title={t('warranties.deleteClaimTitle')}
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
          )}
        </div>
      </div>

      {/* Add Manual Warranty Modal */}
      {addWarrantyOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('warranties.addModalTitle')}</h3>
              <InteractiveIconButton
                onClick={() => setAddWarrantyOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleAddWarrantySubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelInvoice')}</label>
                <select
                  required
                  value={wForm.invoiceId}
                  onChange={(e) => setWForm({ ...wForm, invoiceId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      #{formatNumber(inv.invoiceNumber)} — {inv.customerName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelItem')}</label>
                <select
                  required
                  value={wForm.productId}
                  onChange={(e) => {
                    const prod = products.find((p) => p.id === e.target.value);
                    setWForm({
                      ...wForm,
                      productId: e.target.value,
                      warrantyMonths: String(prod?.warrantyMonths || 12),
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('warranties.labelMonths')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={wForm.warrantyMonths}
                    onChange={(e) =>
                      setWForm({ ...wForm, warrantyMonths: e.target.value })
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelStartDate')}</label>
                  <input
                    type="date"
                    required
                    value={wForm.startDate}
                    onChange={(e) => setWForm({ ...wForm, startDate: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelSerial')}</label>
                  <input
                    type="text"
                    value={wForm.serialNumber}
                    onChange={(e) => setWForm({ ...wForm, serialNumber: e.target.value })}
                    placeholder="SN-..."
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddWarrantyOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('warranties.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('warranties.saveCardBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Warranty Claim Modal */}
      {claimModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('warranties.claimModalTitle', { num: formatNumber(nextWarrantyClaimNumber) })}
              </h3>
              <InteractiveIconButton
                onClick={() => setClaimModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleCreateClaimSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelItem')}</label>
                <select
                  required
                  value={claimForm.productId}
                  onChange={(e) => {
                    const p = products.find((x) => x.id === e.target.value);
                    setClaimForm({
                      ...claimForm,
                      productId: e.target.value,
                      supplierId: p?.supplierId || claimForm.supplierId,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelCustomerName')}</label>
                  <input
                    type="text"
                    required
                    value={claimForm.customerName}
                    onChange={(e) =>
                      setClaimForm({ ...claimForm, customerName: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('warranties.labelInvoiceNum')}
                  </label>
                  <input
                    type="text"
                    value={claimForm.invoiceNumber}
                    onChange={(e) =>
                      setClaimForm({ ...claimForm, invoiceNumber: e.target.value })
                    }
                    placeholder={t('warranties.placeholderInvNum')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelCustomerPhone')}</label>
                  <input
                    type="text"
                    value={claimForm.customerPhone}
                    onChange={(e) =>
                      setClaimForm({ ...claimForm, customerPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('warranties.labelSupplier')}
                  </label>
                  <select
                    value={claimForm.supplierId}
                    onChange={(e) =>
                      setClaimForm({ ...claimForm, supplierId: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">{t('warranties.unspecifiedSupplier')}</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('warranties.labelIssue')}</label>
                <textarea
                  rows={3}
                  required
                  value={claimForm.issueDescription}
                  onChange={(e) =>
                    setClaimForm({ ...claimForm, issueDescription: e.target.value })
                  }
                  placeholder={t('warranties.placeholderIssue')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClaimModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('warranties.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('warranties.submitClaimBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Claim Receipt Modal */}
      {printClaim && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                {t('warranties.printModalTitle', { num: formatNumber(printClaim.claimNumber) })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('warranties.printBtn')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setPrintClaim(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>
            <div className="printable-section p-6 text-xs space-y-4">
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{settings.storeName}</h2>
                  <p className="text-slate-500">{settings.address} · {settings.phone}</p>
                </div>
                <div className="text-end">
                  <div className="font-extrabold text-blue-800 text-sm">{t('warranties.receiptHeading')}</div>
                  <div className="tabular-nums font-bold mt-1">
                    WRN-#{formatNumber(printClaim.claimNumber)}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {formatDateTimeArabic(printClaim.openedAt)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500">{t('warranties.receiptItem')}</span>{' '}
                  <strong className="text-slate-900">{printClaim.productName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('warranties.receiptCustomer')}</span>{' '}
                  <strong className="text-slate-900">{printClaim.customerName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('warranties.receiptSupplier')}</span>{' '}
                  <strong>{printClaim.supplierName || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('warranties.receiptStatus')}</span>{' '}
                  <strong>{t(CLAIM_STATUS_META[printClaim.status].labelKey)}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">{t('warranties.receiptIssue')}</span>{' '}
                  <span className="text-slate-800">{printClaim.issueDescription}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('warranties.deleteTitle')}
        message={
          deleteTarget
            ? t('warranties.deleteMessage', { num: formatNumber(deleteTarget.claimNumber) })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteClaim(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
