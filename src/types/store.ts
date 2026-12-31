export type CategoryId =
  | 'plumbing'
  | 'electrical'
  | 'painting'
  | 'hardware'
  | 'carpentry'
  | 'tools';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'salesReturns'
  | 'quotations'
  | 'cashierShifts'
  | 'dailyMovements'
  | 'inventory'
  | 'warehouses'
  | 'stocktake'
  | 'stockAdjustments'
  | 'purchases'
  | 'purchaseOrders'
  | 'purchaseReturns'
  | 'customers'
  | 'receipts'
  | 'disbursements'
  | 'chequesInstallments'
  | 'debtAging'
  | 'treasury'
  | 'profitLoss'
  | 'partners'
  | 'partnerWithdrawals'
  | 'taxes'
  | 'salesAnalytics'
  | 'reports'
  | 'invoices'
  | 'auditLog'
  | 'invoiceDesigner'
  | 'branches'
  | 'journalLedger'
  | 'dataIntegrity'
  | 'projects'
  | 'deliveries'
  | 'priceLists'
  | 'warranties'
  | 'onlineOrders'
  | 'executiveDashboard'
  | 'budgetPlanning'
  | 'profitabilityDeep'
  | 'cashFlowForecast'
  | 'partnerReport'
  | 'userGuide'
  | 'whatsNew'
  | 'openingBalances'
  | 'users'
  | 'settings'
  | 'adaptiveHub'
  | 'ownerPanel';

export type ProductArtwork =
  | 'pvc_pipe'
  | 'wire_coil'
  | 'paint_bucket'
  | 'faucet'
  | 'tape_measure'
  | 'door_hinge'
  | 'socket_switch'
  | 'screw_box'
  | 'paint_roller'
  | 'wood_saw'
  | 'power_drill'
  | 'toolbox_wrench'
  | 'pipe_valve'
  | 'led_bulb'
  | 'wood_plank'
  | 'hammer'
  | 'lock_padlock';

export interface ProductUnitOption {
  id: string;
  name: string;
  conversionFactor: number; // e.g., 12 pieces in a carton -> conversionFactor = 12
  sellPrice?: number;
  wholesalePrice?: number;
  contractorPrice?: number;
  barcode?: string;
}

export interface Product {
  id: string;
  barcode: string;
  name: string;
  category: CategoryId;
  subCategory?: string;
  unit: string;
  purchasePrice: number;
  sellPrice: number; // قطاعي
  wholesalePrice: number; // جملة
  contractorPrice?: number; // مقاول
  units?: ProductUnitOption[];
  stock: number; // stored in base unit
  minStock: number; // حد إعادة الطلب
  location?: string; // مكان التخزين
  imageUrl?: string; // صورة اختيارية
  artwork: ProductArtwork;
  supplierId?: string; // المورد الافتراضي
  warrantyMonths?: number; // مدة الضمان بالشهور (0 = بدون ضمان)
  isFavorite?: boolean; // صنف مفضل سريع لنقطة البيع
  lastPurchaseCost?: number; // آخر تكلفة شراء للمقارنة والتنبيه
  showInCatalog?: boolean; // إظهار الصنف في الكتالوج العام للعملاء (افتراضي: ظاهر)
}

export interface CartItem {
  productId: string;
  barcode: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  baseQuantity?: number;
  sellPrice: number;
  purchasePrice: number;
  quantity: number;
  artwork: ProductArtwork;
}

export type PaymentMethod = 'cash' | 'credit';

export interface Invoice {
  id: string;
  invoiceNumber: number;
  createdAt: string;
  customerId: string | null;
  customerName: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  taxRate?: number;
  taxAmount?: number;
  total: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  remainingAmount: number;
  cashierName: string;
  branchId?: string;
  projectId?: string;
  projectName?: string;
  salespersonId?: string;
  salespersonName?: string;
  deliveryFee?: number;
  notes?: string;
  eInvoiceUuid?: string;
  invoiceTypeCode?: 'B2B' | 'B2C';
  eInvoiceQrPayload?: string;
  customerTaxNumber?: string;
}

