import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Barcode,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  Edit3,
  Gift,
  Grid,
  History,
  Lock,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BusinessProfile,
  BusinessProfileId,
  CustomFieldDef,
  CustomFieldType,
  OperationalModuleFlag,
  ProductBatch,
  ProductVariant,
  PromotionRule,
  PromotionType,
  ScheduledDrugLogEntry,
  SerialNumberRecord,
  TenantAdaptiveState,
} from '../types/businessProfile';
import type { LicensePlan } from '../types/platform';
import type { UserRole } from '../types/store';
import {
  allocateBatchesFEFO,
  amendScheduledDrugEntry,
  buildVariantMatrix,
  checkRetailCapWarning,
  deleteScheduledDrugEntry,
  disposeBatchWithLoss,
  earnLoyaltyPoints,
  evaluatePromotionsForLine,
  findMedicineAlternatives,
  getExpiringBatchesReport,
  parseScaleBarcode,
  redeemLoyaltyPoints,
  searchSerialRecords,
  sellSerialRecord,
} from '../utils/adaptiveOperations';
import {
  generateDemoDatasetForProfile,
  generateExcelColumnsForProfile,
  getBusinessProfileById,
  getEffectiveTerminology,
  isModuleUnlockedByPlan,
  switchTenantProfileNonDestructive,
} from '../utils/businessProfiles';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import {
  resolveSubscriptionPlanDisplayLabel,
  SUBSCRIPTION_LOADING_LABEL_AR,
} from '../utils/platformControl';

