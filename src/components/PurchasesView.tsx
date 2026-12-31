import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  Eye,
  FileSpreadsheet,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import {
  CategoryId,
  Customer,
  Product,
  PurchaseInvoice,
  PurchaseItem,
  StoreSettings,
} from '../types/store';
import {
  downloadEmptyExcelTemplate,
  EXCEL_PURCHASE_ALIASES,
  exportToExcel,
  parseExcelFile,
  readExcelAlias,
} from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { detectPurchaseCostAlerts } from '../utils/phase8';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface PurchasesViewProps {
  products: Product[];
  suppliers: Customer[];
  purchaseInvoices: PurchaseInvoice[];
  nextPurchaseNumber: number;
  settings: StoreSettings;
  onCreatePurchase: (
    payload: Omit<PurchaseInvoice, 'id' | 'purchaseNumber' | 'createdBy'>
  ) => void;
  onDeletePurchase: (id: string) => void;
  onQuickAddProduct: (product: Omit<Product, 'id'>) => Product;
  onUpdateProductSellPrice?: (productId: string, newSellPrice: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'import' | 'export',
    entity: string,
    details: string
  ) => void;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  products,
  suppliers,
  purchaseInvoices,
  nextPurchaseNumber,
  settings,
  onCreatePurchase,
  onDeletePurchase,
  onQuickAddProduct,
  onUpdateProductSellPrice,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const [tab, setTab] = useState<'new' | 'history'>('new');

  // New purchase form state
  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [additionType, setAdditionType] = useState<'new_purchase' | 'replacement'>(
    'new_purchase'
  );
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [invoiceDiscount, setInvoiceDiscount] = useState<number>(0);
  const [applyVat, setApplyVat] = useState<boolean>(settings.vatEnabled);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'credit' | 'partial'>(
    'cash'
  );
  const [partialPaid, setPartialPaid] = useState<string>('');
  const [notes, setNotes] = useState('');

  // Quick product picker
  const [pickerProductId, setPickerProductId] = useState<string>(products[0]?.id || '');
  const [quickProductModal, setQuickProductModal] = useState(false);
  const [quickProd, setQuickProd] = useState({
    name: '',
    barcode: `4230090${Math.floor(100000 + Math.random() * 899999)}`,
    category: 'plumbing' as CategoryId,
    unit: t('purchases.defaultUnit'),
    purchasePrice: 0,
    sellPrice: 0,
    wholesalePrice: 0,
    minStock: settings.defaultMinStock,
    location: '',
  });

  // History filters & pagination
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'new_purchase' | 'replacement'>(
    'all'
  );
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewPurchase, setViewPurchase] = useState<PurchaseInvoice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseInvoice | null>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const pageSize = 8;

  useUnsavedChangesGuard(items.length > 0 || quickProductModal);

  useEffect(() => {
    if (!supplierId && suppliers.length > 0) setSupplierId(suppliers[0].id);
  }, [suppliers, supplierId]);

  useEffect(() => {
    if (!pickerProductId && products.length > 0) setPickerProductId(products[0].id);
  }, [products, pickerProductId]);

  const addItemToPurchase = (prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        const nextQty = existing.quantity + 1;
        const factor = existing.conversionFactor || 1;
        return prev.map((i) =>
          i.productId === prod.id
            ? {
                ...i,
                quantity: nextQty,
                baseQuantity: nextQty * factor,
                lineTotal: Math.max(0, nextQty * i.unitCost - i.discount),
              }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          barcode: prod.barcode,
          name: prod.name,
          unit: prod.unit,
          conversionFactor: 1,
          baseQuantity: 1,
          quantity: 1,
          unitCost: prod.purchasePrice,
          discount: 0,
          lineTotal: prod.purchasePrice,
        },
      ];
    });
  };

  const updateItemUnit = (productId: string, nextUnitName: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const unitOpt = (prod.units || []).find((u) => u.name === nextUnitName);
    const factor = unitOpt ? Math.max(1, unitOpt.conversionFactor || 1) : 1;
    const nextUnitCost = Number((prod.purchasePrice * factor).toFixed(2));
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        return {
          ...item,
          unit: nextUnitName,
          conversionFactor: factor,
          baseQuantity: item.quantity * factor,
          unitCost: nextUnitCost,
          lineTotal: Math.max(0, item.quantity * nextUnitCost - item.discount),
        };
      })
    );
  };

  const updateItemField = (
    productId: string,
    field: 'quantity' | 'unitCost' | 'discount',
    val: number
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const next = { ...item, [field]: Math.max(0, val) };
        const factor = next.conversionFactor || 1;
        next.baseQuantity = next.quantity * factor;
        next.lineTotal = Math.max(0, next.quantity * next.unitCost - next.discount);
        return next;
      })
    );
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const subtotal = useMemo(
    () => items.reduce((s, i) => s + i.lineTotal, 0),
    [items]
  );
  const safeDiscount = Math.min(Math.max(0, invoiceDiscount), subtotal);
  const taxableAmount = Math.max(0, subtotal - safeDiscount);
  const activeTaxRate = applyVat && settings.vatRate > 0 ? settings.vatRate : 0;
  const taxAmount = Number(((taxableAmount * activeTaxRate) / 100).toFixed(2));
  const grandTotal = Number((taxableAmount + taxAmount).toFixed(2));

  const costAlerts = useMemo(
    () => detectPurchaseCostAlerts(products, items),
    [products, items]
  );

  const handleQuickAddProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickProd.name.trim()) {
      onNotify(t('purchases.errEnterItemName'), 'error');
      return;
    }
    const created = onQuickAddProduct({
      name: quickProd.name.trim(),
      barcode: quickProd.barcode.trim(),
      category: quickProd.category,
      unit: quickProd.unit.trim() || t('purchases.defaultUnit'),
      purchasePrice: quickProd.purchasePrice,
      sellPrice: quickProd.sellPrice,
      wholesalePrice: quickProd.wholesalePrice || quickProd.sellPrice,
      stock: 0,
      minStock: quickProd.minStock,
      location: quickProd.location,
      artwork: 'toolbox_wrench',
    });
    setItems((prev) => [
      ...prev,
      {
        productId: created.id,
        barcode: created.barcode,
        name: created.name,
        unit: created.unit,
        conversionFactor: 1,
        baseQuantity: 1,
        quantity: 1,
        unitCost: created.purchasePrice,
        discount: 0,
        lineTotal: created.purchasePrice,
      },
    ]);
    setQuickProductModal(false);
    setQuickProd({
      name: '',
      barcode: `4230090${Math.floor(100000 + Math.random() * 899999)}`,
      category: 'plumbing',
      unit: t('purchases.defaultUnit'),
      purchasePrice: 0,
      sellPrice: 0,
      wholesalePrice: 0,
      minStock: settings.defaultMinStock,
      location: '',
    });
  };

  const handleSavePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) {
      onNotify(t('purchases.errSelectSupplier'), 'error');
      return;
    }
    if (items.length === 0) {
      onNotify(t('purchases.errAddAtLeastOne'), 'error');
      return;
    }
    if (items.some((i) => i.quantity <= 0)) {
      onNotify(t('purchases.errQtyPositive'), 'error');
      return;
    }

    const paidAmount =
      paymentMethod === 'cash'
        ? grandTotal
        : paymentMethod === 'credit'
        ? 0
        : Math.min(grandTotal, Math.max(0, Number(partialPaid) || 0));

    const remainingAmount = Math.max(0, grandTotal - paidAmount);

    onCreatePurchase({
      supplierInvoiceNumber: supplierInvoiceNumber.trim() || `SUP-${nextPurchaseNumber}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      date: new Date(`${purchaseDate}T12:00:00`).toISOString(),
      additionType,
      items,
      subtotal,
      discount: safeDiscount,
      taxRate: activeTaxRate,
      taxAmount,
      total: grandTotal,
      paymentMethod,
      paidAmount,
      remainingAmount,
      notes: notes.trim(),
    });

    // Reset form
    setItems([]);
    setSupplierInvoiceNumber('');
    setInvoiceDiscount(0);
    setPartialPaid('');
    setNotes('');
    setTab('history');
  };

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = purchaseInvoices.filter((p) => {
      const matchesType = typeFilter === 'all' || p.additionType === typeFilter;
      const matchesQ =
        !q ||
        p.supplierName.toLowerCase().includes(q) ||
        p.supplierInvoiceNumber.toLowerCase().includes(q) ||
        String(p.purchaseNumber).includes(q);
      return matchesType && matchesQ;
    });
    return [...list].sort((a, b) => {
      const cmp = a.purchaseNumber - b.purchaseNumber;
      return sortAsc ? cmp : -cmp;
    });
  }, [purchaseInvoices, search, typeFilter, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedHistory = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredHistory.slice(start, start + pageSize);
  }, [filteredHistory, safePage]);

  const handleExportExcel = () => {
    const rows = filteredHistory.map((p) => ({
      [t('purchases.excelColInvNo')]: p.purchaseNumber,
      [t('purchases.excelColSupplierInv')]: p.supplierInvoiceNumber,
      [t('purchases.excelColSupplier')]: p.supplierName,
      [t('purchases.excelColDate')]: formatDateTimeArabic(p.date),
      [t('purchases.excelColType')]:
        p.additionType === 'new_purchase'
          ? t('purchases.typeNewPurchase')
          : t('purchases.typeReplacement'),
      [t('purchases.excelColTotal')]: p.total,
      [t('purchases.excelColPaid')]: p.paidAmount,
      [t('purchases.excelColRemaining')]: p.remainingAmount,
    }));
    exportToExcel(
      rows,
      t('purchases.exportSheetName'),
      `purchases-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction(
      'export',
      t('purchases.exportLogEntity'),
      t('purchases.exportLogDetails', { count: filteredHistory.length })
    );
    onNotify(t('purchases.exportSuccess'));
  };

  const handleDownloadTemplate = () => {
    const cSupplier = t('purchases.tplColSupplier');
    const cSupInv = t('purchases.tplColSupplierInv');
    const cProduct = t('purchases.tplColProduct');
    const cQty = t('purchases.tplColQty');
    const cCost = t('purchases.tplColCost');
    const cPaid = t('purchases.tplColPaid');
    downloadEmptyExcelTemplate(
      [cSupplier, cSupInv, cProduct, cQty, cCost, cPaid],
      {
        [cSupplier]: suppliers[0]?.name || t('purchases.templateSampleSupplier'),
        [cSupInv]: 'INV-5001',
        [cProduct]: products[0]?.name || t('purchases.templateSampleProduct'),
        [cQty]: 10,
        [cCost]: 32,
        [cPaid]: 320,
      },
      t('purchases.templateSheetName'),
      'purchases-import-template.xlsx'
    );
    onNotify(t('purchases.templateDownloaded'));
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      let count = 0;
      rows.forEach((row) => {
        const supName = String(
          readExcelAlias(row, t('purchases.tplColSupplier'), EXCEL_PURCHASE_ALIASES.supplier) || ''
        ).trim();
        const prodName = String(
          readExcelAlias(row, t('purchases.tplColProduct'), EXCEL_PURCHASE_ALIASES.product) || ''
        ).trim();
        const qty = Number(
          readExcelAlias(row, t('purchases.tplColQty'), EXCEL_PURCHASE_ALIASES.qty) || 0
        );
        const cost = Number(
          readExcelAlias(row, t('purchases.tplColCost'), EXCEL_PURCHASE_ALIASES.cost) || 0
        );
        if (!supName || !prodName || qty <= 0) return;

        const sup = suppliers.find((s) => s.name.includes(supName)) || suppliers[0];
        const prod = products.find((p) => p.name.includes(prodName));
        if (!sup || !prod) return;

        const total = qty * cost;
        const paidRaw =
          readExcelAlias(row, t('purchases.tplColPaid'), EXCEL_PURCHASE_ALIASES.paid) ?? 0;
        const paid = Math.min(total, Math.max(0, Number(paidRaw)));
        const supInvRaw =
          readExcelAlias(row, t('purchases.tplColSupplierInv'), EXCEL_PURCHASE_ALIASES.supplierInv) ||
          `IMP-${Date.now()}`;
        onCreatePurchase({
          supplierInvoiceNumber: String(supInvRaw),
          supplierId: sup.id,
          supplierName: sup.name,
          date: new Date().toISOString(),
          additionType: 'new_purchase',
          items: [
            {
              productId: prod.id,
              barcode: prod.barcode,
              name: prod.name,
              unit: prod.unit,
              conversionFactor: 1,
              baseQuantity: qty,
              quantity: qty,
              unitCost: cost,
              discount: 0,
              lineTotal: total,
            },
          ],
          subtotal: total,
          discount: 0,
          total,
          paymentMethod: paid >= total ? 'cash' : paid > 0 ? 'partial' : 'credit',
          paidAmount: paid,
          remainingAmount: Math.max(0, total - paid),
        });
        count++;
      });
      if (count > 0) {
        onLogAction(
          'import',
          t('purchases.exportLogEntity'),
          t('purchases.importLogDetails', { count })
        );
        onNotify(t('purchases.importSuccess', { count: formatNumber(count) }));
      } else {
        onNotify(t('purchases.importNoMatch'), 'error');
      }
    } catch {
      onNotify(t('b3Common.excelReadError'), 'error');
    }
    e.target.value = '';
  };

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('purchases.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('purchases.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
                tab === 'new'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('purchases.newTab')}
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
                tab === 'history'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('purchases.historyTab', { count: formatNumber(purchaseInvoices.length) })}
            </button>
          </div>
        </div>
      </div>

      {tab === 'new' ? (
        <form
          onSubmit={handleSavePurchase}
          className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden"
        >
          {/* Right: Items Table & Product Picker */}
          <div className="flex-1 bg-white rounded-xl border border-blue-100 p-4 flex flex-col min-h-0 overflow-hidden space-y-3">
            {/* Invoice Metadata Row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-[#F4F8FF] p-3 rounded-xl border border-blue-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('purchases.supplierLabel')}</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('purchases.supplierInvNoLabel')}
                </label>
                <input
                  type="text"
                  value={supplierInvoiceNumber}
                  onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                  placeholder={`SUP-${nextPurchaseNumber}`}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('purchases.dateLabel')}</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('purchases.additionTypeLabel')}</label>
                <select
                  value={additionType}
                  onChange={(e) =>
                    setAdditionType(e.target.value as 'new_purchase' | 'replacement')
                  }
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                >
                  <option value="new_purchase">{t('purchases.typeNewPurchase')}</option>
                  <option value="replacement">{t('purchases.typeReplacement')}</option>
                </select>
              </div>
            </div>

            {/* Add Product Toolbar */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={pickerProductId}
                onChange={(e) => setPickerProductId(e.target.value)}
                className="flex-1 min-w-[220px] px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('purchases.productOptionMeta', {
                      name: p.name,
                      stock: formatNumber(p.stock),
                      unit: p.unit,
                      cost: formatNumber(p.purchasePrice),
                      currency,
                    })}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => addItemToPurchase(pickerProductId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('purchases.addToInvoiceBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => setQuickProductModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                <span>{t('purchases.newProductBtn')}</span>
              </button>
            </div>

            {/* Supplier Cost Change & Margin Impact Alerts */}
            {costAlerts.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{t('purchases.costAlertTitle')}</span>
                </div>
                <div className="space-y-1">
                  {costAlerts.map((alert) => (
                    <div
                      key={alert.productId}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white/80 px-2.5 py-1.5 rounded-lg border border-amber-100 tabular-nums"
                    >
                      <div className="text-slate-700">
                        <strong className="text-slate-900">{alert.productName}</strong>
                        <span className="mx-1.5">·</span>
                        {t('purchases.prevCostLabel')} {formatCurrency(alert.oldPurchaseCost, currency)} →{' '}
                        <strong
                          className={
                            alert.costChangePercent > 0
                              ? 'text-rose-600'
                              : 'text-emerald-700'
                          }
                        >
                          {formatCurrency(alert.newPurchaseCost, currency)} (
                          {alert.costChangePercent > 0 ? '+' : ''}
                          {formatNumber(alert.costChangePercent)}%)
                        </strong>
                        <span className="mx-1.5">·</span>
                        {t('purchases.marginLabel')} {formatNumber(alert.oldMarginPercent)}% →{' '}
                        <strong
                          className={
                            alert.isLossRisk ? 'text-rose-600' : 'text-amber-800'
                          }
                        >
                          {formatNumber(alert.newMarginPercent)}%
                        </strong>
                        {alert.isLossRisk && (
                          <span className="ms-1.5 text-rose-600 font-extrabold">
                            {t('purchases.lossRiskBadge')}
                          </span>
                        )}
                      </div>
                      {onUpdateProductSellPrice && (
                        <button
                          type="button"
                          onClick={() => {
                            const suggestedSell = Math.ceil(alert.newPurchaseCost * 1.25);
                            onUpdateProductSellPrice(alert.productId, suggestedSell);
                          }}
                          className="px-2.5 py-1 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded cursor-pointer whitespace-nowrap"
                        >
                          {t('purchases.adjustSellBtn', {
                            price: formatCurrency(Math.ceil(alert.newPurchaseCost * 1.25), currency),
                          })}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Purchase Items Table */}
            <div className="flex-1 overflow-auto desktop-scroll border border-slate-100 rounded-xl">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{t('purchases.colItem')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchases.colQty')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchases.colCost')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchases.colItemDiscount')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchases.colNewAvgCost')}</th>
                    <th className="py-2.5 px-3 text-end">{t('purchases.colTotal')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchases.colDelete')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        {t('purchases.emptyItems')}
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => {
                      const prod = products.find((p) => p.id === item.productId);
                      const oldStock = prod ? prod.stock : 0;
                      const oldCost = prod ? prod.purchasePrice : item.unitCost;
                      const factor = item.conversionFactor || 1;
                      const baseQty = item.baseQuantity || item.quantity * factor;
                      const netLine = Math.max(
                        0,
                        item.quantity * item.unitCost - item.discount
                      );
                      const newAvgCost =
                        additionType === 'new_purchase' && oldStock + baseQty > 0
                          ? (oldStock * oldCost + netLine) / (oldStock + baseQty)
                          : oldCost;

                      return (
                        <tr key={item.productId} className="hover:bg-blue-50/30">
                          <td className="py-2 px-3 font-bold text-slate-800">
                            {item.name}
                            <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                              {prod?.units && prod.units.length > 0 ? (
                                <select
                                  value={item.unit}
                                  onChange={(e) =>
                                    updateItemUnit(item.productId, e.target.value)
                                  }
                                  className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-50 border border-blue-200 rounded text-blue-700 cursor-pointer"
                                >
                                  <option value={prod.unit}>{prod.unit}</option>
                                  {prod.units.map((u) => (
                                    <option key={u.id} value={u.name}>
                                      {u.name} (×{formatNumber(u.conversionFactor)})
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[10px] font-normal text-slate-400">
                                  {item.unit}
                                </span>
                              )}
                              {factor > 1 && prod && (
                                <span className="text-[10px] font-normal text-slate-500 tabular-nums">
                                  = {formatNumber(baseQty)} {prod.unit}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItemField(
                                  item.productId,
                                  'quantity',
                                  Number(e.target.value) || 0
                                )
                              }
                              className="w-20 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={item.unitCost}
                              onChange={(e) =>
                                updateItemField(
                                  item.productId,
                                  'unitCost',
                                  Number(e.target.value) || 0
                                )
                              }
                              className="w-24 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={item.discount}
                              onChange={(e) =>
                                updateItemField(
                                  item.productId,
                                  'discount',
                                  Number(e.target.value) || 0
                                )
                              }
                              className="w-20 px-2 py-1 text-center border border-slate-200 rounded tabular-nums text-rose-600"
                            />
                          </td>
                          <td className="py-2 px-3 text-center tabular-nums text-blue-700 font-semibold">
                            {formatCurrency(newAvgCost, currency)}
                          </td>
                          <td className="py-2 px-3 text-end font-extrabold text-slate-900 tabular-nums">
                            {formatCurrency(item.lineTotal, currency)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <InteractiveIconButton
                              onClick={() => removeItem(item.productId)}
                              rippleColor="bg-rose-400/40"
                              className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Left: Payment & Summary Panel */}
          <div className="w-full lg:w-80 xl:w-96 shrink-0 bg-white rounded-2xl border border-blue-100 p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3 text-xs">
              <div className="pb-2 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">
                  {t('purchases.summaryTitle', { number: formatNumber(nextPurchaseNumber) })}
                </h2>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">{t('purchases.paymentMethodLabel')}</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'cash', label: t('b3Common.cash') },
                      { id: 'credit', label: t('b3Common.credit') },
                      { id: 'partial', label: t('b3Common.partial') },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`py-1.5 font-bold rounded-md cursor-pointer ${
                        paymentMethod === m.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'partial' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('purchases.paidFromTreasuryLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={grandTotal}
                    value={partialPaid}
                    onChange={(e) => setPartialPaid(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg font-bold tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('purchases.extraDiscountLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="0"
                  max={subtotal}
                  value={invoiceDiscount || ''}
                  onChange={(e) =>
                    setInvoiceDiscount(Math.max(0, Number(e.target.value) || 0))
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-rose-600 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('purchases.notesLabel')}</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('purchases.notesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{t('purchases.subtotalLabel')}</span>
                <span className="font-bold tabular-nums">
                  {formatCurrency(subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-rose-600">
                <span>{t('purchases.discountLabel')}</span>
                <span className="font-bold tabular-nums">
                  -{formatCurrency(safeDiscount, currency)}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyVat}
                    onChange={(e) => setApplyVat(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{t('purchases.vatLabel', { rate: formatNumber(settings.vatRate) })}</span>
                </label>
                <span className="font-bold text-blue-700 tabular-nums">
                  +{formatCurrency(taxAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-100">
                <span>{t('purchases.netLabel')}</span>
                <span className="text-blue-700 tabular-nums">
                  {formatCurrency(grandTotal, currency)}
                </span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold rounded-xl shadow-sm cursor-pointer mt-2"
              >
                {t('purchases.saveBtn')}
              </button>
            </div>
          </div>
        </form>
      ) : (
        /* History Tab */
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('purchases.searchPlaceholder')}
                  className="w-full ps-9 pe-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    { id: 'all', label: t('b3Common.all') },
                    { id: 'new_purchase', label: t('purchases.typeNewPurchase') },
                    { id: 'replacement', label: t('purchases.typeReplacementShort') },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTypeFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      typeFilter === f.id
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportExcel}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{t('b3Common.emptyTemplate')}</span>
              </button>
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>{t('b3Common.importExcel')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-600" />
                <span>{t('b3Common.exportExcel')}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4 text-start">
                      <button
                        type="button"
                        onClick={() => setSortAsc((v) => !v)}
                        className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                      >
                        <span>{t('purchases.colInvNo')}</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4 text-start">{t('purchases.colSupplierInv')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchases.colSupplier')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchases.colType')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchases.colDate')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchases.colTotal')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchases.colPaidRemaining')}</th>
                    <th className="py-2.5 px-4 text-center">{t('b3Common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('purchases.emptyHistory')}
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((p) => (
                      <tr key={p.id} className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                          #{formatNumber(p.purchaseNumber)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">
                          {p.supplierInvoiceNumber}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          {p.supplierName}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              p.additionType === 'new_purchase'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-teal-50 text-teal-700'
                            }`}
                          >
                            {p.additionType === 'new_purchase'
                              ? t('purchases.typeNewPurchase')
                              : t('purchases.typeReplacementShort')}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                          {formatDateTimeArabic(p.date)}
                        </td>
                        <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(p.total, currency)}
                        </td>
                        <td className="py-2.5 px-4 tabular-nums">
                          <div className="text-emerald-700 font-semibold">
                            {t('purchases.paidPrefix')} {formatCurrency(p.paidAmount, currency)}
                          </div>
                          {p.remainingAmount > 0 && (
                            <div className="text-[11px] text-amber-700 font-bold">
                              {t('purchases.creditPrefix')} {formatCurrency(p.remainingAmount, currency)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <InteractiveIconButton
                              onClick={() => setViewPurchase(p)}
                              title={t('b3Common.previewPrint')}
                              className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                            <InteractiveIconButton
                              onClick={() => setDeleteTarget(p)}
                              title={t('purchases.deleteTitle')}
                              rippleColor="bg-rose-400/40"
                              className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                {t('purchases.showingCount', {
                  shown: formatNumber(paginatedHistory.length),
                  total: formatNumber(filteredHistory.length),
                })}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                >
                  {t('b3Common.prev')}
                </button>
                <span className="px-2 font-bold tabular-nums">
                  {formatNumber(safePage)} / {formatNumber(totalPages)}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                >
                  {t('b3Common.next')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Product Modal */}
      {quickProductModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('purchases.quickAddTitle')}
              </h3>
              <InteractiveIconButton
                onClick={() => setQuickProductModal(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleQuickAddProductSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('purchases.fieldItemName')}</label>
                <input
                  type="text"
                  required
                  value={quickProd.name}
                  onChange={(e) => setQuickProd({ ...quickProd, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('purchases.fieldBarcode')}</label>
                  <input
                    type="text"
                    required
                    value={quickProd.barcode}
                    onChange={(e) =>
                      setQuickProd({ ...quickProd, barcode: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('purchases.fieldCategory')}</label>
                  <select
                    value={quickProd.category}
                    onChange={(e) =>
                      setQuickProd({
                        ...quickProd,
                        category: e.target.value as CategoryId,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('purchases.fieldUnit')}</label>
                  <input
                    type="text"
                    required
                    value={quickProd.unit}
                    onChange={(e) => setQuickProd({ ...quickProd, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('purchases.fieldLocation')}
                  </label>
                  <input
                    type="text"
                    value={quickProd.location}
                    onChange={(e) =>
                      setQuickProd({ ...quickProd, location: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('purchases.fieldBuyPrice', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    value={quickProd.purchasePrice}
                    onChange={(e) =>
                      setQuickProd({
                        ...quickProd,
                        purchasePrice: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('purchases.fieldSellPrice', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    value={quickProd.sellPrice}
                    onChange={(e) =>
                      setQuickProd({
                        ...quickProd,
                        sellPrice: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickProductModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('b3Common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('purchases.quickAddSubmit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Purchase Invoice Modal */}
      {viewPurchase && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 tabular-nums">
                {t('purchases.modalTitle', { number: formatNumber(viewPurchase.purchaseNumber) })}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 text-white rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('b3Common.print')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewPurchase(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>
            <div className="p-6 overflow-y-auto desktop-scroll text-xs space-y-4 printable-section">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <StoreLogo className="w-10 h-10" logoUrl={settings.logoUrl} />
                  <div>
                    <div className="text-base font-extrabold text-slate-900">
                      {settings.storeName}
                    </div>
                    <div className="text-[11px] text-slate-500">{settings.address}</div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-sm font-extrabold text-blue-800">
                    {t('purchases.printTitle', { number: formatNumber(viewPurchase.purchaseNumber) })}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {formatDateTimeArabic(viewPurchase.date)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-500">{t('purchases.labelSupplierColon')}</span>
                  <strong className="text-slate-900">{viewPurchase.supplierName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('purchases.labelSupplierInvColon')}</span>
                  <strong className="font-mono">{viewPurchase.supplierInvoiceNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('purchases.labelTypeColon')}</span>
                  <strong>
                    {viewPurchase.additionType === 'new_purchase'
                      ? t('purchases.typeNewPurchase')
                      : t('purchases.typeReplacementShort')}
                  </strong>
                </div>
              </div>

              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-600 font-bold">
                    <th className="py-2 text-start">{t('purchases.colItem')}</th>
                    <th className="py-2 text-center">{t('purchases.colQty')}</th>
                    <th className="py-2 text-center">{t('purchases.colCost')}</th>
                    <th className="py-2 text-center">{t('purchases.labelDiscountCol')}</th>
                    <th className="py-2 text-end">{t('purchases.colTotal')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewPurchase.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2 font-semibold">{it.name}</td>
                      <td className="py-2 text-center tabular-nums">
                        {formatNumber(it.quantity)} {it.unit}
                      </td>
                      <td className="py-2 text-center tabular-nums">
                        {formatCurrency(it.unitCost, currency)}
                      </td>
                      <td className="py-2 text-center tabular-nums">
                        {formatCurrency(it.discount, currency)}
                      </td>
                      <td className="py-2 text-end font-bold tabular-nums">
                        {formatCurrency(it.lineTotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-slate-200 pt-3 flex flex-wrap justify-between gap-2 font-bold">
                {(viewPurchase.taxAmount || 0) > 0 && (
                  <span className="text-blue-700">
                    {t('purchases.labelVatPrint', {
                      rate: formatNumber(viewPurchase.taxRate || settings.vatRate),
                    })}{' '}
                    {formatCurrency(viewPurchase.taxAmount || 0, currency)}
                  </span>
                )}
                <span>
                  {t('purchases.labelTotalPrint')} {formatCurrency(viewPurchase.total, currency)}
                </span>
                <span className="text-emerald-700">
                  {t('purchases.labelPaidPrint')} {formatCurrency(viewPurchase.paidAmount, currency)}
                </span>
                <span className="text-amber-700">
                  {t('purchases.labelCreditRemainingPrint')}{' '}
                  {formatCurrency(viewPurchase.remainingAmount, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        open={deleteTarget !== null}
        title={t('purchases.confirmDeleteTitle')}
        message={
          deleteTarget
            ? t('purchases.confirmDeleteMsg', {
                number: formatNumber(deleteTarget.purchaseNumber),
              })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeletePurchase(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
