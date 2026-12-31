import React from 'react';
import {
  BusinessProfile,
  BusinessProfileId,
  TenantAdaptiveState,
} from '../types/businessProfile';
import {
  LegalAcceptanceRecord,
  LegalDocumentRecord,
  LegalDocumentsMap,
} from '../types/legal';
import {
  MarketingSiteConfig,
  SaaSClientRecord,
  SaaSClientStatus,
  SubscriptionRequestRecord,
} from '../types/marketing';
import { ShieldAlert } from 'lucide-react';
import { tGlobal, type LanguageSettingsPanelProps } from '../i18n';
import { MigrationReport } from '../services/localMigration';
import { SystemErrorLogEntry } from '../services/platformSync';
import {
  ActivationCodeRecord,
  EvaluatedLicenseStatus,
  LicenseConfig,
  LicensePlan,
  OwnerAuditEntry,
  OwnerVaultState,
  PlatformControlState,
  ServerClockState,
} from '../types/platform';
import {
  AccountDefinition,
  AuditLogEntry,
  Branch,
  BudgetPlanConfig,
  CartItem,
  CategoryId,
  ChequeRecord,
  CloudUser,
  CloudUserRole,
  Customer,
  CustomerProject,
  CustomerSpecialPrice,
  CustomRoleDefinition,
  DeliveryOrder,
  Employee,
  EmployeeAttendanceRecord,
  ExecutiveWidgetConfig,
  Expense,
  InstallmentPlan,
  Invoice,
  InvoiceTemplate,
  NavTab,
  OnlineOrderStatus,
  PagePermission,
  PartnerWithdrawal,
  PaymentMethod,
  Product,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  ReceiptAllocation,
  ReceiptVoucher,
  RolePermissionsMap,
  SalesReturn,
  SpecialPermissions,
  StockAdjustment,
  StockTransfer,
  StocktakeSession,
  StoreSettings,
  StoreState,
  TenantSessionRecord,
  TreasuryTransaction,
  UserInvite,
  UserRole,
  Warehouse,
  WarrantyClaim,
  WarrantyRecord,
} from '../types/store';
import { BulkPriceCriteria, BulkPricePreviewRow } from '../utils/phase8';
import { AppEnvironment } from '../utils/appEnvironment';
import { BackupSnapshotRecord } from '../utils/backupHistory';
import { AppErrorLogEntry } from '../utils/errorLogger';
import { AdaptiveHubView } from './AdaptiveHubView';
import { AuditLogView } from './AuditLogView';
import { BranchesView } from './BranchesView';
import { BudgetPlanningView } from './BudgetPlanningView';
import { CashFlowForecastView } from './CashFlowForecastView';
import { CashierShiftsView } from './CashierShiftsView';
import { ChequesInstallmentsView } from './ChequesInstallmentsView';
import { CustomerProjectsView } from './CustomerProjectsView';
import { CustomersView } from './CustomersView';
import { DailyMovementsView } from './DailyMovementsView';
import { DashboardView } from './DashboardView';
import { DataIntegrityView } from './DataIntegrityView';
import { DebtAgingView } from './DebtAgingView';
import { DeepProfitabilityView } from './DeepProfitabilityView';
import { DeliveriesView } from './DeliveriesView';
import { DisbursementsView } from './DisbursementsView';
import { ExecutiveDashboardView } from './ExecutiveDashboardView';
import { InventoryView } from './InventoryView';
import { InvoiceDesignerView } from './InvoiceDesignerView';
import { InvoicesView } from './InvoicesView';
import { JournalTrialBalanceView } from './JournalTrialBalanceView';
import { OnlineOrdersView } from './OnlineOrdersView';
import type { OwnerTabId } from './OwnerPanelView';
import type { OwnerRequestAlertPrefs } from '../utils/ownerRequestAlerts';
const OwnerPanelView = React.lazy(() =>
  import('./OwnerPanelView').then((m) => ({ default: m.OwnerPanelView }))
);
import {
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
} from '../types/phase25';
import { TenantBrandingAuditEntry } from '../types/tenantCustomization';
import { PartnerMonthlyReportView } from './PartnerMonthlyReportView';
import { PartnerWithdrawalsView } from './PartnerWithdrawalsView';
import { PartnersView } from './PartnersView';
import { PosView } from './PosView';
import { PriceListsView } from './PriceListsView';
import { ProfitLossView } from './ProfitLossView';
import { PurchaseOrdersView } from './PurchaseOrdersView';
import { PurchaseReturnsView } from './PurchaseReturnsView';
import { PurchasesView } from './PurchasesView';
import { QuotationsView } from './QuotationsView';
import { ReceiptsView } from './ReceiptsView';
import { ReportsView } from './ReportsView';
import { SalesAnalyticsView } from './SalesAnalyticsView';
import { SalesReturnsView } from './SalesReturnsView';
import { AppearancePanelProps } from './AppearancePanel';
import { SettingsView } from './SettingsView';
import { StockAdjustmentsView } from './StockAdjustmentsView';
import { StocktakeView } from './StocktakeView';
import { TaxesView } from './TaxesView';
import { TreasuryView } from './TreasuryView';
import { UserGuideView } from './UserGuideView';
import { UsersRolesView } from './UsersRolesView';
import { WarehousesView } from './WarehousesView';
import { WarrantiesView } from './WarrantiesView';
import { WhatsNewView } from './WhatsNewView';