export interface HeldInvoice {
  id: string;
  createdAt: string;
  customerId: string | null;
  items: CartItem[];
  discount: number;
  note?: string;
}

export interface Customer {
  id: string;
  name: string;
  type: 'contractor' | 'retail' | 'supplier';
  phone: string;
  address?: string;
  openingBalance: number;
  balance: number; // Positive = owes store (customer) OR store owes supplier
  creditLimit: number;
  lastActivity: string;
  taxNumber?: string;
  commercialRegister?: string;
  nationalId?: string;
  buyerType?: 'B' | 'P' | 'F';
}

export interface PaymentRecord {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  date: string;
  projectId?: string;
  projectName?: string;
  note: string;
}

export interface ReceiptAllocation {
  invoiceId: string;
  invoiceNumber: number;
  allocatedAmount: number;
  invoiceTotal: number;
  remainingAfter: number;
}

export interface ReceiptVoucher {
  id: string;
  receiptNumber: number;
  customerId: string;
  customerName: string;
  amount: number;
  date: string;
  method: 'cash' | 'transfer' | 'cheque';
  allocations: ReceiptAllocation[];
  unallocatedToOpening: number;
  projectId?: string;
  projectName?: string;
  note: string;
  branchId?: string;
  createdBy: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  baseSalary: number;
  commissionRate?: number; // نسبة عمولة المبيعات %
  dailyWorkingHours?: number;
  active: boolean;
}

export interface DisbursementRecord {
  id: string;
  voucherNumber: number;
  kind: 'salary' | 'expense' | 'supplier';
  date: string;
  title: string;
  amount: number;
  employeeId?: string;
  employeeName?: string;
  salaryMonth?: string;
  baseSalary?: number;
  advances?: number;
  deductions?: number;
  bonuses?: number;
  commissionAmount?: number;
  attendanceDeduction?: number;
  absenceDays?: number;
  lateMinutes?: number;
  expenseCategory?: Expense['category'];
  supplierId?: string;
  supplierName?: string;
  expenseId?: string;
  note?: string;
  branchId?: string;
  createdBy: string;
}

export interface Warehouse {
  id: string;
  name: string;
  type: 'main' | 'showroom' | 'branch';
  location: string;
  manager: string;
}

export interface StockTransferItem {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
}

export interface StockTransfer {
  id: string;
  transferNumber: number;
  date: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  items: StockTransferItem[];
  note?: string;
  createdBy: string;
}

export interface StocktakeItem {
  productId: string;
  barcode: string;
  name: string;
  category: CategoryId;
  unit: string;
  bookQty: number;
  countedQty: number;
  diffQty: number;
  unitCost: number;
  diffValue: number;
}

export interface StocktakeSession {
  id: string;
  stocktakeNumber: number;
  date: string;
  warehouseId: string;
  warehouseName: string;
  categoryFilter: 'all' | CategoryId;
  items: StocktakeItem[];
  totalVarianceValue: number;
  status: 'pending' | 'settled';
  settledAt?: string;
  adjustmentId?: string;
  note?: string;
  branchId?: string;
  createdBy: string;
}

export interface StockAdjustmentItem {
  productId: string;
  name: string;
  unit: string;
  bookQty: number;
  adjustedQty: number;
  diffQty: number;
  unitCost: number;
  diffValue: number;
}

export interface StockAdjustment {
  id: string;
  adjustmentNumber: number;
  date: string;
  warehouseId: string;
  warehouseName: string;
  stocktakeId?: string;
  stocktakeNumber?: number;
  reason: string;
  items: StockAdjustmentItem[];
  totalVarianceValue: number;
  createdBy: string;
}

export interface PurchaseItem {
  productId: string;
  barcode: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  baseQuantity?: number;
  quantity: number;
  unitCost: number;
  discount: number;
  lineTotal: number;
}