export interface AdaptiveHubViewProps {
  profiles: BusinessProfile[];
  state: TenantAdaptiveState;
  onUpdateState: (next: TenantAdaptiveState) => void;
  licensePlan?: LicensePlan;
  licensePlanLabel?: string;
  licenseStatusLoading?: boolean;
  isDemoOrTraining?: boolean;
  currentUserRole: UserRole;
  currentUserName: string;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type HubTabId =
  | 'profile'
  | 'batches'
  | 'variants'
  | 'serials'
  | 'scale'
  | 'pharmacy'
  | 'promos'
  | 'data';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const AdaptiveHubView: React.FC<AdaptiveHubViewProps> = ({
  profiles,
  state,
  onUpdateState,
  licensePlan,
  licensePlanLabel,
  licenseStatusLoading = false,
  isDemoOrTraining = false,
  currentUserRole,
  currentUserName,
  onNotify,
}) => {
  const activeProfile = useMemo(
    () => getBusinessProfileById(profiles, state.activeProfileId),
    [profiles, state.activeProfileId]
  );
  const terms = useMemo(
    () => getEffectiveTerminology(activeProfile, state.customTerminologyOverrides),
    [activeProfile, state.customTerminologyOverrides]
  );
  const isAdmin = currentUserRole === 'admin';

  const [tab, setTab] = useState<HubTabId>('profile');

  // --- Batches & FEFO state ---
  const [batchProductName, setBatchProductName] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [batchExpiry, setBatchExpiry] = useState('');
  const [batchQty, setBatchQty] = useState(10);
  const [batchCost, setBatchCost] = useState(40);
  const [fefoProductId, setFefoProductId] = useState('');
  const [fefoSellQty, setFefoSellQty] = useState(5);
  const [allowExpiredOverride, setAllowExpiredOverride] = useState(false);
  const [fefoResultMsg, setFefoResultMsg] = useState<{
    ok: boolean;
    text: string;
    details?: string[];
  } | null>(null);

  // --- Variants state ---
  const [varProductName, setVarProductName] = useState('تيشيرت قطن');
  const [varSize, setVarSize] = useState('L');
  const [varColor, setVarColor] = useState('أسود');
  const [varStock, setVarStock] = useState(8);
  const [varPrice, setVarPrice] = useState(250);
  const [showLabelPreview, setShowLabelPreview] = useState(false);

  // --- Serials state ---
  const [serialProductName, setSerialProductName] = useState('');
  const [serialNumberInput, setSerialNumberInput] = useState('');
  const [serialWarrantyMonths, setSerialWarrantyMonths] = useState(12);
  const [serialSearch, setSerialSearch] = useState('');
  const [serialSellCustomer, setSerialSellCustomer] = useState('');

  // --- Scale state ---
  const [scaleBarcode, setScaleBarcode] = useState('2012345017508');
  const [scalePricePerKg, setScalePricePerKg] = useState(180);
  const [manualWeightKg, setManualWeightKg] = useState(1.25);

  // --- Pharmacy state ---
  const [altSearch, setAltSearch] = useState('Paracetamol + Caffeine');
  const [capTestSell, setCapTestSell] = useState(45);
  const [capTestMax, setCapTestMax] = useState(38);
  const [schedDrugName, setSchedDrugName] = useState('');
  const [schedBuyer, setSchedBuyer] = useState('');
  const [schedRx, setSchedRx] = useState('');
  const [schedQty, setSchedQty] = useState(1);
  const [schedPrice, setSchedPrice] = useState(65);
  const [amendTarget, setAmendTarget] = useState<ScheduledDrugLogEntry | null>(null);
  const [amendBuyer, setAmendBuyer] = useState('');
  const [amendQty, setAmendQty] = useState(1);
  const [amendRx, setAmendRx] = useState('');
  const [amendReason, setAmendReason] = useState('');

  // --- Promos & Loyalty state ---
  const [promoName, setPromoName] = useState('');
  const [promoType, setPromoType] = useState<PromotionType>('bogo');
  const [promoValue, setPromoValue] = useState(10);
  const [promoBuyQty, setPromoBuyQty] = useState(2);
  const [promoGetQty, setPromoGetQty] = useState(1);
  const [promoTestQty, setPromoTestQty] = useState(3);
  const [promoTestPrice, setPromoTestPrice] = useState(50);
  const [loyaltyInvoiceTotal, setLoyaltyInvoiceTotal] = useState(500);
  const [loyaltyRedeemPts, setLoyaltyRedeemPts] = useState(20);

  // --- Custom Fields & Demo state ---
  const [extraFieldLabel, setExtraFieldLabel] = useState('');
  const [extraFieldType, setExtraFieldType] = useState<CustomFieldType>('text');

  const expiryReport = useMemo(
    () => getExpiringBatchesReport(state.batches, TODAY_ISO),
    [state.batches]
  );

  const uniqueBatchProducts = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of state.batches) {
      if (b.status !== 'disposed') map.set(b.productId, b.productName);
    }
    return Array.from(map.entries());
  }, [state.batches]);

  const variantMatrix = useMemo(
    () => buildVariantMatrix(state.variants),
    [state.variants]
  );

  const filteredSerials = useMemo(
    () => searchSerialRecords(state.serials, serialSearch),
    [state.serials, serialSearch]
  );

  const parsedScale = useMemo(
    () => parseScaleBarcode(scaleBarcode),
    [scaleBarcode]
  );

  const pharmacyItemsPool = useMemo(
    () =>
      state.demoItems.filter(
        (d) => d.profileId === 'pharmacy' || Boolean(d.activeIngredient)
      ),
    [state.demoItems]
  );

  const foundAlternatives = useMemo(
    () => findMedicineAlternatives(pharmacyItemsPool, altSearch),
    [pharmacyItemsPool, altSearch]
  );

  const capCheck = useMemo(
    () => checkRetailCapWarning(capTestSell, capTestMax),
    [capTestSell, capTestMax]
  );

  const promoEval = useMemo(
    () =>
      evaluatePromotionsForLine(
        state.promotions,
        { productId: 'sample', quantity: promoTestQty, unitPrice: promoTestPrice },
        TODAY_ISO
      ),
    [state.promotions, promoTestQty, promoTestPrice]
  );

  const isModuleAvailable = (mod: OperationalModuleFlag) =>
    licensePlan ? isModuleUnlockedByPlan(mod, licensePlan) : false;

  const handleSwitchProfile = (nextId: BusinessProfileId) => {
    if (nextId === state.activeProfileId) return;
    const switched = switchTenantProfileNonDestructive(state, nextId);
    onUpdateState(switched);
    const target = getBusinessProfileById(profiles, nextId);
    onNotify(
      `تم التحويل إلى نشاط "${target.shortName}" بدون حذف أي بيانات سابقة.`,
      'success'
    );
  };

  const handleAddBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchProductName.trim() || !batchNumber.trim() || !batchExpiry) {
      onNotify('يرجى إدخال اسم الصنف ورقم التشغيلة وتاريخ الصلاحية.', 'error');
      return;
    }
    const productId = `p_${batchProductName.trim().toLowerCase().replace(/\s+/g, '_')}`;
    const nextBatch: ProductBatch = {
      id: `batch_${Date.now()}`,
      productId,
      productName: batchProductName.trim(),
      batchNumber: batchNumber.trim(),
      expiryDate: batchExpiry,
      quantity: Math.max(1, Number(batchQty) || 1),
      initialQuantity: Math.max(1, Number(batchQty) || 1),
      unitCost: Math.max(0, Number(batchCost) || 0),
      receivedAt: TODAY_ISO,
      status: batchExpiry < TODAY_ISO ? 'expired' : 'active',
    };
    onUpdateState({
      ...state,
      batches: [nextBatch, ...state.batches],
      updatedAt: new Date().toISOString(),
    });
    if (!fefoProductId) setFefoProductId(productId);
    setBatchNumber('');
    onNotify('تمت إضافة التشغيلة الجديدة بنجاح.', 'success');
  };

  const handleRunFefoSale = () => {
    const pid = fefoProductId || uniqueBatchProducts[0]?.[0] || '';
    if (!pid) {
      onNotify('أضف تشغيلة واحدة على الأقل أولاً.', 'info');
      return;
    }
    const res = allocateBatchesFEFO(state.batches, pid, fefoSellQty, TODAY_ISO, {
      allowExpiredByManager: isAdmin && allowExpiredOverride,
    });
    if (!res.ok) {
      setFefoResultMsg({
        ok: false,
        text: res.blockedReason || 'تعذر تنفيذ السحب بنظام FEFO.',
      });
      return;
    }
    onUpdateState({
      ...state,
      batches: res.updatedBatches,
      updatedAt: new Date().toISOString(),
    });
    setFefoResultMsg({
      ok: true,
      text: `تم السحب بنجاح بمتوسط تكلفة ${formatCurrency(res.weightedAvgUnitCost)} (الإجمالي: ${formatCurrency(res.totalAllocatedCost)})`,
      details: res.allocations.map(
        (a) =>
          `تشغيلة ${a.batchNumber} (صلاحية ${a.expiryDate}): سحب ${a.quantityTaken} وحدة${a.isExpiredOverride ? ' [تجاوز مدير]' : ''}`
      ),
    });
    onNotify('تم الخصم وفق قاعدة الأقرب انتهاءً (FEFO).', 'success');
  };

  const handleDisposeBatch = (batchId: string) => {
    const res = disposeBatchWithLoss(
      state.batches,
      batchId,
      'إعدام / تلف بضاعة منتهية الصلاحية',
      currentUserName,
      TODAY_ISO
    );
    if (!res.disposal) return;
    onUpdateState({
      ...state,
      batches: res.updatedBatches,
      disposals: [res.disposal, ...state.disposals],
      updatedAt: new Date().toISOString(),
    });
    onNotify(
      `تم تسجيل محضر إعدام بخسارة ${formatCurrency(res.disposal.totalLoss)} في الأرباح والخسائر.`,
      'info'
    );
  };

  const handleAddVariant = (e: React.FormEvent) => {
    e.preventDefault();
    const sku = `${varSize}-${varColor}-${Date.now().toString(36).slice(-3)}`;
    const next: ProductVariant = {
      id: `var_${Date.now()}`,
      productId: `vp_${varProductName.trim().replace(/\s+/g, '_')}`,
      productName: varProductName.trim() || 'موديل ملابس',
      sku,
      barcode: `6229${String(Date.now()).slice(-8)}`,
      size: varSize.trim() || 'L',
      color: varColor.trim() || 'أسود',
      stock: Math.max(0, Number(varStock) || 0),
      sellPrice: Math.max(0, Number(varPrice) || 0),
      purchasePrice: Math.max(0, Math.round((Number(varPrice) || 0) * 0.65)),
      active: true,
    };
    onUpdateState({
      ...state,
      variants: [next, ...state.variants],
      updatedAt: new Date().toISOString(),
    });
    onNotify(`تمت إضافة متغير ${next.size} / ${next.color}.`, 'success');
  };

  const handleAdjustVariantStock = (id: string, delta: number) => {
    onUpdateState({
      ...state,
      variants: state.variants.map((v) =>
        v.id === id ? { ...v, stock: Math.max(0, v.stock + delta) } : v
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddSerial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialProductName.trim() || !serialNumberInput.trim()) {
      onNotify('يرجى إدخال اسم الجهاز والرقم التسلسلي / IMEI.', 'error');
      return;
    }
    if (
      state.serials.some(
        (s) => s.serialNumber.toLowerCase() === serialNumberInput.trim().toLowerCase()
      )
    ) {
      onNotify('هذا الرقم التسلسلي مسجل بالفعل.', 'error');
      return;
    }
    const rec: SerialNumberRecord = {
      id: `ser_${Date.now()}`,
      productId: `sp_${serialProductName.trim().replace(/\s+/g, '_')}`,
      productName: serialProductName.trim(),
      serialNumber: serialNumberInput.trim(),
      status: 'in_stock',
      purchaseDate: TODAY_ISO,
      warrantyMonths: Math.max(0, Number(serialWarrantyMonths) || 0),
    };
    onUpdateState({
      ...state,
      serials: [rec, ...state.serials],
      updatedAt: new Date().toISOString(),
    });
    setSerialNumberInput('');
    onNotify('تم تسجيل الرقم التسلسلي في المخزون.', 'success');
  };

  const handleSellSerial = (sn: string) => {
    const res = sellSerialRecord(state.serials, sn, {
      customerName: serialSellCustomer.trim() || 'عميل نقدي',
      invoiceNumber: Math.floor(1000 + Math.random() * 9000),
      saleDate: TODAY_ISO,
    });
    if (!res.ok) {
      onNotify(res.error || 'تعذر بيع السيريال.', 'error');
      return;
    }
    onUpdateState({
      ...state,
      serials: res.updated,
      updatedAt: new Date().toISOString(),
    });
    onNotify(`تم بيع الرقم التسلسلي ${sn} وحساب تاريخ انتهاء الضمان.`, 'success');
  };

  const handleAddScheduledLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedDrugName.trim() || !schedBuyer.trim() || !schedRx.trim()) {
      onNotify('يرجى إدخال اسم الدواء واسم المريض/المشتري ورقم الروشتة.', 'error');
      return;
    }
    const entry: ScheduledDrugLogEntry = {
      id: `sch_${Date.now()}`,
      date: TODAY_ISO,
      productId: `med_${Date.now()}`,
      productName: schedDrugName.trim(),
      quantity: Math.max(1, Number(schedQty) || 1),
      unitPrice: Math.max(0, Number(schedPrice) || 0),
      buyerName: schedBuyer.trim(),
      prescriptionNumber: schedRx.trim(),
      cashierName: currentUserName,
      immutable: true,
      revisions: [],
    };
    onUpdateState({
      ...state,
      scheduledDrugLogs: [entry, ...state.scheduledDrugLogs],
      updatedAt: new Date().toISOString(),
    });
    setSchedDrugName('');
    setSchedBuyer('');
    setSchedRx('');
    onNotify('تم تدوين الصرف في سجل الأدوية المجدولة المحمي.', 'success');
  };

  const handleSubmitAmend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendTarget) return;
    const res = amendScheduledDrugEntry(
      state.scheduledDrugLogs,
      amendTarget.id,
      currentUserRole,
      currentUserName,
      amendReason,
      {
        buyerName: amendBuyer.trim(),
        quantity: Number(amendQty) || amendTarget.quantity,
        prescriptionNumber: amendRx.trim(),
      }
    );
    if (!res.ok) {
      onNotify(res.error || 'تعذر التعديل.', 'error');
      return;
    }
    onUpdateState({
      ...state,
      scheduledDrugLogs: res.logs,
      updatedAt: new Date().toISOString(),
    });
    setAmendTarget(null);
    setAmendReason('');
    onNotify('تم تسجيل التعديل مع الاحتفاظ بالنسخة السابقة في سجل التدقيق.', 'success');
  };

  const handleDeleteScheduled = (id: string) => {
    const res = deleteScheduledDrugEntry(
      state.scheduledDrugLogs,
      id,
      currentUserRole
    );
    if (!res.ok) {
      onNotify(res.error || 'ممنوع الحذف.', 'error');
      return;
    }
    onUpdateState({
      ...state,
      scheduledDrugLogs: res.logs,
      updatedAt: new Date().toISOString(),
    });
    onNotify('تم الحذف بصلاحية المدير.', 'info');
  };

  const handleAddPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoName.trim()) return;
    const rule: PromotionRule = {
      id: `pr_${Date.now()}`,
      name: promoName.trim(),
      type: promoType,
      targetType: 'all',
      discountValue: promoType === 'bogo' ? undefined : Number(promoValue) || 0,
      buyQty: promoType === 'bogo' ? Number(promoBuyQty) || 2 : undefined,
      getQty: promoType === 'bogo' ? Number(promoGetQty) || 1 : undefined,
      startDate: TODAY_ISO,
      endDate: '2027-12-31',
      active: true,
    };
    onUpdateState({
      ...state,
      promotions: [rule, ...state.promotions],
      updatedAt: new Date().toISOString(),
    });
    setPromoName('');
    onNotify('تمت إضافة العرض الترويجي بنجاح.', 'success');
  };

  const defaultLoyaltyAccount = state.loyaltyAccounts[0] || {
    customerId: 'demo_cust_1',
    customerName: `${terms.customer} افتراضي`,
    pointsBalance: 0,
    totalEarned: 0,
    totalRedeemed: 0,
    history: [],
  };

  const handleEarnLoyalty = () => {
    const updatedAcc = earnLoyaltyPoints(
      defaultLoyaltyAccount,
      loyaltyInvoiceTotal,
      state.loyaltyPointsPerCurrency || 0.1,
      Math.floor(100 + Math.random() * 900),
      TODAY_ISO
    );
    onUpdateState({
      ...state,
      loyaltyAccounts: [updatedAcc, ...state.loyaltyAccounts.slice(1)],
      updatedAt: new Date().toISOString(),
    });
    onNotify(`تمت إضافة النقاط. الرصيد الحالي: ${updatedAcc.pointsBalance} نقطة.`, 'success');
  };

  const handleRedeemLoyalty = () => {
    const res = redeemLoyaltyPoints(
      defaultLoyaltyAccount,
      loyaltyRedeemPts,
      state.loyaltyPointValue || 1,
      Math.floor(100 + Math.random() * 900),
      TODAY_ISO
    );
    if (!res.ok) {
      onNotify(res.error || 'تعذر الاستبدال.', 'error');
      return;
    }
    onUpdateState({
      ...state,
      loyaltyAccounts: [res.account, ...state.loyaltyAccounts.slice(1)],
      updatedAt: new Date().toISOString(),
    });
    onNotify(
      `تم استبدال ${loyaltyRedeemPts} نقطة بخصم ${formatCurrency(res.discountAmount)}.`,
      'success'
    );
  };

  const handleLoadDemoDataset = () => {
    const demo = generateDemoDatasetForProfile(state.activeProfileId);
    const otherDemo = state.demoItems.filter(
      (d) => d.profileId !== state.activeProfileId
    );
    const newBatches: ProductBatch[] = demo
      .filter((d) => d.batchNumber && d.expiryDate)
      .slice(0, 6)
      .map((d) => ({
        id: `db_${d.id}`,
        productId: d.id,
        productName: d.name,
        batchNumber: d.batchNumber!,
        expiryDate: d.expiryDate!,
        quantity: d.stock,
        initialQuantity: d.stock,
        unitCost: d.purchasePrice,
        receivedAt: TODAY_ISO,
        status: d.expiryDate! < TODAY_ISO ? 'expired' : 'active',
      }));
    const newVariants: ProductVariant[] = demo
      .filter((d) => d.variants && d.variants.length > 0)
      .slice(0, 4)
      .flatMap((d) =>
        d.variants!.map((v, i) => ({
          id: `dv_${d.id}_${i}`,
          productId: d.id,
          productName: d.name,
          sku: `${d.id}-${v.size}-${v.color}`,
          barcode: v.barcode,
          size: v.size,
          color: v.color,
          stock: v.stock,
          sellPrice: d.sellPrice,
          purchasePrice: d.purchasePrice,
          active: true,
        }))
      );
    onUpdateState({
      ...state,
      demoItems: [...demo, ...otherDemo],
      batches: [
        ...newBatches,
        ...state.batches.filter((b) => !b.id.startsWith('db_')),
      ],
      variants: [
        ...newVariants,
        ...state.variants.filter((v) => !v.id.startsWith('dv_')),
      ],
      updatedAt: new Date().toISOString(),
    });
    onNotify(
      `تم تحميل ${demo.length} ${terms.item} تجريبي لنشاط "${activeProfile.shortName}".`,
      'success'
    );
  };

  const handleClearDemoDataset = () => {
    onUpdateState({
      ...state,
      demoItems: state.demoItems.filter(
        (d) => d.profileId !== state.activeProfileId
      ),
      batches: state.batches.filter((b) => !b.id.startsWith('db_')),
      variants: state.variants.filter((v) => !v.id.startsWith('dv_')),
      updatedAt: new Date().toISOString(),
    });
    onNotify('تم حذف البيانات التجريبية لهذا النشاط مع بقاء بياناتك الحقيقية سليمة.', 'info');
  };

  const handleDownloadExcelTemplate = () => {
    const cols = generateExcelColumnsForProfile(activeProfile);
    const sampleRow: Record<string, string> = {};
    cols.forEach((col, i) => {
      sampleRow[col] = i === 0 ? `مثال ${terms.item}` : '';
    });
    exportToExcel(
      [sampleRow],
      activeProfile.shortName.slice(0, 30),
      `قالب_استيراد_${activeProfile.id}.xlsx`
    );
    onNotify(`تم تنزيل قالب Excel المخصص لنشاط "${activeProfile.shortName}".`, 'success');
  };

  const handleAddExtraField = () => {
    if (!extraFieldLabel.trim()) return;
    const def: CustomFieldDef = {
      id: `tf_${Date.now()}`,
      key: `extra_${Date.now().toString(36).slice(-4)}`,
      label: extraFieldLabel.trim(),
      type: extraFieldType,
      showInSearch: true,
      showInReports: true,
    };
    onUpdateState({
      ...state,
      customFieldsExtra: [...(state.customFieldsExtra || []), def],
      updatedAt: new Date().toISOString(),
    });
    setExtraFieldLabel('');
    onNotify('تمت إضافة حقل مخصص إضافي لهذا المتجر.', 'success');
  };

  const tabs: { id: HubTabId; label: string; icon: React.FC<{ className?: string }>; gate?: OperationalModuleFlag }[] = [
    { id: 'profile', label: 'النشاط والمصطلحات', icon: Briefcase },
    { id: 'batches', label: 'التشغيلات والصلاحية (FEFO)', icon: CalendarClock, gate: 'batchesExpiry' },
    { id: 'variants', label: 'المقاسات والألوان', icon: Grid, gate: 'variants' },
    { id: 'serials', label: 'الأرقام التسلسلية (IMEI)', icon: Barcode, gate: 'serials' },
    { id: 'scale', label: 'الميزان الإلكتروني', icon: Scale, gate: 'weightedItems' },
    { id: 'pharmacy', label: 'البدائل وسجل المجدول', icon: Pill, gate: 'pharmacyAlternatives' },
    { id: 'promos', label: 'العروض والولاء', icon: Gift, gate: 'promotions' },
    { id: 'data', label: 'الحقول والتجريبي وExcel', icon: Database },
  ];

  const activeProfileDemoCount = state.demoItems.filter(
    (d) => d.profileId === state.activeProfileId
  ).length;

  return (
    <div
      className="h-full overflow-y-auto desktop-scroll pl-1 pb-8 space-y-5"
      dir="rtl"
      data-testid="adaptive-hub-view"
    >
      {/* Top Banner */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                مركز النشاط المتكيف
              </h2>
              <span
                data-testid="active-profile-badge"
                className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
              >
                {activeProfile.name}
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                الباقة:{' '}
                {licenseStatusLoading || !licensePlan
                  ? SUBSCRIPTION_LOADING_LABEL_AR
                  : licensePlanLabel || resolveSubscriptionPlanDisplayLabel(licensePlan)}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              كل المعادلات المالية (المتوسط المرجح، الأرباح، سعر السهم، الضرائب) محمية بالكامل، وتغيير النشاط لا يحذف أي بيانات مسجلة.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200">
            {terms.items}: <span className="font-mono">{activeProfileDemoCount}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200">
            تشغيلات: <span className="font-mono">{state.batches.length}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200">
            متغيرات: <span className="font-mono">{state.variants.length}</span>
          </div>
        </div>
      </div>

      {/* Pharmacy / Activity Legal Notice */}
      {activeProfile.legalNotice && (
        <div
          data-testid="activity-legal-notice"
          className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-4 flex items-start gap-3 text-amber-900 dark:text-amber-100 text-xs leading-6"
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <div className="font-extrabold mb-0.5">تنبيه قانوني ومسؤولية مهنية</div>
            <div>{activeProfile.legalNotice}</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 rounded-2xl">
        {tabs.map((item) => {
          const Icon = item.icon;
          const locked = item.gate ? !isModuleAvailable(item.gate) : false;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`hub-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {locked && <Lock className="w-3 h-3 opacity-70" />}
            </button>
          );
        })}
      </div>

      {/* 1) Profile Switcher & Adaptive Terminology */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                تبديل ملف النشاط (بدون حذف أي بيانات)
              </h3>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>تبديل آمن</span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {profiles
                .filter((p) => p.enabled)
                .map((p) => {
                  const isCurrent = p.id === state.activeProfileId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`switch-profile-${p.id}`}
                      onClick={() => handleSwitchProfile(p.id)}
                      className={`text-right rounded-xl border p-3.5 transition cursor-pointer ${
                        isCurrent
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                          {p.shortName}
                        </span>
                        {isCurrent && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {p.description}
                      </p>
                      <div className="text-[10px] text-slate-400 mt-2 font-mono">
                        {p.terminology.item} • {p.terminology.customer} • {p.customFields.length} حقول
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                بياناتك المحفوظة عند التبديل
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">التشغيلات</div>
                  <div className="font-extrabold font-mono text-base">{state.batches.length}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">المتغيرات</div>
                  <div className="font-extrabold font-mono text-base">{state.variants.length}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">السيريالات</div>
                  <div className="font-extrabold font-mono text-base">{state.serials.length}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">سجل المجدول</div>
                  <div className="font-extrabold font-mono text-base">{state.scheduledDrugLogs.length}</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                قاموس المصطلحات النشط
              </h4>
              <div className="space-y-1.5 text-xs">
                {[
                  ['الصنف / الأصناف', `${terms.item} / ${terms.items}`],
                  ['القسم / الأقسام', `${terms.category} / ${terms.categories}`],
                  ['العميل / العملاء', `${terms.customer} / ${terms.customers}`],
                  ['فاتورة البيع', terms.saleInvoice],
                  ['نقطة البيع', terms.pos],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1">
                    <span className="text-slate-500">{k}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2) Batches & Expiry (FEFO) */}
      {tab === 'batches' && (
        <div className="space-y-5">
          {!isModuleAvailable('batchesExpiry') && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span>هذه الوحدة متاحة في الباقة الشهرية أو الأعلى للعملاء المشتركين.</span>
            </div>
          )}

          {/* 30 / 60 / 90 Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4">
              <div className="text-xs font-bold text-rose-700 dark:text-rose-300">منتهي الصلاحية</div>
              <div className="text-2xl font-extrabold font-mono text-rose-800 dark:text-rose-200 mt-1">
                {expiryReport.expired.length}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-300">خلال 30 يوم</div>
              <div className="text-2xl font-extrabold font-mono text-amber-800 dark:text-amber-200 mt-1">
                {expiryReport.within30.length}
              </div>
            </div>
            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-4">
              <div className="text-xs font-bold text-sky-700 dark:text-sky-300">خلال 60 يوم</div>
              <div className="text-2xl font-extrabold font-mono text-sky-800 dark:text-sky-200 mt-1">
                {expiryReport.within60.length}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">خلال 90 يوم</div>
              <div className="text-2xl font-extrabold font-mono text-emerald-800 dark:text-emerald-200 mt-1">
                {expiryReport.within90.length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Add Batch */}
            <form
              onSubmit={handleAddBatch}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <h4 className="font-extrabold text-sm">إضافة تشغيلة / دفعة شراء</h4>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={batchProductName}
                  onChange={(e) => setBatchProductName(e.target.value)}
                  placeholder={`اسم ${terms.item}`}
                  className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  placeholder="رقم التشغيلة (Batch)"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
                <input
                  type="date"
                  value={batchExpiry}
                  onChange={(e) => setBatchExpiry(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    الكمية
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={batchQty}
                    onChange={(e) => setBatchQty(Number(e.target.value) || 1)}
                    placeholder="الكمية"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    تكلفة الوحدة
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={batchCost}
                    onChange={(e) => setBatchCost(Number(e.target.value) || 0)}
                    placeholder="تكلفة الوحدة"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                حفظ التشغيلة
              </button>
            </form>

            {/* FEFO Sell Simulator */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h4 className="font-extrabold text-sm">سحب مبيعات بنظام FEFO (الأقرب انتهاءً أولاً)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={fefoProductId}
                  onChange={(e) => setFefoProductId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                >
                  {uniqueBatchProducts.length === 0 && (
                    <option value="">لا توجد تشغيلات نشطة</option>
                  )}
                  {uniqueBatchProducts.map(([pid, pname]) => (
                    <option key={pid} value={pid}>
                      {pname}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={fefoSellQty}
                  onChange={(e) => setFefoSellQty(Number(e.target.value) || 1)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
              </div>
              {isAdmin && (
                <label className="inline-flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowExpiredOverride}
                    onChange={(e) => setAllowExpiredOverride(e.target.checked)}
                  />
                  <span>سماح المدير الاستثنائي بصرف تشغيلة منتهية</span>
                </label>
              )}
              <button
                type="button"
                data-testid="run-fefo-sale-btn"
                onClick={handleRunFefoSale}
                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                تنفيذ سحب FEFO
              </button>
              {fefoResultMsg && (
                <div
                  className={`rounded-xl p-3 text-xs space-y-1 border ${
                    fefoResultMsg.ok
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <div className="font-bold">{fefoResultMsg.text}</div>
                  {fefoResultMsg.details?.map((line, i) => (
                    <div key={i} className="font-mono text-[11px]">
                      • {line}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Batches Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-2.5 px-3 font-bold">{terms.item}</th>
                  <th className="py-2.5 px-3 font-bold">التشغيلة</th>
                  <th className="py-2.5 px-3 font-bold">الصلاحية</th>
                  <th className="py-2.5 px-3 font-bold">الرصيد</th>
                  <th className="py-2.5 px-3 font-bold">التكلفة</th>
                  <th className="py-2.5 px-3 font-bold">الحالة</th>
                  <th className="py-2.5 px-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {state.batches.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      لا توجد تشغيلات بعد. أضف تشغيلة أو حمّل البيانات التجريبية من تبويب "الحقول والتجريبي".
                    </td>
                  </tr>
                )}
                {state.batches.map((b) => {
                  const isExp = b.expiryDate < TODAY_ISO;
                  return (
                    <tr key={b.id}>
                      <td className="py-2.5 px-3 font-bold">{b.productName}</td>
                      <td className="py-2.5 px-3 font-mono">{b.batchNumber}</td>
                      <td className="py-2.5 px-3 font-mono">{b.expiryDate}</td>
                      <td className="py-2.5 px-3 font-mono">{formatNumber(b.quantity)}</td>
                      <td className="py-2.5 px-3 font-mono">{formatCurrency(b.unitCost)}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            b.status === 'disposed'
                              ? 'bg-slate-200 text-slate-700'
                              : isExp
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {b.status === 'disposed' ? 'تم إعدامه' : isExp ? 'منتهي' : 'صالح'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {b.status !== 'disposed' && b.quantity > 0 && (
                          <button
                            type="button"
                            onClick={() => handleDisposeBatch(b.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>إعدام / خسارة</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {state.disposals.length > 0 && (
            <div className="rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-4 space-y-2 text-xs">
              <div className="font-extrabold text-rose-800 dark:text-rose-200">
                سجل محاضر الإعدام والتلف (أثر الأرباح والخسائر)
              </div>
              {state.disposals.map((d) => (
                <div key={d.id} className="font-mono text-[11px] text-rose-700 dark:text-rose-300">
                  • {d.date}: {d.productName} — {d.journalSummary}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3) Clothing Variants Matrix */}
      {tab === 'variants' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddVariant}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
          >
            <div className="col-span-2">
              <label className="block text-[11px] font-bold mb-1">الموديل</label>
              <input
                type="text"
                value={varProductName}
                onChange={(e) => setVarProductName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">المقاس</label>
              <input
                type="text"
                value={varSize}
                onChange={(e) => setVarSize(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">اللون</label>
              <input
                type="text"
                value={varColor}
                onChange={(e) => setVarColor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">الكمية / السعر</label>
              <div className="flex gap-1">
                <input
                  type="number"
                  value={varStock}
                  onChange={(e) => setVarStock(Number(e.target.value) || 0)}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs font-mono"
                />
                <input
                  type="number"
                  value={varPrice}
                  onChange={(e) => setVarPrice(Number(e.target.value) || 0)}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              إضافة متغير
            </button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold text-sm">
                شبكة المقاس × اللون السريعة (إجمالي المخزون: {formatNumber(variantMatrix.totalStock)})
              </h4>
              <button
                type="button"
                onClick={() => setShowLabelPreview((s) => !s)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>معاينة ملصقات الباركود</span>
              </button>
            </div>
            {variantMatrix.sizes.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                أضف مقاسات وألواناً أعلاه لبناء شبكة الجرد والبيع السريع.
              </p>
            ) : (
              <table className="w-full text-center text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800">
                    <th className="p-2 border border-slate-200 dark:border-slate-700">المقاس \ اللون</th>
                    {variantMatrix.colors.map((c) => (
                      <th key={c} className="p-2 border border-slate-200 dark:border-slate-700 font-bold">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {variantMatrix.sizes.map((s) => (
                    <tr key={s}>
                      <td className="p-2 border border-slate-200 dark:border-slate-700 font-bold bg-slate-50/50 dark:bg-slate-800/50">
                        {s}
                      </td>
                      {variantMatrix.colors.map((c) => {
                        const cell = variantMatrix.cells[`${s}__${c}`];
                        return (
                          <td key={c} className="p-2 border border-slate-200 dark:border-slate-700">
                            {cell ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustVariantStock(cell.id, -1)}
                                  className="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 font-bold cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="font-mono font-bold min-w-[24px]">
                                  {cell.stock}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustVariantStock(cell.id, 1)}
                                  className="w-6 h-6 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {showLabelPreview && state.variants.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">ملصقات باركود جاهزة للطباعة</span>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    طباعة
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {state.variants.slice(0, 8).map((v) => (
                    <div
                      key={v.id}
                      className="rounded-lg border border-dashed border-slate-400 p-2.5 text-center bg-white text-slate-900"
                    >
                      <div className="text-[11px] font-bold truncate">{v.productName}</div>
                      <div className="text-[10px] text-slate-600">
                        {v.size} • {v.color}
                      </div>
                      <div className="font-mono text-[10px] tracking-widest mt-1 border-t border-slate-200 pt-1">
                        {v.barcode}
                      </div>
                      <div className="text-xs font-extrabold mt-0.5">{formatCurrency(v.sellPrice)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4) Serials / IMEI */}
      {tab === 'serials' && (
        <div className="space-y-4">
          {!isModuleAvailable('serials') && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span>تتبع الأرقام التسلسلية والضمان مفعّل في الباقة السنوية أو الدائمة.</span>
            </div>
          )}
          <form
            onSubmit={handleAddSerial}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <input
              type="text"
              value={serialProductName}
              onChange={(e) => setSerialProductName(e.target.value)}
              placeholder="اسم الجهاز / القطعة"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="text"
              dir="ltr"
              value={serialNumberInput}
              onChange={(e) => setSerialNumberInput(e.target.value)}
              placeholder="IMEI / Serial Number"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-left"
            />
            <input
              type="number"
              min={0}
              value={serialWarrantyMonths}
              onChange={(e) => setSerialWarrantyMonths(Number(e.target.value) || 0)}
              placeholder="شهور الضمان"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              تسجيل شراء
            </button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={serialSearch}
                  onChange={(e) => setSerialSearch(e.target.value)}
                  placeholder="بحث فوري بالـ IMEI أو الجهاز أو العميل..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pr-9 pl-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={serialSellCustomer}
                onChange={(e) => setSerialSellCustomer(e.target.value)}
                placeholder="اسم العميل عند البيع"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    <th className="py-2 px-3">الجهاز</th>
                    <th className="py-2 px-3">الرقم التسلسلي</th>
                    <th className="py-2 px-3">الحالة</th>
                    <th className="py-2 px-3">انتهاء الضمان</th>
                    <th className="py-2 px-3">العميل</th>
                    <th className="py-2 px-3">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSerials.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 px-3 font-bold">{s.productName}</td>
                      <td className="py-2 px-3 font-mono" dir="ltr">
                        {s.serialNumber}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            s.status === 'in_stock'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {s.status === 'in_stock' ? 'بالمخزون' : 'مباع'}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono">{s.warrantyEndDate || `${s.warrantyMonths} شهر`}</td>
                      <td className="py-2 px-3">{s.customerName || '—'}</td>
                      <td className="py-2 px-3">
                        {s.status === 'in_stock' && (
                          <button
                            type="button"
                            onClick={() => handleSellSerial(s.serialNumber)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            بيع وتفعيل ضمان
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredSerials.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        لا توجد أرقام تسلسلية مطابقة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5) Electronic Scale Barcode */}
      {tab === 'scale' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h4 className="font-extrabold text-sm">قارئ باركود الميزان (EAN-13)</h4>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={scaleBarcode}
                onChange={(e) => setScaleBarcode(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-left"
              />
              <button
                type="button"
                onClick={() => setScaleBarcode('2012345017508')}
                className="px-3 py-2 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
              >
                مثال
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-xs space-y-1.5">
              {parsedScale.isScaleBarcode ? (
                <>
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">
                    تم التعرف على باركود وزن قياسي
                  </div>
                  <div className="font-mono">كود الصنف (PLU): {parsedScale.pluCode}</div>
                  <div className="font-mono">
                    الوزن: {parsedScale.weightGrams} جرام ({parsedScale.weightKg} كجم)
                  </div>
                  <div className="font-extrabold text-base pt-1">
                    الإجمالي بسعر {formatCurrency(scalePricePerKg)}/كجم:{' '}
                    {formatCurrency((parsedScale.weightKg || 0) * scalePricePerKg)}
                  </div>
                </>
              ) : (
                <div className="text-rose-600">الباركود ليس من صيغة الميزان (20–29 + 11 رقم).</div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h4 className="font-extrabold text-sm">إدخال وزن يدوي</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">سعر الكيلو</label>
                <input
                  type="number"
                  value={scalePricePerKg}
                  onChange={(e) => setScalePricePerKg(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الوزن (كجم)</label>
                <input
                  type="number"
                  step="0.05"
                  value={manualWeightKg}
                  onChange={(e) => setManualWeightKg(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 text-center">
              <div className="text-xs text-emerald-700 dark:text-emerald-300">المبلغ المطلوب</div>
              <div className="text-2xl font-extrabold font-mono text-emerald-800 dark:text-emerald-200 mt-1">
                {formatCurrency(manualWeightKg * scalePricePerKg)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6) Pharmacy Alternatives, Retail Cap, & Immutable Scheduled Drug Log */}
      {tab === 'pharmacy' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Alternatives Finder */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h4 className="font-extrabold text-sm">البحث عن البدائل بنفس المادة الفعالة</h4>
              <input
                type="text"
                value={altSearch}
                onChange={(e) => setAltSearch(e.target.value)}
                placeholder="مثال: Paracetamol + Caffeine"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
              />
              {foundAlternatives.length === 0 ? (
                <p className="text-xs text-slate-500">
                  حمّل بيانات الصيدلية التجريبية (30 دواء) أو ابحث باسم المادة الفعالة المطابقة.
                </p>
              ) : (
                <div className="space-y-2">
                  {foundAlternatives.map((alt) => (
                    <div
                      key={alt.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold">{alt.name}</div>
                        <div className="text-[11px] text-slate-500">{alt.activeIngredient}</div>
                      </div>
                      <div className="text-left font-mono">
                        <div className="font-bold text-emerald-700">{formatCurrency(alt.sellPrice)}</div>
                        <div className="text-[10px] text-slate-500">
                          {alt.stock > 0 ? `متوفر: ${alt.stock}` : 'نفد'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Retail Cap Warning Tester */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h4 className="font-extrabold text-sm">تنبيه تجاوز سعر الجمهور المسجل (بدون منع تلقائي)</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">سعر البيع</label>
                  <input
                    type="number"
                    value={capTestSell}
                    onChange={(e) => setCapTestSell(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">سعر الجمهور المسجل</label>
                  <input
                    type="number"
                    value={capTestMax}
                    onChange={(e) => setCapTestMax(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              {capCheck.exceedsCap ? (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{capCheck.message}</span>
                </div>
              ) : (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  السعر ضمن التسعيرة المسجلة.
                </div>
              )}
            </div>
          </div>

          {/* Immutable Scheduled Drug Log */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>سجل صرف الأدوية المجدولة (غير قابل للتعديل أو الحذف إلا للمدير مع السبب)</span>
              </h4>
            </div>

            <form
              onSubmit={handleAddScheduledLog}
              className="grid grid-cols-1 sm:grid-cols-6 gap-2.5"
            >
              <input
                type="text"
                value={schedDrugName}
                onChange={(e) => setSchedDrugName(e.target.value)}
                placeholder="اسم الدواء المجدول"
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={schedBuyer}
                onChange={(e) => setSchedBuyer(e.target.value)}
                placeholder="اسم المريض / المشتري"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={schedRx}
                onChange={(e) => setSchedRx(e.target.value)}
                placeholder="رقم الروشتة"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
              <input
                type="number"
                min={1}
                value={schedQty}
                onChange={(e) => setSchedQty(Number(e.target.value) || 1)}
                placeholder="الكمية"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                data-testid="add-scheduled-log-btn"
                className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                قيد صرف
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    <th className="py-2 px-3">التاريخ</th>
                    <th className="py-2 px-3">الدواء</th>
                    <th className="py-2 px-3">الكمية</th>
                    <th className="py-2 px-3">المشتري</th>
                    <th className="py-2 px-3">الروشتة</th>
                    <th className="py-2 px-3">مراجعات التدقيق</th>
                    <th className="py-2 px-3">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.scheduledDrugLogs.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2 px-3 font-mono">{entry.date}</td>
                      <td className="py-2 px-3 font-bold">{entry.productName}</td>
                      <td className="py-2 px-3 font-mono">{entry.quantity}</td>
                      <td className="py-2 px-3">{entry.buyerName}</td>
                      <td className="py-2 px-3 font-mono">{entry.prescriptionNumber}</td>
                      <td className="py-2 px-3 text-[11px] text-slate-500">
                        {entry.revisions.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold">
                            <History className="w-3 h-3" />
                            <span>{entry.revisions.length} تعديل</span>
                          </span>
                        ) : (
                          'أصلي'
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAdmin) {
                              onNotify(
                                'سجل الأدوية المجدولة محمي — التعديل للمدير فقط مع سبب.',
                                'error'
                              );
                              return;
                            }
                            setAmendTarget(entry);
                            setAmendBuyer(entry.buyerName);
                            setAmendQty(entry.quantity);
                            setAmendRx(entry.prescriptionNumber);
                            setAmendReason('');
                          }}
                          className="p-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 cursor-pointer"
                          title="تعديل مدير مع سبب"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteScheduled(entry.id)}
                          className="p-1 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          title="حذف مدير فقط"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {state.scheduledDrugLogs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        السجل فارغ حالياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 7) Promotions & Loyalty */}
      {tab === 'promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h4 className="font-extrabold text-sm">العروض والخصومات (نسبة / ثابت / اشترِ X واحصل على Y)</h4>
            <form onSubmit={handleAddPromo} className="space-y-3">
              <input
                type="text"
                value={promoName}
                onChange={(e) => setPromoName(e.target.value)}
                placeholder="اسم العرض (مثال: عرض الصيف 2+1)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as PromotionType)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs"
                >
                  <option value="bogo">اشترِ X واحصل على Y</option>
                  <option value="percent">نسبة %</option>
                  <option value="fixed">مبلغ ثابت</option>
                </select>
                {promoType === 'bogo' ? (
                  <>
                    <input
                      type="number"
                      min={1}
                      value={promoBuyQty}
                      onChange={(e) => setPromoBuyQty(Number(e.target.value) || 1)}
                      placeholder="اشترِ"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs font-mono"
                    />
                    <input
                      type="number"
                      min={1}
                      value={promoGetQty}
                      onChange={(e) => setPromoGetQty(Number(e.target.value) || 1)}
                      placeholder="مجاناً"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs font-mono"
                    />
                  </>
                ) : (
                  <input
                    type="number"
                    min={0}
                    value={promoValue}
                    onChange={(e) => setPromoValue(Number(e.target.value) || 0)}
                    placeholder="القيمة"
                    className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs font-mono"
                  />
                )}
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                إضافة العرض
              </button>
            </form>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-xs space-y-2">
              <div className="font-bold">حاسبة أفضل عرض على السلة:</div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={promoTestQty}
                  onChange={(e) => setPromoTestQty(Number(e.target.value) || 1)}
                  className="w-1/2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono"
                />
                <input
                  type="number"
                  min={1}
                  value={promoTestPrice}
                  onChange={(e) => setPromoTestPrice(Number(e.target.value) || 1)}
                  className="w-1/2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono"
                />
              </div>
              <div className="font-mono text-emerald-700 dark:text-emerald-300">
                الخصم: {formatCurrency(promoEval.discountAmount)} • مجاني: {promoEval.freeQty} • الصافي: {formatCurrency(promoEval.netTotal)}
              </div>
            </div>
          </div>

          {/* Loyalty Points */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-sm flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-500" />
                <span>نقاط الولاء البسيطة</span>
              </h4>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.loyaltyEnabled}
                  onChange={(e) =>
                    onUpdateState({
                      ...state,
                      loyaltyEnabled: e.target.checked,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                />
                <span>مفعّل</span>
              </label>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 text-center">
              <div className="text-xs text-amber-700 dark:text-amber-300">
                رصيد {defaultLoyaltyAccount.customerName}
              </div>
              <div className="text-3xl font-extrabold font-mono text-amber-800 dark:text-amber-200 mt-1">
                {formatNumber(defaultLoyaltyAccount.pointsBalance)} نقطة
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <input
                  type="number"
                  value={loyaltyInvoiceTotal}
                  onChange={(e) => setLoyaltyInvoiceTotal(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleEarnLoyalty}
                  className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  اكتساب نقاط
                </button>
              </div>
              <div className="space-y-1.5">
                <input
                  type="number"
                  value={loyaltyRedeemPts}
                  onChange={(e) => setLoyaltyRedeemPts(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleRedeemLoyalty}
                  className="w-full py-2 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  استبدال بخصم
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8) Custom Fields, Excel Template, & 1-Click 30 Demo Items */}
      {tab === 'data' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Excel Import Template */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h4 className="font-extrabold text-sm flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                <span>قالب Excel المخصص لنشاط "{activeProfile.shortName}"</span>
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {generateExcelColumnsForProfile(activeProfile).map((col) => (
                  <span
                    key={col}
                    className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  >
                    {col}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل قالب Excel</span>
              </button>
            </div>

            {/* 1-Click Demo Dataset (30 Items) */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h4 className="font-extrabold text-sm flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-600" />
                <span>بيانات تجريبية واقعية (30 {terms.item})</span>
              </h4>
              <p className="text-xs text-slate-500">
                تُحمَّل فقط بضغطة زر وتُحفظ بشكل معزول مع إمكانية حذفها بالكامل دون المساس بالبيانات الفعلية.
                {!isDemoOrTraining && (
                  <span className="block text-amber-600 dark:text-amber-400 font-bold mt-1">
                    تنبيه: يوصى بتفعيل وضع التدريب/التجريبي قبل التحميل.
                  </span>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="load-demo-dataset-btn"
                  onClick={handleLoadDemoDataset}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>تحميل 30 {terms.item} تجريبي</span>
                </button>
                {activeProfileDemoCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearDemoDataset}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>مسح التجريبي ({activeProfileDemoCount})</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Extra Custom Fields */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h4 className="font-extrabold text-sm">حقول إضافية خاصة بهذا المتجر</h4>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={extraFieldLabel}
                onChange={(e) => setExtraFieldLabel(e.target.value)}
                placeholder="مثال: رقم الرف / المنشأ"
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
              />
              <select
                value={extraFieldType}
                onChange={(e) => setExtraFieldType(e.target.value as CustomFieldType)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
              >
                <option value="text">نص</option>
                <option value="number">رقم</option>
                <option value="date">تاريخ</option>
                <option value="boolean">نعم / لا</option>
              </select>
              <button
                type="button"
                onClick={handleAddExtraField}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
            {(activeProfile.customFields.length > 0 || (state.customFieldsExtra || []).length > 0) && (
              <div className="flex flex-wrap gap-2 pt-2">
                {activeProfile.customFields.map((f) => (
                  <span key={f.id} className="text-xs px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {f.label} ({f.type})
                  </span>
                ))}
                {(state.customFieldsExtra || []).map((f) => (
                  <span key={f.id} className="text-xs px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    + {f.label} ({f.type})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Demo Items Preview Table */}
          {activeProfileDemoCount > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    <th className="py-2 px-3">الباركود</th>
                    <th className="py-2 px-3">{terms.item}</th>
                    <th className="py-2 px-3">{terms.category}</th>
                    <th className="py-2 px-3">سعر الشراء</th>
                    <th className="py-2 px-3">سعر البيع</th>
                    <th className="py-2 px-3">{terms.stock}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.demoItems
                    .filter((d) => d.profileId === state.activeProfileId)
                    .slice(0, 15)
                    .map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 px-3 font-mono">{item.barcode}</td>
                        <td className="py-2 px-3 font-bold">{item.name}</td>
                        <td className="py-2 px-3">{item.categoryName}</td>
                        <td className="py-2 px-3 font-mono">{formatCurrency(item.purchasePrice)}</td>
                        <td className="py-2 px-3 font-mono">{formatCurrency(item.sellPrice)}</td>
                        <td className="py-2 px-3 font-mono">{formatNumber(item.stock)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {activeProfileDemoCount > 15 && (
                <div className="p-2.5 text-center text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800">
                  عرض 15 من إجمالي {activeProfileDemoCount} {terms.item} تجريبي.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Admin Amend Scheduled Drug Modal */}
      {amendTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitAmend}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h4 className="font-extrabold text-sm">تعديل قيد دواء مجدول (بصلاحية المدير)</h4>
              <button type="button" onClick={() => setAmendTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={amendBuyer}
              onChange={(e) => setAmendBuyer(e.target.value)}
              placeholder="اسم المشتري"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={amendQty}
                onChange={(e) => setAmendQty(Number(e.target.value) || 1)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                value={amendRx}
                onChange={(e) => setAmendRx(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
            </div>
            <textarea
              required
              rows={2}
              value={amendReason}
              onChange={(e) => setAmendReason(e.target.value)}
              placeholder="سبب التعديل (إلزامي لسجل التدقيق)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAmendTarget(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                توثيق التعديل
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