export interface AppRouterHandlers {
  handleAddBranch: (payload: Omit<Branch, 'id' | 'createdAt'>) => void;
  handleUpdateBranch: (updated: Branch) => void;
  handleDeleteBranch: (branchId: string) => void;
  handleSelectActiveBranch: (branchId: string) => void;
  handleRebuildJournalEntries: () => void;
  handleRepairIntegrity: () => void;
  handleUpdateOnlineOrderStatus: (orderId: string, status: OnlineOrderStatus) => void;
  handleConvertOnlineOrderToInvoice: (params: {
    orderId: string;
    paymentMethod: PaymentMethod;
    createDelivery: boolean;
    driverName: string;
    deliveryCost: number;
  }) => void;
  handleToggleProductCatalogVisibility: (productId: string, visible: boolean) => void;
  handleBulkCatalogVisibility: (visible: boolean) => void;
  handleSyncPublicCatalog: () => Promise<void>;
  handleSaveChartOfAccounts: (accounts: AccountDefinition[]) => void;
  handleAddManualJournalEntry: (payload: {
    date: string;
    description: string;
    lines: Array<{ accountCode: string; debit: number; credit: number; memo?: string }>;
  }) => void;
  handleAddProduct: (prod: Omit<Product, 'id'>) => Product;
  handleUpdateProduct: (updated: Product) => void;
  handleDeleteProduct: (id: string) => void;
  handleAdjustStock: (id: string, newStock: number) => void;
  handleCompleteSale: (payload: {
    items: CartItem[];
    customerId: string | null;
    customerName: string;
    discount: number;
    taxRate: number;
    taxAmount: number;
    paymentMethod: PaymentMethod;
    paidAmount: number;
    projectId?: string;
    projectName?: string;
    salespersonId?: string;
    salespersonName?: string;
  }) => void;
  handleHoldInvoice: (payload: {
    items: CartItem[];
    customerId: string | null;
    discount: number;
  }) => void;
  handleDeleteHeldInvoice: (id: string) => void;
  handleAddCustomer: (cust: Omit<Customer, 'id' | 'lastActivity'>) => string;
  handleUpdateCustomer: (updated: Customer) => void;
  handleDeleteCustomer: (id: string) => void;
  handleCollectPayment: (customerId: string, rawAmount: number, note: string) => void;
  handleCreateReceipt: (payload: {
    customerId: string;
    amount: number;
    date: string;
    method: ReceiptVoucher['method'];
    allocations: ReceiptAllocation[];
    unallocatedToOpening: number;
    projectId?: string;
    projectName?: string;
    note: string;
  }) => void;
  handleDeleteReceipt: (id: string) => void;
  handleAddEmployee: (emp: Omit<Employee, 'id'>) => void;
  handleUpdateEmployee: (updated: Employee) => void;
  handleDeleteEmployee: (id: string) => void;
  handleCreateSalaryDisbursement: (payload: {
    employeeId: string;
    salaryMonth: string;
    baseSalary: number;
    advances: number;
    deductions: number;
    bonuses: number;
    commissionAmount?: number;
    attendanceDeduction?: number;
    absenceDays?: number;
    lateMinutes?: number;
    date: string;
    note: string;
  }) => void;
  handleCreateOtherDisbursement: (payload: {
    kind: 'expense' | 'supplier';
    title: string;
    amount: number;
    expenseCategory?: Expense['category'];
    supplierId?: string;
    date: string;
    note: string;
  }) => void;
  handleDeleteDisbursement: (id: string) => void;
  handleAddWarehouse: (w: Omit<Warehouse, 'id'>) => void;
  handleUpdateWarehouse: (updated: Warehouse) => void;
  handleDeleteWarehouse: (id: string) => void;
  handleCreateTransfer: (
    payload: Omit<StockTransfer, 'id' | 'transferNumber' | 'createdBy'>
  ) => void;
  handleDeleteTransfer: (id: string) => void;
  handleSaveStocktake: (
    payload: Omit<StocktakeSession, 'id' | 'stocktakeNumber' | 'createdBy' | 'status'>
  ) => string;
  handleDeleteStocktake: (id: string) => void;
  handleCreateAdjustment: (
    payload: Omit<StockAdjustment, 'id' | 'adjustmentNumber' | 'createdBy'>
  ) => void;
  handleDeleteAdjustment: (id: string) => void;
  handleCreatePurchase: (
    payload: Omit<PurchaseInvoice, 'id' | 'purchaseNumber' | 'createdBy'>
  ) => void;
  handleDeletePurchase: (id: string) => void;
  handleCreatePurchaseReturn: (
    payload: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'createdBy'>
  ) => void;
  handleDeletePurchaseReturn: (id: string) => void;
  handleAddExpense: (expense: Omit<Expense, 'id'>) => void;
  handleDeleteExpense: (id: string) => void;
  handleSettleInvoice: (invoiceId: string) => void;
  handleUpdateOpeningBalance: (amount: number) => void;
  handleAddManualTransaction: (
    tx: Omit<TreasuryTransaction, 'id' | 'actor' | 'date'>
  ) => void;
  handleDeleteTreasuryTx: (id: string) => void;
  handleCloseDay: (actualCounted: number, note: string) => void;
  handleUpdateSettings: (nextSettings: StoreSettings, nextInvoiceNumber?: number) => void;
  handleRollbackBranding?: (entry: TenantBrandingAuditEntry) => void;
  handleSaveInvoiceTemplate: (template: InvoiceTemplate) => void;
  handleDeleteInvoiceTemplate: (id: string) => void;
  handleSetDefaultInvoiceTemplate: (id: string) => void;
  handleUpdateCloudUser: (
    uid: string,
    updates: { fullName: string; username?: string; role: CloudUserRole; active: boolean }
  ) => void;
  handleCloudUserCreated?: (user: CloudUser) => void;
  handleCloudUserPatched?: (uid: string, patch: Partial<CloudUser>) => void;
  handleDeleteCloudUser: (uid: string) => void;
  handleUpsertUserInvite: (payload: {
    email: string;
    username?: string;
    fullName: string;
    role: UserRole;
  }) => Promise<void>;
  handleDeleteUserInvite: (inviteId: string) => Promise<void>;
  handleUpdateRolePermissions: (next: RolePermissionsMap) => void;
  handleImportState: (imported: StoreState) => void;
  handleResetDefaults: () => void;
  handleClearAllData?: () => void;
  handleMigrateLocalFromSettings: () => Promise<MigrationReport | null>;
  handleAddPartner: (payload: {
    name: string;
    phone: string;
    entryDate: string;
    paidAmount: number;
    depositToTreasury: boolean;
    notes: string;
  }) => void;
  handleDistributeProfits: (payload: {
    totalAmount: number;
    date: string;
    deductFromTreasury: boolean;
    note: string;
  }) => void;
  handleExitPartner: (payload: {
    partnerId: string;
    exitDate: string;
    settlementMethod: 'treasury' | 'liability';
    note: string;
  }) => void;
  handleDeletePartner: (id: string) => void;
  handleUpdateOwnerConfig: (payload: {
    ownerName: string;
    ownerShares: number;
    otherLiabilities: number;
    inventoryValuationMethod?: 'cost' | 'sell' | 'midpoint';
    valuationMidpointPercent?: number;
    goodwillAmount?: number;
    ownerMonthlySalary?: number;
    ownerEmployeeId?: string;
  }) => void;
  handleRecordShareSnapshot: (eventLabel: string) => void;
  handleUpdateTaxSettings: (vatEnabled: boolean, vatRate: number) => void;
  handleRecordTaxPayment: (amount: number, date: string, note: string) => void;
  handleCreateSalesReturn: (
    payload: Omit<SalesReturn, 'id' | 'returnNumber' | 'createdBy'>
  ) => void;
  handleDeleteSalesReturn: (id: string) => void;
  handleSaveQuotation: (
    payload: Omit<Quotation, 'id' | 'quotationNumber' | 'createdBy'>,
    existingId?: string
  ) => void;
  handleUpdateQuotationStatus: (id: string, status: Quotation['status']) => void;
  handleConvertQuotationToInvoice: (
    id: string,
    paymentMethod: 'cash' | 'credit'
  ) => void;
  handleDeleteQuotation: (id: string) => void;
  handleAddCheque: (payload: Omit<ChequeRecord, 'id' | 'createdBy'>) => void;
  handleCollectCheque: (chequeId: string) => void;
  handleBounceCheque: (chequeId: string) => void;
  handleDeleteCheque: (chequeId: string) => void;
  handleCreateInstallmentPlan: (
    payload: Omit<InstallmentPlan, 'id' | 'planNumber' | 'createdBy'>
  ) => void;
  handlePayInstallment: (planId: string, installmentId: string, amount: number) => void;
  handleDeleteInstallmentPlan: (planId: string) => void;
  handleCreatePurchaseOrder: (
    payload: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'createdBy'>
  ) => void;
  handleUpdatePurchaseOrderStatus: (id: string, status: PurchaseOrder['status']) => void;
  handleConvertPoToPurchase: (
    orderId: string,
    paymentMethod: 'cash' | 'credit' | 'partial',
    paidAmount: number
  ) => void;
  handleDeletePurchaseOrder: (id: string) => void;
  handleOpenShift: (openingCash: number, note: string) => void;
  handleCloseShift: (
    shiftId: string,
    actualCountedCash: number,
    adjustTreasury: boolean,
    note: string
  ) => void;
  handleDeleteShift: (id: string) => void;
  handleCreatePartnerWithdrawal: (
    payload: Omit<PartnerWithdrawal, 'id' | 'withdrawalNumber' | 'createdBy'>
  ) => void;
  handleDeletePartnerWithdrawal: (id: string) => void;
  handleAddProject: (payload: Omit<CustomerProject, 'id' | 'createdAt'>) => void;
  handleUpdateProject: (updated: CustomerProject) => void;
  handleDeleteProject: (id: string) => void;
  handleCollectProjectPayment: (
    customerId: string,
    projectId: string,
    rawAmount: number,
    note: string
  ) => void;
  handleCreateDelivery: (
    payload: Omit<DeliveryOrder, 'id' | 'deliveryNumber' | 'createdAt' | 'createdBy'>
  ) => void;
  handleUpdateDelivery: (updated: DeliveryOrder) => void;
  handleDeleteDelivery: (id: string) => void;
  handleApplyBulkPriceUpdate: (
    criteria: BulkPriceCriteria,
    rows: BulkPricePreviewRow[]
  ) => void;
  handleSaveSpecialPrice: (
    payload: Omit<CustomerSpecialPrice, 'id' | 'updatedAt'>
  ) => void;
  handleDeleteSpecialPrice: (id: string) => void;
  handleUpdateProductSellPrice: (productId: string, newSellPrice: number) => void;
  handleToggleFavoriteProduct: (product: Product) => void;
  handleToggleTouchMode: (enabled: boolean) => void;
  handleSaveAttendance: (record: Omit<EmployeeAttendanceRecord, 'id'>) => void;
  handleDeleteAttendance: (id: string) => void;
  handleAddWarranty: (payload: Omit<WarrantyRecord, 'id' | 'createdAt'>) => void;
  handleUpdateWarranty: (updated: WarrantyRecord) => void;
  handleCreateClaim: (
    payload: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'openedAt' | 'createdBy'>
  ) => void;
  handleUpdateClaim: (updated: WarrantyClaim) => void;
  handleDeleteClaim: (id: string) => void;
  handleSaveBudgetPlan: (plan: BudgetPlanConfig) => void;
  handleSaveMinTreasuryAlert: (minBalance: number) => void;
  handleSaveExecutiveWidgets: (widgets: ExecutiveWidgetConfig[]) => void;
}