export interface PurchaseInvoice {
  id: string;
  purchaseNumber: number;
  supplierInvoiceNumber: string;
  supplierId: string;
  supplierName: string;
  date: string;
  additionType: 'new_purchase' | 'replacement';
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  taxRate?: number;
  taxAmount?: number;
  total: number;
  paymentMethod: 'cash' | 'credit' | 'partial';
  paidAmount: number;
  remainingAmount: number;
  notes?: string;
  branchId?: string;
  createdBy: string;
}

export interface PurchaseReturnItem {
  productId: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  baseQuantity?: number;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseReturn {
  id: string;
  returnNumber: number;
  purchaseInvoiceId: string;
  purchaseNumber: number;
  supplierId: string;
  supplierName: string;
  date: string;
  items: PurchaseReturnItem[];
  taxAmount?: number;
  inventoryCostDelta?: number;
  total: number;
  reason: string;
  settlementMethod: 'reduce_balance' | 'cash_refund';
  branchId?: string;
  createdBy: string;
}

export interface SalesReturnItem {
  productId: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  baseQuantity?: number;
  quantity: number;
  unitPrice: number;
  purchasePrice: number;
  lineTotal: number;
}

export interface SalesReturn {
  id: string;
  returnNumber: number;
  invoiceId?: string | null;
  invoiceNumber?: number;
  customerId?: string | null;
  customerName: string;
  date: string;
  items: SalesReturnItem[];
  taxAmount?: number;
  total: number;
  reason: string;
  settlementMethod: 'reduce_balance' | 'cash_refund';
  branchId?: string;
  createdBy: string;
}

export interface QuotationItem {
  productId: string;
  barcode: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  quantity: number;
  sellPrice: number;
  purchasePrice: number;
  lineTotal: number;
}

export interface Quotation {
  id: string;
  quotationNumber: number;
  date: string;
  validDays: number;
  validUntil: string;
  customerId: string | null;
  customerName: string;
  customerPhone?: string;
  items: QuotationItem[];
  subtotal: number;
  discount: number;
  taxRate?: number;
  taxAmount?: number;
  total: number;
  status: 'new' | 'accepted' | 'rejected' | 'expired' | 'converted';
  convertedInvoiceId?: string;
  convertedInvoiceNumber?: number;
  projectId?: string;
  projectName?: string;
  notes?: string;
  createdBy: string;
}

export interface ChequeRecord {
  id: string;
  chequeNumber: string;
  bankName: string;
  direction: 'incoming' | 'outgoing';
  partyId: string | null;
  partyName: string;
  amount: number;
  issueDate: string;
  dueDate: string;
  alertDaysBefore: number;
  status: 'pending' | 'collected' | 'bounced';
  collectedAt?: string;
  notes?: string;
  createdBy: string;
}

export interface InstallmentEntry {
  id: string;
  installmentNo: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  paidAt?: string;
  status: 'pending' | 'paid' | 'overdue';
  note?: string;
}

export interface InstallmentPlan {
  id: string;
  planNumber: number;
  customerId: string;
  customerName: string;
  invoiceId?: string | null;
  invoiceNumber?: number;
  totalAmount: number;
  downPayment: number;
  installmentsCount: number;
  frequency: 'monthly' | 'weekly';
  startDate: string;
  installments: InstallmentEntry[];
  status: 'active' | 'completed';
  notes?: string;
  createdBy: string;
}

export interface PurchaseOrderItem {
  productId: string;
  barcode: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: number;
  date: string;
  expectedDate?: string;
  supplierId: string;
  supplierName: string;
  status: 'draft' | 'sent' | 'partial' | 'received';
  items: PurchaseOrderItem[];
  total: number;
  convertedPurchaseId?: string;
  notes?: string;
  createdBy: string;
}

export interface CashierShift {
  id: string;
  shiftNumber: number;
  cashierName: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  cashSalesTotal: number;
  creditSalesTotal: number;
  cashReturnsTotal: number;
  receiptsCashTotal: number;
  expectedCash: number;
  actualCountedCash?: number;
  difference?: number;
  status: 'open' | 'closed';
  branchId?: string;
  note?: string;
}

export interface PartnerWithdrawal {
  id: string;
  withdrawalNumber: number;
  date: string;
  personType: 'owner' | 'partner';
  partnerId?: string;
  personName: string;
  drawFrom: 'profits' | 'capital';
  amount: number;
  sharesReduced?: number;
  note?: string;
  createdBy: string;
}

export interface TreasuryTransaction {
  id: string;
  date: string;
  type: 'in' | 'out';
  source:
    | 'opening'
    | 'sale'
    | 'sales_return'
    | 'customer_payment'
    | 'cheque'
    | 'installment'
    | 'purchase'
    | 'supplier_payment'
    | 'purchase_return'
    | 'expense'
    | 'salary'
    | 'partner_capital'
    | 'partner_payout'
    | 'partner_withdrawal'
    | 'profit_distribution'
    | 'tax_payment'
    | 'shift_adjustment'
    | 'manual';
  title: string;
  amount: number;
  reference?: string;
  actor: string;
  branchId?: string;
  accountCode?: string;
  notes?: string;
}

export interface DailyClosing {
  id: string;
  date: string;
  expectedBalance: number;
  actualCounted: number;
  difference: number;
  closedBy: string;
  note?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action:
    | 'create'
    | 'update'
    | 'delete'
    | 'sale'
    | 'quotation'
    | 'order'
    | 'shift'
    | 'purchase'
    | 'return'
    | 'payment'
    | 'treasury'
    | 'salary'
    | 'stocktake'
    | 'adjustment'
    | 'transfer'
    | 'partner'
    | 'tax'
    | 'import'
    | 'export';
  entity: string;
  details: string;
}

export interface Expense {
  id: string;
  title: string;
  category: 'rent' | 'utilities' | 'salaries' | 'transport' | 'other';
  amount: number;
  date: string;
  branchId?: string;
  accountCode?: string;
  note?: string;
}

export type PrimaryAccentColor =
  | 'blue'
  | 'emerald'
  | 'indigo'
  | 'teal'
  | 'amber'
  | 'rose';

export interface DepartmentBudgetTarget {
  category: CategoryId;
  salesTarget: number;
  profitTarget: number;
}

export interface ExpenseBudgetLimit {
  category: Expense['category'];
  monthlyLimit: number;
}

export interface BudgetPlanConfig {
  month: string; // YYYY-MM
  departments: DepartmentBudgetTarget[];
  expenseTotalLimit: number;
  expenseCategoryLimits: ExpenseBudgetLimit[];
  alertThresholdPct: number;
  minTreasuryAlertBalance: number;
}

export type ExecutiveWidgetId =
  | 'profit_summary'
  | 'cash_liquidity'
  | 'receivables_payables'
  | 'top_alerts'
  | 'share_price'
  | 'budget_pulse'
  | 'cashflow_risk'
  | 'top_customer';

export interface ExecutiveWidgetConfig {
  id: ExecutiveWidgetId;
  visible: boolean;
  order: number;
}

export interface WhatsAppTemplatesConfig {
  invoice: string;
  quotation: string;
  receipt: string;
  debtReminder: string;
  bulkDebtReminder: string;
}

export type InventoryValuationMethod = 'cost' | 'sell' | 'midpoint';

export interface StoreSettings {
  storeName: string;
  storeSubtitle: string;
  logoUrl?: string;
  phone: string;
  address: string;
  taxNumber: string;
  taxActivityCode?: string;
  branchTaxCode?: string;
  eInvoiceEnabled?: boolean;
  catalogEnabled?: boolean;
  catalogWelcomeNote?: string;
  printerPaperDefault?: InvoicePaperSize;
  whatsappTemplates?: WhatsAppTemplatesConfig;
  whatsappTemplatesEn?: WhatsAppTemplatesConfig;
  budgetPlan?: BudgetPlanConfig;
  executiveWidgets?: ExecutiveWidgetConfig[];
  invoicePrefix: string;
  cashierName: string;
  shiftName: string;
  currency: string;
  defaultMinStock: number;
  vatEnabled: boolean;
  vatRate: number;
  darkMode: boolean;
  primaryAccent?: PrimaryAccentColor;
  defaultAppearance?: {
    fontFamily?: 'Cairo' | 'Tajawal' | 'Almarai' | 'Noto Kufi Arabic' | 'Amiri' | 'system';
    fontScale?: number;
    appScale?: number;
    density?: 'compact' | 'normal' | 'comfortable';
    updatedAt?: string;
  };
  appearanceOverrideDisabledRoles?: UserRole[];
  defaultLanguage?: 'ar' | 'en';
  defaultNumeralSystem?: 'arab' | 'latn';
  defaultCalendarType?: 'gregorian' | 'hijri';
  languageOverrideDisabledRoles?: UserRole[];
  posTouchMode?: boolean;
  onboardingCompleted?: boolean;
  operationMode?: 'demo' | 'live';
  openingStartDate?: string;
  openingBalancesLocked?: boolean;
  openingBalancesLockedAt?: string;
  openingBalancesLockedBy?: string;
  cashOpeningBalance?: number;
  bankOpeningBalance?: number;
  inventoryValuationMethod?: InventoryValuationMethod;
  valuationMidpointPercent?: number;
  goodwillAmount?: number;
  ownerMonthlySalary?: number;
  ownerEmployeeId?: string;
  invoiceFooter: string;
  rememberMeDays?: number;
  rememberMeDisabledRoles?: UserRole[];
  customRoles?: CustomRoleDefinition[];
  roleSpecialPermissions?: Partial<Record<UserRole, SpecialPermissions>>;
  shopCode?: string;
}

export type InvoiceFontFamily = 'Cairo' | 'Tajawal' | 'Amiri' | 'Almarai';
export type InvoicePaperSize = 'a4' | 'a5' | '80mm' | '58mm';
export type InvoiceTemplateDocType = 'invoice' | 'receipt' | 'quotation' | 'shelf_label';

export interface InvoiceColumnsConfig {
  barcode: boolean;
  unit: boolean;
  quantity: boolean;
  price: boolean;
  discount: boolean;
  tax: boolean;
  total: boolean;
}

export type InvoiceHeaderLayout = 'centered' | 'split' | 'banner' | 'compact';
export type InvoiceLogoSize = 'sm' | 'md' | 'lg';

export interface InvoiceHeaderConfig {
  layout?: InvoiceHeaderLayout;
  logoSize?: InvoiceLogoSize;
  showStoreName?: boolean;
  showSubtitle?: boolean;
  showHeaderText?: boolean;
  showAddress?: boolean;
  showPhone?: boolean;
  showTaxNumber?: boolean;
  storeNameOverride?: string;
  subtitleOverride?: string;
  addressOverride?: string;
  phoneOverride?: string;
  taxNumberOverride?: string;
}

export type InvoiceFormFieldArea = 'customer' | 'invoice' | 'totals' | 'notes' | 'footer';

export interface InvoiceFormConfig {
  hidden?: Record<string, boolean>;
  texts?: Partial<Record<'title' | 'titleEn' | 'owner' | 'slogan' | 'manager', string>>;
  customFields?: { id: string; area: InvoiceFormFieldArea; label: string; value: string }[];
  minRows?: number;
}

export interface InvoiceTemplate {
  /** 'form' is the boxed pre-printed style. Missing means the standard design. */
  layoutStyle?: 'standard' | 'form';
  formConfig?: InvoiceFormConfig;
  id: string;
  name: string;
  docType?: InvoiceTemplateDocType;
  fontFamily: InvoiceFontFamily;
  fontSize: number;
  primaryColor: string;
  showLogo: boolean;
  headerText: string;
  footerText: string;
  paperSize: InvoicePaperSize;
  language?: 'ar' | 'en' | 'bilingual';
  headerConfig?: InvoiceHeaderConfig;
  columns: InvoiceColumnsConfig;
  /** Missing means shown. */
  showQrCode?: boolean;
}

export type UserRole = 'admin' | 'accountant' | 'cashier' | 'warehouse';

export type CloudUserRole = UserRole | 'pending';

export interface SpecialPermissions {
  viewCostPrice: boolean;
  viewProfits: boolean;
  maxDiscountPercent: number;
  editSellPrice: boolean;
  deleteInvoice: boolean;
  sellBelowCost: boolean;
  openCashDrawer: boolean;
  allowedReportKeys?: string[];
}

export interface WorkHoursConfig {
  enabled: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  days: number[]; // 0=Sunday .. 6=Saturday
}

export interface CustomRoleDefinition {
  id: string;
  name: string;
  baseRole: UserRole;
  permissions: Partial<Record<NavTab, PagePermission>>;
  specialPermissions: SpecialPermissions;
  rememberMeDisabled?: boolean;
  createdAt?: string;
}

export interface TenantSessionRecord {
  id: string;
  storeId: string;
  uid: string;
  username?: string;
  fullName: string;
  role: UserRole;
  deviceId: string;
  deviceSummary: string;
  userAgent: string;
  startedAt: string;
  lastActiveAt: string;
  active: boolean;
  rememberMe?: boolean;
  terminatedAt?: string;
  terminatedBy?: string;
}

export interface CloudUser {
  uid: string;
  email: string;
  username?: string;
  fullName: string;
  role: CloudUserRole;
  active: boolean;
  photoUrl?: string;
  lastLoginAt?: string;
  tenantId?: string;
  phone?: string;
  allowedBranchIds?: string[];
  allowedWarehouseIds?: string[];
  customRoleId?: string;
  specialPermissions?: Partial<SpecialPermissions>;
  permissionOverrides?: Partial<Record<NavTab, Partial<PagePermission>>>;
  mustChangePassword?: boolean;
  allowedDeviceIds?: string[];
  allowedWorkHours?: WorkHoursConfig;
  rememberMeDisabled?: boolean;
  sessionRevokedBefore?: string;
  deleted?: boolean;
  deletedAt?: string;
  createdByUid?: string;
  createdAtIso?: string;
  uiPreferences?: {
    darkMode?: boolean;
    language?: 'ar' | 'en';
    numeralSystem?: 'arab' | 'latn';
    calendarType?: 'gregorian' | 'hijri';
    fontFamily?: 'Cairo' | 'Tajawal' | 'Almarai' | 'Noto Kufi Arabic' | 'Amiri' | 'system';
    fontScale?: number;
    appScale?: number;
    density?: 'compact' | 'normal' | 'comfortable';
    updatedAt?: string;
  };
}

export interface UserInvite {
  inviteId: string;
  email: string;
  username?: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  invitedBy: string;
}

export interface PagePermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export type RolePermissionsMap = Record<UserRole, Record<NavTab, PagePermission>>;

export interface AppUser {
  id: string;
  username: string;
  password?: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
  email?: string;
  photoUrl?: string;
}

export interface Partner {
  id: string;
  name: string;
  phone?: string;
  entryDate: string;
  paidAmount: number;
  entrySharePrice: number;
  entryValuationMethod?: InventoryValuationMethod;
  entryValuationMidpointPercent?: number;
  entryGoodwillAmount?: number;
  entryCompanyValue?: number;
  entryInventoryValue?: number;
  shares: number;
  distributedProfits: number;
  status: 'active' | 'exited';
  exitDate?: string;
  exitSharePrice?: number;
  exitPayout?: number;
  settlementMethod?: 'treasury' | 'liability';
  notes?: string;
}

export interface ProfitDistributionAllocation {
  partnerId: string;
  partnerName: string;
  shares: number;
  ownershipPercent: number;
  amount: number;
}

export interface ProfitDistribution {
  id: string;
  date: string;
  totalAmount: number;
  ownerAmount: number;
  ownerShares: number;
  ownerPercent: number;
  allocations: ProfitDistributionAllocation[];
  deductFromTreasury: boolean;
  note?: string;
  createdBy: string;
}

export interface SharePricePoint {
  id: string;
  date: string;
  sharePrice: number;
  companyValue: number;
  totalShares: number;
  event: string;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  warehouseId: string;
  location: string;
  phone: string;
  managerName: string;
  treasuryOpeningBalance: number;
  userIds: string[];
  isMain: boolean;
  active: boolean;
  createdAt?: string;
}

export type CoreJournalAccountCode =
  | '1010'
  | '1100'
  | '1200'
  | '2010'
  | '2200'
  | '2300'
  | '3010'
  | '3200'
  | '4010'
  | '4020'
  | '5010'
  | '5100'
  | '5200';

export type JournalAccountCode = string;

export type AccountGroup = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface AccountDefinition {
  code: string;
  name: string;
  group: AccountGroup;
  normalSide: 'debit' | 'credit';
  externalCode?: string;
  isSystem?: boolean;
  active: boolean;
}

export interface JournalLine {
  accountCode: JournalAccountCode;
  accountName: string;
  debit: number;
  credit: number;
  memo?: string;
}

export type JournalSourceType =
  | 'opening'
  | 'sale'
  | 'sales_return'
  | 'purchase'
  | 'purchase_return'
  | 'receipt'
  | 'disbursement'
  | 'expense'
  | 'stock_adjustment'
  | 'partner'
  | 'profit_distribution'
  | 'tax_payment'
  | 'treasury_manual'
  | 'manual';

export interface JournalEntry {
  id: string;
  entryNumber: number;
  date: string;
  sourceType: JournalSourceType;
  sourceId: string;
  branchId?: string;
  description: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  createdBy: string;
}

export interface CustomerProject {
  id: string;
  customerId: string;
  customerName: string;
  name: string;
  location: string;
  status: 'active' | 'completed' | 'paused';
  budget?: number;
  startDate: string;
  notes?: string;
  createdAt: string;
}

export type DeliveryStatus = 'new' | 'in_transit' | 'delivered';

export interface DeliveryOrder {
  id: string;
  deliveryNumber: number;
  invoiceId: string;
  invoiceNumber: number;
  customerId: string | null;
  customerName: string;
  customerPhone?: string;
  address: string;
  driverName: string;
  driverPhone?: string;
  deliveryCost: number;
  recordCostAsExpense?: boolean;
  status: DeliveryStatus;
  scheduledDate: string;
  deliveredAt?: string;
  receiverName?: string;
  signatureDataUrl?: string;
  notes?: string;
  branchId?: string;
  createdAt: string;
  createdBy: string;
}

export interface PriceChangeLog {
  id: string;
  date: string;
  scope: 'category' | 'supplier' | 'all' | 'single' | 'purchase_cost_alert';
  scopeLabel: string;
  mode: 'percent' | 'fixed';
  value: number;
  affectedCount: number;
  summary: string;
  actor: string;
}

export interface CustomerSpecialPrice {
  id: string;
  customerId: string;
  customerName: string;
  productId: string;
  productName: string;
  specialPrice: number;
  updatedAt: string;
  notes?: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'leave';

export interface EmployeeAttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn?: string; // HH:mm
  checkOut?: string; // HH:mm
  lateMinutes?: number;
  note?: string;
}

export interface WarrantyRecord {
  id: string;
  productId: string;
  productName: string;
  invoiceId: string;
  invoiceNumber: number;
  customerId: string | null;
  customerName: string;
  customerPhone?: string;
  supplierId?: string;
  supplierName?: string;
  serialNumber?: string;
  warrantyMonths: number;
  startDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  createdAt: string;
}

export type WarrantyClaimStatus =
  | 'new'
  | 'sent_to_supplier'
  | 'replaced'
  | 'repaired'
  | 'rejected';

export interface WarrantyClaim {
  id: string;
  claimNumber: number;
  warrantyId?: string;
  productId: string;
  productName: string;
  invoiceId?: string;
  invoiceNumber?: number;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  supplierId?: string;
  supplierName?: string;
  issueDescription: string;
  status: WarrantyClaimStatus;
  openedAt: string;
  resolvedAt?: string;
  resolutionNote?: string;
  createdBy: string;
}

export interface PublicCatalogStore {
  storeId: string;
  storeName: string;
  storeSubtitle: string;
  phone: string;
  address: string;
  currency: string;
  vatEnabled: boolean;
  vatRate: number;
  catalogEnabled: boolean;
  catalogWelcomeNote?: string;
  branches: { id: string; name: string; location: string; phone: string }[];
  updatedAt: string;
}

export interface PublicCatalogProduct {
  id: string;
  storeId: string;
  barcode: string;
  name: string;
  category: CategoryId;
  subCategory?: string;
  unit: string;
  sellPrice: number;
  wholesalePrice: number;
  units?: ProductUnitOption[];
  stock: number;
  minStock: number;
  imageUrl?: string;
  artwork: ProductArtwork;
  warrantyMonths?: number;
  showInCatalog: boolean;
}

export type OnlineOrderStatus = 'new' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export interface OnlineOrderItem {
  productId: string;
  barcode: string;
  name: string;
  unit: string;
  conversionFactor?: number;
  sellPrice: number;
  quantity: number;
  artwork: ProductArtwork;
}

export interface OnlineOrder {
  id: string;
  orderNumber: number;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  address: string;
  branchId?: string;
  items: OnlineOrderItem[];
  subtotal: number;
  taxAmount?: number;
  total: number;
  status: OnlineOrderStatus;
  notes?: string;
  convertedInvoiceId?: string;
  convertedInvoiceNumber?: number;
  deliveryId?: string;
  updatedAt?: string;
}

export interface StoreState {
  products: Product[];
  invoices: Invoice[];
  heldInvoices: HeldInvoice[];
  salesReturns: SalesReturn[];
  quotations: Quotation[];
  cheques: ChequeRecord[];
  installmentPlans: InstallmentPlan[];
  purchaseOrders: PurchaseOrder[];
  cashierShifts: CashierShift[];
  partnerWithdrawals: PartnerWithdrawal[];
  customers: Customer[];
  payments: PaymentRecord[];
  receiptVouchers: ReceiptVoucher[];
  employees: Employee[];
  disbursements: DisbursementRecord[];
  warehouses: Warehouse[];
  warehouseStocks: Record<string, Record<string, number>>;
  stockTransfers: StockTransfer[];
  stocktakes: StocktakeSession[];
  stockAdjustments: StockAdjustment[];
  expenses: Expense[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns: PurchaseReturn[];
  branches: Branch[];
  activeBranchId: string;
  journalEntries: JournalEntry[];
  chartOfAccounts?: AccountDefinition[];
  customerProjects: CustomerProject[];
  deliveries: DeliveryOrder[];
  priceChangeLogs: PriceChangeLog[];
  customerSpecialPrices: CustomerSpecialPrice[];
  employeeAttendance: EmployeeAttendanceRecord[];
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaim[];
  onlineOrders?: OnlineOrder[];
  treasuryOpeningBalance: number;
  treasuryTransactions: TreasuryTransaction[];
  dailyClosings: DailyClosing[];
  auditLogs: AuditLogEntry[];
  ownerName: string;
  ownerShares: number;
  ownerDistributedProfits: number;
  partners: Partner[];
  profitDistributions: ProfitDistribution[];
  sharePriceHistory: SharePricePoint[];
  otherLiabilities: number;
  settings: StoreSettings;
  invoiceTemplates: InvoiceTemplate[];
  activeInvoiceTemplateId: string;
  users: AppUser[];
  rolePermissions: RolePermissionsMap;
  nextInvoiceNumber: number;
  nextPurchaseNumber: number;
  nextReturnNumber: number;
  nextSalesReturnNumber: number;
  nextQuotationNumber: number;
  nextPurchaseOrderNumber: number;
  nextShiftNumber: number;
  nextInstallmentPlanNumber: number;
  nextWithdrawalNumber: number;
  nextReceiptNumber: number;
  nextDisbursementNumber: number;
  nextTransferNumber: number;
  nextStocktakeNumber: number;
  nextAdjustmentNumber: number;
  nextJournalNumber: number;
  nextDeliveryNumber?: number;
  nextWarrantyClaimNumber?: number;
  nextOnlineOrderNumber?: number;
  lastSavedAt: string;
}
