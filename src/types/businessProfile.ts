import type { InvoicePaperSize } from './store';
import type { LicensePlan } from './platform';

export type BuiltInBusinessProfileId =
  | 'building'
  | 'supermarket'
  | 'clothing'
  | 'pharmacy'
  | 'electronics'
  | 'automotive'
  | 'stationery'
  | 'furniture'
  | 'cosmetics'
  | 'general';

export type BusinessProfileId = BuiltInBusinessProfileId | (string & {});

export type CustomFieldType = 'text' | 'number' | 'select' | 'date' | 'boolean';

export interface CustomFieldDef {
  id: string;
  key: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  required?: boolean;
  showInSearch?: boolean;
  showInReports?: boolean;
  showInInvoice?: boolean;
  placeholder?: string;
}

export interface BusinessTerminologyMap {
  item: string;
  items: string;
  category: string;
  categories: string;
  customer: string;
  customers: string;
  supplier: string;
  saleInvoice: string;
  purchaseInvoice: string;
  stock: string;
  unit: string;
  pos: string;
}

export type OperationalModuleFlag =
  | 'batchesExpiry'
  | 'variants'
  | 'serials'
  | 'weightedItems'
  | 'pharmacyAlternatives'
  | 'scheduledDrugs'
  | 'promotions'
  | 'loyalty';

export type PosLayoutMode = 'standard' | 'supermarket' | 'clothing' | 'pharmacy';

export interface InvoiceTemplatePreset {
  id: string;
  name: string;
  paperSize: InvoicePaperSize;
  headerText: string;
  footerText: string;
  showBatchExpiry?: boolean;
  showVariantSizeColor?: boolean;
  showSerialNumbers?: boolean;
  showActiveIngredient?: boolean;
  showRetailPriceCap?: boolean;
  showWeighedQty?: boolean;
}

export interface BusinessProfile {
  id: BusinessProfileId;
  name: string;
  shortName: string;
  description: string;
  sectorIcon: string;
  enabled: boolean;
  isBuiltIn?: boolean;
  minPlanTier: LicensePlan;
  terminology: BusinessTerminologyMap;
  customFields: CustomFieldDef[];
  enabledModules: Record<OperationalModuleFlag, boolean>;
  defaultCategories: string[];
  invoicePreset: InvoiceTemplatePreset;
  posLayoutMode: PosLayoutMode;
  legalNotice?: string;
  updatedAt: string;
}

// ==================== Operational Records (Tenant-Isolated) ====================

export interface ProductBatch {
  id: string;
  productId: string;
  productName: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  quantity: number;
  initialQuantity: number;
  unitCost: number;
  receivedAt: string;
  supplierId?: string;
  purchaseInvoiceId?: string;
  status: 'active' | 'expired' | 'disposed';
}

export interface BatchDisposalRecord {
  id: string;
  batchId: string;
  productId: string;
  productName: string;
  batchNumber: string;
  quantity: number;
  unitCost: number;
  totalLoss: number;
  reason: string;
  date: string;
  createdBy: string;
  journalSummary: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  size: string;
  color: string;
  stock: number;
  sellPrice: number;
  purchasePrice: number;
  active: boolean;
}

export interface SerialNumberRecord {
  id: string;
  productId: string;
  productName: string;
  serialNumber: string; // IMEI / Serial
  status: 'in_stock' | 'sold' | 'returned' | 'warranty';
  purchaseDate: string;
  saleDate?: string;
  warrantyMonths: number;
  warrantyEndDate?: string;
  customerName?: string;
  invoiceNumber?: number;
  supplierName?: string;
  notes?: string;
}

export type PromotionType = 'percent' | 'fixed' | 'bogo';

export interface PromotionRule {
  id: string;
  name: string;
  type: PromotionType;
  targetType: 'product' | 'category' | 'all';
  targetId?: string;
  targetName?: string;
  discountValue?: number;
  buyQty?: number;
  getQty?: number;
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface LoyaltyTransaction {
  id: string;
  date: string;
  type: 'earn' | 'redeem';
  points: number;
  amountValue: number;
  invoiceNumber?: number;
  note: string;
}

export interface LoyaltyAccount {
  customerId: string;
  customerName: string;
  pointsBalance: number;
  totalEarned: number;
  totalRedeemed: number;
  history: LoyaltyTransaction[];
}

export interface ScheduledDrugRevision {
  editedAt: string;
  editedBy: string;
  reason: string;
  previousBuyerName: string;
  previousQuantity: number;
  previousPrescriptionNumber: string;
}

export interface ScheduledDrugLogEntry {
  id: string;
  date: string;
  productId: string;
  productName: string;
  batchNumber?: string;
  quantity: number;
  unitPrice: number;
  retailCapPrice?: number;
  buyerName: string;
  buyerPhone?: string;
  prescriptionNumber: string;
  prescriberName?: string;
  cashierName: string;
  notes?: string;
  immutable: true;
  revisions: ScheduledDrugRevision[];
}

export interface AdaptiveDemoItem {
  id: string;
  barcode: string;
  name: string;
  categoryName: string;
  unit: string;
  purchasePrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  customFields: Record<string, string | number | boolean>;
  activeIngredient?: string;
  retailCapPrice?: number;
  isScheduledDrug?: boolean;
  isWeighed?: boolean;
  batchNumber?: string;
  expiryDate?: string;
  variants?: { size: string; color: string; stock: number; barcode: string }[];
  serialSample?: string;
  profileId: BusinessProfileId;
}

export interface TenantAdaptiveState {
  storeId: string;
  activeProfileId: BusinessProfileId;
  customTerminologyOverrides?: Partial<BusinessTerminologyMap>;
  customFieldsExtra?: CustomFieldDef[];
  productCustomFieldValues: Record<string, Record<string, string | number | boolean>>;
  batches: ProductBatch[];
  disposals: BatchDisposalRecord[];
  variants: ProductVariant[];
  serials: SerialNumberRecord[];
  promotions: PromotionRule[];
  loyaltyAccounts: LoyaltyAccount[];
  loyaltyEnabled: boolean;
  loyaltyPointsPerCurrency: number;
  loyaltyPointValue: number;
  scheduledDrugLogs: ScheduledDrugLogEntry[];
  demoItems: AdaptiveDemoItem[];
  updatedAt: string;
}

export interface ModulePlanGate {
  module: OperationalModuleFlag;
  label: string;
  minPlan: LicensePlan;
  description: string;
}