interface AppRouterProps {
  activeTab: NavTab;
  store: StoreState;
  branchSlice: Pick<
    StoreState,
    'products' | 'invoices' | 'purchaseInvoices' | 'treasuryTransactions' | 'expenses' | 'treasuryOpeningBalance'
  >;
  cloudUsers: CloudUser[];
  userInvites: UserInvite[];
  currentUser: {
    id: string;
    fullName: string;
    role: UserRole;
    email?: string;
  };
  userPermissions?: Record<NavTab, PagePermission>;
  specialPermissions?: SpecialPermissions;
  tenantSessions?: TenantSessionRecord[];
  currentDeviceId?: string;
  storeId?: string;
  ownerMaxRememberMeDays?: number;
  onUpdateSecuritySettings?: (updates: {
    roleSpecialPermissions?: Partial<Record<UserRole, SpecialPermissions>>;
    customRoles?: CustomRoleDefinition[];
    rememberMeDays?: number;
    rememberMeDisabledRoles?: UserRole[];
  }) => void;
  suppliers: Customer[];
  globalSearch: string;
  posCategory: 'all' | CategoryId;
  inventoryInitialFilter: 'all' | 'low' | 'out';
  inventoryOpenNewNonce?: number;
  customersInitialTab?: 'customers' | 'suppliers';
  customersTabNonce?: number;
  settingsFocusSection?: 'general' | 'backup' | 'appearance';
  appearancePanelProps?: Omit<AppearancePanelProps, 'variant' | 'onClose'>;
  languagePanelProps?: LanguageSettingsPanelProps;
  settingsFocusNonce?: number;
  pendingAdjustmentStocktakeId: string | null;
  projectsFilterCustomerId: string | null;
  pendingDeliveryInvoiceId: string | null;
  treasuryBalance: number;
  hasLocalBackup: boolean;
  canAccess: (tab: NavTab, action?: keyof PagePermission) => boolean;
  onSelectNav: (tab: NavTab) => void;
  onSelectCategoryForPOS: (cat: CategoryId) => void;
  onSelectLowStockInventory: () => void;
  onGoToAdjustmentFromStocktake: (stocktakeId: string) => void;
  onOpenCustomerProjects: (customerId: string) => void;
  onCreateDeliveryForInvoice: (inv: Invoice) => void;
  onPreviewInvoice: (inv: Invoice) => void;
  onReplayOnboarding: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
  activeEnv: AppEnvironment;
  trainingMode: boolean;
  backupHistory: BackupSnapshotRecord[];
  errorLogs: AppErrorLogEntry[];
  onSwitchEnvironment: (env: AppEnvironment) => void;
  onCreateManualBackup: (note?: string) => void;
  onRestoreBackupSnapshot: (record: BackupSnapshotRecord) => void;
  onDeleteBackupSnapshot: (id: string) => void;
  onClearErrorLogs: () => void;
  onToggleTrainingMode: (enable: boolean) => void;
  onResetTrainingSandbox: () => void;
  isOwnerSuperAdmin: boolean;
  platformControl: PlatformControlState;
  ownerVault: OwnerVaultState;
  ownerAuditLogs: OwnerAuditEntry[];
  licenseStatus: EvaluatedLicenseStatus;
  effectiveLicenseConfig?: LicenseConfig;
  licenseStatusLoading?: boolean;
  licensePlanLabel?: string;
  hasVerifiedClientLicense?: boolean;
  clockState: ServerClockState;
  trustedNowMs: number;
  platformErrorLogs: SystemErrorLogEntry[];
  onSavePlatformControl: (
    next: PlatformControlState,
    auditAction: string,
    auditTarget: string,
    auditDetails: string
  ) => Promise<void>;
  onChangeOwnerPassword: (payload: {
    currentPassword: string;
    newUsername?: string;
    newPassword?: string;
    confirmPassword?: string;
  }) => Promise<{ ok: boolean; errorMessage?: string }>;
  onGenerateActivationCode: (payload: {
    durationDays: number;
    plan: Exclude<LicensePlan, 'lifetime'>;
    expiresAt?: string;
  }) => Promise<{ plainCode: string; record: ActivationCodeRecord }>;
  onRedeemActivationCode: (
    code: string
  ) => Promise<{ ok: boolean; errorMessage?: string; addedDays?: number }>;
  onClearPlatformErrorLogs: () => void;
  onExportFullBackup: () => void;
  onImportFullBackup: (file: File) => void;
  onClearDemoData: () => void;
  subscriptionRequests?: SubscriptionRequestRecord[];
  platformClients?: SaaSClientRecord[];
  marketingSiteConfig?: MarketingSiteConfig;
  onUpdateSubscriptionRequest?: (
    requestId: string,
    updates: Partial<Pick<SubscriptionRequestRecord, 'status' | 'ownerNotes' | 'convertedClientId'>>
  ) => Promise<void>;
  onDeleteSubscriptionRequest?: (requestId: string) => Promise<void>;
  onConvertRequestToClient?: (
    request: SubscriptionRequestRecord,
    options: {
      trialDays: number;
      licensePlan: LicensePlan;
      maxUsers: number;
      maxBranches: number;
      status: SaaSClientStatus;
      businessProfileId?: string;
      startEmpty?: boolean;
      password?: string;
    }
  ) => Promise<void>;
  onSaveMarketingSiteConfig?: (next: MarketingSiteConfig) => Promise<MarketingSiteConfig>;
  onOpenPublicSite?: () => void;
  legalDocuments?: LegalDocumentsMap;
  legalAcceptances?: LegalAcceptanceRecord[];
  onSaveLegalDocument?: (next: LegalDocumentRecord) => Promise<void>;
  businessProfiles?: BusinessProfile[];
  tenantAdaptiveState?: TenantAdaptiveState;
  onUpdateTenantAdaptiveState?: (next: TenantAdaptiveState) => void;
  onSaveBusinessProfiles?: (next: BusinessProfile[]) => Promise<void>;
  onSelectTenantProfile?: (profileId: BusinessProfileId) => void;
  onUpdateClientProfile?: (client: SaaSClientRecord, businessProfileId: string) => Promise<void>;
  lifecycleData?: TenantLifecycleData;
  onUpdateLifecycleData?: (next: TenantLifecycleData) => void;
  onExecuteTenantReset?: (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => Promise<void>;
  onRestoreTenantBackup?: (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => Promise<void>;
  onAppendOwnerAudit?: (action: string, target: string, details: string) => Promise<void>;
  onAddDirectClient?: (payload: {
    storeName: string;
    contactName: string;
    phone: string;
    email: string;
    password?: string;
    governorate: string;
    activity: string;
    trialDays: number;
    licensePlan: LicensePlan;
    maxUsers: number;
    maxBranches: number;
    status: SaaSClientStatus;
    businessProfileId: string;
    startEmpty: boolean;
  }) => Promise<SaaSClientRecord | null>;
  handlers: AppRouterHandlers;
  requestAlertPrefs?: OwnerRequestAlertPrefs;
  onChangeRequestAlertPrefs?: (next: OwnerRequestAlertPrefs) => void;
  onTestRequestAlert?: () => void;
  requestNavCommand?: {
    tab: OwnerTabId;
    requestId?: string | null;
    nonce: number;
  } | null;
  onClearRequestNavCommand?: () => void;
}

export const AppRouter: React.FC<AppRouterProps> = ({
  activeTab,
  store,
  branchSlice,
  cloudUsers,
  userInvites,
  currentUser,
  userPermissions,
  specialPermissions,
  tenantSessions,
  currentDeviceId,
  storeId,
  ownerMaxRememberMeDays,
  onUpdateSecuritySettings,
  suppliers,
  globalSearch,
  posCategory,
  inventoryInitialFilter,
  inventoryOpenNewNonce = 0,
  customersInitialTab = 'customers',
  customersTabNonce = 0,
  settingsFocusSection = 'general',
  appearancePanelProps,
  languagePanelProps,
  settingsFocusNonce = 0,
  pendingAdjustmentStocktakeId,
  projectsFilterCustomerId,
  pendingDeliveryInvoiceId,
  treasuryBalance,
  hasLocalBackup,
  canAccess,
  onSelectNav,
  onSelectCategoryForPOS,
  onSelectLowStockInventory,
  onGoToAdjustmentFromStocktake,
  onOpenCustomerProjects,
  onCreateDeliveryForInvoice,
  onPreviewInvoice,
  onReplayOnboarding,
  onNotify,
  onLogAction,
  activeEnv,
  trainingMode,
  backupHistory,
  errorLogs,
  onSwitchEnvironment,
  onCreateManualBackup,
  onRestoreBackupSnapshot,
  onDeleteBackupSnapshot,
  onClearErrorLogs,
  onToggleTrainingMode,
  onResetTrainingSandbox,
  isOwnerSuperAdmin,
  platformControl,
  ownerVault,
  ownerAuditLogs,
  licenseStatus,
  effectiveLicenseConfig,
  licenseStatusLoading = false,
  licensePlanLabel,
  hasVerifiedClientLicense = true,
  clockState,
  trustedNowMs,
  platformErrorLogs,
  onSavePlatformControl,
  onChangeOwnerPassword,
  onGenerateActivationCode,
  onRedeemActivationCode,
  onClearPlatformErrorLogs,
  onExportFullBackup,
  onImportFullBackup,
  onClearDemoData,
  subscriptionRequests,
  platformClients,
  marketingSiteConfig,
  onUpdateSubscriptionRequest,
  onDeleteSubscriptionRequest,
  onConvertRequestToClient,
  onSaveMarketingSiteConfig,
  onOpenPublicSite,
  legalDocuments,
  legalAcceptances,
  onSaveLegalDocument,
  businessProfiles = [],
  tenantAdaptiveState,
  onUpdateTenantAdaptiveState,
  onSaveBusinessProfiles,
  onSelectTenantProfile,
  onUpdateClientProfile,
  lifecycleData,
  onUpdateLifecycleData,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendOwnerAudit,
  onAddDirectClient,
  handlers,
  requestAlertPrefs,
  onChangeRequestAlertPrefs,
  onTestRequestAlert,
  requestNavCommand,
  onClearRequestNavCommand,
}) => {
  const canViewCost = specialPermissions
    ? specialPermissions.viewCostPrice
    : currentUser.role !== 'cashier';
  const canViewProfits = specialPermissions
    ? specialPermissions.viewProfits
    : currentUser.role !== 'cashier';

  const isProfitBlockedTab =
    !canViewProfits &&
    (activeTab === 'profitLoss' ||
      activeTab === 'profitabilityDeep' ||
      activeTab === 'salesAnalytics');

  if (!canAccess(activeTab, 'view') || isProfitBlockedTab) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900">
            {tGlobal('appRouter.unauthorizedTitle')}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {tGlobal('appRouter.unauthorizedDesc')}
          </p>
        </div>
      </div>
    );
  }

  switch (activeTab) {
    case 'dashboard':
      return (
        <div className="h-full overflow-y-auto desktop-scroll pl-1">
          <DashboardView
            products={branchSlice.products}
            invoices={branchSlice.invoices}
            salesReturns={store.salesReturns}
            purchaseInvoices={branchSlice.purchaseInvoices}
            purchaseReturns={store.purchaseReturns}
            stockAdjustments={store.stockAdjustments}
            customers={store.customers}
            expenses={branchSlice.expenses}
            treasuryOpeningBalance={branchSlice.treasuryOpeningBalance}
            treasuryTransactions={branchSlice.treasuryTransactions}
            ownerShares={store.ownerShares}
            partners={store.partners}
            otherLiabilities={store.otherLiabilities}
            valuationMethod={store.settings.inventoryValuationMethod}
            valuationMidpointPercent={store.settings.valuationMidpointPercent}
            goodwillAmount={store.settings.goodwillAmount}
            currency={store.settings.currency}
            searchQuery={globalSearch}
            permissions={userPermissions}
            onNavigate={onSelectNav}
            onSelectCategoryForPOS={onSelectCategoryForPOS}
            onSelectLowStockInventory={onSelectLowStockInventory}
            onViewInvoice={onPreviewInvoice}
          />
        </div>
      );

    case 'executiveDashboard':
      return (
        <ExecutiveDashboardView
          store={store}
          branchName={
            store.branches?.find((b) => b.id === store.activeBranchId)?.name ||
            tGlobal('appRouter.allBranches')
          }
          canEdit={canAccess('executiveDashboard', 'edit')}
          onSaveWidgets={handlers.handleSaveExecutiveWidgets}
          onNavigate={onSelectNav}
        />
      );

    case 'pos':
      return (
        <PosView
          products={store.products}
          customers={store.customers}
          heldInvoices={store.heldInvoices}
          nextInvoiceNumber={store.nextInvoiceNumber}
          currency={store.settings.currency}
          vatEnabled={store.settings.vatEnabled}
          vatRate={store.settings.vatRate}
          initialCategory={posCategory}
          customerProjects={store.customerProjects}
          customerSpecialPrices={store.customerSpecialPrices}
          employees={store.employees}
          posTouchMode={Boolean(store.settings.posTouchMode)}
          canEditSellPrice={specialPermissions?.editSellPrice ?? true}
          maxDiscountPercent={specialPermissions?.maxDiscountPercent ?? 100}
          canSellBelowCost={specialPermissions?.sellBelowCost ?? (currentUser.role === 'admin')}
          onToggleTouchMode={handlers.handleToggleTouchMode}
          onToggleFavoriteProduct={handlers.handleToggleFavoriteProduct}
          onCompleteSale={handlers.handleCompleteSale}
          onAddCustomer={handlers.handleAddCustomer}
          onHoldInvoice={handlers.handleHoldInvoice}
          onDeleteHeldInvoice={handlers.handleDeleteHeldInvoice}
        />
      );

    case 'salesReturns':
      return (
        <SalesReturnsView
          products={store.products}
          customers={store.customers}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          nextSalesReturnNumber={store.nextSalesReturnNumber}
          settings={store.settings}
          onCreateSalesReturn={handlers.handleCreateSalesReturn}
          onDeleteSalesReturn={handlers.handleDeleteSalesReturn}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'quotations':
      return (
        <QuotationsView
          products={store.products}
          customers={store.customers}
          quotations={store.quotations}
          nextQuotationNumber={store.nextQuotationNumber}
          settings={store.settings}
          customerProjects={store.customerProjects}
          customerSpecialPrices={store.customerSpecialPrices}
          onSaveQuotation={handlers.handleSaveQuotation}
          onUpdateQuotationStatus={handlers.handleUpdateQuotationStatus}
          onConvertQuotationToInvoice={handlers.handleConvertQuotationToInvoice}
          onDeleteQuotation={handlers.handleDeleteQuotation}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'cashierShifts':
      return (
        <CashierShiftsView
          shifts={store.cashierShifts}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          receiptVouchers={store.receiptVouchers}
          currentUserName={currentUser.fullName}
          nextShiftNumber={store.nextShiftNumber}
          settings={store.settings}
          onOpenShift={handlers.handleOpenShift}
          onCloseShift={handlers.handleCloseShift}
          onDeleteShift={handlers.handleDeleteShift}
          canOpenCashDrawer={specialPermissions?.openCashDrawer ?? true}
          canDeleteShift={specialPermissions?.deleteInvoice ?? (currentUser.role === 'admin')}
          onNotify={onNotify}
        />
      );

    case 'dailyMovements':
      return (
        <DailyMovementsView
          invoices={store.invoices}
          purchaseInvoices={store.purchaseInvoices}
          receiptVouchers={store.receiptVouchers}
          disbursements={store.disbursements}
          purchaseReturns={store.purchaseReturns}
          stockTransfers={store.stockTransfers}
          stockAdjustments={store.stockAdjustments}
          settings={store.settings}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'inventory':
      return (
        <InventoryView
          products={store.products}
          suppliers={suppliers}
          storeName={store.settings.storeName}
          currency={store.settings.currency}
          defaultMinStock={store.settings.defaultMinStock}
          initialStockFilter={inventoryInitialFilter}
          openNewProductNonce={inventoryOpenNewNonce}
          canViewCost={canViewCost}
          onAddProduct={handlers.handleAddProduct}
          onUpdateProduct={handlers.handleUpdateProduct}
          onDeleteProduct={handlers.handleDeleteProduct}
          onAdjustStock={handlers.handleAdjustStock}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'priceLists':
      return (
        <PriceListsView
          products={store.products}
          suppliers={suppliers}
          customers={store.customers}
          purchaseInvoices={store.purchaseInvoices}
          priceChangeLogs={store.priceChangeLogs || []}
          customerSpecialPrices={store.customerSpecialPrices || []}
          settings={store.settings}
          canViewCost={canViewCost}
          onApplyBulkPriceUpdate={handlers.handleApplyBulkPriceUpdate}
          onSaveSpecialPrice={handlers.handleSaveSpecialPrice}
          onDeleteSpecialPrice={handlers.handleDeleteSpecialPrice}
          onUpdateProductSellPrice={handlers.handleUpdateProductSellPrice}
          onNotify={onNotify}
        />
      );

    case 'warehouses':
      return (
        <WarehousesView
          products={store.products}
          warehouses={store.warehouses}
          warehouseStocks={store.warehouseStocks}
          transfers={store.stockTransfers}
          nextTransferNumber={store.nextTransferNumber}
          settings={store.settings}
          onAddWarehouse={handlers.handleAddWarehouse}
          onUpdateWarehouse={handlers.handleUpdateWarehouse}
          onDeleteWarehouse={handlers.handleDeleteWarehouse}
          onCreateTransfer={handlers.handleCreateTransfer}
          onDeleteTransfer={handlers.handleDeleteTransfer}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'stocktake':
      return (
        <StocktakeView
          products={store.products}
          warehouses={store.warehouses}
          warehouseStocks={store.warehouseStocks}
          stocktakes={store.stocktakes}
          nextStocktakeNumber={store.nextStocktakeNumber}
          settings={store.settings}
          onSaveStocktake={handlers.handleSaveStocktake}
          onDeleteStocktake={handlers.handleDeleteStocktake}
          onGoToAdjustment={onGoToAdjustmentFromStocktake}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'stockAdjustments':
      return (
        <StockAdjustmentsView
          products={store.products}
          warehouses={store.warehouses}
          warehouseStocks={store.warehouseStocks}
          stocktakes={store.stocktakes}
          adjustments={store.stockAdjustments}
          nextAdjustmentNumber={store.nextAdjustmentNumber}
          initialStocktakeId={pendingAdjustmentStocktakeId}
          settings={store.settings}
          onCreateAdjustment={handlers.handleCreateAdjustment}
          onDeleteAdjustment={handlers.handleDeleteAdjustment}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'purchases':
      return (
        <PurchasesView
          products={store.products}
          suppliers={suppliers}
          purchaseInvoices={store.purchaseInvoices}
          nextPurchaseNumber={store.nextPurchaseNumber}
          settings={store.settings}
          onCreatePurchase={handlers.handleCreatePurchase}
          onDeletePurchase={handlers.handleDeletePurchase}
          onQuickAddProduct={handlers.handleAddProduct}
          onUpdateProductSellPrice={handlers.handleUpdateProductSellPrice}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'purchaseOrders':
      return (
        <PurchaseOrdersView
          products={store.products}
          customers={store.customers}
          purchaseOrders={store.purchaseOrders}
          nextPurchaseOrderNumber={store.nextPurchaseOrderNumber}
          settings={store.settings}
          onCreatePurchaseOrder={handlers.handleCreatePurchaseOrder}
          onUpdateStatus={handlers.handleUpdatePurchaseOrderStatus}
          onConvertToPurchase={handlers.handleConvertPoToPurchase}
          onDeletePurchaseOrder={handlers.handleDeletePurchaseOrder}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'purchaseReturns':
      return (
        <PurchaseReturnsView
          products={store.products}
          suppliers={suppliers}
          purchaseInvoices={store.purchaseInvoices}
          purchaseReturns={store.purchaseReturns}
          nextReturnNumber={store.nextReturnNumber}
          settings={store.settings}
          onCreatePurchaseReturn={handlers.handleCreatePurchaseReturn}
          onDeletePurchaseReturn={handlers.handleDeletePurchaseReturn}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'receipts':
      return (
        <ReceiptsView
          customers={store.customers}
          invoices={store.invoices}
          receipts={store.receiptVouchers}
          customerProjects={store.customerProjects}
          nextReceiptNumber={store.nextReceiptNumber}
          settings={store.settings}
          onCreateReceipt={handlers.handleCreateReceipt}
          onDeleteReceipt={handlers.handleDeleteReceipt}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'disbursements':
      return (
        <DisbursementsView
          employees={store.employees}
          suppliers={suppliers}
          disbursements={store.disbursements}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          employeeAttendance={store.employeeAttendance}
          nextVoucherNumber={store.nextDisbursementNumber}
          settings={store.settings}
          onAddEmployee={handlers.handleAddEmployee}
          onUpdateEmployee={handlers.handleUpdateEmployee}
          onDeleteEmployee={handlers.handleDeleteEmployee}
          onSaveAttendance={handlers.handleSaveAttendance}
          onDeleteAttendance={handlers.handleDeleteAttendance}
          onCreateSalaryDisbursement={handlers.handleCreateSalaryDisbursement}
          onCreateOtherDisbursement={handlers.handleCreateOtherDisbursement}
          onDeleteDisbursement={handlers.handleDeleteDisbursement}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'chequesInstallments':
      return (
        <ChequesInstallmentsView
          cheques={store.cheques}
          installmentPlans={store.installmentPlans}
          customers={store.customers}
          invoices={store.invoices}
          nextInstallmentPlanNumber={store.nextInstallmentPlanNumber}
          settings={store.settings}
          onAddCheque={handlers.handleAddCheque}
          onCollectCheque={handlers.handleCollectCheque}
          onBounceCheque={handlers.handleBounceCheque}
          onDeleteCheque={handlers.handleDeleteCheque}
          onCreateInstallmentPlan={handlers.handleCreateInstallmentPlan}
          onPayInstallment={handlers.handlePayInstallment}
          onDeleteInstallmentPlan={handlers.handleDeleteInstallmentPlan}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'debtAging':
      return (
        <DebtAgingView
          customers={store.customers}
          invoices={store.invoices}
          purchaseInvoices={store.purchaseInvoices}
          settings={store.settings}
          onLogAction={onLogAction}
          onNotify={onNotify}
        />
      );

    case 'customers':
      return (
        <CustomersView
          customers={store.customers}
          payments={store.payments}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          purchaseInvoices={store.purchaseInvoices}
          purchaseReturns={store.purchaseReturns}
          customerProjects={store.customerProjects}
          settings={store.settings}
          initialTab={customersInitialTab}
          tabNonce={customersTabNonce}
          onAddCustomer={handlers.handleAddCustomer}
          onUpdateCustomer={handlers.handleUpdateCustomer}
          onDeleteCustomer={handlers.handleDeleteCustomer}
          onCollectPayment={handlers.handleCollectPayment}
          onOpenCustomerProjects={onOpenCustomerProjects}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'projects':
      return (
        <CustomerProjectsView
          customers={store.customers}
          projects={store.customerProjects || []}
          invoices={store.invoices}
          receiptVouchers={store.receiptVouchers}
          payments={store.payments}
          salesReturns={store.salesReturns}
          settings={store.settings}
          initialCustomerId={projectsFilterCustomerId}
          onAddProject={handlers.handleAddProject}
          onUpdateProject={handlers.handleUpdateProject}
          onDeleteProject={handlers.handleDeleteProject}
          onCollectProjectPayment={handlers.handleCollectProjectPayment}
          onViewInvoice={onPreviewInvoice}
          onNotify={onNotify}
        />
      );

    case 'treasury':
      return (
        <TreasuryView
          openingBalance={branchSlice.treasuryOpeningBalance}
          transactions={branchSlice.treasuryTransactions}
          dailyClosings={store.dailyClosings}
          settings={store.settings}
          chartOfAccounts={store.chartOfAccounts}
          onUpdateOpeningBalance={handlers.handleUpdateOpeningBalance}
          onAddManualTransaction={handlers.handleAddManualTransaction}
          onDeleteTransaction={handlers.handleDeleteTreasuryTx}
          onCloseDay={handlers.handleCloseDay}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'profitLoss':
      return (
        <ProfitLossView
          products={store.products}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          purchaseInvoices={store.purchaseInvoices}
          stockAdjustments={store.stockAdjustments}
          expenses={store.expenses}
          settings={store.settings}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'partners':
      return (
        <PartnersView
          products={store.products}
          customers={store.customers}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          purchaseInvoices={store.purchaseInvoices}
          purchaseReturns={store.purchaseReturns}
          expenses={store.expenses}
          stockAdjustments={store.stockAdjustments}
          employees={store.employees}
          disbursements={store.disbursements}
          partnerWithdrawals={store.partnerWithdrawals}
          treasuryOpeningBalance={store.treasuryOpeningBalance}
          treasuryTransactions={store.treasuryTransactions}
          ownerName={store.ownerName}
          ownerShares={store.ownerShares}
          ownerDistributedProfits={store.ownerDistributedProfits}
          otherLiabilities={store.otherLiabilities}
          partners={store.partners}
          profitDistributions={store.profitDistributions}
          sharePriceHistory={store.sharePriceHistory}
          settings={store.settings}
          onAddPartner={handlers.handleAddPartner}
          onDistributeProfits={handlers.handleDistributeProfits}
          onExitPartner={handlers.handleExitPartner}
          onDeletePartner={handlers.handleDeletePartner}
          onUpdateOwnerConfig={handlers.handleUpdateOwnerConfig}
          onRecordShareSnapshot={handlers.handleRecordShareSnapshot}
          onOpenMonthlyReport={() => onSelectNav('partnerReport')}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'partnerReport':
      return (
        <PartnerMonthlyReportView
          products={store.products}
          customers={store.customers}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          purchaseInvoices={store.purchaseInvoices}
          purchaseReturns={store.purchaseReturns}
          treasuryOpeningBalance={store.treasuryOpeningBalance}
          treasuryTransactions={store.treasuryTransactions}
          ownerName={store.ownerName}
          ownerShares={store.ownerShares}
          ownerDistributedProfits={store.ownerDistributedProfits}
          otherLiabilities={store.otherLiabilities}
          partners={store.partners}
          profitDistributions={store.profitDistributions}
          sharePriceHistory={store.sharePriceHistory}
          settings={store.settings}
          showReportLogo={platformControl.branding.showLogoIn.reports !== false}
          onNotify={onNotify}
        />
      );

    case 'partnerWithdrawals':
      return (
        <PartnerWithdrawalsView
          withdrawals={store.partnerWithdrawals}
          partners={store.partners}
          ownerName={store.ownerName}
          treasuryBalance={treasuryBalance}
          nextWithdrawalNumber={store.nextWithdrawalNumber}
          settings={store.settings}
          onCreateWithdrawal={handlers.handleCreatePartnerWithdrawal}
          onDeleteWithdrawal={handlers.handleDeletePartnerWithdrawal}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'taxes':
      return (
        <TaxesView
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          purchaseInvoices={store.purchaseInvoices}
          purchaseReturns={store.purchaseReturns}
          treasuryTransactions={store.treasuryTransactions}
          settings={store.settings}
          onUpdateTaxSettings={handlers.handleUpdateTaxSettings}
          onRecordTaxPayment={handlers.handleRecordTaxPayment}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'budgetPlanning':
      return (
        <BudgetPlanningView
          products={store.products}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          expenses={store.expenses}
          budgetPlan={store.settings.budgetPlan}
          currency={store.settings.currency}
          canEdit={canAccess('budgetPlanning', 'edit')}
          onSaveBudgetPlan={handlers.handleSaveBudgetPlan}
          onNotify={onNotify}
        />
      );

    case 'profitabilityDeep':
      return (
        <DeepProfitabilityView
          products={store.products}
          customers={store.customers}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          receiptVouchers={store.receiptVouchers}
          installmentPlans={store.installmentPlans}
          purchaseInvoices={store.purchaseInvoices}
          purchaseReturns={store.purchaseReturns}
          customerProjects={store.customerProjects}
          payments={store.payments}
          expenses={store.expenses}
          currency={store.settings.currency}
          onNotify={onNotify}
        />
      );

    case 'cashFlowForecast':
      return (
        <CashFlowForecastView
          treasuryOpeningBalance={store.treasuryOpeningBalance}
          treasuryTransactions={store.treasuryTransactions}
          cheques={store.cheques}
          installmentPlans={store.installmentPlans}
          customers={store.customers}
          invoices={store.invoices}
          expenses={store.expenses}
          employees={store.employees}
          budgetPlan={store.settings.budgetPlan}
          currency={store.settings.currency}
          canEdit={
            canAccess('cashFlowForecast', 'edit') ||
            canAccess('budgetPlanning', 'edit')
          }
          onSaveMinAlertBalance={handlers.handleSaveMinTreasuryAlert}
          onNotify={onNotify}
        />
      );

    case 'salesAnalytics':
      return (
        <SalesAnalyticsView
          products={store.products}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          settings={store.settings}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'reports':
      return (
        <div className="h-full overflow-y-auto desktop-scroll pl-1">
          <ReportsView
            products={branchSlice.products}
            invoices={branchSlice.invoices}
            salesReturns={store.salesReturns}
            expenses={branchSlice.expenses}
            customers={store.customers}
            currency={store.settings.currency}
            storeState={store}
            showReportLogo={platformControl.branding.showLogoIn.reports !== false}
            logoUrl={store.settings.logoUrl}
            canViewProfits={canViewProfits}
            allowedReportKeys={specialPermissions?.allowedReportKeys}
            onNotify={onNotify}
          />
        </div>
      );

    case 'invoices':
      return (
        <InvoicesView
          invoices={branchSlice.invoices}
          expenses={branchSlice.expenses}
          customers={store.customers}
          settings={store.settings}
          chartOfAccounts={store.chartOfAccounts}
          currency={store.settings.currency}
          onViewInvoice={onPreviewInvoice}
          onSettleInvoice={handlers.handleSettleInvoice}
          onAddExpense={handlers.handleAddExpense}
          onDeleteExpense={handlers.handleDeleteExpense}
          onCreateDeliveryForInvoice={onCreateDeliveryForInvoice}
          onNotify={onNotify}
          onLogAction={onLogAction}
        />
      );

    case 'onlineOrders':
      return (
        <OnlineOrdersView
          orders={store.onlineOrders || []}
          products={store.products}
          settings={store.settings}
          onUpdateOrderStatus={handlers.handleUpdateOnlineOrderStatus}
          onConvertOrderToInvoice={handlers.handleConvertOnlineOrderToInvoice}
          onToggleProductCatalogVisibility={
            handlers.handleToggleProductCatalogVisibility
          }
          onBulkCatalogVisibility={handlers.handleBulkCatalogVisibility}
          onSyncPublicCatalog={handlers.handleSyncPublicCatalog}
          onNotify={onNotify}
        />
      );

    case 'deliveries':
      return (
        <DeliveriesView
          deliveries={store.deliveries || []}
          invoices={store.invoices}
          customers={store.customers}
          settings={store.settings}
          nextDeliveryNumber={store.nextDeliveryNumber || 1}
          initialInvoiceId={pendingDeliveryInvoiceId}
          onCreateDelivery={handlers.handleCreateDelivery}
          onUpdateDelivery={handlers.handleUpdateDelivery}
          onDeleteDelivery={handlers.handleDeleteDelivery}
          onNotify={onNotify}
        />
      );

    case 'warranties':
      return (
        <WarrantiesView
          warranties={store.warranties || []}
          warrantyClaims={store.warrantyClaims || []}
          products={store.products}
          customers={store.customers}
          invoices={store.invoices}
          settings={store.settings}
          nextWarrantyClaimNumber={store.nextWarrantyClaimNumber || 1}
          onAddWarranty={handlers.handleAddWarranty}
          onUpdateWarranty={handlers.handleUpdateWarranty}
          onCreateClaim={handlers.handleCreateClaim}
          onUpdateClaim={handlers.handleUpdateClaim}
          onDeleteClaim={handlers.handleDeleteClaim}
          onNotify={onNotify}
        />
      );

    case 'journalLedger':
      return (
        <JournalTrialBalanceView
          store={store}
          onRebuildMissingEntries={handlers.handleRebuildJournalEntries}
          onSaveChartOfAccounts={handlers.handleSaveChartOfAccounts}
          onAddManualJournalEntry={handlers.handleAddManualJournalEntry}
          onNotify={onNotify}
        />
      );

    case 'auditLog':
      return <AuditLogView logs={store.auditLogs} onNotify={onNotify} />;

    case 'branches':
      return (
        <BranchesView
          store={store}
          cloudUsers={cloudUsers}
          canEdit={canAccess('branches', 'edit')}
          onAddBranch={handlers.handleAddBranch}
          onUpdateBranch={handlers.handleUpdateBranch}
          onDeleteBranch={handlers.handleDeleteBranch}
          onSelectActiveBranch={handlers.handleSelectActiveBranch}
        />
      );

    case 'dataIntegrity':
      return (
        <DataIntegrityView
          store={store}
          onRepairAll={handlers.handleRepairIntegrity}
          onNavigate={onSelectNav}
        />
      );

    case 'invoiceDesigner':
      return (
        <InvoiceDesignerView
          templates={store.invoiceTemplates}
          activeTemplateId={store.activeInvoiceTemplateId}
          settings={store.settings}
          sampleInvoice={store.invoices[0]}
          allowInvoiceLogo={platformControl.branding.showLogoIn.invoice !== false}
          onSaveTemplate={handlers.handleSaveInvoiceTemplate}
          onDeleteTemplate={handlers.handleDeleteInvoiceTemplate}
          onSetDefaultTemplate={handlers.handleSetDefaultInvoiceTemplate}
          onNotify={onNotify}
        />
      );

    case 'users':
      return (
        <UsersRolesView
          users={cloudUsers}
          invites={userInvites}
          currentUserId={currentUser.id}
          currentUserRole={currentUser.role}
          currentUserName={currentUser.fullName}
          currentDeviceId={currentDeviceId}
          storeId={storeId}
          storeName={store.settings.storeName}
          currency={store.settings.currency}
          rolePermissions={store.rolePermissions}
          roleSpecialPermissions={store.settings.roleSpecialPermissions}
          customRoles={store.settings.customRoles}
          rememberMeDays={store.settings.rememberMeDays}
          rememberMeDisabledRoles={store.settings.rememberMeDisabledRoles}
          ownerMaxRememberMeDays={ownerMaxRememberMeDays}
          branches={store.branches}
          warehouses={store.warehouses}
          sessions={tenantSessions}
          invoices={store.invoices}
          salesReturns={store.salesReturns}
          treasuryTransactions={store.treasuryTransactions}
          auditLogs={store.auditLogs}
          maxUsers={9999}
          lockedUsersManagement={false}
          lockedRolePermissions={false}
          onUpdateUser={handlers.handleUpdateCloudUser}
          onUserCreated={handlers.handleCloudUserCreated}
          onUserPatched={handlers.handleCloudUserPatched}
          onDeleteUser={handlers.handleDeleteCloudUser}
          onUpsertInvite={handlers.handleUpsertUserInvite}
          onDeleteInvite={handlers.handleDeleteUserInvite}
          onUpdateRolePermissions={handlers.handleUpdateRolePermissions}
          onUpdateSecuritySettings={onUpdateSecuritySettings}
          onNotify={onNotify}
        />
      );

    case 'settings':
      return (
        <div className="h-full overflow-y-auto desktop-scroll pl-1">
          <SettingsView
            settings={store.settings}
            nextInvoiceNumber={store.nextInvoiceNumber}
            fullState={store}
            hasLocalBackup={hasLocalBackup}
            activeEnv={activeEnv}
            trainingMode={trainingMode}
            backupHistory={backupHistory}
            errorLogs={errorLogs}
            isOwnerSuperAdmin={isOwnerSuperAdmin}
            licenseConfig={
              isOwnerSuperAdmin
                ? platformControl.license
                : (effectiveLicenseConfig ?? platformControl.license)
            }
            licenseStatus={licenseStatus}
            licenseStatusLoading={!isOwnerSuperAdmin && licenseStatusLoading}
            licensePlanLabel={licensePlanLabel}
            hasVerifiedLicense={isOwnerSuperAdmin ? true : hasVerifiedClientLicense}
            lockedControls={platformControl.lockedAdminControls}
            supportPhone={platformControl.branding.supportPhone}
            supportWhatsapp={platformControl.branding.supportWhatsapp}
            onRedeemActivationCode={onRedeemActivationCode}
            onSwitchEnvironment={onSwitchEnvironment}
            onCreateManualBackup={onCreateManualBackup}
            onRestoreBackupSnapshot={onRestoreBackupSnapshot}
            onDeleteBackupSnapshot={onDeleteBackupSnapshot}
            onClearErrorLogs={onClearErrorLogs}
            onToggleTrainingMode={onToggleTrainingMode}
            onUpdateSettings={handlers.handleUpdateSettings}
            onImportState={handlers.handleImportState}
            onResetDefaults={handlers.handleResetDefaults}
            onClearAllData={handlers.handleClearAllData}
            onMigrateLocalToCloud={handlers.handleMigrateLocalFromSettings}
            onOpenTab={onSelectNav}
            onReplayOnboarding={onReplayOnboarding}
            onRollbackBranding={handlers.handleRollbackBranding}
            onNotify={onNotify}
            appearancePanelProps={appearancePanelProps}
            languagePanelProps={languagePanelProps}
            focusSection={settingsFocusSection}
            focusNonce={settingsFocusNonce}
          />
        </div>
      );

    case 'ownerPanel':
      return (
        <React.Suspense
          fallback={
            <div className="h-full flex items-center justify-center p-10 text-sm font-bold text-slate-500">
              {tGlobal('appRouter.loadingOwnerPanel')}
            </div>
          }
        >
          <OwnerPanelView
            isOwnerSuperAdmin={isOwnerSuperAdmin}
            platformControl={platformControl}
            ownerVault={ownerVault}
            ownerAuditLogs={ownerAuditLogs}
            licenseStatus={licenseStatus}
            clockState={clockState}
            trustedNowMs={trustedNowMs}
            storeState={store}
            cloudUsers={cloudUsers}
            errorLogs={platformErrorLogs}
            onSavePlatformControl={onSavePlatformControl}
            onChangeOwnerPassword={onChangeOwnerPassword}
            onGenerateActivationCode={onGenerateActivationCode}
            onUpdateRolePermissions={handlers.handleUpdateRolePermissions}
            onUpdateUser={handlers.handleUpdateCloudUser}
            onExportFullBackup={onExportFullBackup}
            onImportFullBackup={onImportFullBackup}
            onClearDemoData={onClearDemoData}
            onClearErrorLogs={onClearPlatformErrorLogs}
            onNotify={onNotify}
            subscriptionRequests={subscriptionRequests}
            platformClients={platformClients}
            marketingSiteConfig={marketingSiteConfig}
            onUpdateSubscriptionRequest={onUpdateSubscriptionRequest}
            onDeleteSubscriptionRequest={onDeleteSubscriptionRequest}
            onConvertRequestToClient={onConvertRequestToClient}
            onSaveMarketingSiteConfig={onSaveMarketingSiteConfig}
            onOpenPublicSite={onOpenPublicSite}
            legalDocuments={legalDocuments}
            legalAcceptances={legalAcceptances}
            onSaveLegalDocument={onSaveLegalDocument}
            businessProfiles={businessProfiles}
            activeTenantProfileId={tenantAdaptiveState?.activeProfileId || 'building'}
            onSaveBusinessProfiles={onSaveBusinessProfiles}
            onSelectTenantProfile={onSelectTenantProfile}
            onUpdateClientProfile={onUpdateClientProfile}
            lifecycleData={lifecycleData}
            onUpdateLifecycleData={onUpdateLifecycleData}
            onExecuteTenantReset={onExecuteTenantReset}
            onRestoreTenantBackup={onRestoreTenantBackup}
            onAppendOwnerAudit={onAppendOwnerAudit}
            onAddDirectClient={onAddDirectClient}
            requestAlertPrefs={requestAlertPrefs}
            onChangeRequestAlertPrefs={onChangeRequestAlertPrefs}
            onTestRequestAlert={onTestRequestAlert}
            requestNavCommand={requestNavCommand}
            onClearRequestNavCommand={onClearRequestNavCommand}
          />
        </React.Suspense>
      );

    case 'adaptiveHub':
      return tenantAdaptiveState && onUpdateTenantAdaptiveState ? (
        <AdaptiveHubView
          profiles={businessProfiles}
          state={tenantAdaptiveState}
          onUpdateState={onUpdateTenantAdaptiveState}
          licensePlan={
            isOwnerSuperAdmin
              ? platformControl.license.plan
              : hasVerifiedClientLicense
                ? effectiveLicenseConfig?.plan
                : undefined
          }
          licensePlanLabel={licensePlanLabel}
          licenseStatusLoading={!isOwnerSuperAdmin && licenseStatusLoading}
          isDemoOrTraining={trainingMode || activeEnv !== 'live'}
          currentUserRole={currentUser.role}
          currentUserName={currentUser.fullName}
          onNotify={onNotify}
        />
      ) : null;

    case 'userGuide':
      return (
        <UserGuideView
          onNavigate={onSelectNav}
          currentRole={currentUser.role}
          trainingMode={trainingMode}
          onToggleTrainingMode={onToggleTrainingMode}
          onResetTrainingSandbox={onResetTrainingSandbox}
        />
      );

    case 'whatsNew':
      return (
        <WhatsNewView
          onNavigate={onSelectNav}
          activeEnv={activeEnv}
          canSwitchEnv={canAccess('settings', 'edit')}
          onSwitchEnvironment={onSwitchEnvironment}
        />
      );

    default:
      return null;
  }
};
