import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Megaphone,
  MessageCircle,
  Phone,
  ShieldAlert,
  Sparkles,
  WifiOff,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AppHeader } from './components/AppHeader';
import { AppRouter, AppRouterHandlers } from './components/AppRouter';
import { ConfirmModal } from './components/ConfirmModal';
import { HomeLauncherView } from './components/HomeLauncherView';
import { HomeSkeleton } from './components/HomeSkeleton';
import { InvoicePrintModal } from './components/InvoicePrintModal';
import { LoginScreen } from './components/LoginScreen';
import { NotFoundPage } from './components/NotFoundPage';
import { OnboardingTourModal } from './components/OnboardingTourModal';
import { OwnerEmailVerificationScreen } from './components/OwnerEmailVerificationScreen';
import { OwnerImpersonationBar } from './components/OwnerImpersonationBar';
import { OwnerInitialSetupScreen } from './components/OwnerInitialSetupScreen';
import { OwnerNewRequestToast } from './components/OwnerNewRequestToast';
import { OwnerReauthModal } from './components/OwnerReauthModal';
import { PageBackBar } from './components/PageBackBar';
import {
  createSampleTestRequest,
  detectNewSubscriptionRequests,
  formatTabTitleWithCount,
  loadOwnerRequestAlertPrefs,
  MinimalSubscriptionRequest,
  OWNER_APP_FULL_TITLE,
  OwnerRequestAlertPrefs,
  playOwnerRequestChime,
  saveOwnerRequestAlertPrefs,
  showOwnerBrowserNotification,
} from './utils/ownerRequestAlerts';

const OwnerPanelView = lazy(() =>
  import('./components/OwnerPanelView').then((m) => ({ default: m.OwnerPanelView }))
);
import {
  PREVIEW_ORDERS_STORAGE_KEY,
  PublicCatalogView,
} from './components/PublicCatalogView';
import { PublicLegalPage } from './components/PublicLegalPage';
import { PublicMarketingView } from './components/PublicMarketingView';
import { ForcedPasswordChangeModal } from './components/ForcedPasswordChangeModal';
import { OpeningBalancesWizardModal } from './components/OpeningBalancesWizardModal';
import { SessionLockModal } from './components/SessionLockModal';
import { StoreLogo } from './components/StoreLogo';
import {
  DEV_PREVIEW_USER,
  filterVisibleHomeSections,
  getHomeCardMeta,
  HOME_SECTIONS,
  HomeCardAction,
  NAV_GROUPS,
  ROLE_DISPLAY_NAMES,
} from './config/navigationConfig';
import { getFirebaseAuthActionCodeSettings } from './config/appConfig';
import {
  isOwnerEmail,
  isVerifiedOwnerIdentity,
  OWNER_DEFAULT_USERNAME,
  OWNER_EMAIL,
  OWNER_IDLE_LOCK_MS,
  readStoredOwnerUsername,
  saveStoredOwnerUsername,
  validateOwnerUsernameAlias,
  validateStrongOwnerPassword,
} from './config/ownerConfig';
import {
  CATEGORY_MAP,
  DEFAULT_BUDGET_PLAN,
  DEFAULT_EXECUTIVE_WIDGETS,
  INITIAL_STORE_STATE,
} from './data/seedData';
import { auth, googleProvider } from './firebase';
import { useOnlineStatus } from './hooks/usePWA';
import {
  CloudSyncMetadata,
  commitFullStoreOverwrite,
  commitStoreDiff,
  deleteCloudUser,
  deleteUserInvite,
  ensureCloudUserProfile,
  initializeCloudStore,
  runAtomicSaleTransaction,
  runAtomicStockTransferTransaction,
  subscribeCloudUsers,
  subscribeCurrentUserProfile,
  subscribeOnlineOrders,
  subscribeStoreRealtime,
  subscribeUserInvites,
  syncPublicCatalogToCloud,
  appendTenantSupportAuditLog,
  saveUserUiPreferences,
  updateCloudUser,
  updateOnlineOrderInCloud,
  upsertUserInvite,
} from './services/firestoreSync';
import {
  migrateLocalStoreToCloud,
  MigrationReport,
  readLocalStorageStoreState,
} from './services/localMigration';
import {
  acknowledgeSecurityAlert,
  appendOwnerAuditLog,
  bootstrapOwnerRegistry,
  bumpClockHighWaterMark,
  clearSystemErrorLogs,
  createOrTouchOwnerSession,
  getOrCreateOwnerSessionId,
  issueActivationCode,
  loadLocalClockState,
  loadLocalOwnerAuditLogs,
  loadLocalOwnerVault,
  loadLocalPlatformControl,
  loadLocalPublicBranding,
  loadOwnerAuditLogs,
  loadOwnerVault,
  loadPublicBranding,
  loadSystemErrorLogs,
  logSecurityAlert,
  redeemActivationCode,
  redeemDeviceActivationCodeCloudAndLocal,
  saveOwnerVault,
  savePlatformControl,
  subscribeOwnerSessions,
  subscribePlatformControl,
  subscribeSecurityAlerts,
  syncServerClockAnchor,
  SystemErrorLogEntry,
  terminateAllOwnerSessions,
  terminateOwnerSession,
  updateOwnerRegistrySecurity,
} from './services/platformSync';
import {
  loadBusinessProfiles,
  loadLocalBusinessProfiles,
  loadLocalTenantAdaptiveState,
  loadTenantAdaptiveState,
  saveBusinessProfiles,
  syncTenantAdaptiveStateToCloud,
} from './services/businessProfileSync';
import {
  BusinessProfile,
  BusinessProfileId,
  TenantAdaptiveState,
} from './types/businessProfile';
import { switchTenantProfileNonDestructive } from './utils/businessProfiles';
import {
  ActivationCodeRecord,
  LicensePlan,
  OwnerAuditEntry,
  OwnerRegistryRecord,
  OwnerSessionRecord,
  OwnerVaultState,
  PlatformControlState,
  PublicBrandingProjection,
  SecurityAlertRecord,
  ServerClockState,
} from './types/platform';
import {
  deleteClientCompletelyFromFirebase,
  deleteSubscriptionRequest,
  loadLocalMarketingSiteConfig,
  saveMarketingSiteConfig,
  savePlatformClient,
  submitPublicSubscriptionRequest,
  subscribeOwnerPlatformClients,
  subscribeOwnerSubscriptionRequests,
  subscribePublicMarketingSiteConfig,
  updateSubscriptionRequest,
} from './services/marketingSync';
import {
  subscribeTenantStatusProjection,
  syncTenantStatusProjection,
} from './services/tenantStatusSync';
import { subscribeTenantPerksProjection } from './services/client360Sync';
import { TenantPerksProjection } from './types/client360';
import { ClientSubscriptionPaymentsModal } from './components/ClientSubscriptionPaymentsModal';
import {
  MarketingSiteConfig,
  SaaSClientRecord,
  SaaSClientStatus,
  SubscriptionRequestRecord,
  TenantStatusProjection,
} from './types/marketing';
import { convertRequestToClientRecord } from './utils/marketing';
import {
  isPlatformBrandPollutedByClient,
  PLATFORM_DEFAULT_BRAND_NAME,
} from './utils/phase33OwnerHelpers';
import { LegalConsentModal } from './components/LegalConsentModal';
import {
  loadLatestLegalAcceptanceForUser,
  loadLocalLegalDocuments,
  recordLegalAcceptance,
  saveLegalDocument,
  subscribeOwnerLegalAcceptances,
  subscribeOwnerLegalDocuments,
  subscribePublicLegalDocuments,
} from './services/legalSync';
import {
  LegalAcceptanceRecord,
  LegalDocumentRecord,
  LegalDocumentsMap,
} from './types/legal';
import { needsLegalReacceptance } from './utils/legal';
import {
  loadKnownDeviceProfiles,
  saveKnownDeviceProfile,
  validateUsernameFormat,
} from './utils/loginAndSectors';
import {
  detectDeviceSummary,
  normalizeActivationCode,
  sha256Hex,
} from './utils/ownerSecurity';
import {
  findProvisionedAccountByEmail,
  loadLifecycleData,
  loadLocalLifecycleData,
  loadTenantScreenConfigForClient,
  lookupBoundRenewalCodeByHash,
  markBoundRenewalCodeUsedCloud,
  saveBoundCodeLockout,
  saveLocalLifecycleData,
  saveProvisionedAccount,
  saveTenantResetBackup,
} from './services/tenantLifecycleSync';
import {
  ProvisionedClientAccount,
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
  TenantScreenConfig,
} from './types/phase25';
import {
  executeTenantResetPure,
  redeemBoundRenewalCodePure,
  restoreTenantFromBackupPure,
  TENANT_SCREEN_CATALOG,
} from './utils/tenantLifecycle';
import {
  TenantBrandingAuditEntry,
  TenantCustomizationConfig,
} from './types/tenantCustomization';
import {
  rollbackTenantBrandingAuditEntry,
  saveTenantCustomization,
  submitClientBrandingUpdate,
  subscribeTenantCustomization,
} from './services/tenantCustomizationSync';
import {
  applyTileCustomizationsToHomeSections,
  createDefaultTenantCustomization,
  isActionEnabledForTenant,
} from './utils/tenantCustomization';
import {
  buildBrandingAuditEntry,
  buildBrandingPendingChange,
  diffBrandingValues,
  extractBrandingSnapshot,
  filterAllowedBrandingUpdates,
  mergeBrandingSnapshotIntoSettings,
  resolveEffectiveBrandingLocks,
} from './utils/tenantBranding';
import { provisionTenantAdminAccount } from './services/userPasswordService';
import { TenantCustomizationProvider } from './context/TenantCustomizationContext';
import {
  applyAuthPersistence,
  createOrTouchTenantSession,
  enforceRememberMePolicyOnStartup,
  reauthenticateWithPasswordOnly,
  saveEmployeeLoginRememberChoice,
  subscribeOwnTenantSession,
  subscribeTenantSessions,
  validateEmployeeLoginAccess,
} from './services/employeeAuthService';
import {
  ALL_REPORT_KEYS,
  clearSavedShopCode,
  clearTenantSessionId,
  extractTenantIdFromInternalEmail,
  getOrCreateTenantSessionId,
  getShopCodeFromUrl,
  isInternalEmployeeEmail,
  resolveEffectivePagePermissions,
  resolveEffectiveSpecialPermissions,
} from './utils/employeeSecurity';
import {
  applyUserUiPreferencesToDocument,
  clearLegacyUnscopedSessionKeys,
  normalizeUserUiPreferences,
  readScopedItem,
  removeScopedItem,
  writeScopedItem,
} from './utils/scopedStorage';
import {
  AppAppearancePreferences,
  applyAppearanceToDocument,
  resolveEffectiveAppearance,
} from './utils/appearance';
import { AppearancePanel, AppearancePanelProps } from './components/AppearancePanel';
import {
  DEFAULT_LANGUAGE_PREFS,
  I18nProvider,
  LanguagePreferences,
  LanguageSettingsPanelProps,
  normalizeLanguagePreferences,
  resolveEffectiveLanguage,
  applyLanguageToDocument,
} from './i18n';
import {
  OwnerImpersonationMode,
  OwnerImpersonationSession,
  OwnerPreviewViewport,
} from './types/impersonation';
import {
  canOwnerWriteDuringImpersonation,
  createImpersonationSession,
  getViewportContainerWidthClass,
  isImpersonationIdleExpired,
  resolveImpersonatedUser,
  SUPPORT_ACTOR_LABEL,
} from './utils/impersonation';
import {
  AccountDefinition,
  AuditLogEntry,
  Branch,
  BudgetPlanConfig,
  CartItem,
  CashierShift,
  CategoryId,
  ChequeRecord,
  CloudUser,
  CloudUserRole,
  Customer,
  CustomerProject,
  CustomerSpecialPrice,
  CustomRoleDefinition,
  DeliveryOrder,
  DisbursementRecord,
  Employee,
  EmployeeAttendanceRecord,
  ExecutiveWidgetConfig,
  Expense,
  InstallmentPlan,
  Invoice,
  InvoiceTemplate,
  JournalEntry,
  NavTab,
  OnlineOrderStatus,
  PagePermission,
  Partner,
  PartnerWithdrawal,
  PaymentMethod,
  PriceChangeLog,
  Product,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  ReceiptAllocation,
  ReceiptVoucher,
  RolePermissionsMap,
  SalesReturn,
  SharePricePoint,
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
} from './types/store';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  createDisbursementJournalEntry,
  createExpenseJournalEntry,
  createManualJournalEntry,
  createPurchaseJournalEntry,
  createReceiptJournalEntry,
  createSaleJournalEntry,
  createTreasuryManualJournalEntry,
  generateBaselineJournalEntries,
} from './utils/accounting';
import { filterStoreSliceByBranch, resolveEffectiveBranch } from './utils/branches';
import { translateErrorToArabic } from './utils/errorMessages';
import {
  formatCurrency,
  formatNumber,
  formatTimeArabic,
} from './utils/formatters';
import { repairDataIntegrity } from './utils/integrity';
import {
  filterVisibleNavGroups,
  resolveScreenAccess,
  ScreenAccessDecision,
} from './utils/navigation';
import {
  NavigationGuardProvider,
  useNavigationGuardContext,
} from './utils/navigationGuard';
import {
  BulkPriceCriteria,
  BulkPricePreviewRow,
  computeWarrantyExpiry,
} from './utils/phase8';
import {
  attachInvoiceEInvoiceMetadata,
  convertOnlineOrderToSaleData,
} from './utils/phase9';
import { clampNonNegative, roundMoney, roundQuantity } from './utils/rounding';
import { InvoiceSearchIndex, ProductSearchIndex } from './utils/searchIndex';
import {
  applyAddExpense,
  applyAddPartner,
  applyBounceCheque,
  applyCloseShift,
  applyCollectCheque,
  applyCollectPayment,
  applyCreateAdjustment,
  applyCreateInstallmentPlan,
  applyCreatePartnerWithdrawal,
  applyDeleteCheque,
  applyDistributeProfits,
  applyExitPartner,
  applyPayInstallment,
  applyPurchaseInvoice,
  applyPurchaseReturn,
  applyRecordTaxPayment,
  applySalaryDisbursement,
  applySalesReturn,
  revertPartnerWithdrawal,
  revertPurchaseInvoice,
  revertPurchaseReturn,
  revertSalesReturn,
} from './utils/storeActions';
import {
  AppEnvironment,
  getActiveEnvironment,
  getActiveStorageKey,
  getEnvironmentLabel,
  getStoreIdForEnvironment,
  getActiveTenantStoreOverride,
  persistActiveEnvironment,
  setActiveTenantStoreOverride,
} from './utils/appEnvironment';
import {
  BackupSnapshotRecord,
  createBackupSnapshot,
  deleteBackupSnapshot,
  ensureDailyAutoBackup,
  listBackupSnapshots,
  parseBackupSnapshotPayload,
} from './utils/backupHistory';
import {
  AppErrorLogEntry,
  clearAppErrorLogs,
  ERROR_LOGGED_EVENT,
  listAppErrorLogs,
  logAppError,
  setErrorLoggerContext,
} from './utils/errorLogger';
import {
  buildEmptyStoreState,
  computeCompanyValuation,
  readLocalBackupState,
} from './utils/storePersistence';
import {
  applyDynamicBrandingToDocument,
  buildPublicBrandingProjection,
  evaluateDeviceAccess,
  evaluateLicenseStatus,
  getOrCreateCurrentDeviceId,
  getTrustedClockSnapshot,
  isAnnouncementActive,
  isTabEnabledByPlatformModules,
  PLAN_LABELS_AR,
  resolveEffectiveClientLicense,
  sanitizeOwnerUrlNavigation,
  SUBSCRIPTION_LOADING_LABEL_AR,
} from './utils/platformControl';
import {
  checkOwnerUrlAccess,
  shouldShowOwnerPanelOnly,
} from './utils/phase30Helpers';
import {
  adjustWarehouseStockDelta,
  syncProductsWithWarehouses,
  uniqueId,
} from './utils/warehouseStock';

const DEFAULT_SESSION_IDLE_LOCK_MS = 15 * 60 * 1000;
const FORCE_LOGOUT_ACK_KEY = 'almakhzan_force_logout_ack_v1';

export default function App() {
  return (
    <NavigationGuardProvider>
      <AppWorkspace />
    </NavigationGuardProvider>
  );
}

const EMPTY_USER_ROLES: UserRole[] = [];

function AppWorkspace() {
  const navigationGuard = useNavigationGuardContext();
  const [catalogMode, setCatalogMode] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('catalog') === '1'
  );

  const isDevPreview =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('preview') === '1';

  const isOfflineWorkspace = isDevPreview;

  const [authReady, setAuthReady] = useState(isDevPreview);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(
    isDevPreview ? DEV_PREVIEW_USER.uid : null
  );
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(
    isDevPreview ? DEV_PREVIEW_USER.email : null
  );
  const [isSessionLocked, setIsSessionLocked] = useState<boolean>(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(
    isDevPreview ? DEV_PREVIEW_USER : null
  );
  const [cloudUsers, setCloudUsers] = useState<CloudUser[]>(
    isDevPreview ? [DEV_PREVIEW_USER] : []
  );
  const [cloudUsersRefreshNonce, setCloudUsersRefreshNonce] = useState(0);
  const [userInvites, setUserInvites] = useState<UserInvite[]>([]);
  const [storeReady, setStoreReady] = useState(isDevPreview);
  const [storeMissing, setStoreMissing] = useState(false);
  const [authConnectionError, setAuthConnectionError] = useState<string | null>(null);
  const [authRetryNonce, setAuthRetryNonce] = useState(0);
  const [store, setStoreState] = useState<StoreState>(INITIAL_STORE_STATE);
  const isOnline = useOnlineStatus();
  const [syncMeta, setSyncMeta] = useState<CloudSyncMetadata>({
    fromCache: false,
    hasPendingWrites: false,
    inSync: true,
  });

  const [activeEnv, setActiveEnv] = useState<AppEnvironment>(() =>
    getActiveEnvironment()
  );
  const activeStoreId = getStoreIdForEnvironment(activeEnv);

  const [ownerVault, setOwnerVault] = useState<OwnerVaultState>(() =>
    loadLocalOwnerVault()
  );
  const [ownerAuditLogs, setOwnerAuditLogs] = useState<OwnerAuditEntry[]>(() =>
    loadLocalOwnerAuditLogs()
  );
  const [platformControl, setPlatformControl] = useState<PlatformControlState>(() =>
    loadLocalPlatformControl(activeStoreId)
  );
  const [publicBranding, setPublicBranding] = useState<PublicBrandingProjection>(() =>
    loadLocalPublicBranding(activeStoreId)
  );
  const [clockState, setClockState] = useState<ServerClockState>(() =>
    loadLocalClockState()
  );
  const [platformErrorLogs, setPlatformErrorLogs] = useState<SystemErrorLogEntry[]>(() =>
    loadSystemErrorLogs()
  );
  const [activeTenantStatus, setActiveTenantStatus] = useState<TenantStatusProjection | null>(
    null
  );
  const [activeTenantStatusLoaded, setActiveTenantStatusLoaded] = useState<boolean>(false);
  const [credentialsNoticeDismissedAt, setCredentialsNoticeDismissedAt] =
    useState<string>('');
  const [activeTenantPerks, setActiveTenantPerks] =
    useState<TenantPerksProjection | null>(null);
  const [perkNoticeDismissedAt, setPerkNoticeDismissedAt] = useState<string>('');
  const [clientSubscriptionModalOpen, setClientSubscriptionModalOpen] =
    useState<boolean>(false);

  const [isOwnerSuperAdmin, setIsOwnerSuperAdmin] = useState<boolean>(false);
  const [ownerEmailUnverified, setOwnerEmailUnverified] = useState<boolean>(false);
  const [ownerRegistry, setOwnerRegistry] = useState<OwnerRegistryRecord | null>(null);
  const [ownerInitialSetupRequested, setOwnerInitialSetupRequested] =
    useState<boolean>(false);
  const [ownerInitialSetupDismissed, setOwnerInitialSetupDismissed] =
    useState<boolean>(false);
  const [showNotFound404, setShowNotFound404] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const rawPath = (window.location.pathname || '/').trim().toLowerCase().replace(/\/+$/, '') || '/';
    const isKnownRoot = rawPath === '/' || rawPath === '/index.html';
    const isOwnerPath =
      rawPath === '/owner' ||
      rawPath === '/owner-panel' ||
      rawPath === '/ownerpanel' ||
      rawPath === '/owner-console' ||
      rawPath.startsWith('/owner/');
    return !isKnownRoot && !isOwnerPath;
  });
  const [ownerSessions, setOwnerSessions] = useState<OwnerSessionRecord[]>([]);
  const [tenantSessions, setTenantSessions] = useState<TenantSessionRecord[]>([]);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlertRecord[]>([]);
  const currentOwnerSessionId = useMemo(() => getOrCreateOwnerSessionId(), []);
  const activeTenantSessionIdRef = useRef<string>(getOrCreateTenantSessionId());
  const [impersonationSession, setImpersonationSession] =
    useState<OwnerImpersonationSession | null>(null);
  const impersonationRef = useRef<OwnerImpersonationSession | null>(null);
  const [setupConfirmOpen, setSetupConfirmOpen] = useState<boolean>(false);
  useEffect(() => {
    impersonationRef.current = impersonationSession;
  }, [impersonationSession]);
  const [ownerAppWorkspaceOpen, setOwnerAppWorkspaceOpen] = useState<boolean>(false);
  const ownerAppWorkspaceRef = useRef<boolean>(false);
  const preOwnerAppSnapshotRef = useRef<StoreState | null>(null);
  useEffect(() => {
    ownerAppWorkspaceRef.current = ownerAppWorkspaceOpen;
  }, [ownerAppWorkspaceOpen]);
  const ownerConsoleOpen =
    shouldShowOwnerPanelOnly(isOwnerSuperAdmin, Boolean(impersonationSession)) &&
    !ownerAppWorkspaceOpen;
  const setOwnerConsoleOpen = useCallback(
    (open: boolean) => {
      if (!isOwnerSuperAdmin) return;
      if (open) {
        if (impersonationRef.current) {
          impersonationRef.current = null;
          setImpersonationSession(null);
          setActiveTenantStoreOverride(null);
        }
        if (ownerAppWorkspaceRef.current) {
          ownerAppWorkspaceRef.current = false;
          setOwnerAppWorkspaceOpen(false);
          if (preOwnerAppSnapshotRef.current) {
            storeRef.current = preOwnerAppSnapshotRef.current;
            setStoreState(preOwnerAppSnapshotRef.current);
            preOwnerAppSnapshotRef.current = null;
          }
          setPreviewInvoice(null);
          setActiveScreen('home');
        }
      } else {
        setOwnerAppWorkspaceOpen(true);
      }
    },
    [isOwnerSuperAdmin]
  );
  const [reauthModal, setReauthModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirmed: (() => Promise<void> | void) | null;
  }>({ open: false, title: '', description: '', onConfirmed: null });
  const requestOwnerReauth = useCallback(
    (
      actionTitle: string,
      actionDescription: string,
      onConfirmed: () => Promise<void> | void
    ) => {
      setReauthModal({
        open: true,
        title: actionTitle,
        description: actionDescription,
        onConfirmed,
      });
    },
    []
  );
  const currentDeviceId = useMemo(() => getOrCreateCurrentDeviceId(), []);
  const [activationCodeInput, setActivationCodeInput] = useState('');
  const [activationBusy, setActivationBusy] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [deviceCodeInput, setDeviceCodeInput] = useState('');
  const [deviceUnlockBusy, setDeviceUnlockBusy] = useState(false);
  const [deviceUnlockError, setDeviceUnlockError] = useState<string | null>(null);
  const [urgentModalOpen, setUrgentModalOpen] = useState(false);
  const urgentModalTriggeredKeyRef = useRef<string>('');

  const [trainingMode, setTrainingMode] = useState<boolean>(false);
  const [backupHistory, setBackupHistory] = useState<BackupSnapshotRecord[]>(() =>
    listBackupSnapshots(getActiveEnvironment())
  );
  const [errorLogs, setErrorLogs] = useState<AppErrorLogEntry[]>(() =>
    listAppErrorLogs()
  );

  // Phase 21: Public marketing site (strictly isolated from customer store data)
  // Client private link (?shop=...) opens the login screen directly with their branding.
  const [publicViewMode, setPublicViewMode] = useState<
    'marketing' | 'login' | 'privacy' | 'terms'
  >(() => {
    if (typeof window === 'undefined') return 'login';
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page');
    if (page === 'privacy') return 'privacy';
    if (page === 'terms') return 'terms';
    return 'login';
  });
  const [publicDarkMode, setPublicDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('almakhzan_public_dark_v1') === '1';
    } catch {
      return false;
    }
  });
  const [appZoom, setAppZoom] = useState<number>(() => {
    if (typeof window === 'undefined') return 100;
    try {
      const raw = Number(localStorage.getItem('almakhzan_app_zoom_v1') ?? 100);
      return Number.isFinite(raw) && raw >= 0 && raw <= 150 ? raw : 100;
    } catch {
      return 100;
    }
  });
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.style.zoom = '';
    const scale =
      appZoom >= 100 ? appZoom / 100 : 0.55 + (appZoom / 100) * 0.45;
    document.documentElement.style.fontSize =
      appZoom === 100 ? '' : `${(16 * scale).toFixed(2)}px`;
    try {
      localStorage.setItem('almakhzan_app_zoom_v1', String(appZoom));
    } catch {
      // ignore storage errors
    }
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [appZoom]);
  const [publicSitePreviewOpen, setPublicSitePreviewOpen] = useState(false);
  const [marketingSiteConfig, setMarketingSiteConfig] = useState<MarketingSiteConfig>(() =>
    loadLocalMarketingSiteConfig()
  );
  const [subscriptionRequests, setSubscriptionRequests] = useState<
    SubscriptionRequestRecord[]
  >([]);
  const [ownerRequestAlertPrefs, setOwnerRequestAlertPrefs] =
    useState<OwnerRequestAlertPrefs>(() => loadOwnerRequestAlertPrefs());
  const ownerRequestAlertPrefsRef = useRef<OwnerRequestAlertPrefs>(
    ownerRequestAlertPrefs
  );
  useEffect(() => {
    ownerRequestAlertPrefsRef.current = ownerRequestAlertPrefs;
  }, [ownerRequestAlertPrefs]);
  const [ownerNewRequestToasts, setOwnerNewRequestToasts] = useState<
    MinimalSubscriptionRequest[]
  >([]);
  const [ownerPanelNavCommand, setOwnerPanelNavCommand] = useState<{
    tab: 'orders';
    requestId?: string | null;
    nonce: number;
  } | null>(null);
  const ownerAlertsInitializedRef = useRef<boolean>(false);
  const ownerSeenRequestIdsRef = useRef<Set<string>>(new Set());
  const [platformClients, setPlatformClients] = useState<SaaSClientRecord[]>([]);
  const [legalDocuments, setLegalDocuments] = useState<LegalDocumentsMap>(() =>
    loadLocalLegalDocuments()
  );
  const [legalAcceptances, setLegalAcceptances] = useState<LegalAcceptanceRecord[]>([]);
  const [userLatestAcceptance, setUserLatestAcceptance] =
    useState<LegalAcceptanceRecord | null>(null);
  const [legalAcceptanceCheckedForUid, setLegalAcceptanceCheckedForUid] = useState<string>('');

  // Phase 24: Adaptive Business Profiles & Tenant-Isolated Adaptive State
  const [businessProfiles, setBusinessProfiles] = useState<BusinessProfile[]>(() =>
    loadLocalBusinessProfiles()
  );
  const [tenantAdaptiveState, setTenantAdaptiveState] = useState<TenantAdaptiveState>(() =>
    loadLocalTenantAdaptiveState(activeStoreId, 'building')
  );

  // Phase 25: Owner-only Tenant Lifecycle, Screen Gating, Provisioned Accounts & Bound Codes
  const [lifecycleData, setLifecycleData] = useState<TenantLifecycleData>(() =>
    loadLocalLifecycleData()
  );
  const [activeTenantScreenConfig, setActiveTenantScreenConfig] =
    useState<TenantScreenConfig | null>(null);
  const [tenantCustomizationRaw, setActiveTenantCustomization] =
    useState<TenantCustomizationConfig | null>(null);
  // The store manager is never restricted: ignore hidden screens and locked groups.
  const activeTenantCustomization = useMemo<TenantCustomizationConfig | null>(
    () =>
      tenantCustomizationRaw && cloudUser?.role === 'admin'
        ? {
            ...tenantCustomizationRaw,
            hiddenTabs: [],
            lockedGroups: {} as TenantCustomizationConfig['lockedGroups'],
          }
        : tenantCustomizationRaw,
    [tenantCustomizationRaw, cloudUser?.role]
  );
  const landingAppliedRef = useRef<string>('');
  const [currentProvisionedAccount, setCurrentProvisionedAccount] =
    useState<ProvisionedClientAccount | null>(null);
  const [showOpeningBalancesWizard, setShowOpeningBalancesWizard] = useState(false);

  useEffect(() => {
    void loadBusinessProfiles().then((list) => {
      if (list && list.length > 0) setBusinessProfiles(list);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setTenantAdaptiveState(loadLocalTenantAdaptiveState(activeStoreId, 'building'));
    void loadTenantAdaptiveState(activeStoreId, 'building').then((loaded) => {
      if (!cancelled) setTenantAdaptiveState(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [activeStoreId, firebaseUid]);

  // Public subscription: CMS content & public legal docs only (no real customer data)
  useEffect(() => {
    const unsub = subscribePublicMarketingSiteConfig((cfg) => {
      setMarketingSiteConfig(cfg);
    });
    const unsubLegal = subscribePublicLegalDocuments((docs) => {
      setLegalDocuments(docs);
    });
    return () => {
      unsub();
      unsubLegal();
    };
  }, []);

  // Owner-only subscription: Requests, converted SaaS clients, full legal docs, acceptances, sessions & security alerts
  useEffect(() => {
    if (!isOwnerSuperAdmin || !auth.currentUser?.emailVerified) {
      setSubscriptionRequests([]);
      setPlatformClients([]);
      setLegalAcceptances([]);
      setOwnerSessions([]);
      setSecurityAlerts([]);
      setOwnerNewRequestToasts([]);
      ownerAlertsInitializedRef.current = false;
      ownerSeenRequestIdsRef.current = new Set();
      return;
    }
    ownerAlertsInitializedRef.current = false;
    ownerSeenRequestIdsRef.current = new Set();

    const unsubReqs = subscribeOwnerSubscriptionRequests((list, meta) => {
      setSubscriptionRequests(list);
      const fromServerSnapshot = Boolean(meta?.fromCloudSnapshot && !meta?.fromCache);
      const diff = detectNewSubscriptionRequests({
        initialized: ownerAlertsInitializedRef.current,
        prevSeenIds: ownerSeenRequestIdsRef.current,
        incomingRequests: list,
        fromServerSnapshot,
      });
      ownerAlertsInitializedRef.current = diff.nextInitialized;
      ownerSeenRequestIdsRef.current = diff.nextSeenIds;

      if (diff.newlyArrived.length > 0) {
        const prefs = ownerRequestAlertPrefsRef.current;
        if (prefs.soundEnabled) {
          playOwnerRequestChime(prefs.volume);
        }
        if (prefs.toastEnabled) {
          setOwnerNewRequestToasts((prev) => {
            const existing = new Set(prev.map((p) => p.id));
            const additions = diff.newlyArrived.filter((r) => !existing.has(r.id));
            return additions.length > 0 ? [...additions, ...prev].slice(0, 8) : prev;
          });
        }
        if (prefs.browserNotificationsEnabled) {
          for (const req of diff.newlyArrived) {
            showOwnerBrowserNotification(req, {
              onOpen: () => {
                setOwnerPanelNavCommand({
                  tab: 'orders',
                  requestId: req.id,
                  nonce: Date.now(),
                });
                if (impersonationRef.current) {
                  setImpersonationSession(null);
                  setActiveTenantStoreOverride(null);
                  impersonationRef.current = null;
                } else {
                  setActiveScreen('ownerPanel');
                }
              },
            });
          }
        }
      }
    }, (err) => {
      console.error('Failed to subscribe to subscriptionRequests:', err);
      notify(
        'تعذر تحميل طلبات الاشتراك من قاعدة البيانات (تأكد من نشر قواعد Firestore وصلاحيات المالك).',
        'error'
      );
    });
    const unsubClients = subscribeOwnerPlatformClients((list) => {
      setPlatformClients(list);
    });
    const unsubDocs = subscribeOwnerLegalDocuments((docs) => {
      setLegalDocuments(docs);
    });
    const unsubAcc = subscribeOwnerLegalAcceptances((items) => {
      setLegalAcceptances(items);
    });
    const unsubSessions = subscribeOwnerSessions((items) => {
      setOwnerSessions(items);
    });
    const unsubAlerts = subscribeSecurityAlerts((items) => {
      setSecurityAlerts(items);
    });
    return () => {
      unsubReqs();
      unsubClients();
      unsubDocs();
      unsubAcc();
      unsubSessions();
      unsubAlerts();
    };
  }, [isOwnerSuperAdmin]);

  const navigatePublicView = useCallback(
    (next: 'marketing' | 'login' | 'privacy' | 'terms') => {
      setPublicViewMode(next);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('page');
        url.searchParams.delete('login');
        if (next === 'privacy' || next === 'terms') {
          url.searchParams.set('page', next);
        } else if (next === 'login') {
          url.searchParams.set('login', '1');
        }
        window.history.replaceState({}, '', url.toString());
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

  const handleTogglePublicDarkMode = useCallback(() => {
    setPublicDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('almakhzan_public_dark_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const newSubscriptionRequestsCount = useMemo(
    () => subscriptionRequests.filter((r) => r.status === 'new').length,
    [subscriptionRequests]
  );

  // Dynamic browser tab title strictly for verified owner (tenants handled below with effectiveSettings)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isOwnerSuperAdmin && !impersonationSession && auth.currentUser?.emailVerified) {
      document.title = formatTabTitleWithCount(newSubscriptionRequestsCount);
    }
  }, [isOwnerSuperAdmin, impersonationSession, newSubscriptionRequestsCount]);

  const handleChangeOwnerRequestAlertPrefs = useCallback(
    (next: OwnerRequestAlertPrefs) => {
      const saved = saveOwnerRequestAlertPrefs(next);
      setOwnerRequestAlertPrefs(saved);
    },
    []
  );

  const handleOpenRequestFromToast = useCallback(
    (req: MinimalSubscriptionRequest) => {
      setOwnerNewRequestToasts((prev) => prev.filter((item) => item.id !== req.id));
      if (!String(req.id).startsWith('test_')) {
        setOwnerPanelNavCommand({
          tab: 'orders',
          requestId: req.id,
          nonce: Date.now(),
        });
      }
      if (impersonationRef.current) {
        setOwnerConsoleOpen(true);
      } else if (!ownerConsoleOpen) {
        setActiveScreen('ownerPanel');
      }
    },
    [ownerConsoleOpen, setOwnerConsoleOpen]
  );

  const handleTestOwnerRequestAlert = useCallback(() => {
    const sample = createSampleTestRequest();
    const prefs = ownerRequestAlertPrefsRef.current;
    if (prefs.soundEnabled) {
      playOwnerRequestChime(prefs.volume);
    }
    if (prefs.toastEnabled) {
      setOwnerNewRequestToasts((prev) => [sample, ...prev].slice(0, 5));
    }
    if (prefs.browserNotificationsEnabled) {
      showOwnerBrowserNotification(sample, {
        force: true,
        onOpen: () => handleOpenRequestFromToast(sample),
      });
    }
  }, [handleOpenRequestFromToast]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!firebaseUid && (publicViewMode === 'marketing' || publicViewMode === 'privacy' || publicViewMode === 'terms')) {
      document.documentElement.classList.toggle('dark', publicDarkMode);
    }
  }, [firebaseUid, publicViewMode, publicDarkMode]);

  const storeRef = useRef<StoreState>(store);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());
  const trainingModeRef = useRef<boolean>(false);
  const preTrainingSnapshotRef = useRef<StoreState | null>(null);
  const dailyBackupCheckedRef = useRef<string>('');
  const readOnlyBlockedRef = useRef<boolean>(false);
  const currentUserRef = useRef<CloudUser | null>(
    isDevPreview ? DEV_PREVIEW_USER : null
  );

  const [activeScreen, setActiveScreen] = useState<'home' | NavTab>('home');
  const activeScreenRef = useRef<'home' | NavTab>('home');
  const [posCategory, setPosCategory] = useState<'all' | CategoryId>('all');
  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<
    'all' | 'low' | 'out'
  >('all');
  const [inventoryOpenNewNonce, setInventoryOpenNewNonce] = useState(0);
  const [customersInitialTab, setCustomersInitialTab] = useState<
    'customers' | 'suppliers'
  >('customers');
  const [customersTabNonce, setCustomersTabNonce] = useState(0);
  const [settingsFocusSection, setSettingsFocusSection] = useState<
    'general' | 'backup' | 'appearance'
  >('general');
  const [settingsFocusNonce, setSettingsFocusNonce] = useState(0);
  const [pendingAdjustmentStocktakeId, setPendingAdjustmentStocktakeId] =
    useState<string | null>(null);
  const [projectsFilterCustomerId, setProjectsFilterCustomerId] =
    useState<string | null>(null);
  const [pendingDeliveryInvoiceId, setPendingDeliveryInvoiceId] =
    useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [now, setNow] = useState<Date>(() => new Date());
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [localDarkOverride, setLocalDarkOverride] = useState<boolean | null>(null);
  const [personalAppearanceOverride, setPersonalAppearanceOverride] =
    useState<Partial<AppAppearancePreferences> | null>(null);
  const appearanceSyncTimerRef = useRef<number | null>(null);
  const [preAuthLangPrefs, setPreAuthLangPrefs] = useState<LanguagePreferences>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('almakhzan_preauth_lang_v1') : null;
      if (raw) return normalizeLanguagePreferences(JSON.parse(raw), DEFAULT_LANGUAGE_PREFS);
    } catch {
      // ignore storage errors
    }
    return DEFAULT_LANGUAGE_PREFS;
  });
  const [personalLanguageOverride, setPersonalLanguageOverride] =
    useState<Partial<LanguagePreferences> | null>(null);
  const languageSyncTimerRef = useRef<number | null>(null);
  const [pendingExitConfirm, setPendingExitConfirm] = useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const notify = (
    message: string,
    type: 'success' | 'error' | 'info' = 'success'
  ) => {
    const cleanMsg = type === 'error' ? translateErrorToArabic(message) : message;
    if (type === 'error') {
      logAppError({
        error: cleanMsg,
        source: 'app_action',
        rawDetails: message,
      });
    }
    setToast({ message: cleanMsg, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === cleanMsg ? null : curr));
    }, type === 'error' ? 6500 : 3400);
  };

  const getActorName = (state: StoreState): string => {
    if (impersonationRef.current) return SUPPORT_ACTOR_LABEL;
    return currentUserRef.current?.fullName || state.settings.cashierName;
  };

  const guardWritable = (actionLabel = 'هذا الإجراء'): boolean => {
    const imp = impersonationRef.current;
    if (imp) {
      const check = canOwnerWriteDuringImpersonation(imp);
      if (!check.allowed) {
        if (check.reason === 'preview_readonly') {
          notify(
            'أنت في وضع المعاينة (قراءة فقط) — بدّل إلى وضع التجهيز لإجراء تعديلات.',
            'info'
          );
          return false;
        }
        if (check.reason === 'needs_confirmation') {
          setSetupConfirmOpen(true);
          return false;
        }
      }
    }
    if (readOnlyBlockedRef.current) {
      notify(
        `النظام في وضع القراءة فقط لانتهاء الاشتراك — لا يمكن تنفيذ "${actionLabel}". يمكنك تصفح البيانات وطباعة التقارير وتصدير النسخ الاحتياطية.`,
        'error'
      );
      return false;
    }
    return true;
  };

  const setStore = useCallback(
    (updater: StoreState | ((prev: StoreState) => StoreState)) => {
      const imp = impersonationRef.current;
      if (imp) {
        const check = canOwnerWriteDuringImpersonation(imp);
        if (!check.allowed) {
          if (check.reason === 'preview_readonly') {
            notify(
              'أنت في وضع المعاينة (قراءة فقط) — لم يتم تغيير أي بيانات.',
              'info'
            );
            return;
          }
          if (check.reason === 'needs_confirmation') {
            setSetupConfirmOpen(true);
            return;
          }
        }
      }
      if (readOnlyBlockedRef.current && !trainingModeRef.current) {
        notify(
          'النظام في وضع القراءة فقط لانتهاء الاشتراك — يمكنك التصفح والطباعة وتصدير النسخ الاحتياطية فقط.',
          'error'
        );
        return;
      }
      const prev = storeRef.current;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return;
      storeRef.current = next;
      setStoreState(next);
      if (isOfflineWorkspace || trainingModeRef.current || ownerAppWorkspaceRef.current) return;
      syncChainRef.current = syncChainRef.current
        .catch(() => undefined)
        .then(() => commitStoreDiff(prev, next))
        .catch((err) => {
          notify(translateErrorToArabic(err), 'error');
        });
      if (imp && imp.mode === 'setup') {
        void appendOwnerAuditLog({
          id: uniqueId('oaudit'),
          timestamp: new Date().toISOString(),
          actor: 'إدارة المنصة',
          action: 'impersonation_edit',
          target: imp.client.storeName,
          details: `تعديل بيانات العميل في وضع التجهيز (${imp.client.storeName})`,
        }).then((logs) => setOwnerAuditLogs(logs));
      }
    },
    [isOfflineWorkspace]
  );

  const makeAuditEntry = (
    actor: string,
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ): AuditLogEntry => ({
    id: uniqueId('log'),
    timestamp: new Date().toISOString(),
    actor,
    action,
    entity,
    details,
  });

  const appendAuditLog = (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => {
    setStore((prev) => ({
      ...prev,
      auditLogs: [
        makeAuditEntry(getActorName(prev), action, entity, details),
        ...prev.auditLogs,
      ].slice(0, 300),
      lastSavedAt: new Date().toISOString(),
    }));
  };

  // Live clock tick & anti-rollback server time high-water mark every 30s
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
      setClockState((prev) => bumpClockHighWaterMark(prev));
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Load Public Branding for Login Screen & PWA assets (honors ?shop=... private client URL)
  useEffect(() => {
    let active = true;
    const shopCode = !firebaseUid ? getShopCodeFromUrl() : '';
    const brandingTarget = shopCode || activeStoreId;
    void loadPublicBranding(brandingTarget).then((proj) => {
      if (active) setPublicBranding(proj);
    });
    return () => {
      active = false;
    };
  }, [activeStoreId, firebaseUid]);

  // Subscribe Platform Control & Owner Vault (strictly gated to verified owner)
  useEffect(() => {
    if (!isOwnerSuperAdmin || !auth.currentUser?.emailVerified) {
      return;
    }
    const unsub = subscribePlatformControl(activeStoreId, (nextControl) => {
      setPlatformControl(nextControl);
      setPublicBranding(buildPublicBrandingProjection(nextControl));
    });
    if (firebaseUid) {
      void syncServerClockAnchor(firebaseUid).then((c) => setClockState(c));
    }
    void loadOwnerVault().then((v) => setOwnerVault(v));
    void loadOwnerAuditLogs().then((logs) => setOwnerAuditLogs(logs));
    return () => unsub();
  }, [activeStoreId, firebaseUid, isOwnerSuperAdmin]);

  const trustedClockSnapshot = useMemo(
    () => getTrustedClockSnapshot(clockState),
    [clockState, now]
  );

  // Subscribe to real-time tenantStatus projection for non-owner users (approval gate + live duration edits)
  const effectiveClientTenantId = !isOwnerSuperAdmin
    ? cloudUser?.tenantId || activeStoreId
    : '';
  useEffect(() => {
    if (isOwnerSuperAdmin || !firebaseUid || !effectiveClientTenantId) {
      setActiveTenantStatus(null);
      setActiveTenantStatusLoaded(false);
      return;
    }
    setActiveTenantStatusLoaded(false);
    return subscribeTenantStatusProjection(
      effectiveClientTenantId,
      (status) => {
        setActiveTenantStatus(status);
      },
      () => {
        setActiveTenantStatusLoaded(true);
      }
    );
  }, [isOwnerSuperAdmin, firebaseUid, effectiveClientTenantId]);

  useEffect(() => {
    if (isOwnerSuperAdmin || !firebaseUid || !effectiveClientTenantId) {
      setActiveTenantPerks(null);
      return;
    }
    return subscribeTenantPerksProjection(effectiveClientTenantId, (proj) => {
      setActiveTenantPerks(proj);
    });
  }, [isOwnerSuperAdmin, firebaseUid, effectiveClientTenantId]);

  // Self-heal platform branding if legacy reset accidentally saved a client name as global platform name
  const brandHealAttemptedRef = useRef(false);
  useEffect(() => {
    if (!isOwnerSuperAdmin || !auth.currentUser?.emailVerified) return;
    if (platformClients.length === 0 || brandHealAttemptedRef.current) return;
    if (isPlatformBrandPollutedByClient(platformControl.branding.storeName, platformClients)) {
      brandHealAttemptedRef.current = true;
      const healedControl: PlatformControlState = {
        ...platformControl,
        branding: {
          ...platformControl.branding,
          storeName: PLATFORM_DEFAULT_BRAND_NAME,
        },
        license: {
          ...platformControl.license,
          customerName:
            platformControl.license.customerName === 'العميل الرئيسي — المخزن الشامل'
              ? 'منصة المخزن الشامل'
              : platformControl.license.customerName,
        },
        updatedAt: new Date().toISOString(),
      };
      setPlatformControl(healedControl);
      setPublicBranding(buildPublicBrandingProjection(healedControl));
      void savePlatformControl(healedControl).catch(() => undefined);
    }
  }, [isOwnerSuperAdmin, platformClients, platformControl]);

  const isTenantUnapprovedPending = false;
  const isTenantBlockedByOwner = false;

  const clientLicenseResolution = useMemo(
    () =>
      resolveEffectiveClientLicense({
        isOwnerSuperAdmin,
        platformLicense: platformControl.license,
        tenantStatus: activeTenantStatus,
        tenantStatusLoaded: activeTenantStatusLoaded,
        planNameHint: activeTenantPerks?.planName || null,
      }),
    [
      isOwnerSuperAdmin,
      platformControl.license,
      activeTenantStatus,
      activeTenantStatusLoaded,
      activeTenantPerks?.planName,
    ]
  );

  const effectiveClientLicense = clientLicenseResolution.license;
  const isClientLicenseLoading = clientLicenseResolution.isLoading;
  const effectiveClientPlanLabel = clientLicenseResolution.planLabel;
  const hasVerifiedClientLicense = clientLicenseResolution.hasVerifiedPlan;

  const licenseStatus = useMemo(() => {
    return evaluateLicenseStatus(
      {
        ...platformControl.license,
        plan: 'lifetime',
        suspended: false,
        endDate: '2099-12-31',
      },
      trustedClockSnapshot.trustedNowMs
    );
  }, [platformControl.license, trustedClockSnapshot.trustedNowMs]);

  const readOnlyBlocked = Boolean(
    storeReady && !isOwnerSuperAdmin && !trainingMode && licenseStatus.isReadOnly
  );
  readOnlyBlockedRef.current = readOnlyBlocked;

  const effectiveSettings = useMemo<StoreSettings>(() => {
    if (isOwnerSuperAdmin && !impersonationSession) {
      return {
        ...store.settings,
        storeName: platformControl.branding.storeName || store.settings.storeName,
        storeSubtitle:
          platformControl.branding.storeSubtitle || store.settings.storeSubtitle,
        logoUrl:
          platformControl.branding.logoUrl !== undefined
            ? platformControl.branding.logoUrl
            : store.settings.logoUrl,
        primaryAccent:
          platformControl.branding.primaryAccent || store.settings.primaryAccent,
      };
    }
    // Phase 44: Client identity comes strictly from their own store & tenantBranding (never overwritten by platformControl).
    return activeTenantCustomization?.tenantBranding
      ? mergeBrandingSnapshotIntoSettings(
          store.settings,
          activeTenantCustomization.tenantBranding
        )
      : store.settings;
  }, [
    isOwnerSuperAdmin,
    impersonationSession,
    store.settings,
    platformControl.branding,
    activeTenantCustomization?.tenantBranding,
  ]);

  const brandedStore = useMemo<StoreState>(
    () => ({
      ...store,
      settings: effectiveSettings,
    }),
    [store, effectiveSettings]
  );

  const effectiveDarkMode =
    localDarkOverride !== null
      ? localDarkOverride
      : Boolean(effectiveSettings.darkMode);

  // Sync Dark Mode, Primary Accent & Isolated Branding (Tab Title, Favicon, PWA Manifest & Icon)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', effectiveDarkMode);
    const shopCode = !firebaseUid ? getShopCodeFromUrl() : '';
    const isOwnerView =
      isOwnerSuperAdmin && !impersonationSession && Boolean(auth.currentUser?.emailVerified);
    const targetBranding = isOwnerView
      ? platformControl.branding
      : !firebaseUid && shopCode
        ? {
            ...platformControl.branding,
            storeName: publicBranding.storeName || platformControl.branding.storeName,
            storeSubtitle: publicBranding.storeSubtitle ?? '',
            logoUrl: publicBranding.logoUrl ?? '',
            primaryAccent: publicBranding.primaryAccent || 'blue',
            customPrimaryHex: '',
            showLogoIn: {
              header: true,
              login: true,
              invoice: true,
              reports: true,
              favicon: true,
              pwaIcon: true,
            },
          }
        : firebaseUid
          ? {
              ...platformControl.branding,
              storeName: effectiveSettings.storeName || platformControl.branding.storeName,
              storeSubtitle: effectiveSettings.storeSubtitle || '',
              logoUrl: effectiveSettings.logoUrl || '',
              primaryAccent: effectiveSettings.primaryAccent || 'blue',
              customPrimaryHex: '',
              showLogoIn: {
                header: true,
                login: true,
                invoice: true,
                reports: true,
                favicon: true,
                pwaIcon: true,
              },
            }
          : platformControl.branding;

    applyDynamicBrandingToDocument(targetBranding);
    if (isOwnerView) {
      document.title = formatTabTitleWithCount(newSubscriptionRequestsCount);
    } else if (targetBranding.storeName) {
      document.title = targetBranding.storeName;
    } else {
      document.title = OWNER_APP_FULL_TITLE;
    }
    document.documentElement.setAttribute(
      'data-accent',
      targetBranding.primaryAccent || effectiveSettings.primaryAccent || 'blue'
    );
  }, [
    effectiveDarkMode,
    effectiveSettings.primaryAccent,
    effectiveSettings.storeName,
    effectiveSettings.storeSubtitle,
    effectiveSettings.logoUrl,
    platformControl.branding,
    publicBranding.storeName,
    publicBranding.storeSubtitle,
    publicBranding.logoUrl,
    publicBranding.primaryAccent,
    firebaseUid,
    isOwnerSuperAdmin,
    impersonationSession,
    newSubscriptionRequestsCount,
  ]);

  // Onboarding tour is now strictly on-demand via its dedicated button in the header menu or settings/guide.

  // Firebase Authentication Gate
  useEffect(() => {
    if (isOfflineWorkspace) return;
    let active = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setActiveTenantStoreOverride(null);
        setIsOwnerSuperAdmin(false);
        setOwnerEmailUnverified(false);
        setOwnerRegistry(null);
        setFirebaseUid(null);
        setFirebaseEmail(null);
        setIsSessionLocked(false);
        setCloudUser(null);
        currentUserRef.current = null;
        setAuthConnectionError(null);
        setCloudUsers([]);
        setStoreReady(false);
        setStoreMissing(false);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      setAuthConnectionError(null);
      setFirebaseUid(fbUser.uid);
      setFirebaseEmail(fbUser.email || null);

      setOwnerEmailUnverified(false);
      setIsOwnerSuperAdmin(false);
      const internalTenantId = extractTenantIdFromInternalEmail(fbUser.email);
      setActiveTenantStoreOverride(internalTenantId || null);

      try {
        const profile = await ensureCloudUserProfile(fbUser);
        if (!active) return;
        if (profile.tenantId && !extractTenantIdFromInternalEmail(fbUser.email)) {
          setActiveTenantStoreOverride(profile.tenantId);
        }
        currentUserRef.current = profile;
        setCloudUser(profile);
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'FIRESTORE_OFFLINE_NO_CACHE') {
          setAuthConnectionError(
            'تعذر الوصول إلى خادم قاعدة البيانات السحابية خلال المهلة المحددة. يرجى التأكد من اتصال الإنترنت ثم إعادة المحاولة.'
          );
        } else {
          setAuthConnectionError(translateErrorToArabic(err));
        }
      } finally {
        if (active) setAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [isOfflineWorkspace, authRetryNonce, currentDeviceId]);

  // Live sync current user's own profile (for instant role/activation updates)
  useEffect(() => {
    if (isOfflineWorkspace || !authReady || !firebaseUid || ownerEmailUnverified) return;
    return subscribeCurrentUserProfile(
      firebaseUid,
      (profile) => {
        currentUserRef.current = profile;
        setCloudUser(profile);
        if (profile?.email && !impersonationRef.current) {
          const profileEmail = profile.email.trim().toLowerCase();
          const alreadyRemembered = loadKnownDeviceProfiles().some(
            (p) => p.email === profileEmail
          );
          if (alreadyRemembered) {
            saveKnownDeviceProfile({
              email: profileEmail,
              displayName: profile.fullName || undefined,
              username: profile.username || undefined,
              uid: profile.uid,
              photoUrl: profile.photoUrl || undefined,
              deviceId: currentDeviceId,
              savedAt: new Date().toISOString(),
            });
          }
        }
      },
      (err) => {
        setAuthConnectionError(translateErrorToArabic(err));
      }
    );
  }, [isOfflineWorkspace, authReady, firebaseUid, ownerEmailUnverified, currentDeviceId]);

  const isStaffActive = Boolean(
    isOwnerSuperAdmin ||
      (cloudUser && cloudUser.active && cloudUser.role !== 'pending')
  );
  const isAdminUser = Boolean(
    isOwnerSuperAdmin || (isStaffActive && cloudUser?.role === 'admin')
  );

  // Auto-lock session based on Owner Global Security Policy (15 minutes enforced for owner)
  const dynamicIdleLockMs = isOwnerSuperAdmin
    ? OWNER_IDLE_LOCK_MS
    : Math.max(1, Number(platformControl.securityPolicy.idleTimeoutMinutes || 15)) *
        60 *
        1000 || DEFAULT_SESSION_IDLE_LOCK_MS;

  useEffect(() => {
    if (
      isOfflineWorkspace ||
      catalogMode ||
      !isStaffActive ||
      !storeReady ||
      storeMissing
    ) {
      return;
    }
    let timerId = window.setTimeout(() => {
      setIsSessionLocked(true);
    }, dynamicIdleLockMs);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setIsSessionLocked(true);
      }, dynamicIdleLockMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'keydown',
      'pointerdown',
      'scroll',
      'touchstart',
    ];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [
    isOfflineWorkspace,
    catalogMode,
    isStaffActive,
    storeReady,
    storeMissing,
    isSessionLocked,
    dynamicIdleLockMs,
  ]);

  // Realtime store workspace + 20 subcollections subscription (isolated per tenant)
  // Verified owner has NO personal operational store — skip subscription unless impersonating a client.
  useEffect(() => {
    if (isOfflineWorkspace) return;
    if (!authReady || !firebaseUid || !isStaffActive || ownerEmailUnverified) {
      setStoreReady(false);
      setStoreMissing(false);
      return;
    }
    if (isOwnerSuperAdmin && !impersonationSession) {
      setStoreMissing(false);
      setStoreReady(true);
      return;
    }
    // Phase 33: Do NOT load ANY store data for unapproved or blocked tenants
    if (isTenantUnapprovedPending || isTenantBlockedByOwner) {
      setStoreReady(false);
      setStoreMissing(false);
      return;
    }

    setStoreReady(false);
    setStoreMissing(false);
    return subscribeStoreRealtime(
      (incomingStore, meta) => {
        if (trainingModeRef.current || ownerAppWorkspaceRef.current) return;
        storeRef.current = incomingStore;
        setStoreState(incomingStore);
        if (meta) setSyncMeta(meta);
        setStoreMissing(false);
        setStoreReady(true);
      },
      () => {
        if (trainingModeRef.current || ownerAppWorkspaceRef.current) return;
        setStoreMissing(true);
        setStoreReady(true);
      },
      (meta) => setSyncMeta(meta),
      cloudUser?.role,
      (err) => {
        setAuthConnectionError(translateErrorToArabic(err));
      }
    );
  }, [
    isOfflineWorkspace,
    authReady,
    firebaseUid,
    isStaffActive,
    ownerEmailUnverified,
    isOwnerSuperAdmin,
    impersonationSession,
    cloudUser?.role,
    activeEnv,
    activeStoreId,
    isTenantUnapprovedPending,
    isTenantBlockedByOwner,
  ]);

  // Debounced local snapshot backup for offline resilience & zero-loss recovery
  // Phase 46: NEVER write tenant localStorage cache while Owner is in preview / impersonation / full-app explorer mode.
  useEffect(() => {
    if (
      !storeReady ||
      isDevPreview ||
      trainingMode ||
      impersonationSession ||
      ownerAppWorkspaceOpen
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(getActiveStorageKey(), JSON.stringify(store));
      } catch {
        // ignore storage quota overflow
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    store,
    storeReady,
    isDevPreview,
    trainingMode,
    activeEnv,
    activeStoreId,
    impersonationSession,
    ownerAppWorkspaceOpen,
  ]);

  // Automatic Daily Backup (once per day per active environment + tenant; blocked during impersonation / owner explorer)
  useEffect(() => {
    if (
      !storeReady ||
      storeMissing ||
      isDevPreview ||
      trainingMode ||
      impersonationSession ||
      ownerAppWorkspaceOpen
    ) {
      return;
    }
    const todayKey = new Date().toISOString().slice(0, 10);
    const checkKey = `${activeStoreId}:${activeEnv}:${todayKey}`;
    if (dailyBackupCheckedRef.current === checkKey) return;
    dailyBackupCheckedRef.current = checkKey;

    ensureDailyAutoBackup(storeRef.current, activeEnv);
    setBackupHistory(listBackupSnapshots(activeEnv));
  }, [
    storeReady,
    storeMissing,
    isDevPreview,
    trainingMode,
    activeEnv,
    activeStoreId,
    impersonationSession,
    ownerAppWorkspaceOpen,
  ]);

  // Sync runtime Error Logger context & listen for recorded errors
  useEffect(() => {
    const activeTabLabel =
      activeScreen === 'home'
        ? 'الشاشة الرئيسية'
        : NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeScreen)
            ?.label || activeScreen;
    setErrorLoggerContext({
      page: activeTabLabel,
      tabId: activeScreen === 'home' ? undefined : activeScreen,
      userName: cloudUser?.fullName || store.settings.cashierName || 'مستخدم',
      userRole: cloudUser?.role,
      env: activeEnv,
    });
  }, [activeScreen, cloudUser?.fullName, cloudUser?.role, activeEnv, store.settings.cashierName]);

  useEffect(() => {
    const refreshLogs = () => setErrorLogs(listAppErrorLogs());
    window.addEventListener(ERROR_LOGGED_EVENT, refreshLogs);
    return () => window.removeEventListener(ERROR_LOGGED_EVENT, refreshLogs);
  }, []);

  // Admin-only live list of Cloud Users & Pre-approved Invites
  useEffect(() => {
    if (isOfflineWorkspace || !authReady || !firebaseUid || !isAdminUser || ownerEmailUnverified) {
      if (!isOfflineWorkspace) {
        setCloudUsers([]);
        setUserInvites([]);
        setTenantSessions([]);
      }
      return;
    }
    const scopeTenant = isOwnerSuperAdmin
      ? undefined
      : cloudUser?.tenantId || activeStoreId;
    const unsubUsers = subscribeCloudUsers((list) => {
      setCloudUsers(list);
    }, scopeTenant);
    const unsubInvites = subscribeUserInvites((list) => {
      setUserInvites(list);
    });
    const sessionStoreId = cloudUser?.tenantId || activeStoreId;
    const unsubSessions = subscribeTenantSessions(sessionStoreId, (list) => {
      setTenantSessions(list);
    });
    return () => {
      unsubUsers();
      unsubInvites();
      unsubSessions();
    };
  }, [
    isOfflineWorkspace,
    authReady,
    firebaseUid,
    isAdminUser,
    ownerEmailUnverified,
    isOwnerSuperAdmin,
    cloudUser?.tenantId,
    activeStoreId,
    cloudUsersRefreshNonce,
  ]);

  // Realtime subscription to Public Catalog Online Orders (Cloud mode) + Preview localStorage merge
  useEffect(() => {
    if (isOfflineWorkspace) {
      if (catalogMode) return;
      try {
        const raw = localStorage.getItem(PREVIEW_ORDERS_STORAGE_KEY);
        if (raw) {
          const previewOrders = JSON.parse(raw);
          if (Array.isArray(previewOrders) && previewOrders.length > 0) {
            const curr = storeRef.current;
            const existingIds = new Set((curr.onlineOrders || []).map((o) => o.id));
            const newOrders = previewOrders.filter(
              (o) => o && o.id && !existingIds.has(o.id)
            );
            if (newOrders.length > 0) {
              const merged = [...newOrders, ...(curr.onlineOrders || [])];
              const nextState = { ...curr, onlineOrders: merged };
              storeRef.current = nextState;
              setStoreState(nextState);
            }
          }
        }
      } catch {
        // ignore invalid preview storage
      }
      return;
    }
    if (
      catalogMode ||
      !authReady ||
      !firebaseUid ||
      !isStaffActive ||
      ownerEmailUnverified ||
      (isOwnerSuperAdmin && !impersonationSession)
    ) {
      return;
    }
    return subscribeOnlineOrders(
      (orders) => {
        if (trainingModeRef.current || ownerAppWorkspaceRef.current) return;
        const curr = storeRef.current;
        const nextState = { ...curr, onlineOrders: orders };
        storeRef.current = nextState;
        setStoreState(nextState);
      },
      (err) => {
        const msg = err instanceof Error ? err.message : String(err || '');
        if (msg.toLowerCase().includes('permission')) {
          return;
        }
        console.warn('Online orders subscription error:', msg);
      }
    );
  }, [
    isOfflineWorkspace,
    catalogMode,
    authReady,
    firebaseUid,
    isStaffActive,
    ownerEmailUnverified,
    isOwnerSuperAdmin,
    impersonationSession,
    activeEnv,
    activeStoreId,
  ]);

  const lowStockProducts = useMemo(
    () => store.products.filter((p) => p.stock <= p.minStock),
    [store.products]
  );

  const dueChequesAlerts = useMemo(() => {
    const todayMs = new Date().setHours(0, 0, 0, 0);
    return store.cheques.filter((c) => {
      if (c.status !== 'pending') return false;
      const dueMs = new Date(c.dueDate).setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((dueMs - todayMs) / 86400000);
      return diffDays <= (c.alertDaysBefore || 3);
    });
  }, [store.cheques]);

  const overdueInstallmentAlerts = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const list: { planId: string; planNumber: number; customerName: string; dueDate: string; amount: number }[] = [];
    store.installmentPlans.forEach((plan) => {
      if (plan.status === 'completed') return;
      plan.installments.forEach((inst) => {
        if (inst.status !== 'paid' && inst.dueDate <= todayIso) {
          list.push({
            planId: plan.id,
            planNumber: plan.planNumber,
            customerName: plan.customerName,
            dueDate: inst.dueDate,
            amount: Math.max(0, inst.amount - inst.paidAmount),
          });
        }
      });
    });
    return list;
  }, [store.installmentPlans]);

  const totalAlertsCount =
    lowStockProducts.length +
    dueChequesAlerts.length +
    overdueInstallmentAlerts.length;

  const suppliers = useMemo(
    () => store.customers.filter((c) => c.type === 'supplier'),
    [store.customers]
  );

  const productSearchIndex = useMemo(
    () => new ProductSearchIndex(store.products),
    [store.products]
  );

  const invoiceSearchIndex = useMemo(
    () => new InvoiceSearchIndex(store.invoices),
    [store.invoices]
  );

  const branchSlice = useMemo(
    () => filterStoreSliceByBranch(store, store.activeBranchId),
    [store]
  );

  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return null;
    const products = productSearchIndex.search(globalSearch).slice(0, 4);
    const customers = store.customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 3);
    const invoices = invoiceSearchIndex.search(globalSearch).slice(0, 3);
    return { products, customers, invoices };
  }, [globalSearch, productSearchIndex, invoiceSearchIndex, store.customers]);

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      }).format(now),
    [now]
  );

  const formattedClock = useMemo(
    () =>
      new Intl.DateTimeFormat('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(now),
    [now]
  );

  const isOwnerFullAppMode = isOwnerSuperAdmin && !impersonationSession && ownerAppWorkspaceOpen;

  const effectiveCloudUser = useMemo<CloudUser | null>(() => {
    if (isOwnerSuperAdmin && impersonationSession) {
      return resolveImpersonatedUser(impersonationSession, cloudUsers);
    }
    if (isOwnerFullAppMode) {
      return {
        uid: firebaseUid || cloudUser?.uid || 'owner_super_admin',
        email: firebaseEmail || cloudUser?.email || '',
        fullName: cloudUser?.fullName || 'صاحب التطبيق',
        role: 'admin',
        active: true,
        createdAtIso: cloudUser?.createdAtIso || new Date().toISOString(),
        uiPreferences: cloudUser?.uiPreferences,
      };
    }
    return cloudUser;
  }, [isOwnerSuperAdmin, impersonationSession, isOwnerFullAppMode, cloudUsers, cloudUser, firebaseUid, firebaseEmail]);

  const isEffectiveOwnerSuperAdmin = isOwnerSuperAdmin && !impersonationSession;

  const currentUser = useMemo(
    () =>
      effectiveCloudUser && effectiveCloudUser.active && effectiveCloudUser.role !== 'pending'
        ? {
            id: effectiveCloudUser.uid,
            fullName: effectiveCloudUser.fullName,
            role: effectiveCloudUser.role as UserRole,
            email: effectiveCloudUser.email,
          }
        : null,
    [effectiveCloudUser]
  );

  const userPermissions = useMemo<Record<NavTab, PagePermission> | undefined>(() => {
    if (isOwnerFullAppMode) {
      const full: PagePermission = { view: true, create: true, edit: true, delete: true };
      const all = { ...INITIAL_STORE_STATE.rolePermissions.admin } as Record<NavTab, PagePermission>;
      for (const tab of Object.keys(all) as NavTab[]) {
        all[tab] = { ...full };
      }
      for (const item of TENANT_SCREEN_CATALOG) {
        all[item.tab] = { ...full };
      }
      all.ownerPanel = { ...full };
      return all;
    }
    return effectiveCloudUser && effectiveCloudUser.active && effectiveCloudUser.role !== 'pending'
      ? resolveEffectivePagePermissions(effectiveCloudUser, store)
      : undefined;
  }, [isOwnerFullAppMode, effectiveCloudUser, store]);

  const effectiveSpecialPermissions = useMemo<SpecialPermissions | undefined>(() => {
    if (isOwnerFullAppMode) {
      return {
        viewCostPrice: true,
        viewProfits: true,
        maxDiscountPercent: 100,
        editSellPrice: true,
        deleteInvoice: true,
        sellBelowCost: true,
        openCashDrawer: true,
        allowedReportKeys: [...ALL_REPORT_KEYS],
      };
    }
    return effectiveCloudUser && effectiveCloudUser.active && effectiveCloudUser.role !== 'pending'
      ? resolveEffectiveSpecialPermissions(effectiveCloudUser, store)
      : undefined;
  }, [isOwnerFullAppMode, effectiveCloudUser, store]);

  const protectedScreenTabs = useMemo(
    () => TENANT_SCREEN_CATALOG.filter((s) => s.isCoreProtected).map((s) => s.tab),
    []
  );

  const isPlatformModuleEnabled = useCallback(
    (tab: NavTab): boolean =>
      isOwnerFullAppMode ? true : isTabEnabledByPlatformModules(tab, platformControl.disabledModules),
    [isOwnerFullAppMode, platformControl.disabledModules]
  );

  // Phase 39: Single unified screen access decision function.
  // Sole source of truth for tenant screen visibility is activeTenantCustomization.hiddenTabs
  // (activeTenantScreenConfig.hiddenTabs is intentionally NOT consulted here).
  const resolveAccess = useCallback(
    (tab: NavTab, action: keyof PagePermission = 'view'): ScreenAccessDecision =>
      resolveScreenAccess({
        tab,
        action,
        role: currentUser?.role,
        permissions: userPermissions,
        isSuperAdmin: isEffectiveOwnerSuperAdmin,
        isPlatformModuleEnabled,
        tenantHiddenTabs: activeTenantCustomization?.hiddenTabs ?? null,
        protectedTabs: protectedScreenTabs,
        viewProfitsAllowed: effectiveSpecialPermissions?.viewProfits,
      }),
    [
      currentUser?.role,
      userPermissions,
      isEffectiveOwnerSuperAdmin,
      isPlatformModuleEnabled,
      activeTenantCustomization?.hiddenTabs,
      protectedScreenTabs,
      effectiveSpecialPermissions?.viewProfits,
    ]
  );

  const canAccess = useCallback(
    (tab: NavTab, action: keyof PagePermission = 'view'): boolean =>
      resolveAccess(tab, action).allowed,
    [resolveAccess]
  );

  const visibleNavGroups = useMemo(
    () =>
      filterVisibleNavGroups(NAV_GROUPS, currentUser?.role, userPermissions, {
        isSuperAdmin: isEffectiveOwnerSuperAdmin,
        isPlatformModuleEnabled,
        tenantHiddenTabs: activeTenantCustomization?.hiddenTabs ?? null,
        protectedTabs: protectedScreenTabs,
        viewProfitsAllowed: effectiveSpecialPermissions?.viewProfits,
      }),
    [
      currentUser?.role,
      userPermissions,
      isEffectiveOwnerSuperAdmin,
      isPlatformModuleEnabled,
      activeTenantCustomization?.hiddenTabs,
      protectedScreenTabs,
      effectiveSpecialPermissions?.viewProfits,
    ]
  );

  const visibleHomeSections = useMemo(
    () =>
      applyTileCustomizationsToHomeSections(
        filterVisibleHomeSections(HOME_SECTIONS, canAccess),
        activeTenantCustomization,
        isEffectiveOwnerSuperAdmin
      ),
    [canAccess, activeTenantCustomization, isEffectiveOwnerSuperAdmin]
  );

  // Keep activeScreenRef synced
  useEffect(() => {
    activeScreenRef.current = activeScreen;
  }, [activeScreen]);

  // Phase 45-A & 46: Load isolated UI preferences per (tenantId + uid), synced from users/{uid}.uiPreferences
  useEffect(() => {
    if (!currentUser?.id || !activeStoreId) {
      setLocalDarkOverride(null);
      setPersonalAppearanceOverride(null);
      return;
    }
    const cloudPrefs = cloudUser?.uiPreferences;
    const darkPref = readScopedItem('almakhzan_ui_dark', activeStoreId, currentUser.id);
    if (typeof cloudPrefs?.darkMode === 'boolean' && !impersonationSession) {
      setLocalDarkOverride(cloudPrefs.darkMode);
    } else {
      setLocalDarkOverride(darkPref === null ? null : darkPref === '1');
    }

    const credSeen = readScopedItem('almakhzan_cred_notice_seen', activeStoreId, currentUser.id) || '';
    const perkSeen = readScopedItem('almakhzan_perk_notice_seen', activeStoreId, currentUser.id) || '';
    setCredentialsNoticeDismissedAt(credSeen);
    setPerkNoticeDismissedAt(perkSeen);

    const localPrefsRaw = readScopedItem('almakhzan_ui_prefs', activeStoreId, currentUser.id);
    let localPrefs: Partial<AppAppearancePreferences> | null = null;
    if (localPrefsRaw) {
      try {
        localPrefs = JSON.parse(localPrefsRaw) as Partial<AppAppearancePreferences>;
      } catch {
        localPrefs = null;
      }
    }
    // Prefer cloud prefs on cross-device login when not impersonating; fall back to tenant+uid local cache.
    const sourcePrefs =
      !impersonationSession && cloudPrefs
        ? {
            ...(localPrefs || {}),
            ...(cloudPrefs.fontFamily ? { fontFamily: cloudPrefs.fontFamily } : {}),
            ...(typeof cloudPrefs.fontScale === 'number' ? { fontScale: cloudPrefs.fontScale } : {}),
            ...(typeof cloudPrefs.appScale === 'number' ? { appScale: cloudPrefs.appScale } : {}),
            ...(cloudPrefs.density ? { density: cloudPrefs.density } : {}),
          }
        : impersonationSession
          ? null
          : localPrefs;

    const hasPersonal = Boolean(
      sourcePrefs &&
        (sourcePrefs.fontFamily ||
          typeof sourcePrefs.fontScale === 'number' ||
          typeof sourcePrefs.appScale === 'number' ||
          sourcePrefs.density)
    );
    const nextAppearance = hasPersonal ? sourcePrefs : null;
    setPersonalAppearanceOverride((prev) =>
      JSON.stringify(prev) === JSON.stringify(nextAppearance) ? prev : nextAppearance
    );

    // Phase 45-B1: Load personal language preferences (cloud first on cross-device, then tenant+uid local cache)
    const localLangRaw = readScopedItem('almakhzan_ui_lang', activeStoreId, currentUser.id);
    let localLang: Partial<LanguagePreferences> | null = null;
    if (localLangRaw) {
      try {
        localLang = JSON.parse(localLangRaw) as Partial<LanguagePreferences>;
      } catch {
        localLang = null;
      }
    }
    const sourceLang =
      !impersonationSession && cloudPrefs
        ? {
            ...(localLang || {}),
            ...(cloudPrefs.language ? { language: cloudPrefs.language } : {}),
            ...(cloudPrefs.numeralSystem ? { numeralSystem: cloudPrefs.numeralSystem } : {}),
            ...(cloudPrefs.calendarType ? { calendarType: cloudPrefs.calendarType } : {}),
          }
        : impersonationSession
          ? null
          : localLang;
    const hasPersonalLang = Boolean(
      sourceLang && (sourceLang.language || sourceLang.numeralSystem || sourceLang.calendarType)
    );
    const nextLang = hasPersonalLang ? sourceLang : null;
    setPersonalLanguageOverride((prev) =>
      JSON.stringify(prev) === JSON.stringify(nextLang) ? prev : nextLang
    );

    if (cloudPrefs?.language) {
      applyUserUiPreferencesToDocument(normalizeUserUiPreferences(cloudPrefs));
    }
  }, [currentUser?.id, activeStoreId, cloudUser?.uiPreferences, impersonationSession]);

  const appearanceGroupLocked = Boolean(
    !isEffectiveOwnerSuperAdmin && activeTenantCustomization?.lockedGroups?.appearance
  );

  const appearanceResolution = useMemo(
    () =>
      resolveEffectiveAppearance({
        storeDefault: store.settings.defaultAppearance || null,
        userPersonal: personalAppearanceOverride,
        userRole: currentUser?.role || 'cashier',
        isOwnerSuperAdmin: isEffectiveOwnerSuperAdmin,
        canEditStoreSettings: canAccess('settings', 'edit'),
        personalOverrideDisabledRoles: store.settings.appearanceOverrideDisabledRoles || EMPTY_USER_ROLES,
        appearanceGroupLocked,
      }),
    [
      store.settings.defaultAppearance,
      store.settings.appearanceOverrideDisabledRoles,
      personalAppearanceOverride,
      currentUser?.role,
      isEffectiveOwnerSuperAdmin,
      canAccess,
      appearanceGroupLocked,
    ]
  );

  const languageGroupLocked = Boolean(
    !isEffectiveOwnerSuperAdmin && activeTenantCustomization?.lockedGroups?.language
  );

  const languageResolution = useMemo(
    () =>
      resolveEffectiveLanguage({
        storeDefault: {
          language: store.settings.defaultLanguage ?? activeTenantCustomization?.defaults?.language,
          numeralSystem:
            store.settings.defaultNumeralSystem ?? activeTenantCustomization?.defaults?.numeralSystem,
          calendarType:
            store.settings.defaultCalendarType ?? activeTenantCustomization?.defaults?.calendarType,
        },
        userPersonal: personalLanguageOverride,
        allowedLanguages: activeTenantCustomization?.defaults?.allowedLanguages,
        userRole: currentUser?.role || 'cashier',
        isOwnerSuperAdmin: isEffectiveOwnerSuperAdmin,
        canEditStoreSettings: canAccess('settings', 'edit'),
        personalOverrideDisabledRoles: store.settings.languageOverrideDisabledRoles || EMPTY_USER_ROLES,
        languageGroupLocked,
      }),
    [
      store.settings.defaultLanguage,
      store.settings.defaultNumeralSystem,
      store.settings.defaultCalendarType,
      store.settings.languageOverrideDisabledRoles,
      activeTenantCustomization?.defaults?.language,
      activeTenantCustomization?.defaults?.numeralSystem,
      activeTenantCustomization?.defaults?.calendarType,
      activeTenantCustomization?.defaults?.allowedLanguages,
      personalLanguageOverride,
      currentUser?.role,
      isEffectiveOwnerSuperAdmin,
      canAccess,
      languageGroupLocked,
    ]
  );

  const effectiveI18nPrefs = currentUser ? languageResolution.effective : preAuthLangPrefs;
  const effectiveAllowedLanguages = currentUser
    ? languageResolution.allowedLanguages
    : (['ar', 'en'] as const);

  // Instant, zero-reload CSS variable application on every change (invoices remain isolated!)
  useEffect(() => {
    applyAppearanceToDocument(appearanceResolution.effective);
  }, [appearanceResolution.effective]);

  useEffect(() => {
    applyLanguageToDocument(effectiveI18nPrefs);
  }, [effectiveI18nPrefs]);

  // Redirect back to Home if current activeScreen becomes unauthorized or disabled by Owner
  useEffect(() => {
    if (!currentUser || activeScreen === 'home') return;
    if (!canAccess(activeScreen, 'view')) {
      setActiveScreen('home');
    }
  }, [currentUser, canAccess, activeScreen]);

  const activeInvoiceTemplate = useMemo(
    () =>
      store.invoiceTemplates.find(
        (t) => t.id === store.activeInvoiceTemplateId
      ) || store.invoiceTemplates[0],
    [store.invoiceTemplates, store.activeInvoiceTemplateId]
  );

  const treasuryBalance = useMemo(() => {
    const totalIn = store.treasuryTransactions
      .filter((t) => t.type === 'in')
      .reduce((s, t) => s + t.amount, 0);
    const totalOut = store.treasuryTransactions
      .filter((t) => t.type === 'out')
      .reduce((s, t) => s + t.amount, 0);
    return store.treasuryOpeningBalance + totalIn - totalOut;
  }, [store.treasuryOpeningBalance, store.treasuryTransactions]);

  const executeScreenChange = useCallback(
    (
      target: 'home' | NavTab,
      action?: HomeCardAction,
      fromPopState = false
    ) => {
      if (target !== 'home') {
        if (target === 'ownerPanel') {
          if (!isOwnerSuperAdmin) {
            setShowNotFound404(true);
            void logSecurityAlert({
              attemptedPath: 'ownerPanel',
              actorEmail: firebaseEmail || '',
              actorUid: firebaseUid || 'anonymous',
              emailVerified: Boolean(auth.currentUser?.emailVerified),
              deviceSummary: detectDeviceSummary(),
              reason: 'محاولة فتح لوحة التحكم من حساب غير مصرح',
            });
            return;
          }
          setOwnerConsoleOpen(true);
          return;
        }
        const access = resolveAccess(target, 'view');
        if (!access.allowed) {
          notify(access.reason || 'ليس لديك صلاحية للوصول إلى هذه الشاشة', 'error');
          return;
        }
        if (target === 'inventory') {
          setInventoryInitialFilter('all');
          if (action?.openNewProduct) {
            setInventoryOpenNewNonce((n) => n + 1);
          }
        }
        if (target === 'customers') {
          setCustomersInitialTab(action?.subTab || 'customers');
          setCustomersTabNonce((n) => n + 1);
        }
        if (target === 'settings') {
          setSettingsFocusSection(action?.settingsSection || 'general');
          setSettingsFocusNonce((n) => n + 1);
        }
      }
      setActiveScreen(target);
      if (!fromPopState && typeof window !== 'undefined') {
        try {
          window.history.pushState({ almakhzanScreen: target }, '');
        } catch {
          // ignore history errors
        }
      }
    },
    [resolveAccess, isOwnerSuperAdmin, firebaseEmail, firebaseUid]
  );

  const requestNavigate = useCallback(
    (
      target: 'home' | NavTab,
      action?: HomeCardAction,
      fromPopState = false
    ) => {
      const current = activeScreenRef.current;
      const isLeavingCurrent =
        current !== 'home' && (target === 'home' || target !== current);
      if (isLeavingCurrent) {
        const guard = navigationGuard?.getActiveGuard();
        if (guard?.isDirty) {
          if (fromPopState && typeof window !== 'undefined') {
            try {
              window.history.pushState({ almakhzanScreen: current }, '');
            } catch {
              // ignore
            }
          }
          setPendingExitConfirm({
            message:
              guard.message || 'لديك تغييرات غير محفوظة، هل تريد الخروج؟',
            onConfirm: () => {
              setPendingExitConfirm(null);
              executeScreenChange(target, action, false);
            },
          });
          return;
        }
      }
      executeScreenChange(target, action, fromPopState);
    },
    [executeScreenChange, navigationGuard]
  );

  const handleSelectNav = useCallback(
    (tab: NavTab, action?: HomeCardAction) => {
      if (tab === 'ownerPanel') {
        if (!isOwnerSuperAdmin) {
          setShowNotFound404(true);
          void logSecurityAlert({
            attemptedPath: 'ownerPanel',
            actorEmail: firebaseEmail || '',
            actorUid: firebaseUid || 'anonymous',
            emailVerified: Boolean(auth.currentUser?.emailVerified),
            deviceSummary: detectDeviceSummary(),
            reason: 'محاولة فتح لوحة التحكم من حساب غير مصرح',
          });
          return;
        }
        setOwnerConsoleOpen(true);
        return;
      }
      requestNavigate(tab, action);
    },
    [requestNavigate, isOwnerSuperAdmin, setOwnerConsoleOpen, firebaseEmail, firebaseUid]
  );

  // Strict URL isolation: non-owners opening /owner, ?screen=owner, ?tab=ownerPanel, #owner get neutral 404 + security alert
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const enforceOwnerUrlIsolation = () => {
      const check = checkOwnerUrlAccess(
        window.location.pathname,
        window.location.search,
        window.location.hash,
        isOwnerSuperAdmin
      );
      if (check.blockedAttempt) {
        setShowNotFound404(true);
        void logSecurityAlert({
          attemptedPath: `${window.location.pathname}${window.location.search}${window.location.hash}`,
          actorEmail: firebaseEmail || '',
          actorUid: firebaseUid || 'anonymous',
          emailVerified: Boolean(auth.currentUser?.emailVerified),
          deviceSummary: detectDeviceSummary(),
          reason: 'محاولة الوصول المباشر لرابط لوحة التحكم',
        });
      } else if (check.requestedOwner && isOwnerSuperAdmin) {
        setShowNotFound404(false);
      }
    };
    enforceOwnerUrlIsolation();
    window.addEventListener('hashchange', enforceOwnerUrlIsolation);
    window.addEventListener('popstate', enforceOwnerUrlIsolation);
    return () => {
      window.removeEventListener('hashchange', enforceOwnerUrlIsolation);
      window.removeEventListener('popstate', enforceOwnerUrlIsolation);
    };
  }, [isOwnerSuperAdmin, firebaseUid, firebaseEmail]);

  // Block unauthorized tenant screens opened directly via ?screen= or ?tab= URL params
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser || isEffectiveOwnerSuperAdmin) return;
    const params = new URLSearchParams(window.location.search);
    const requested = (params.get('screen') || params.get('tab') || '').trim();
    if (!requested || requested === 'home' || requested === 'owner' || requested === 'ownerPanel') {
      return;
    }
    const target = requested as NavTab;
    const access = resolveAccess(target, 'view');

    if (!access.allowed) {
      setActiveScreen('home');
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState(null, '', cleanUrl);
      notify(access.reason || 'غير مصرح بالوصول إلى هذه الصفحة بصلاحياتك الحالية.', 'error');
    } else if (activeScreen !== target) {
      setActiveScreen(target);
    }
  }, [currentUser?.id, isEffectiveOwnerSuperAdmin, resolveAccess]);

  const handleGoHome = useCallback(() => {
    if (activeScreenRef.current === 'home') return;
    requestNavigate('home');
  }, [requestNavigate]);

  // Seed initial history state + listen to browser/mobile Back button
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (!window.history.state?.almakhzanScreen) {
        window.history.replaceState({ almakhzanScreen: 'home' }, '');
      }
    } catch {
      // ignore
    }
    const onPopState = (e: PopStateEvent) => {
      const target =
        (e.state?.almakhzanScreen as 'home' | NavTab | undefined) || 'home';
      if (target !== activeScreenRef.current) {
        requestNavigate(target, undefined, true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [requestNavigate]);

  // Esc key returns to Home (when no inner modal/overlay is open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (activeScreenRef.current === 'home') return;
      if (
        !storeReady ||
        storeMissing ||
        isSessionLocked ||
        onboardingOpen ||
        Boolean(previewInvoice) ||
        alertsOpen ||
        Boolean(pendingExitConfirm)
      ) {
        return;
      }
      if (document.querySelector('.fixed.inset-0')) {
        return;
      }
      e.preventDefault();
      requestNavigate('home');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    storeReady,
    storeMissing,
    isSessionLocked,
    onboardingOpen,
    previewInvoice,
    alertsOpen,
    pendingExitConfirm,
    requestNavigate,
  ]);

  const handleGoogleLogin = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    if (cred.user?.email) {
      saveKnownDeviceProfile({
        email: cred.user.email,
        displayName: cred.user.displayName || undefined,
        uid: cred.user.uid,
        photoUrl: cred.user.photoURL || undefined,
        deviceId: currentDeviceId,
        savedAt: new Date().toISOString(),
      });
    }
    setActiveScreen('home');
  };

  const handleEmailPasswordLogin = async (
    email: string,
    password: string,
    options?: {
      rememberMe?: boolean;
      shopCode?: string;
      username?: string;
    }
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    await applyAuthPersistence(Boolean(options?.rememberMe));

    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || 'auth/invalid-credential';
      if (!import.meta.env.PROD) {
        console.warn('[auth] signInWithEmailAndPassword failed:', code);
      }
      return { ok: false, errorCode: code };
    }

    const signedEmail = (cred.user.email || cleanEmail).trim().toLowerCase();
    let matchedUser: CloudUser | undefined;
    try {
      matchedUser = cloudUsers.find(
        (u) => (u.email || '').trim().toLowerCase() === signedEmail
      );
      if (isInternalEmployeeEmail(signedEmail)) {
        const tenantFromEmail = extractTenantIdFromInternalEmail(signedEmail);
        if (tenantFromEmail) {
          setActiveTenantStoreOverride(tenantFromEmail);
        }
        saveEmployeeLoginRememberChoice({
          rememberMe: Boolean(options?.rememberMe),
          shopCode: options?.shopCode || tenantFromEmail || activeStoreId,
          username: options?.username || matchedUser?.username || '',
          displayName: matchedUser?.fullName || cred.user.displayName || undefined,
          role: matchedUser && matchedUser.role !== 'pending' ? matchedUser.role : undefined,
          uid: cred.user.uid,
          storeRememberMeDays: storeRef.current.settings.rememberMeDays,
          ownerMaxRememberMeDays: platformControl.securityPolicy.maxRememberMeDays,
        });
      }
      if (options?.rememberMe !== false) {
        saveKnownDeviceProfile({
          email: cred.user.email || cleanEmail,
          displayName: matchedUser?.fullName || cred.user.displayName || undefined,
          username: matchedUser?.username || options?.username,
          uid: cred.user.uid,
          photoUrl: matchedUser?.photoUrl || cred.user.photoURL || undefined,
          deviceId: currentDeviceId,
          savedAt: new Date().toISOString(),
        });
      }
    } catch {
      // Non-fatal: auth succeeded, do not misreport as invalid credentials
    }

    setActiveScreen('home');
    return {
      ok: true,
      userProfile: {
        uid: cred.user.uid,
        email: cred.user.email || cleanEmail,
        displayName: matchedUser?.fullName || cred.user.displayName || undefined,
        username: matchedUser?.username || options?.username,
        photoUrl: matchedUser?.photoUrl || cred.user.photoURL || undefined,
      },
    };
  };

  const handlePasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(
        auth,
        email.trim().toLowerCase(),
        getFirebaseAuthActionCodeSettings({ login: '1' })
      );
      return { ok: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || 'auth/reset-failed';
      return { ok: false, errorCode: code };
    }
  };

  const handleLogout = useCallback(async () => {
    if (trainingModeRef.current) {
      trainingModeRef.current = false;
      setTrainingMode(false);
      preTrainingSnapshotRef.current = null;
    }
    if (ownerAppWorkspaceRef.current) {
      ownerAppWorkspaceRef.current = false;
      setOwnerAppWorkspaceOpen(false);
      preOwnerAppSnapshotRef.current = null;
    }
    setActiveTenantStoreOverride(null);
    setActiveTenantCustomization(null);
    setActiveTenantStatus(null);
    setActiveTenantStatusLoaded(false);
    setActiveTenantPerks(null);
    setLocalDarkOverride(null);
    setPersonalAppearanceOverride(null);
    setAppearanceModalOpen(false);
    setCredentialsNoticeDismissedAt('');
    setPerkNoticeDismissedAt('');
    clearLegacyUnscopedSessionKeys();
    if (!getShopCodeFromUrl()) {
      clearSavedShopCode();
    }
    setIsOwnerSuperAdmin(false);
    setShowNotFound404(false);
    setUrgentModalOpen(false);
    urgentModalTriggeredKeyRef.current = '';

    if (!isDevPreview) {
      await signOut(auth);
    }
    setIsSessionLocked(false);
    setFirebaseEmail(null);
    setAlertsOpen(false);
    setPendingExitConfirm(null);
    setImpersonationSession(null);
    impersonationRef.current = null;
    setSetupConfirmOpen(false);
    setActiveScreen('home');
    clearTenantSessionId();
    activeTenantSessionIdRef.current = getOrCreateTenantSessionId();
  }, [isDevPreview]);

  // Owner tenant impersonation controls (Phase 28-A / 28-B)
  const handleEnterClient = useCallback(
    (
      client: SaaSClientRecord,
      mode: OwnerImpersonationMode = 'preview',
      initialRole?: UserRole
    ) => {
      if (!isOwnerSuperAdmin) return;
      if (ownerAppWorkspaceRef.current) {
        ownerAppWorkspaceRef.current = false;
        setOwnerAppWorkspaceOpen(false);
        preOwnerAppSnapshotRef.current = null;
      }
      const baseSession = createImpersonationSession(client, mode);
      const nextSession = initialRole
        ? { ...baseSession, viewAsRole: initialRole }
        : baseSession;
      impersonationRef.current = nextSession;
      setImpersonationSession(nextSession);
      setActiveTenantStoreOverride(client.id);
      // Phase 39 & 46: Clear previous client state completely before loading next client in preview.
      setActiveTenantCustomization(null);
      setActiveTenantStatus(null);
      setActiveTenantStatusLoaded(false);
      setActiveTenantPerks(null);
      setLocalDarkOverride(null);
      setPersonalAppearanceOverride(null);
      setAppearanceModalOpen(false);
      landingAppliedRef.current = '';
      setActiveScreen('home');

      const modeLabel = mode === 'setup' ? 'وضع التجهيز' : 'وضع المعاينة';
      void appendOwnerAuditLog({
        id: uniqueId('oaudit'),
        timestamp: new Date().toISOString(),
        actor: 'إدارة المنصة',
        action: 'impersonation_enter',
        target: client.storeName,
        details: `دخول إلى العميل (${client.storeName}) — ${modeLabel}${initialRole ? ` (${initialRole})` : ''}`,
      }).then((logs) => setOwnerAuditLogs(logs));

      void appendTenantSupportAuditLog({
        storeId: client.id,
        action: 'login',
        entity: 'دعم فني',
        details: `دخول الدعم الفني إلى حساب المتجر (${modeLabel})`,
      });
      notify(`تم الدخول إلى عميل: ${client.storeName} (${modeLabel})`, 'info');
    },
    [isOwnerSuperAdmin]
  );

  const handleExitClient = useCallback(
    (reason: 'manual' | 'timeout' = 'manual') => {
      const current = impersonationRef.current;
      impersonationRef.current = null;
      setImpersonationSession(null);
      setSetupConfirmOpen(false);
      setActiveTenantStoreOverride(null);
      setActiveTenantCustomization(null);
      setActiveTenantStatus(null);
      setActiveTenantStatusLoaded(false);
      setActiveTenantPerks(null);
      setLocalDarkOverride(null);
      setPersonalAppearanceOverride(null);
      setAppearanceModalOpen(false);
      setActiveScreen('home');
      if (current) {
        void appendOwnerAuditLog({
          id: uniqueId('oaudit'),
          timestamp: new Date().toISOString(),
          actor: 'إدارة المنصة',
          action: reason === 'timeout' ? 'impersonation_timeout' : 'impersonation_exit',
          target: current.client.storeName,
          details:
            reason === 'timeout'
              ? `إنهاء تلقائي لجلسة الدخول للعميل (${current.client.storeName}) بعد 30 دقيقة خمول`
              : `خروج من العميل (${current.client.storeName}) والعودة للوحة التحكم`,
        }).then((logs) => setOwnerAuditLogs(logs));
      }
      notify(
        reason === 'timeout'
          ? 'تم إنهاء جلسة الدخول للعميل تلقائياً بعد 30 دقيقة خمول.'
          : 'تم الخروج من العميل والعودة إلى لوحة المالك.',
        'info'
      );
    },
    [isOwnerSuperAdmin]
  );

  const handleSwitchImpersonationMode = useCallback((mode: OwnerImpersonationMode) => {
    setImpersonationSession((prev) => {
      if (!prev || prev.mode === mode) return prev;
      const next: OwnerImpersonationSession = {
        ...prev,
        mode,
        lastActivityMs: Date.now(),
      };
      impersonationRef.current = next;
      const modeLabel = mode === 'setup' ? 'وضع التجهيز' : 'وضع المعاينة';
      void appendOwnerAuditLog({
        id: uniqueId('oaudit'),
        timestamp: new Date().toISOString(),
        actor: 'إدارة المنصة',
        action: 'impersonation_mode_switch',
        target: prev.client.storeName,
        details: `التبديل إلى ${modeLabel} داخل عميل (${prev.client.storeName})`,
      }).then((logs) => setOwnerAuditLogs(logs));
      void appendTenantSupportAuditLog({
        storeId: prev.tenantStoreId,
        action: 'update',
        entity: 'دعم فني',
        details: `تبديل وضع جلسة الدعم الفني إلى ${modeLabel}`,
      });
      notify(`تم التبديل إلى ${modeLabel}`, 'info');
      return next;
    });
  }, []);

  const handleChangeImpersonationViewAs = useCallback((role: UserRole, emp?: CloudUser) => {
    setImpersonationSession((prev) => {
      if (!prev) return prev;
      const next: OwnerImpersonationSession = {
        ...prev,
        viewAsRole: role,
        viewAsUserUid: emp?.uid,
        viewAsUserName: emp?.fullName,
        lastActivityMs: Date.now(),
      };
      impersonationRef.current = next;
      return next;
    });
    setActiveScreen('home');
  }, []);

  const handleChangeImpersonationViewport = useCallback((viewport: OwnerPreviewViewport) => {
    setImpersonationSession((prev) => {
      if (!prev) return prev;
      const next: OwnerImpersonationSession = {
        ...prev,
        viewport,
        lastActivityMs: Date.now(),
      };
      impersonationRef.current = next;
      return next;
    });
  }, []);

  // Auto-exit impersonation session after 30 minutes of inactivity
  useEffect(() => {
    if (!impersonationSession) return;
    let lastTouch = Date.now();
    const touch = () => {
      const nowMs = Date.now();
      if (nowMs - lastTouch < 10_000) return;
      lastTouch = nowMs;
      setImpersonationSession((prev) => {
        if (!prev) return prev;
        const next = { ...prev, lastActivityMs: nowMs };
        impersonationRef.current = next;
        return next;
      });
    };
    const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));
    const checker = window.setInterval(() => {
      if (isImpersonationIdleExpired(impersonationRef.current)) {
        handleExitClient('timeout');
      }
    }, 15_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      window.clearInterval(checker);
    };
  }, [Boolean(impersonationSession), handleExitClient]);

  // Enforce Owner per-user overrides & global force logout epoch on non-owner accounts
  useEffect(() => {
    if (isOwnerSuperAdmin || !authReady || !firebaseUid || firebaseUid === 'owner') {
      return;
    }
    // Remote disable / forced logout never applies to the store manager.
    if (cloudUser?.role === 'admin' && !cloudUser.deleted) {
      return;
    }
    const override = platformControl.userOverrides[firebaseUid];
    const forceEpoch = platformControl.securityPolicy.forceLogoutEpoch || 0;
    let ackedEpoch = 0;
    try {
      ackedEpoch = Number(localStorage.getItem(FORCE_LOGOUT_ACK_KEY) || '0');
    } catch {
      ackedEpoch = 0;
    }

    if (forceEpoch > ackedEpoch) {
      try {
        localStorage.setItem(FORCE_LOGOUT_ACK_KEY, String(forceEpoch));
      } catch {
        // ignore
      }
      void handleLogout();
      notify('تم إجبار تسجيل الخروج لجميع المستخدمين من إدارة النظام.', 'error');
      return;
    }

    if (override?.disabledByOwner) {
      void handleLogout();
      notify('تم تعطيل حسابك من إدارة النظام.', 'error');
      return;
    }

    if (cloudUser?.deleted) {
      void handleLogout();
      notify('تم إيقاف هذا الحساب من إدارة المتجر.', 'error');
      return;
    }

    if (override?.sessionRevokedBefore) {
      const revokeMs = Date.parse(override.sessionRevokedBefore);
      const loginMs = cloudUser?.lastLoginAt ? Date.parse(cloudUser.lastLoginAt) : 0;
      if (Number.isFinite(revokeMs) && revokeMs > 0 && (!loginMs || loginMs < revokeMs)) {
        if (!isSessionLocked) {
          setIsSessionLocked(true);
          notify('تم إنهاء جلستك الحالية — يرجى إعادة التوثيق.', 'info');
        }
      }
    }

    if (cloudUser?.sessionRevokedBefore) {
      const revokeMs = Date.parse(cloudUser.sessionRevokedBefore);
      const loginMs = cloudUser?.lastLoginAt ? Date.parse(cloudUser.lastLoginAt) : 0;
      if (Number.isFinite(revokeMs) && revokeMs > 0 && (!loginMs || loginMs < revokeMs)) {
        void handleLogout();
        notify('تم إنهاء جلستك من قِبل مدير المتجر. يرجى تسجيل الدخول مجدداً.', 'error');
        return;
      }
    }

    // Enforce remember-me expiry policy on startup for non-owner users
    if (cloudUser && isInternalEmployeeEmail(cloudUser.email)) {
      const policyCheck = enforceRememberMePolicyOnStartup(
        cloudUser,
        storeRef.current.settings,
        platformControl.securityPolicy.maxRememberMeDays
      );
      if (policyCheck.shouldSignOut) {
        void handleLogout();
        if (policyCheck.reason) notify(policyCheck.reason, 'info');
        return;
      }
    }

    // Enforce device binding & allowed shift work hours for employees
    if (cloudUser && cloudUser.active && cloudUser.role !== 'pending' && cloudUser.role !== 'admin') {
      const accessCheck = validateEmployeeLoginAccess(cloudUser, currentDeviceId);
      if (!accessCheck.allowed) {
        void handleLogout();
        notify(accessCheck.reason || 'غير مصرح بالدخول في هذا الوقت أو من هذا الجهاز.', 'error');
      }
    }
  }, [
    isOwnerSuperAdmin,
    authReady,
    firebaseUid,
    cloudUser,
    currentDeviceId,
    isSessionLocked,
    platformControl.userOverrides,
    platformControl.securityPolicy.forceLogoutEpoch,
    platformControl.securityPolicy.maxRememberMeDays,
    handleLogout,
  ]);

  // Tenant active session heartbeat & immediate kickout if terminated by admin
  useEffect(() => {
    if (
      isOfflineWorkspace ||
      isOwnerSuperAdmin ||
      !authReady ||
      !firebaseUid ||
      !cloudUser ||
      !cloudUser.active ||
      cloudUser.role === 'pending'
    ) {
      return;
    }
    const targetStoreId = cloudUser.tenantId || activeStoreId;
    const sessionId = activeTenantSessionIdRef.current;
    if (!targetStoreId || !sessionId) return;

    void createOrTouchTenantSession({
      storeId: targetStoreId,
      sessionId,
      user: cloudUser,
      deviceId: currentDeviceId,
      deviceSummary: detectDeviceSummary(),
      isInitial: true,
    });

    const interval = window.setInterval(() => {
      void createOrTouchTenantSession({
        storeId: targetStoreId,
        sessionId,
        user: cloudUser,
        deviceId: currentDeviceId,
        deviceSummary: detectDeviceSummary(),
        isInitial: false,
      });
    }, 120_000);

    const unsubSession = subscribeOwnTenantSession(targetStoreId, sessionId, (active) => {
      if (!active) {
        void handleLogout();
        notify('تم إنهاء جلستك الحالية من قِبل مدير المتجر.', 'error');
      }
    });

    return () => {
      window.clearInterval(interval);
      unsubSession();
    };
  }, [
    isOfflineWorkspace,
    isOwnerSuperAdmin,
    authReady,
    firebaseUid,
    cloudUser?.uid,
    cloudUser?.active,
    cloudUser?.role,
    cloudUser?.tenantId,
    activeStoreId,
    currentDeviceId,
    handleLogout,
  ]);

  const handleChangeOwnerUsername = async (
    newUsername: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!isOwnerSuperAdmin || !firebaseUid) {
      return { ok: false, errorMessage: 'غير مصرح بتنفيذ هذا الإجراء.' };
    }
    const check = validateOwnerUsernameAlias(newUsername);
    if (!check.ok) {
      return { ok: false, errorMessage: check.error };
    }
    try {
      await updateOwnerRegistrySecurity(firebaseUid, { username: check.normalized });
      saveStoredOwnerUsername(check.normalized);
      setOwnerRegistry((prev) =>
        prev ? { ...prev, username: check.normalized } : prev
      );
      const updatedAudit = await appendOwnerAuditLog({
        id: uniqueId('oaudit'),
        timestamp: new Date().toISOString(),
        actor: 'إدارة المنصة',
        action: 'owner_username_changed',
        target: 'حساب المالك',
        details: `تغيير اسم مستخدم المالك إلى (${check.normalized})`,
      });
      setOwnerAuditLogs(updatedAudit);
      return { ok: true };
    } catch {
      return {
        ok: false,
        errorMessage: 'تعذر تحديث اسم المستخدم حالياً. يرجى المحاولة مرة أخرى.',
      };
    }
  };

  const handleChangeOwnerPassword = async (payload: {
    currentPassword: string;
    newUsername?: string;
    newPassword?: string;
    confirmPassword?: string;
  }): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!isOwnerSuperAdmin || !firebaseUid || !auth.currentUser) {
      return { ok: false, errorMessage: 'غير مصرح بتنفيذ هذا الإجراء.' };
    }
    const newPassword = payload.newPassword || '';
    const confirmPassword = payload.confirmPassword || '';
    const fbUser = auth.currentUser;
    const hasPasswordProvider = fbUser.providerData.some(
      (p) => p.providerId === 'password'
    );

    if (hasPasswordProvider && !payload.currentPassword) {
      return { ok: false, errorMessage: 'يرجى إدخال كلمة المرور الحالية لتأكيد الهوية.' };
    }

    const validation = validateStrongOwnerPassword(
      newPassword,
      confirmPassword,
      hasPasswordProvider ? payload.currentPassword : undefined
    );
    if (!validation.ok) {
      return { ok: false, errorMessage: validation.error };
    }

    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(
          fbUser.email || OWNER_EMAIL,
          payload.currentPassword
        );
        await reauthenticateWithCredential(fbUser, cred);
        await updatePassword(fbUser, newPassword);
      } else {
        const cred = EmailAuthProvider.credential(OWNER_EMAIL, newPassword);
        await linkWithCredential(fbUser, cred);
      }

      const nowIso = new Date().toISOString();
      await updateOwnerRegistrySecurity(firebaseUid, {
        mustChangePassword: false,
        passwordChangedAt: nowIso,
      });
      setOwnerRegistry((prev) =>
        prev ? { ...prev, mustChangePassword: false, passwordChangedAt: nowIso } : prev
      );
      await terminateAllOwnerSessions(firebaseUid, currentOwnerSessionId);
      const updatedAudit = await appendOwnerAuditLog({
        id: uniqueId('oaudit'),
        timestamp: nowIso,
        actor: 'إدارة المنصة',
        action: 'owner_password_changed',
        target: 'حساب المالك',
        details: 'تم تغيير كلمة مرور المالك بنجاح وإنهاء جميع الجلسات الأخرى.',
      });
      setOwnerAuditLogs(updatedAudit);
      return { ok: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          errorMessage:
            'طريقة الدخول بالبريد وكلمة المرور غير مفعّلة في Firebase بعد. فعّل Email/Password من Firebase Console ← Authentication ← Sign-in method.',
        };
      }
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        return { ok: false, errorMessage: 'كلمة المرور الحالية غير صحيحة.' };
      }
      if (code === 'auth/weak-password') {
        return { ok: false, errorMessage: 'كلمة المرور الجديدة ضعيفة حسب سياسة الأمان.' };
      }
      if (code === 'auth/requires-recent-login') {
        return {
          ok: false,
          errorMessage: 'يرجى تسجيل الخروج وإعادة الدخول ثم إعادة المحاولة.',
        };
      }
      return {
        ok: false,
        errorMessage: 'تعذر تغيير كلمة المرور حالياً. يرجى المحاولة مرة أخرى.',
      };
    }
  };

  const handleSavePlatformControl = async (
    next: PlatformControlState,
    auditAction: string,
    auditTarget: string,
    auditDetails: string
  ): Promise<void> => {
    const enriched: PlatformControlState = {
      ...next,
      storeId: activeStoreId,
      updatedAt: new Date().toISOString(),
    };
    setPlatformControl(enriched);
    setPublicBranding(buildPublicBrandingProjection(enriched));
    await savePlatformControl(enriched);
    const updatedAudit = await appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: 'إدارة المنصة',
      action: auditAction,
      target: auditTarget,
      details: auditDetails,
    });
    setOwnerAuditLogs(updatedAudit);
  };

  const handleGenerateActivationCode = async (payload: {
    durationDays: number;
    plan: Exclude<LicensePlan, 'lifetime'>;
    expiresAt?: string;
  }): Promise<{ plainCode: string; record: ActivationCodeRecord }> => {
    const res = await issueActivationCode({
      ...payload,
      vault: ownerVault,
    });
    setOwnerVault(res.nextVault);
    const updatedAudit = await appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: 'إدارة المنصة',
      action: 'activation_code_issued',
      target: 'أكواد التفعيل',
      details: `توليد كود تفعيل (${res.record.codePreview}) — ${res.record.durationDays} يوم (${PLAN_LABELS_AR[res.record.plan]})`,
    });
    setOwnerAuditLogs(updatedAudit);
    return { plainCode: res.plainCode, record: res.record };
  };

  const handleRedeemActivationCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; errorMessage?: string; addedDays?: number }> => {
    const actorName = currentUserRef.current?.fullName || 'المدير';
    const currentEmail = (firebaseEmail || currentUserRef.current?.email || '').trim().toLowerCase();
    const trimmedRaw = rawCode.trim().toUpperCase();
    const lockoutKey = `${activeStoreId}_${currentEmail || 'anon'}`;

    // Phase 25: Email- & Tenant-Bound Renewal Codes (RNW-*) with 5-attempt lockout & audit logging
    const normalized = normalizeActivationCode(rawCode);
    const codeHash = normalized.length >= 8 ? await sha256Hex(normalized) : '';
    const existingBound = codeHash ? await lookupBoundRenewalCodeByHash(codeHash) : null;
    const existingLockout = lifecycleData.codeLockouts[lockoutKey];
    const isLockedOut = Boolean(
      existingLockout?.lockedUntil &&
        new Date(existingLockout.lockedUntil).getTime() > trustedClockSnapshot.trustedNowMs
    );

    if (trimmedRaw.startsWith('RNW-') || existingBound || isLockedOut) {
      const candidateCodes = existingBound
        ? [
            existingBound,
            ...lifecycleData.boundCodes.filter((c) => c.id !== existingBound.id),
          ]
        : lifecycleData.boundCodes;

      const boundRes = await redeemBoundRenewalCodePure({
        rawCode,
        currentEmail,
        currentTenantId: activeStoreId,
        actorName,
        deviceSummary: detectDeviceSummary(),
        codes: candidateCodes,
        currentControl: platformControl,
        lockoutState: existingLockout,
        nowMs: trustedClockSnapshot.trustedNowMs,
      });

      const nextAfterLock = await saveBoundCodeLockout(lockoutKey, boundRes.nextLockoutState);
      setLifecycleData(nextAfterLock);

      if (boundRes.auditEntry) {
        const updatedAudit = await appendOwnerAuditLog(boundRes.auditEntry);
        setOwnerAuditLogs(updatedAudit);
      }

      if (!boundRes.ok || !boundRes.updatedControl || !boundRes.updatedCode) {
        return {
          ok: false,
          errorMessage: boundRes.errorMessage || 'هذا الكود غير صالح لهذا الحساب',
        };
      }

      await markBoundRenewalCodeUsedCloud(boundRes.updatedCode);
      setLifecycleData((prev) => {
        const next: TenantLifecycleData = {
          ...prev,
          boundCodes: prev.boundCodes.some((c) => c.id === boundRes.updatedCode!.id)
            ? prev.boundCodes.map((c) =>
                c.id === boundRes.updatedCode!.id ? boundRes.updatedCode! : c
              )
            : [boundRes.updatedCode!, ...prev.boundCodes],
        };
        saveLocalLifecycleData(next);
        return next;
      });
      setPlatformControl(boundRes.updatedControl);
      await savePlatformControl(boundRes.updatedControl).catch(() => undefined);
      notify(`تم تفعيل الاشتراك وتمديده +${formatNumber(boundRes.addedDays || 0)} يوم بنجاح`);
      return { ok: true, addedDays: boundRes.addedDays };
    }

    const res = await redeemActivationCode({
      rawCode,
      storeId: activeStoreId,
      actorName,
      currentControl: platformControl,
      trustedNowMs: trustedClockSnapshot.trustedNowMs,
    });
    if (!res.ok || !res.updatedControl) {
      return { ok: false, errorMessage: res.errorMessage };
    }
    setPlatformControl(res.updatedControl);
    setOwnerVault(loadLocalOwnerVault());
    const updatedAudit = await appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: actorName,
      action: 'activation_code_redeemed',
      target: 'الاشتراك والترخيص',
      details: `تفعيل كود تجديد بنجاح (+${res.addedDays || 0} يوم)`,
    });
    setOwnerAuditLogs(updatedAudit);
    notify(`تم تفعيل الاشتراك وتمديده +${formatNumber(res.addedDays || 0)} يوم بنجاح`);
    return { ok: true, addedDays: res.addedDays };
  };

  const handleRedeemDeviceCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    const actorName = currentUserRef.current?.fullName || 'مستخدم';
    const res = await redeemDeviceActivationCodeCloudAndLocal({
      rawCode,
      deviceId: currentDeviceId,
      storeId: activeStoreId,
      actorName,
      currentControl: platformControl,
      trustedNowMs: trustedClockSnapshot.trustedNowMs,
    });
    if (!res.ok || !res.updatedControl) {
      return { ok: false, errorMessage: res.errorMessage };
    }
    setPlatformControl(res.updatedControl);
    const updatedAudit = await appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: actorName,
      action: 'device_activation_redeemed',
      target: 'الأجهزة وحماية النسخ',
      details: `تفعيل جهاز بكود مخصص (${currentDeviceId})`,
    });
    setOwnerAuditLogs(updatedAudit);
    notify('تم تفعيل هذا الجهاز والتصريح له بتشغيل التطبيق بنجاح');
    return { ok: true };
  };

  const deviceAccess = useMemo(
    () =>
      evaluateDeviceAccess({
        deviceProtection: platformControl.deviceProtection,
        currentDeviceId,
        isOwnerSuperAdmin,
      }),
    [platformControl.deviceProtection, currentDeviceId, isOwnerSuperAdmin]
  );

  // Trigger daily urgent modal once per trusted day when <= urgentDays remain
  useEffect(() => {
    if (
      !storeReady ||
      storeMissing ||
      !currentUser ||
      isOwnerSuperAdmin ||
      licenseStatus.isBlockedBySuspension ||
      licenseStatus.isFullLockExpired ||
      !licenseStatus.requiresUrgentDailyModal
    ) {
      return;
    }
    const dailyKey = `${activeStoreId}_${currentUser.id}_${licenseStatus.trustedDateIso}`;
    if (urgentModalTriggeredKeyRef.current === dailyKey) return;
    const alreadySeen =
      readScopedItem(
        `almakhzan_urgent_modal_seen_${licenseStatus.trustedDateIso}`,
        activeStoreId,
        currentUser.id
      ) === '1';
    urgentModalTriggeredKeyRef.current = dailyKey;
    if (!alreadySeen) {
      setUrgentModalOpen(true);
    }
  }, [
    storeReady,
    storeMissing,
    currentUser,
    activeStoreId,
    isOwnerSuperAdmin,
    licenseStatus.isBlockedBySuspension,
    licenseStatus.isFullLockExpired,
    licenseStatus.requiresUrgentDailyModal,
    licenseStatus.trustedDateIso,
  ]);

  const dismissUrgentModal = () => {
    setUrgentModalOpen(false);
    if (currentUser?.id) {
      writeScopedItem(
        `almakhzan_urgent_modal_seen_${licenseStatus.trustedDateIso}`,
        '1',
        activeStoreId,
        currentUser.id,
        { isPreview: Boolean(impersonationSession) }
      );
    }
  };

  const handleExportFullBackup = () => {
    const payload = JSON.stringify(storeRef.current, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `almakhzan-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('تم تصدير النسخة الاحتياطية الكاملة بنجاح');
  };

  const handleImportFullBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = String(reader.result || '');
        const parsed = parseBackupSnapshotPayload(raw);
        handleImportState(parsed);
      } catch (err) {
        notify(translateErrorToArabic(err), 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleClearDemoData = () => {
    handleImportState(buildEmptyStoreState());
    void appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: 'إدارة المنصة',
      action: 'clear_demo_data',
      target: 'قاعدة بيانات المتجر',
      details: 'مسح البيانات التجريبية وتصفير الفواتير والأصناف لبداية نظيفة',
    }).then((logs) => setOwnerAuditLogs(logs));
  };

  const handleClearPlatformErrorLogs = () => {
    clearSystemErrorLogs();
    setPlatformErrorLogs([]);
    notify('تم مسح سجل أخطاء النظام بنجاح');
  };

  const handleReauthenticateSession = async () => {
    if (isOfflineWorkspace) {
      setIsSessionLocked(false);
      return;
    }
    if (!auth.currentUser) {
      throw new Error('انتهت جلسة المصادقة، يرجى تسجيل الخروج ثم الدخول مجدداً.');
    }
    await reauthenticateWithPopup(auth.currentUser, googleProvider);
    setIsSessionLocked(false);
  };

  const handleInitializeSeed = async () => {
    await initializeCloudStore({
      ...INITIAL_STORE_STATE,
      lastSavedAt: new Date().toISOString(),
    });
    notify('تم تهيئة قاعدة البيانات السحابية بنجاح');
  };

  const handleInitializeEmpty = async () => {
    await initializeCloudStore(buildEmptyStoreState());
    notify('تم إنشاء متجر سحابي جديد فارغ');
  };

  const handleMigrateLocal = async () => {
    const localState = readLocalStorageStoreState() || readLocalBackupState();
    if (!localState) return;
    await migrateLocalStoreToCloud(localState, 'localStorage');
    notify('تم ترحيل بيانات المتصفح وتجهيز القيود المزدوجة على السحابة بنجاح');
  };

  const handleMigrateLocalFromSettings = async (): Promise<MigrationReport | null> => {
    const localState = readLocalStorageStoreState() || readLocalBackupState() || storeRef.current;
    try {
      const report = await migrateLocalStoreToCloud(localState, 'localStorage');
      notify('تم ترحيل ومزامنة البيانات مع السحابة بنجاح');
      return report;
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'تعذر إتمام الترحيل للسحابة',
        'error'
      );
      return null;
    }
  };

  // --- Multi-Branch, Accounting Integrity & Journal Handlers (Phase 7) ---
  const handleAddBranch = (payload: Omit<Branch, 'id' | 'createdAt'>) => {
    const maxBranches = (isOwnerSuperAdmin ? platformControl.license.maxBranches : effectiveClientLicense.maxBranches) || 0;
    if (
      !isOwnerSuperAdmin &&
      currentUser?.role !== 'admin' &&
      maxBranches > 0 &&
      store.branches.length >= maxBranches
    ) {
      notify(
        `تم الوصول إلى الحد الأقصى للفروع المسموح بها في الباقة (${formatNumber(maxBranches)}).`,
        'error'
      );
      return;
    }
    const created: Branch = {
      ...payload,
      treasuryOpeningBalance: clampNonNegative(payload.treasuryOpeningBalance),
      id: uniqueId('br'),
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      branches: [...prev.branches, created],
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'create',
          'الفروع المتعددة',
          `إضافة فرع جديد: ${created.name} (${created.code})`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم إضافة الفرع "${created.name}" بنجاح`);
  };

  const handleUpdateBranch = (updated: Branch) => {
    setStore((prev) => ({
      ...prev,
      branches: prev.branches.map((b) =>
        b.id === updated.id
          ? {
              ...updated,
              treasuryOpeningBalance: clampNonNegative(updated.treasuryOpeningBalance),
            }
          : b
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'الفروع المتعددة',
          `تحديث بيانات الفرع: ${updated.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم تحديث بيانات الفرع "${updated.name}"`);
  };

  const handleDeleteBranch = (branchId: string) => {
    const target = store.branches.find((b) => b.id === branchId);
    if (!target || target.isMain || store.branches.length <= 1) {
      notify('لا يمكن حذف الفرع الرئيسي', 'error');
      return;
    }
    setStore((prev) => ({
      ...prev,
      branches: prev.branches.filter((b) => b.id !== branchId),
      activeBranchId:
        prev.activeBranchId === branchId ? 'all' : prev.activeBranchId,
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الفروع المتعددة',
          `حذف الفرع: ${target.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم حذف الفرع "${target.name}"`);
  };

  const handleSelectActiveBranch = (branchId: string) => {
    setStore((prev) => ({
      ...prev,
      activeBranchId: branchId,
      lastSavedAt: new Date().toISOString(),
    }));
    const label =
      branchId === 'all'
        ? 'جميع الفروع (تقرير مجمع)'
        : store.branches.find((b) => b.id === branchId)?.name || 'الفرع';
    notify(`تم تفعيل عرض: ${label}`);
  };

  const handleRebuildJournalEntries = () => {
    let addedCount = 0;
    setStore((prev) => {
      const prevCount = prev.journalEntries?.length || 0;
      const rebuilt = generateBaselineJournalEntries(prev);
      addedCount = Math.max(0, rebuilt.entries.length - prevCount);
      return {
        ...prev,
        journalEntries: rebuilt.entries,
        nextJournalNumber: Math.max(
          prev.nextJournalNumber || 1,
          rebuilt.nextJournalNumber
        ),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'adjustment',
            'القيود وميزان المراجعة',
            addedCount > 0
              ? `توليد ${addedCount} قيد مزدوج لمطابقة العمليات المالية`
              : 'مراجعة وتحديث دفتر القيود المزدوجة'
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify(
      addedCount > 0
        ? `تم توليد ${formatNumber(addedCount)} قيد محاسبي وموازنة ميزان المراجعة`
        : 'جميع القيود المحاسبية مكتملة ومتوازنة بالفعل'
    );
  };

  const handleRepairIntegrity = () => {
    let fixedCount = 0;
    setStore((prev) => {
      const res = repairDataIntegrity(prev, getActorName(prev));
      fixedCount = res.fixedCount;
      return res.nextState;
    });
    notify(
      fixedCount > 0
        ? `تم إصلاح ${formatNumber(fixedCount)} بند وموازنة جميع الأرصدة وميزان المراجعة`
        : 'تمت مراجعة السلامة والتأكد من تطابق ١٠٠٪ من الأرصدة'
    );
  };

  // --- Phase 9: Online Orders, Public Catalog, Chart of Accounts & Manual Journal Entries ---
  const syncPreviewOrdersStorage = (orders: StoreState['onlineOrders']) => {
    if (!isOfflineWorkspace) return;
    try {
      localStorage.setItem(PREVIEW_ORDERS_STORAGE_KEY, JSON.stringify(orders || []));
    } catch {
      // ignore quota error
    }
  };

  const handleUpdateOnlineOrderStatus = (
    orderId: string,
    status: OnlineOrderStatus
  ) => {
    if (!guardWritable('تحديث حالة الطلب أونلاين')) return;
    const nowIso = new Date().toISOString();
    let updatedTarget = null as NonNullable<StoreState['onlineOrders']>[number] | null;
    setStore((prev) => {
      const nextOrders = (prev.onlineOrders || []).map((o) => {
        if (o.id !== orderId) return o;
        updatedTarget = { ...o, status, updatedAt: nowIso };
        return updatedTarget;
      });
      syncPreviewOrdersStorage(nextOrders);
      return {
        ...prev,
        onlineOrders: nextOrders,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'update',
            'الطلبات الواردة',
            `تحديث حالة الطلب الأونلاين #${updatedTarget?.orderNumber || orderId} إلى "${status}"`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    if (
      updatedTarget &&
      !isOfflineWorkspace &&
      !trainingModeRef.current &&
      !ownerAppWorkspaceRef.current &&
      firebaseUid &&
      isOnline
    ) {
      void updateOnlineOrderInCloud(updatedTarget).catch(() => undefined);
    }
    notify('تم تحديث حالة الطلب بنجاح');
  };

  const handleConvertOnlineOrderToInvoice = (params: {
    orderId: string;
    paymentMethod: PaymentMethod;
    createDelivery: boolean;
    driverName: string;
    deliveryCost: number;
  }) => {
    if (!guardWritable('تحويل طلب أونلاين إلى فاتورة')) return;
    const snap = storeRef.current;
    const targetOrder = (snap.onlineOrders || []).find(
      (o) => o.id === params.orderId
    );
    if (!targetOrder) {
      notify('لم يتم العثور على الطلب المطلوب', 'error');
      return;
    }
    const actor = getActorName(snap);
    try {
      const result = convertOnlineOrderToSaleData({
        order: targetOrder,
        products: snap.products,
        customers: snap.customers,
        settings: snap.settings,
        paymentMethod: params.paymentMethod,
        actorName: actor,
        nextInvoiceNumber: snap.nextInvoiceNumber,
        nextJournalNumber: snap.nextJournalNumber || 1,
        nextDeliveryNumber: snap.nextDeliveryNumber || 1,
        createDelivery: params.createDelivery,
        driverName: params.driverName,
        deliveryCost: params.deliveryCost,
      });

      const branchId =
        targetOrder.branchId || resolveEffectiveBranch(snap)?.id;
      const preferredWhId = resolveEffectiveBranch(snap)?.warehouseId;
      const qtyMap = new Map<string, number>();
      result.invoice.items.forEach((it) => {
        const baseQty = roundQuantity(
          it.baseQuantity ?? it.quantity * (it.conversionFactor || 1)
        );
        qtyMap.set(
          it.productId,
          roundQuantity((qtyMap.get(it.productId) || 0) + baseQty)
        );
      });

      setStore((prev) => {
        let nextWhStocks = prev.warehouseStocks;
        qtyMap.forEach((soldQty, prodId) => {
          nextWhStocks = adjustWarehouseStockDelta(
            nextWhStocks,
            prev.warehouses,
            prodId,
            -soldQty,
            preferredWhId
          );
        });
        const updatedProducts = prev.products.map((p) => {
          const sold = qtyMap.get(p.id);
          if (!sold) return p;
          return { ...p, stock: roundQuantity(Math.max(0, p.stock - sold)) };
        });
        const updatedCustomers = prev.customers.map((c) => {
          if (
            c.id !== result.invoice.customerId ||
            result.invoice.remainingAmount <= 0
          ) {
            return c;
          }
          return {
            ...c,
            balance: roundMoney(c.balance + result.invoice.remainingAmount),
            lastActivity: result.invoice.createdAt,
          };
        });
        const nextOrders = (prev.onlineOrders || []).map((o) =>
          o.id === targetOrder.id
            ? {
                ...result.updatedOrder,
                ...(result.deliveryOrder
                  ? { deliveryOrderId: result.deliveryOrder.id }
                  : {}),
              }
            : o
        );
        syncPreviewOrdersStorage(nextOrders);
        const enrichedInvoice = branchId
          ? { ...result.invoice, branchId }
          : result.invoice;

        return {
          ...prev,
          products: updatedProducts,
          warehouseStocks: nextWhStocks,
          customers: updatedCustomers,
          invoices: [enrichedInvoice, ...prev.invoices],
          journalEntries: [result.journalEntry, ...(prev.journalEntries || [])],
          treasuryTransactions: result.treasuryTx
            ? [result.treasuryTx, ...prev.treasuryTransactions]
            : prev.treasuryTransactions,
          warranties:
            result.warranties.length > 0
              ? [...result.warranties, ...(prev.warranties || [])]
              : prev.warranties,
          deliveries: result.deliveryOrder
            ? [result.deliveryOrder, ...(prev.deliveries || [])]
            : prev.deliveries,
          onlineOrders: nextOrders,
          auditLogs: [result.auditLog, ...prev.auditLogs].slice(0, 300),
          nextInvoiceNumber: prev.nextInvoiceNumber + 1,
          nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
          nextDeliveryNumber: result.deliveryOrder
            ? (prev.nextDeliveryNumber || 1) + 1
            : prev.nextDeliveryNumber,
          lastSavedAt: result.invoice.createdAt,
        };
      });

      if (!isOfflineWorkspace && !trainingModeRef.current && !ownerAppWorkspaceRef.current && firebaseUid && isOnline) {
        void updateOnlineOrderInCloud(result.updatedOrder).catch(() => undefined);
      }
      setPreviewInvoice(result.invoice);
      notify(
        `تم تحويل الطلب #${formatNumber(targetOrder.orderNumber)} إلى فاتورة بيع #${formatNumber(result.invoice.invoiceNumber)} بنجاح`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'تعذر تحويل الطلب إلى فاتورة',
        'error'
      );
    }
  };

  const handleToggleProductCatalogVisibility = (
    productId: string,
    visible: boolean
  ) => {
    setStore((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId ? { ...p, showInCatalog: visible } : p
      ),
      lastSavedAt: new Date().toISOString(),
    }));
    notify(visible ? 'تم إظهار الصنف في الكتالوج' : 'تم إخفاء الصنف عن الكتالوج');
  };

  const handleBulkCatalogVisibility = (visible: boolean) => {
    setStore((prev) => ({
      ...prev,
      products: prev.products.map((p) => ({ ...p, showInCatalog: visible })),
      lastSavedAt: new Date().toISOString(),
    }));
    notify(
      visible
        ? 'تم إظهار جميع الأصناف في الكتالوج العام'
        : 'تم إخفاء جميع الأصناف عن الكتالوج العام'
    );
  };

  const handleSyncPublicCatalog = async () => {
    if (!guardWritable('نشر الكتالوج العام')) return;
    if (trainingModeRef.current || ownerAppWorkspaceRef.current) {
      notify(
        ownerAppWorkspaceRef.current
          ? 'نشر الكتالوج معطل أثناء مساحة معاينة المالك لحماية بيانات العملاء'
          : 'نشر الكتالوج معطل أثناء وضع التدريب لحماية البيانات الحقيقية',
        'error'
      );
      return;
    }
    const curr = storeRef.current;
    try {
      localStorage.setItem(getActiveStorageKey(), JSON.stringify(curr));
    } catch {
      // ignore storage quota
    }
    if (isOfflineWorkspace || !firebaseUid || !isOnline) {
      notify('تم تحديث نسخة الكتالوج المحلية بنجاح');
      return;
    }
    try {
      await syncPublicCatalogToCloud(curr);
      notify('تم نشر وتحديث الكتالوج العام على السحابة بنجاح');
    } catch (err) {
      notify(translateErrorToArabic(err), 'error');
    }
  };

  const handleSaveChartOfAccounts = (accounts: AccountDefinition[]) => {
    setStore((prev) => ({
      ...prev,
      chartOfAccounts: accounts,
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'شجرة الحسابات',
          `تحديث شجرة الحسابات (${accounts.length} حساب)`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حفظ تحديثات شجرة الحسابات بنجاح');
  };

  const handleAddManualJournalEntry = (payload: {
    date: string;
    description: string;
    lines: Array<{
      accountCode: string;
      debit: number;
      credit: number;
      memo?: string;
    }>;
  }) => {
    const snap = storeRef.current;
    const actor = getActorName(snap);
    const branchId = resolveEffectiveBranch(snap)?.id;
    try {
      const je = createManualJournalEntry({
        id: uniqueId('je-man'),
        entryNumber: snap.nextJournalNumber || 1,
        date: payload.date || new Date().toISOString(),
        branchId,
        description: payload.description,
        lines: payload.lines,
        createdBy: actor,
        customAccounts: snap.chartOfAccounts,
      });
      setStore((prev) => ({
        ...prev,
        journalEntries: [je, ...(prev.journalEntries || [])],
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        auditLogs: [
          makeAuditEntry(
            actor,
            'create',
            'القيود وميزان المراجعة',
            `تسجيل قيد يومية يدوي #${je.entryNumber}: ${je.description}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      }));
      notify(`تم تسجيل قيد اليومية اليدوي #${formatNumber(je.entryNumber)} بنجاح`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'تعذر تسجيل القيد اليدوي',
        'error'
      );
    }
  };

  // --- Product Mutations ---
  const handleAddProduct = (prod: Omit<Product, 'id'>): Product => {
    const created: Product = {
      ...prod,
      id: uniqueId('p'),
    };
    if (!guardWritable('إضافة صنف جديد')) {
      return created;
    }
    setStore((prev) => {
      const nextWhStocks = adjustWarehouseStockDelta(
        prev.warehouseStocks,
        prev.warehouses,
        created.id,
        created.stock
      );
      return {
        ...prev,
        products: [created, ...prev.products],
        warehouseStocks: nextWhStocks,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'create',
            'المخزون',
            `إضافة صنف جديد: ${created.name}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify(`تم إضافة الصنف "${created.name}" بنجاح`);
    return created;
  };

  const handleUpdateProduct = (updated: Product) => {
    setStore((prev) => {
      const oldProd = prev.products.find((p) => p.id === updated.id);
      const delta = oldProd ? updated.stock - oldProd.stock : 0;
      const nextWhStocks =
        delta !== 0
          ? adjustWarehouseStockDelta(
              prev.warehouseStocks,
              prev.warehouses,
              updated.id,
              delta
            )
          : prev.warehouseStocks;
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
        warehouseStocks: nextWhStocks,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'update',
            'المخزون',
            `تعديل بيانات الصنف: ${updated.name}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify(`تم تحديث بيانات "${updated.name}"`);
  };

  const handleDeleteProduct = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    const target = store.products.find((p) => p.id === id);
    setStore((prev) => {
      const nextWhStocks: Record<string, Record<string, number>> = {};
      Object.entries(prev.warehouseStocks).forEach(([whId, map]) => {
        const copy = { ...map };
        delete copy[id];
        nextWhStocks[whId] = copy;
      });
      return {
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
        warehouseStocks: nextWhStocks,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'المخزون',
            `حذف الصنف: ${target?.name || id}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف الصنف من المخزون');
  };

  const handleAdjustStock = (id: string, newStock: number) => {
    const target = store.products.find((p) => p.id === id);
    setStore((prev) => {
      const oldProd = prev.products.find((p) => p.id === id);
      const delta = oldProd ? newStock - oldProd.stock : 0;
      const nextWhStocks =
        delta !== 0
          ? adjustWarehouseStockDelta(prev.warehouseStocks, prev.warehouses, id, delta)
          : prev.warehouseStocks;
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === id ? { ...p, stock: newStock } : p)),
        warehouseStocks: nextWhStocks,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'update',
            'المخزون',
            `تعديل رصيد "${target?.name || id}" إلى ${newStock}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  // --- Sales & POS (with Atomic Stock Transaction + Double-Entry Journal + Branch Tagging + Warranty Auto-Creation) ---
  const handleCompleteSale = (payload: {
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
  }) => {
    if (!guardWritable('إصدار فاتورة بيع')) return;
    const prevSnapshot = storeRef.current;
    const actor = getActorName(prevSnapshot);
    const activeBranch = resolveEffectiveBranch(prevSnapshot);
    const branchId = activeBranch?.id;
    const preferredWhId = activeBranch?.warehouseId;

    const subtotal = roundMoney(
      payload.items.reduce(
        (sum, item) => sum + clampNonNegative(item.sellPrice) * item.quantity,
        0
      )
    );
    const discount = Math.min(subtotal, clampNonNegative(payload.discount));
    const taxAmount = clampNonNegative(payload.taxAmount);
    const total = roundMoney(Math.max(0, subtotal - discount) + taxAmount);
    const paidAmount = Math.min(total, clampNonNegative(payload.paidAmount));
    const remainingAmount = roundMoney(Math.max(0, total - paidAmount));
    const nowIso = new Date().toISOString();
    const customerRecord = payload.customerId
      ? prevSnapshot.customers.find((c) => c.id === payload.customerId)
      : undefined;

    const rawInvoice: Invoice = {
      id: uniqueId('inv'),
      invoiceNumber: prevSnapshot.nextInvoiceNumber,
      createdAt: nowIso,
      customerId: payload.customerId,
      customerName: payload.customerName,
      items: payload.items,
      subtotal,
      discount,
      taxRate: payload.taxRate,
      taxAmount,
      total,
      paymentMethod: payload.paymentMethod,
      paidAmount,
      remainingAmount,
      cashierName: actor,
      ...(branchId ? { branchId } : {}),
      ...(payload.projectId ? { projectId: payload.projectId } : {}),
      ...(payload.projectName ? { projectName: payload.projectName } : {}),
      ...(payload.salespersonId ? { salespersonId: payload.salespersonId } : {}),
      ...(payload.salespersonName ? { salespersonName: payload.salespersonName } : {}),
    };
    const newInvoice = attachInvoiceEInvoiceMetadata(
      rawInvoice,
      prevSnapshot.settings,
      customerRecord
    );

    const generatedWarranties: WarrantyRecord[] = payload.items.reduce<WarrantyRecord[]>(
      (acc, item) => {
        const prod = prevSnapshot.products.find((p) => p.id === item.productId);
        const months = prod?.warrantyMonths || 0;
        if (!prod || months <= 0) return acc;
        const sup = prod.supplierId
          ? prevSnapshot.customers.find((c) => c.id === prod.supplierId)
          : undefined;
        acc.push({
          id: uniqueId('war'),
          productId: prod.id,
          productName: prod.name,
          invoiceId: newInvoice.id,
          invoiceNumber: newInvoice.invoiceNumber,
          customerId: newInvoice.customerId,
          customerName: newInvoice.customerName,
          customerPhone: customerRecord?.phone,
          supplierId: sup?.id,
          supplierName: sup?.name,
          warrantyMonths: months,
          startDate: nowIso.slice(0, 10),
          expiryDate: computeWarrantyExpiry(nowIso, months),
          createdAt: nowIso,
        });
        return acc;
      },
      []
    );

    const je = createSaleJournalEntry(
      newInvoice,
      prevSnapshot.nextJournalNumber || 1,
      actor
    );
    const treasuryTxForSale: TreasuryTransaction | null =
      paidAmount > 0
        ? {
            id: uniqueId('tr'),
            date: nowIso,
            type: 'in',
            source: 'sale',
            title: `تحصيل فاتورة مبيعات #${newInvoice.invoiceNumber} (${newInvoice.customerName})`,
            amount: paidAmount,
            reference: `#${newInvoice.invoiceNumber}`,
            actor,
            ...(branchId ? { branchId } : {}),
          }
        : null;
    const saleAuditLog = makeAuditEntry(
      actor,
      'sale',
      'نقطة البيع',
      `إصدار فاتورة #${newInvoice.invoiceNumber} للعميل "${newInvoice.customerName}"${
        payload.projectName ? ` (مشروع: ${payload.projectName})` : ''
      } بقيمة ${formatCurrency(total, prevSnapshot.settings.currency)}`
    );
    const openShift = prevSnapshot.cashierShifts.find((sh) => sh.status === 'open');

    const buildNextSaleState = (base: StoreState): StoreState => {
      const qtySoldMap = new Map<string, number>();
      payload.items.forEach((it) => {
        const baseQty = roundQuantity(
          it.baseQuantity ?? it.quantity * (it.conversionFactor || 1)
        );
        qtySoldMap.set(
          it.productId,
          roundQuantity((qtySoldMap.get(it.productId) || 0) + baseQty)
        );
      });

      let nextWhStocks = base.warehouseStocks;
      qtySoldMap.forEach((soldQty, prodId) => {
        nextWhStocks = adjustWarehouseStockDelta(
          nextWhStocks,
          base.warehouses,
          prodId,
          -soldQty,
          preferredWhId
        );
      });

      const updatedProducts = base.products.map((p) => {
        const sold = qtySoldMap.get(p.id);
        if (!sold) return p;
        return { ...p, stock: roundQuantity(Math.max(0, p.stock - sold)) };
      });

      const updatedCustomers = base.customers.map((c) => {
        if (c.id !== payload.customerId || remainingAmount <= 0) return c;
        return {
          ...c,
          balance: roundMoney(c.balance + remainingAmount),
          lastActivity: nowIso,
        };
      });

      const updatedShifts = base.cashierShifts.map((sh) => {
        if (sh.status !== 'open') return sh;
        const nextCashSales = roundMoney(sh.cashSalesTotal + paidAmount);
        return {
          ...sh,
          cashSalesTotal: nextCashSales,
          creditSalesTotal: roundMoney(sh.creditSalesTotal + remainingAmount),
          expectedCash: roundMoney(
            sh.openingCash +
              nextCashSales +
              sh.receiptsCashTotal -
              sh.cashReturnsTotal
          ),
        };
      });

      return {
        ...base,
        products: updatedProducts,
        warehouseStocks: nextWhStocks,
        customers: updatedCustomers,
        invoices: [newInvoice, ...base.invoices],
        warranties:
          generatedWarranties.length > 0
            ? [...generatedWarranties, ...(base.warranties || [])]
            : base.warranties,
        journalEntries: [je, ...(base.journalEntries || [])],
        cashierShifts: updatedShifts,
        treasuryTransactions: treasuryTxForSale
          ? [treasuryTxForSale, ...base.treasuryTransactions]
          : base.treasuryTransactions,
        auditLogs: [saleAuditLog, ...base.auditLogs].slice(0, 300),
        nextInvoiceNumber: base.nextInvoiceNumber + 1,
        nextJournalNumber: (base.nextJournalNumber || 1) + 1,
        lastSavedAt: nowIso,
      };
    };

    const nextSnapshot = buildNextSaleState(prevSnapshot);

    if (!isOfflineWorkspace && !trainingModeRef.current && !ownerAppWorkspaceRef.current && firebaseUid && isOnline) {
      storeRef.current = nextSnapshot;
      setStoreState(nextSnapshot);
      setPreviewInvoice(newInvoice);

      syncChainRef.current = syncChainRef.current
        .catch(() => undefined)
        .then(async () => {
          try {
            const txRes = await runAtomicSaleTransaction({
              invoice: newInvoice,
              journalEntry: je,
              treasuryTx: treasuryTxForSale,
              auditLog: saleAuditLog,
              warranties: generatedWarranties,
              openShiftId: openShift?.id,
              targetWarehouseId: preferredWhId,
            });
            const confirmedInv = {
              ...newInvoice,
              invoiceNumber: txRes.finalInvoiceNumber,
            };
            setPreviewInvoice((curr) =>
              curr?.id === newInvoice.id ? confirmedInv : curr
            );
            notify(
              `تم إصدار الفاتورة #${formatNumber(txRes.finalInvoiceNumber)} ومزامنتها ذرياً`
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (msg === 'OFFLINE_FALLBACK') {
              await commitStoreDiff(prevSnapshot, nextSnapshot);
              notify(
                `تم إصدار الفاتورة #${formatNumber(newInvoice.invoiceNumber)} محلياً (ستُزامن فور عودة الاتصال)`
              );
            } else {
              storeRef.current = prevSnapshot;
              setStoreState(prevSnapshot);
              setPreviewInvoice(null);
              notify(
                msg.replace(/^CONFLICT_[A-Z_]+:\s*/, '') ||
                  'تعذر إتمام البيع لتعارض في رصيد المخزون',
                'error'
              );
            }
          }
        });
      return;
    }

    setStore(() => nextSnapshot);
    setPreviewInvoice(newInvoice);
    notify(
      generatedWarranties.length > 0
        ? `تم إصدار الفاتورة #${formatNumber(newInvoice.invoiceNumber)} وإصدار ${formatNumber(generatedWarranties.length)} شهادة ضمان`
        : `تم إصدار الفاتورة #${formatNumber(newInvoice.invoiceNumber)} بنجاح`
    );
  };

  const handleHoldInvoice = (payload: {
    items: CartItem[];
    customerId: string | null;
    discount: number;
  }) => {
    setStore((prev) => ({
      ...prev,
      heldInvoices: [
        {
          id: `hold-${Date.now()}`,
          createdAt: new Date().toISOString(),
          customerId: payload.customerId,
          items: payload.items,
          discount: payload.discount,
        },
        ...prev.heldInvoices,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleDeleteHeldInvoice = (id: string) => {
    setStore((prev) => ({
      ...prev,
      heldInvoices: prev.heldInvoices.filter((h) => h.id !== id),
      lastSavedAt: new Date().toISOString(),
    }));
  };

  // --- Customers & Suppliers ---
  const handleAddCustomer = (cust: Omit<Customer, 'id' | 'lastActivity'>) => {
    const created: Customer = {
      ...cust,
      id: uniqueId(cust.type === 'supplier' ? 's' : 'c'),
      lastActivity: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      customers: [created, ...prev.customers],
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'create',
          cust.type === 'supplier' ? 'الموردين' : 'العملاء',
          `إضافة حساب جديد: ${created.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم إضافة "${created.name}" بنجاح`);
    return created.id;
  };

  const handleUpdateCustomer = (updated: Customer) => {
    setStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          updated.type === 'supplier' ? 'الموردين' : 'العملاء',
          `تعديل بيانات: ${updated.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم تحديث بيانات "${updated.name}"`);
  };

  const handleDeleteCustomer = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    const target = store.customers.find((c) => c.id === id);
    setStore((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          target?.type === 'supplier' ? 'الموردين' : 'العملاء',
          `حذف الحساب: ${target?.name || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف الحساب بنجاح');
  };

  const handleCollectPayment = (customerId: string, rawAmount: number, note: string) => {
    const amount = clampNonNegative(rawAmount);
    if (amount <= 0) return;
    setStore((prev) =>
      applyCollectPayment(prev, customerId, amount, note, getActorName(prev))
    );
    notify('تم تسجيل العملية وتحديث الخزينة والقيد المحاسبي بنجاح');
  };

  // --- Receipts (Phase 2 + Project Link) ---
  const handleCreateReceipt = (payload: {
    customerId: string;
    amount: number;
    date: string;
    method: ReceiptVoucher['method'];
    allocations: ReceiptAllocation[];
    unallocatedToOpening: number;
    projectId?: string;
    projectName?: string;
    note: string;
  }) => {
    const cleanAmount = clampNonNegative(payload.amount);
    if (cleanAmount <= 0) return;
    setStore((prev) => {
      const cust = prev.customers.find((c) => c.id === payload.customerId);
      if (!cust) return prev;
      const actor = getActorName(prev);
      const branchId = resolveEffectiveBranch(prev)?.id;

      const receiptNumber = prev.nextReceiptNumber;
      const newVoucher: ReceiptVoucher = {
        id: uniqueId('rv'),
        receiptNumber,
        customerId: cust.id,
        customerName: cust.name,
        amount: cleanAmount,
        date: payload.date,
        method: payload.method,
        allocations: payload.allocations,
        unallocatedToOpening: clampNonNegative(payload.unallocatedToOpening),
        ...(payload.projectId ? { projectId: payload.projectId } : {}),
        ...(payload.projectName ? { projectName: payload.projectName } : {}),
        note: payload.note,
        createdBy: actor,
        ...(branchId ? { branchId } : {}),
      };

      const allocMap = new Map<string, number>();
      payload.allocations.forEach((a) => allocMap.set(a.invoiceId, a.allocatedAmount));

      const updatedInvoices = prev.invoices.map((inv) => {
        const alloc = allocMap.get(inv.id);
        if (!alloc) return inv;
        return {
          ...inv,
          paidAmount: roundMoney(inv.paidAmount + alloc),
          remainingAmount: clampNonNegative(inv.remainingAmount - alloc),
        };
      });

      const updatedCustomers = prev.customers.map((c) =>
        c.id === cust.id
          ? {
              ...c,
              balance: clampNonNegative(c.balance - cleanAmount),
              lastActivity: payload.date,
            }
          : c
      );

      const treasuryTx: TreasuryTransaction = {
        id: uniqueId('tr'),
        date: payload.date,
        type: 'in',
        source: 'customer_payment',
        title: `إيصال قبض #${receiptNumber} — ${cust.name}`,
        amount: cleanAmount,
        reference: `RV-${receiptNumber}`,
        actor,
        notes: payload.note,
        ...(branchId ? { branchId } : {}),
      };

      const je = createReceiptJournalEntry(
        newVoucher,
        prev.nextJournalNumber || 1,
        actor
      );

      const updatedShifts =
        payload.method === 'cash'
          ? prev.cashierShifts.map((sh) => {
              if (sh.status !== 'open') return sh;
              const nextReceipts = roundMoney(sh.receiptsCashTotal + cleanAmount);
              return {
                ...sh,
                receiptsCashTotal: nextReceipts,
                expectedCash: roundMoney(
                  sh.openingCash +
                    sh.cashSalesTotal +
                    nextReceipts -
                    sh.cashReturnsTotal
                ),
              };
            })
          : prev.cashierShifts;

      return {
        ...prev,
        customers: updatedCustomers,
        invoices: updatedInvoices,
        receiptVouchers: [newVoucher, ...prev.receiptVouchers],
        journalEntries: [je, ...(prev.journalEntries || [])],
        cashierShifts: updatedShifts,
        payments: [
          {
            id: uniqueId('pay'),
            customerId: cust.id,
            customerName: cust.name,
            amount: cleanAmount,
            date: payload.date,
            ...(payload.projectId ? { projectId: payload.projectId } : {}),
            ...(payload.projectName ? { projectName: payload.projectName } : {}),
            note: `سند قبض #${receiptNumber} · ${payload.note}`,
          },
          ...prev.payments,
        ],
        treasuryTransactions: [treasuryTx, ...prev.treasuryTransactions],
        auditLogs: [
          makeAuditEntry(
            actor,
            'payment',
            'القبض',
            `تحصيل إيصال قبض #${receiptNumber} من "${cust.name}" بقيمة ${formatCurrency(
              cleanAmount,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        nextReceiptNumber: receiptNumber + 1,
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم إصدار سند القبض وتوزيع الدفعة وتحديث الخزينة');
  };

  const handleDeleteReceipt = (id: string) => {
    const target = store.receiptVouchers.find((r) => r.id === id);
    if (!target) return;
    setStore((prev) => {
      const allocMap = new Map<string, number>();
      target.allocations.forEach((a) => allocMap.set(a.invoiceId, a.allocatedAmount));

      const updatedInvoices = prev.invoices.map((inv) => {
        const alloc = allocMap.get(inv.id);
        if (!alloc) return inv;
        return {
          ...inv,
          paidAmount: clampNonNegative(inv.paidAmount - alloc),
          remainingAmount: roundMoney(inv.remainingAmount + alloc),
        };
      });

      const updatedCustomers = prev.customers.map((c) =>
        c.id === target.customerId
          ? { ...c, balance: roundMoney(c.balance + target.amount) }
          : c
      );

      return {
        ...prev,
        customers: updatedCustomers,
        invoices: updatedInvoices,
        receiptVouchers: prev.receiptVouchers.filter((r) => r.id !== id),
        journalEntries: (prev.journalEntries || []).filter(
          (j) => !(j.sourceType === 'receipt' && j.sourceId === id)
        ),
        treasuryTransactions: prev.treasuryTransactions.filter(
          (t) => t.reference !== `RV-${target.receiptNumber}`
        ),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'القبض',
            `حذف إيصال قبض #${target.receiptNumber} وعكس أثره`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف إيصال القبض وعكس أثره المالي');
  };

  // --- Employees & Disbursements (Phase 2) ---
  const handleAddEmployee = (emp: Omit<Employee, 'id'>) => {
    const created: Employee = { ...emp, id: `emp-${Date.now()}` };
    setStore((prev) => ({
      ...prev,
      employees: [created, ...prev.employees],
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'create',
          'الصرف والرواتب',
          `إضافة موظف: ${created.name} (${created.role})`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تمت إضافة الموظف "${created.name}"`);
  };

  const handleUpdateEmployee = (updated: Employee) => {
    setStore((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === updated.id ? updated : e)),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'الصرف والرواتب',
          `تعديل بيانات الموظف: ${updated.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم تحديث بيانات الموظف "${updated.name}"`);
  };

  const handleDeleteEmployee = (id: string) => {
    const target = store.employees.find((e) => e.id === id);
    setStore((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الصرف والرواتب',
          `حذف الموظف: ${target?.name || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف الموظف');
  };

  const handleCreateSalaryDisbursement = (payload: {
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
  }) => {
    setStore((prev) => applySalaryDisbursement(prev, payload, getActorName(prev)));
    notify('تم صرف الراتب وخصمه من الخزينة وترحيله لتقرير الأرباح');
  };

  const handleCreateOtherDisbursement = (payload: {
    kind: 'expense' | 'supplier';
    title: string;
    amount: number;
    expenseCategory?: Expense['category'];
    supplierId?: string;
    date: string;
    note: string;
  }) => {
    const cleanAmount = clampNonNegative(payload.amount);
    if (cleanAmount <= 0) return;
    setStore((prev) => {
      const voucherNumber = prev.nextDisbursementNumber;
      const actor = getActorName(prev);
      const branchId = resolveEffectiveBranch(prev)?.id;
      const supplier = payload.supplierId
        ? prev.customers.find((c) => c.id === payload.supplierId)
        : undefined;

      const expenseId =
        payload.kind === 'expense' ? uniqueId('exp') : undefined;

      const newDisb: DisbursementRecord = {
        id: uniqueId('disb'),
        voucherNumber,
        kind: payload.kind,
        date: payload.date,
        title: payload.title,
        amount: cleanAmount,
        expenseCategory: payload.expenseCategory,
        supplierId: supplier?.id,
        supplierName: supplier?.name,
        expenseId,
        note: payload.note,
        createdBy: actor,
        ...(branchId ? { branchId } : {}),
      };

      const updatedExpenses =
        payload.kind === 'expense' && expenseId
          ? [
              {
                id: expenseId,
                title: payload.title,
                category: payload.expenseCategory || 'other',
                amount: cleanAmount,
                date: payload.date,
                note: payload.note || `إذن صرف #${voucherNumber}`,
                ...(branchId ? { branchId } : {}),
              },
              ...prev.expenses,
            ]
          : prev.expenses;

      const updatedCustomers =
        payload.kind === 'supplier' && supplier
          ? prev.customers.map((c) =>
              c.id === supplier.id
                ? {
                    ...c,
                    balance: clampNonNegative(c.balance - cleanAmount),
                    lastActivity: payload.date,
                  }
                : c
            )
          : prev.customers;

      const updatedPayments =
        payload.kind === 'supplier' && supplier
          ? [
              {
                id: uniqueId('pay'),
                customerId: supplier.id,
                customerName: supplier.name,
                amount: cleanAmount,
                date: payload.date,
                note: `إذن صرف #${voucherNumber} · ${payload.title}`,
              },
              ...prev.payments,
            ]
          : prev.payments;

      const treasuryTx: TreasuryTransaction = {
        id: uniqueId('tr'),
        date: payload.date,
        type: 'out',
        source: payload.kind === 'supplier' ? 'supplier_payment' : 'expense',
        title: payload.title,
        amount: cleanAmount,
        reference: `DISB-${voucherNumber}`,
        actor,
        notes: payload.note,
        ...(branchId ? { branchId } : {}),
      };

      const je = createDisbursementJournalEntry(
        newDisb,
        prev.nextJournalNumber || 1,
        actor
      );

      return {
        ...prev,
        disbursements: [newDisb, ...prev.disbursements],
        expenses: updatedExpenses,
        customers: updatedCustomers,
        payments: updatedPayments,
        treasuryTransactions: [treasuryTx, ...prev.treasuryTransactions],
        journalEntries: [je, ...(prev.journalEntries || [])],
        auditLogs: [
          makeAuditEntry(
            actor,
            payload.kind === 'supplier' ? 'payment' : 'salary',
            'الصرف والرواتب',
            `إذن صرف #${voucherNumber}: ${payload.title} (${formatCurrency(
              cleanAmount,
              prev.settings.currency
            )})`
          ),
          ...prev.auditLogs,
        ],
        nextDisbursementNumber: voucherNumber + 1,
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم اعتماد إذن الصرف وتحديث الخزينة بنجاح');
  };

  const handleDeleteDisbursement = (id: string) => {
    const target = store.disbursements.find((d) => d.id === id);
    if (!target) return;
    setStore((prev) => ({
      ...prev,
      disbursements: prev.disbursements.filter((d) => d.id !== id),
      expenses: target.expenseId
        ? prev.expenses.filter((e) => e.id !== target.expenseId)
        : prev.expenses,
      journalEntries: (prev.journalEntries || []).filter(
        (j) => j.sourceId !== id && (!target.expenseId || j.sourceId !== target.expenseId)
      ),
      customers:
        target.kind === 'supplier' && target.supplierId
          ? prev.customers.map((c) =>
              c.id === target.supplierId
                ? { ...c, balance: roundMoney(c.balance + target.amount) }
                : c
            )
          : prev.customers,
      treasuryTransactions: prev.treasuryTransactions.filter(
        (t) => t.reference !== `DISB-${target.voucherNumber}`
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الصرف والرواتب',
          `حذف إذن صرف #${target.voucherNumber} وعكس أثره`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف إذن الصرف وعكس أثره');
  };

  // --- Warehouses & Stock Transfers (Phase 2) ---
  const handleAddWarehouse = (w: Omit<Warehouse, 'id'>) => {
    const created: Warehouse = { ...w, id: `wh-${Date.now()}` };
    setStore((prev) => ({
      ...prev,
      warehouses: [...prev.warehouses, created],
      warehouseStocks: { ...prev.warehouseStocks, [created.id]: {} },
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'create',
          'المخازن والتحويلات',
          `إضافة مخزن جديد: ${created.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم إضافة المخزن "${created.name}"`);
  };

  const handleUpdateWarehouse = (updated: Warehouse) => {
    setStore((prev) => ({
      ...prev,
      warehouses: prev.warehouses.map((w) => (w.id === updated.id ? updated : w)),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'المخازن والتحويلات',
          `تعديل بيانات المخزن: ${updated.name}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم تحديث بيانات "${updated.name}"`);
  };

  const handleDeleteWarehouse = (id: string) => {
    if (store.warehouses.length <= 1) {
      notify('لا يمكن حذف المخزن الوحيد في النظام', 'error');
      return;
    }
    const whMap = store.warehouseStocks[id] || {};
    const totalUnits = Object.values(whMap).reduce((s, q) => s + q, 0);
    if (totalUnits > 0) {
      notify('قم بتحويل جميع الأصناف من المخزن أولاً قبل حذفه', 'error');
      return;
    }
    const target = store.warehouses.find((w) => w.id === id);
    setStore((prev) => {
      const nextStocks = { ...prev.warehouseStocks };
      delete nextStocks[id];
      return {
        ...prev,
        warehouses: prev.warehouses.filter((w) => w.id !== id),
        warehouseStocks: nextStocks,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'المخازن والتحويلات',
            `حذف مخزن: ${target?.name || id}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف المخزن');
  };

  const handleCreateTransfer = (
    payload: Omit<StockTransfer, 'id' | 'transferNumber' | 'createdBy'>
  ) => {
    if (!guardWritable('تنفيذ تحويل مخزني')) return;
    const prevSnapshot = storeRef.current;
    const actor = getActorName(prevSnapshot);
    const transferNumber = prevSnapshot.nextTransferNumber;
    const nowIso = new Date().toISOString();
    const created: StockTransfer = {
      ...payload,
      id: uniqueId('trf'),
      transferNumber,
      createdBy: actor,
    };
    const transferAudit = makeAuditEntry(
      actor,
      'transfer',
      'المخازن والتحويلات',
      `تحويل #${transferNumber}: نقل ${payload.items.length} أصناف من "${payload.fromWarehouseName}" إلى "${payload.toWarehouseName}"`
    );

    const buildTransferState = (base: StoreState): StoreState => {
      const fromMap = { ...(base.warehouseStocks[payload.fromWarehouseId] || {}) };
      const toMap = { ...(base.warehouseStocks[payload.toWarehouseId] || {}) };

      payload.items.forEach((item) => {
        const curFrom = fromMap[item.productId] ?? 0;
        fromMap[item.productId] = roundQuantity(Math.max(0, curFrom - item.quantity));
        toMap[item.productId] = roundQuantity((toMap[item.productId] ?? 0) + item.quantity);
      });

      return {
        ...base,
        warehouseStocks: {
          ...base.warehouseStocks,
          [payload.fromWarehouseId]: fromMap,
          [payload.toWarehouseId]: toMap,
        },
        stockTransfers: [created, ...base.stockTransfers],
        auditLogs: [transferAudit, ...base.auditLogs].slice(0, 300),
        nextTransferNumber: transferNumber + 1,
        lastSavedAt: nowIso,
      };
    };

    const nextSnapshot = buildTransferState(prevSnapshot);

    if (!isOfflineWorkspace && !trainingModeRef.current && !ownerAppWorkspaceRef.current && firebaseUid && isOnline) {
      storeRef.current = nextSnapshot;
      setStoreState(nextSnapshot);
      syncChainRef.current = syncChainRef.current
        .catch(() => undefined)
        .then(async () => {
          try {
            await runAtomicStockTransferTransaction({
              transfer: created,
              auditLog: transferAudit,
            });
            notify('تم تنفيذ التحويل بين المخازن ومزامنته ذرياً');
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (msg === 'OFFLINE_FALLBACK') {
              await commitStoreDiff(prevSnapshot, nextSnapshot);
              notify('تم حفظ التحويل محلياً للمزامنة التلقائية');
            } else {
              storeRef.current = prevSnapshot;
              setStoreState(prevSnapshot);
              notify(
                msg.replace(/^CONFLICT_[A-Z_]+:\s*/, '') ||
                  'تعذر التحويل لتعارض في الرصيد المتاح',
                'error'
              );
            }
          }
        });
      return;
    }

    setStore(() => nextSnapshot);
    notify('تم تنفيذ التحويل بين المخازن وتحديث الأرصدة');
  };

  const handleDeleteTransfer = (id: string) => {
    const target = store.stockTransfers.find((t) => t.id === id);
    if (!target) return;
    setStore((prev) => {
      const fromMap = { ...(prev.warehouseStocks[target.fromWarehouseId] || {}) };
      const toMap = { ...(prev.warehouseStocks[target.toWarehouseId] || {}) };

      target.items.forEach((item) => {
        toMap[item.productId] = Math.max(
          0,
          (toMap[item.productId] ?? 0) - item.quantity
        );
        fromMap[item.productId] = (fromMap[item.productId] ?? 0) + item.quantity;
      });

      return {
        ...prev,
        warehouseStocks: {
          ...prev.warehouseStocks,
          [target.fromWarehouseId]: fromMap,
          [target.toWarehouseId]: toMap,
        },
        stockTransfers: prev.stockTransfers.filter((t) => t.id !== id),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'المخازن والتحويلات',
            `حذف وعكس التحويل المخزني #${target.transferNumber}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف التحويل وإرجاع الكميات للمخزن المرسل');
  };

  // --- Stocktakes & Adjustments (Phase 2) ---
  const handleSaveStocktake = (
    payload: Omit<StocktakeSession, 'id' | 'stocktakeNumber' | 'createdBy' | 'status'>
  ): string => {
    const newId = `st-${Date.now()}`;
    setStore((prev) => {
      const stocktakeNumber = prev.nextStocktakeNumber;
      const created: StocktakeSession = {
        ...payload,
        id: newId,
        stocktakeNumber,
        status: 'pending',
        createdBy: getActorName(prev),
      };
      return {
        ...prev,
        stocktakes: [created, ...prev.stocktakes],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'stocktake',
            'الجرد',
            `حفظ محضر جرد #${stocktakeNumber} لمخزن "${payload.warehouseName}"`
          ),
          ...prev.auditLogs,
        ],
        nextStocktakeNumber: stocktakeNumber + 1,
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حفظ محضر الجرد بنجاح');
    return newId;
  };

  const handleDeleteStocktake = (id: string) => {
    const target = store.stocktakes.find((s) => s.id === id);
    setStore((prev) => ({
      ...prev,
      stocktakes: prev.stocktakes.filter((s) => s.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الجرد',
          `حذف محضر جرد #${target?.stocktakeNumber || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف محضر الجرد');
  };

  const handleCreateAdjustment = (
    payload: Omit<StockAdjustment, 'id' | 'adjustmentNumber' | 'createdBy'>
  ) => {
    setStore((prev) => applyCreateAdjustment(prev, payload, getActorName(prev)));
    setPendingAdjustmentStocktakeId(null);
    notify('تم اعتماد التسوية الجردية وتحديث أرصدة المخزن والقيد المحاسبي');
  };

  const handleDeleteAdjustment = (id: string) => {
    const target = store.stockAdjustments.find((a) => a.id === id);
    if (!target) return;
    setStore((prev) => {
      const whMap = { ...(prev.warehouseStocks[target.warehouseId] || {}) };
      target.items.forEach((item) => {
        whMap[item.productId] = roundQuantity(
          Math.max(0, (whMap[item.productId] ?? 0) - item.diffQty)
        );
      });
      const nextWhStocks = {
        ...prev.warehouseStocks,
        [target.warehouseId]: whMap,
      };
      const updatedProducts = syncProductsWithWarehouses(
        prev.products,
        nextWhStocks
      );

      const updatedStocktakes = target.stocktakeId
        ? prev.stocktakes.map((st) =>
            st.id === target.stocktakeId
              ? { ...st, status: 'pending' as const, settledAt: undefined, adjustmentId: undefined }
              : st
          )
        : prev.stocktakes;

      return {
        ...prev,
        products: updatedProducts,
        warehouseStocks: nextWhStocks,
        stocktakes: updatedStocktakes,
        stockAdjustments: prev.stockAdjustments.filter((a) => a.id !== id),
        journalEntries: (prev.journalEntries || []).filter(
          (j) => !(j.sourceType === 'stock_adjustment' && j.sourceId === id)
        ),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'التسويات الجردية',
            `حذف قيد تسوية #${target.adjustmentNumber} وإرجاع الأرصدة`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف التسوية وإرجاع الأرصدة');
  };

  // --- Purchase Invoices (with Weighted Average Cost + Stock + Supplier + Treasury + Journal) ---
  const handleCreatePurchase = (
    payload: Omit<PurchaseInvoice, 'id' | 'purchaseNumber' | 'createdBy'>
  ) => {
    setStore((prev) => applyPurchaseInvoice(prev, payload, getActorName(prev)));
    notify('تم حفظ فاتورة الشراء وتحديث المخزون ومتوسط التكلفة والخزينة');
  };

  const handleDeletePurchase = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    if (!store.purchaseInvoices.some((p) => p.id === id)) return;
    setStore((prev) => revertPurchaseInvoice(prev, id, getActorName(prev)));
    notify('تم حذف فاتورة الشراء وعكس أثرها المالي والمخزني');
  };

  // --- Purchase Returns ---
  const handleCreatePurchaseReturn = (
    payload: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'createdBy'>
  ) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'return', isEffectiveOwnerSuperAdmin)) {
      notify('إجراء المرتجعات معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    setStore((prev) => applyPurchaseReturn(prev, payload, getActorName(prev)));
    notify('تم تسجيل مرتجع الشراء وتحديث المخزون والحساب بنجاح');
  };

  const handleDeletePurchaseReturn = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    if (!store.purchaseReturns.some((r) => r.id === id)) return;
    setStore((prev) => revertPurchaseReturn(prev, id, getActorName(prev)));
    notify('تم حذف مرتجع الشراء وإعادة الكميات للمخزون');
  };

  // --- Expenses & Invoice Settlement ---
  const handleAddExpense = (expense: Omit<Expense, 'id'>) => {
    const cleanAmount = clampNonNegative(expense.amount);
    if (cleanAmount <= 0) return;
    setStore((prev) => applyAddExpense(prev, expense, getActorName(prev)));
    notify('تم تسجيل المصروف وخصمه من الخزينة');
  };

  const handleDeleteExpense = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    const target = store.expenses.find((e) => e.id === id);
    setStore((prev) => {
      const linkedDisb = prev.disbursements.find((d) => d.expenseId === id);
      const linkedRef = linkedDisb ? `DISB-${linkedDisb.voucherNumber}` : null;
      return {
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
        disbursements: prev.disbursements.filter((d) => d.expenseId !== id),
        journalEntries: (prev.journalEntries || []).filter(
          (j) => j.sourceId !== id && (!linkedDisb || j.sourceId !== linkedDisb.id)
        ),
        treasuryTransactions: linkedRef
          ? prev.treasuryTransactions.filter((t) => t.reference !== linkedRef)
          : prev.treasuryTransactions,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'المصروفات',
            `حذف مصروف: ${target?.title || id}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف المصروف وعكس حركته من الخزينة');
  };

  const handleSettleInvoice = (invoiceId: string) => {
    setStore((prev) => {
      const target = prev.invoices.find((i) => i.id === invoiceId);
      if (!target || target.remainingAmount <= 0) return prev;
      const settledAmount = roundMoney(target.remainingAmount);
      const nowIso = new Date().toISOString();
      const actor = getActorName(prev);
      const branchId = target.branchId || resolveEffectiveBranch(prev)?.id;

      const updatedInvoices = prev.invoices.map((inv) =>
        inv.id === invoiceId
          ? {
              ...inv,
              paidAmount: inv.total,
              remainingAmount: 0,
            }
          : inv
      );

      const updatedCustomers = target.customerId
        ? prev.customers.map((c) =>
            c.id === target.customerId
              ? {
                  ...c,
                  balance: clampNonNegative(c.balance - settledAmount),
                  lastActivity: nowIso,
                }
              : c
          )
        : prev.customers;

      const newPayments = target.customerId
        ? [
            {
              id: uniqueId('pay'),
              customerId: target.customerId,
              customerName: target.customerName,
              amount: settledAmount,
              date: nowIso,
              note: `تسوية فاتورة رقم #${target.invoiceNumber}`,
            },
            ...prev.payments,
          ]
        : prev.payments;

      const rvNum = prev.nextReceiptNumber;
      const rvId = uniqueId('rv');
      const newRv: ReceiptVoucher | null = target.customerId
        ? {
            id: rvId,
            receiptNumber: rvNum,
            customerId: target.customerId,
            customerName: target.customerName,
            amount: settledAmount,
            date: nowIso,
            method: 'cash',
            allocations: [
              {
                invoiceId: target.id,
                invoiceNumber: target.invoiceNumber,
                allocatedAmount: settledAmount,
                invoiceTotal: target.total,
                remainingAfter: 0,
              },
            ],
            unallocatedToOpening: 0,
            note: `تسوية فاتورة رقم #${target.invoiceNumber}`,
            createdBy: actor,
            ...(branchId ? { branchId } : {}),
          }
        : null;

      const je = createReceiptJournalEntry(
        {
          id: newRv ? newRv.id : `settle-${target.id}`,
          date: nowIso,
          amount: settledAmount,
          customerName: target.customerName,
          branchId,
          note: `تسوية فاتورة #${target.invoiceNumber}`,
        },
        prev.nextJournalNumber || 1,
        actor
      );

      return {
        ...prev,
        invoices: updatedInvoices,
        customers: updatedCustomers,
        payments: newPayments,
        receiptVouchers: newRv
          ? [newRv, ...prev.receiptVouchers]
          : prev.receiptVouchers,
        journalEntries: [je, ...(prev.journalEntries || [])],
        nextReceiptNumber: newRv ? rvNum + 1 : prev.nextReceiptNumber,
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        treasuryTransactions: [
          {
            id: uniqueId('tr'),
            date: nowIso,
            type: 'in',
            source: 'customer_payment',
            title: `تسوية فاتورة آجلة #${target.invoiceNumber} (${target.customerName})`,
            amount: settledAmount,
            reference: newRv ? `RV-${rvNum}` : `#${target.invoiceNumber}`,
            actor,
            ...(branchId ? { branchId } : {}),
          },
          ...prev.treasuryTransactions,
        ],
        auditLogs: [
          makeAuditEntry(
            actor,
            'payment',
            'الفواتير',
            `تسوية الفاتورة الآجلة #${target.invoiceNumber} بمبلغ ${formatCurrency(
              settledAmount,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify('تم تحصيل وتسوية الفاتورة وإضافتها للخزينة');
  };

  // --- Treasury ---
  const handleUpdateOpeningBalance = (amount: number) => {
    const clean = clampNonNegative(amount);
    setStore((prev) => ({
      ...prev,
      treasuryOpeningBalance: clean,
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'treasury',
          'الخزينة',
          `تعديل الرصيد الافتتاحي للخزينة إلى ${formatCurrency(
            clean,
            prev.settings.currency
          )}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم تحديث الرصيد الافتتاحي للخزينة');
  };

  const handleAddManualTransaction = (
    tx: Omit<TreasuryTransaction, 'id' | 'actor' | 'date'>
  ) => {
    const cleanAmount = clampNonNegative(tx.amount);
    if (cleanAmount <= 0) return;
    const nowIso = new Date().toISOString();
    setStore((prev) => {
      const actor = getActorName(prev);
      const branchId = resolveEffectiveBranch(prev)?.id;
      const createdTx: TreasuryTransaction = {
        ...tx,
        amount: cleanAmount,
        id: uniqueId('tr'),
        date: nowIso,
        actor,
        ...(branchId ? { branchId } : {}),
      };
      const je = createTreasuryManualJournalEntry(
        createdTx,
        prev.nextJournalNumber || 1,
        actor,
        prev.chartOfAccounts
      );
      return {
        ...prev,
        treasuryTransactions: [createdTx, ...prev.treasuryTransactions],
        journalEntries: [je, ...(prev.journalEntries || [])],
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        auditLogs: [
          makeAuditEntry(
            actor,
            'treasury',
            'الخزينة',
            `${tx.type === 'in' ? 'إيداع' : 'سحب'} يدوي: ${tx.title} (${formatCurrency(
              cleanAmount,
              prev.settings.currency
            )})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify('تم تسجيل الحركة النقدية بالخزينة والقيد المحاسبي');
  };

  const handleDeleteTreasuryTx = (id: string) => {
    const target = store.treasuryTransactions.find((t) => t.id === id);
    setStore((prev) => ({
      ...prev,
      treasuryTransactions: prev.treasuryTransactions.filter((t) => t.id !== id),
      journalEntries: (prev.journalEntries || []).filter((j) => j.sourceId !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الخزينة',
          `حذف حركة خزينة: ${target?.title || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف الحركة من الخزينة');
  };

  const handleCloseDay = (actualCounted: number, note: string) => {
    setStore((prev) => {
      const totalIn = prev.treasuryTransactions
        .filter((t) => t.type === 'in')
        .reduce((s, t) => s + t.amount, 0);
      const totalOut = prev.treasuryTransactions
        .filter((t) => t.type === 'out')
        .reduce((s, t) => s + t.amount, 0);
      const expectedBalance = prev.treasuryOpeningBalance + totalIn - totalOut;
      const difference = actualCounted - expectedBalance;
      const nowIso = new Date().toISOString();

      return {
        ...prev,
        dailyClosings: [
          {
            id: `close-${Date.now()}`,
            date: nowIso,
            expectedBalance,
            actualCounted,
            difference,
            closedBy: getActorName(prev),
            note,
          },
          ...prev.dailyClosings,
        ],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'treasury',
            'الخزينة',
            `اعتماد الإغلاق اليومي (الفعلي: ${formatCurrency(
              actualCounted,
              prev.settings.currency
            )} · الفرق: ${formatCurrency(difference, prev.settings.currency)})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify('تم اعتماد الإغلاق اليومي للخزينة بنجاح');
  };

  // --- Settings & Invoice Templates & Users (Phase 4 + Phase 44 Per-Client Branding) ---
  const handleUpdateSettings = (
    settings: StoreSettings,
    nextInvoiceNumber?: number
  ) => {
    if (!guardWritable('تحديث إعدادات المتجر')) return;
    setLocalDarkOverride(null);
    if (currentUser?.id) {
      removeScopedItem('almakhzan_ui_dark', activeStoreId, currentUser.id);
    }

    const isEffectiveOwner = true;
    const lockState = resolveEffectiveBrandingLocks(
      activeTenantCustomization,
      platformControl.lockedAdminControls.lockBranding,
      isEffectiveOwner
    );
    const prevSnapshot = extractBrandingSnapshot(store.settings);
    const filteredSettings = isEffectiveOwner
      ? settings
      : filterAllowedBrandingUpdates(store.settings, settings, lockState);
    const nextSnapshot = extractBrandingSnapshot(filteredSettings);
    const brandingDiff = diffBrandingValues(prevSnapshot, nextSnapshot);
    const actor = getActorName(store);
    const needsOwnerApproval =
      !isEffectiveOwner &&
      brandingDiff.changedFields.length > 0 &&
      lockState.requireOwnerApproval;

    // If owner approval is required, keep old branding values active in store.settings until approved.
    const committedSettings: StoreSettings = needsOwnerApproval
      ? mergeBrandingSnapshotIntoSettings(filteredSettings, prevSnapshot)
      : filteredSettings;

    setStore((prev) => ({
      ...prev,
      settings: committedSettings,
      nextInvoiceNumber: nextInvoiceNumber ?? prev.nextInvoiceNumber,
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          brandingDiff.changedFields.length > 0 ? 'هوية المحل والإعدادات' : 'الإعدادات',
          needsOwnerApproval
            ? `إرسال طلب تعديل هوية للمالك: ${brandingDiff.summary}`
            : brandingDiff.changedFields.length > 0
              ? `تحديث هوية المحل: ${brandingDiff.summary}`
              : 'تحديث بيانات وإعدادات المتجر'
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));

    if (!isEffectiveOwner && brandingDiff.changedFields.length > 0) {
      const platformFallback = buildPublicBrandingProjection(platformControl);
      if (needsOwnerApproval) {
        const pending = buildBrandingPendingChange({
          tenantId: activeStoreId,
          tenantName: prevSnapshot.storeName || store.settings.storeName,
          requestedBy: actor,
          diff: brandingDiff,
        });
        const auditEntry = buildBrandingAuditEntry({
          tenantId: activeStoreId,
          tenantName: prevSnapshot.storeName || store.settings.storeName,
          actor,
          diff: brandingDiff,
          status: 'pending_approval',
        });
        void submitClientBrandingUpdate({
          tenantId: activeStoreId,
          currentConfig: activeTenantCustomization,
          pendingChange: pending,
          auditEntry,
          actor,
          platformFallback,
          syncPublicProjection: false,
        }).then((res) => setActiveTenantCustomization(res.config));
        notify('تم إرسال تعديل الهوية للمالك للموافقة قبل ظهوره للعامة');
        return;
      }

      const auditEntry = buildBrandingAuditEntry({
        tenantId: activeStoreId,
        tenantName: nextSnapshot.storeName || store.settings.storeName,
        actor,
        diff: brandingDiff,
        status: 'applied',
      });
      void submitClientBrandingUpdate({
        tenantId: activeStoreId,
        currentConfig: activeTenantCustomization,
        nextBranding: nextSnapshot,
        auditEntry,
        actor,
        platformFallback,
        syncPublicProjection: true,
      }).then((res) => setActiveTenantCustomization(res.config));
    }

    notify('تم حفظ الإعدادات بنجاح');
  };

  const handleRollbackBranding = (entry: TenantBrandingAuditEntry) => {
    if (!guardWritable('التراجع عن تعديل الهوية')) return;
    if (!activeTenantCustomization) {
      notify('لا يوجد سجل تخصيص لهذا المتجر للتراجع عنه', 'error');
      return;
    }
    const actor = getActorName(store);
    const platformFallback = buildPublicBrandingProjection(platformControl);
    void rollbackTenantBrandingAuditEntry({
      config: activeTenantCustomization,
      entry,
      actor,
      platformFallback,
    }).then((res) => {
      setActiveTenantCustomization(res.config);
      setStore((prev) => ({
        ...prev,
        settings: mergeBrandingSnapshotIntoSettings(prev.settings, res.restoredBranding),
        auditLogs: [
          makeAuditEntry(
            actor,
            'update',
            'هوية المحل',
            `التراجع عن تعديل هوية بتاريخ ${entry.timestamp.slice(0, 10)}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      }));
      notify('تم التراجع واستعادة الهوية السابقة بنجاح');
    });
  };

  const handleToggleDarkMode = () => {
    const nextDark = !effectiveDarkMode;
    // Phase 46: In preview / "View As" mode, keep toggle strictly in-memory — never persist!
    if (impersonationSession) {
      setLocalDarkOverride(nextDark);
      return;
    }
    if (canAccess('settings', 'edit')) {
      setLocalDarkOverride(null);
      setStore((prev) => ({
        ...prev,
        settings: { ...prev.settings, darkMode: nextDark },
        lastSavedAt: new Date().toISOString(),
      }));
    } else {
      setLocalDarkOverride(nextDark);
      if (currentUser?.id) {
        writeScopedItem(
          'almakhzan_ui_dark',
          nextDark ? '1' : '0',
          activeStoreId,
          currentUser.id,
          { isPreview: Boolean(impersonationSession) }
        );
        if (firebaseUid && firebaseUid === currentUser.id) {
          void saveUserUiPreferences(firebaseUid, {
            ...(cloudUser?.uiPreferences || {}),
            darkMode: nextDark,
          });
        }
      }
    }
  };

  // Phase 45-A: Two-level Appearance Handlers (store default + personal override with debounced cloud sync)
  const persistPersonalAppearance = useCallback(
    (next: AppAppearancePreferences | null) => {
      if (impersonationSession) return;
      if (!currentUser?.id || !activeStoreId) return;
      if (next) {
        writeScopedItem('almakhzan_ui_prefs', JSON.stringify(next), activeStoreId, currentUser.id, {
          isPreview: false,
        });
      } else {
        removeScopedItem('almakhzan_ui_prefs', activeStoreId, currentUser.id);
      }
      if (appearanceSyncTimerRef.current) {
        window.clearTimeout(appearanceSyncTimerRef.current);
      }
      if (firebaseUid && firebaseUid === currentUser.id) {
        appearanceSyncTimerRef.current = window.setTimeout(() => {
          void saveUserUiPreferences(firebaseUid, {
            ...(cloudUser?.uiPreferences || {}),
            ...(next
              ? {
                  fontFamily: next.fontFamily,
                  fontScale: next.fontScale,
                  appScale: next.appScale,
                  density: next.density,
                }
              : {}),
            updatedAt: new Date().toISOString(),
          });
        }, 350);
      }
    },
    [impersonationSession, currentUser?.id, activeStoreId, firebaseUid, cloudUser?.uiPreferences]
  );

  const handleChangePersonalAppearance = useCallback(
    (next: AppAppearancePreferences) => {
      if (!appearanceResolution.canEditPersonalOverride) return;
      setPersonalAppearanceOverride(next);
      applyAppearanceToDocument(next);
      persistPersonalAppearance(next);
    },
    [appearanceResolution.canEditPersonalOverride, persistPersonalAppearance]
  );

  const handleResetPersonalAppearance = useCallback(() => {
    setPersonalAppearanceOverride(null);
    applyAppearanceToDocument(appearanceResolution.storeDefault);
    persistPersonalAppearance(null);
    notify('تمت استعادة مظهر المحل الافتراضي لحسابك', 'info');
  }, [appearanceResolution.storeDefault, persistPersonalAppearance]);

  const handleSaveStoreDefaultAppearance = useCallback(
    (nextDefault: AppAppearancePreferences, disabledRoles: UserRole[]) => {
      if (!appearanceResolution.canEditStoreDefault) {
        notify('لا تملك صلاحية تعديل المظهر الافتراضي للمحل.', 'error');
        return;
      }
      if (!guardWritable('تحديث المظهر الافتراضي للمحل')) return;
      setStore((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          defaultAppearance: nextDefault,
          appearanceOverrideDisabledRoles: disabledRoles,
        },
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'update',
            'المظهر والعرض',
            `تحديث مظهر المحل الافتراضي (${nextDefault.fontFamily} · خط ${Math.round(nextDefault.fontScale * 100)}% · واجهة ${Math.round(nextDefault.appScale * 100)}%)`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      }));
    },
    [appearanceResolution.canEditStoreDefault, guardWritable]
  );

  const appearancePanelProps = useMemo<Omit<AppearancePanelProps, 'variant' | 'onClose'>>(
    () => ({
      effectiveAppearance: appearanceResolution.effective,
      storeDefaultAppearance: appearanceResolution.storeDefault,
      hasPersonalOverride: appearanceResolution.hasPersonalOverride,
      darkMode: effectiveDarkMode,
      onToggleDarkMode: handleToggleDarkMode,
      canEditStoreDefault: appearanceResolution.canEditStoreDefault,
      canEditPersonalOverride: appearanceResolution.canEditPersonalOverride,
      lockedReason: appearanceResolution.lockedReason,
      disabledOverrideRoles: store.settings.appearanceOverrideDisabledRoles || EMPTY_USER_ROLES,
      onChangePersonalAppearance: handleChangePersonalAppearance,
      onResetPersonalToStoreDefault: handleResetPersonalAppearance,
      onSaveStoreDefaultAppearance: handleSaveStoreDefaultAppearance,
      isPreviewMode: Boolean(impersonationSession),
    }),
    [
      appearanceResolution,
      effectiveDarkMode,
      store.settings.appearanceOverrideDisabledRoles,
      handleChangePersonalAppearance,
      handleResetPersonalAppearance,
      handleSaveStoreDefaultAppearance,
      impersonationSession,
    ]
  );

  // Phase 45-B1: Two-level Language Handlers (store default + personal override with debounced cloud sync)
  const persistPersonalLanguage = useCallback(
    (next: LanguagePreferences | null) => {
      if (impersonationSession) return;
      if (!currentUser?.id || !activeStoreId) return;
      if (next) {
        writeScopedItem('almakhzan_ui_lang', JSON.stringify(next), activeStoreId, currentUser.id, {
          isPreview: false,
        });
      } else {
        removeScopedItem('almakhzan_ui_lang', activeStoreId, currentUser.id);
      }
      if (languageSyncTimerRef.current) {
        window.clearTimeout(languageSyncTimerRef.current);
      }
      if (firebaseUid && firebaseUid === currentUser.id) {
        languageSyncTimerRef.current = window.setTimeout(() => {
          void saveUserUiPreferences(firebaseUid, {
            ...(cloudUser?.uiPreferences || {}),
            ...(next
              ? {
                  language: next.language,
                  numeralSystem: next.numeralSystem,
                  calendarType: next.calendarType,
                }
              : {}),
            updatedAt: new Date().toISOString(),
          });
        }, 350);
      }
    },
    [impersonationSession, currentUser?.id, activeStoreId, firebaseUid, cloudUser?.uiPreferences]
  );

  const handleChangeI18nPrefs = useCallback(
    (next: LanguagePreferences) => {
      if (!currentUser) {
        setPreAuthLangPrefs(next);
        try {
          window.localStorage.setItem('almakhzan_preauth_lang_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return;
      }
      if (!languageResolution.canEditPersonalOverride && !isEffectiveOwnerSuperAdmin) return;
      setPersonalLanguageOverride(next);
      persistPersonalLanguage(next);
    },
    [currentUser, languageResolution.canEditPersonalOverride, isEffectiveOwnerSuperAdmin, persistPersonalLanguage]
  );

  const handleResetPersonalLanguage = useCallback(() => {
    setPersonalLanguageOverride(null);
    persistPersonalLanguage(null);
    notify(
      languageResolution.effective.language === 'en'
        ? 'Store default language restored for your account'
        : 'تمت استعادة لغة المحل الافتراضية لحسابك',
      'info'
    );
  }, [persistPersonalLanguage, languageResolution.effective.language]);

  const handleSaveStoreDefaultLanguage = useCallback(
    (nextDefault: LanguagePreferences, disabledRoles: UserRole[]) => {
      if (!languageResolution.canEditStoreDefault) {
        notify(
          languageResolution.effective.language === 'en'
            ? 'You do not have permission to edit store default language.'
            : 'لا تملك صلاحية تعديل لغة المحل الافتراضية.',
          'error'
        );
        return;
      }
      if (!guardWritable('تحديث لغة المحل الافتراضية')) return;
      setStore((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          defaultLanguage: nextDefault.language,
          defaultNumeralSystem: nextDefault.numeralSystem,
          defaultCalendarType: nextDefault.calendarType,
          languageOverrideDisabledRoles: disabledRoles,
        },
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'update',
            'اللغة والتنسيق',
            `تحديث لغة المحل الافتراضية (${nextDefault.language} · ${nextDefault.numeralSystem} · ${nextDefault.calendarType})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      }));
    },
    [languageResolution.canEditStoreDefault, languageResolution.effective.language, guardWritable]
  );

  const languagePanelProps = useMemo<LanguageSettingsPanelProps>(
    () => ({
      resolved: languageResolution,
      disabledRoles: store.settings.languageOverrideDisabledRoles || EMPTY_USER_ROLES,
      onSavePersonal: (prefs) => handleChangeI18nPrefs(prefs),
      onResetPersonal: handleResetPersonalLanguage,
      onSaveStoreDefault: handleSaveStoreDefaultLanguage,
    }),
    [
      languageResolution,
      store.settings.languageOverrideDisabledRoles,
      handleChangeI18nPrefs,
      handleResetPersonalLanguage,
      handleSaveStoreDefaultLanguage,
    ]
  );

  const renderWithI18n = (node: React.ReactNode) => (
    <I18nProvider
      effectivePrefs={effectiveI18nPrefs}
      allowedLanguages={effectiveAllowedLanguages}
      resolved={currentUser ? languageResolution : null}
      onChangePrefs={handleChangeI18nPrefs}
    >
      {node}
    </I18nProvider>
  );

  const handleSaveInvoiceTemplate = (template: InvoiceTemplate) => {
    setStore((prev) => {
      const exists = prev.invoiceTemplates.some((t) => t.id === template.id);
      const nextTemplates = exists
        ? prev.invoiceTemplates.map((t) => (t.id === template.id ? template : t))
        : [...prev.invoiceTemplates, template];
      return {
        ...prev,
        invoiceTemplates: nextTemplates,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            exists ? 'update' : 'create',
            'مصمم الفاتورة',
            `${exists ? 'تعديل' : 'إنشاء'} قالب الفاتورة: ${template.name}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleDeleteInvoiceTemplate = (id: string) => {
    setStore((prev) => {
      if (prev.invoiceTemplates.length <= 1) return prev;
      const target = prev.invoiceTemplates.find((t) => t.id === id);
      const remaining = prev.invoiceTemplates.filter((t) => t.id !== id);
      const nextActive =
        prev.activeInvoiceTemplateId === id
          ? remaining[0]?.id || ''
          : prev.activeInvoiceTemplateId;
      return {
        ...prev,
        invoiceTemplates: remaining,
        activeInvoiceTemplateId: nextActive,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'مصمم الفاتورة',
            `حذف قالب الفاتورة: ${target?.name || id}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف قالب الفاتورة');
  };

  const handleSetDefaultInvoiceTemplate = (id: string) => {
    const target = store.invoiceTemplates.find((t) => t.id === id);
    setStore((prev) => ({
      ...prev,
      activeInvoiceTemplateId: id,
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'مصمم الفاتورة',
          `تعيين القالب الافتراضي للفواتير: ${target?.name || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم تعيين "${target?.name}" كقالب افتراضي للفواتير`);
  };

  const handleUpdateCloudUser = (
    uid: string,
    updates: { fullName: string; username?: string; role: CloudUserRole; active: boolean }
  ) => {
    const existingTarget = cloudUsers.find((u) => u.uid === uid);
    if (currentUserRef.current?.role !== 'admin' && isOwnerEmail(existingTarget?.email)) {
      notify('لا يمكن تعديل هذا الحساب.', 'error');
      return;
    }
    if (!guardWritable('تعديل بيانات المستخدمين')) return;
    if (updates.username) {
      const check = validateUsernameFormat(updates.username);
      if (!check.ok) {
        notify(check.error || 'اسم المستخدم غير صالح', 'error');
        return;
      }
    }
    setCloudUsers((prev) =>
      prev.map((u) =>
        u.uid === uid
          ? {
              ...u,
              fullName: updates.fullName,
              ...(updates.username !== undefined ? { username: updates.username } : {}),
              role: updates.role,
              active: updates.active,
            }
          : u
      )
    );
    syncChainRef.current = syncChainRef.current
      .catch(() => undefined)
      .then(() => updateCloudUser(uid, updates));
    const roleLabel =
      updates.role === 'pending'
        ? 'بانتظار الاعتماد'
        : ROLE_DISPLAY_NAMES[updates.role];
    appendAuditLog(
      'update',
      'المستخدمون والصلاحيات',
      `تحديث حساب المستخدم: ${updates.fullName} (${roleLabel})`
    );
    notify(`تم تحديث صلاحيات "${updates.fullName}"`);
  };

  const handleCloudUserCreated = useCallback((newUser: CloudUser) => {
    setCloudUsers((prev) => {
      if (prev.some((u) => u.uid === newUser.uid)) {
        return prev.map((u) => (u.uid === newUser.uid ? { ...u, ...newUser } : u));
      }
      return [...prev, newUser];
    });
    setCloudUsersRefreshNonce((n) => n + 1);
  }, []);

  const handleCloudUserPatched = useCallback((uid: string, patch: Partial<CloudUser>) => {
    setCloudUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, ...patch } : u))
    );
  }, []);

  const handleDeleteCloudUser = (uid: string) => {
    const target = cloudUsers.find((u) => u.uid === uid);
    if (isOwnerEmail(target?.email) || uid === firebaseUid) {
      notify('لا يمكن حذف هذا الحساب.', 'error');
      return;
    }
    if (!guardWritable('حذف حساب مستخدم')) return;
    syncChainRef.current = syncChainRef.current
      .catch(() => undefined)
      .then(() => deleteCloudUser(uid));
    appendAuditLog(
      'delete',
      'المستخدمون والصلاحيات',
      `حذف حساب المستخدم: ${target?.fullName || uid}`
    );
    notify('تم حذف حساب المستخدم');
  };

  const handleUpsertUserInvite = async (payload: {
    email: string;
    username?: string;
    fullName: string;
    role: UserRole;
  }) => {
    if (!guardWritable('دعوة مستخدم جديد')) return;
    if (isOfflineWorkspace) {
      notify('دعوة المستخدمين متاحة في الوضع السحابي فقط', 'info');
      return;
    }
    if (payload.username) {
      const check = validateUsernameFormat(payload.username);
      if (!check.ok) {
        notify(check.error || 'اسم المستخدم غير صالح', 'error');
        return;
      }
    }
    try {
      const saved = await upsertUserInvite(payload);
      appendAuditLog(
        'create',
        'المستخدمون والصلاحيات',
        `اعتماد مسبق للبريد الإلكتروني: ${saved.email} (${ROLE_DISPLAY_NAMES[saved.role]})`
      );
      notify(`تم اعتماد البريد "${saved.email}" بنجاح — يمكنه الدخول فوراً`);
    } catch (err) {
      notify(translateErrorToArabic(err), 'error');
    }
  };

  const handleDeleteUserInvite = async (inviteId: string) => {
    if (!guardWritable('إلغاء دعوة مستخدم')) return;
    if (isOfflineWorkspace) return;
    try {
      await deleteUserInvite(inviteId);
      notify('تم إلغاء الدعوة');
    } catch (err) {
      notify(translateErrorToArabic(err), 'error');
    }
  };

  const handleUpdateRolePermissions = (next: RolePermissionsMap) => {
    if (!guardWritable('تعديل مصفوفة الصلاحيات')) return;
    setStore((prev) => ({
      ...prev,
      rolePermissions: next,
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'المستخدمون والصلاحيات',
          'تحديث مصفوفة صلاحيات الأدوار على الشاشات'
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حفظ مصفوفة الصلاحيات بنجاح');
  };

  const handleUpdateSecuritySettings = (updates: {
    roleSpecialPermissions?: Partial<Record<UserRole, SpecialPermissions>>;
    customRoles?: CustomRoleDefinition[];
    rememberMeDays?: number;
    rememberMeDisabledRoles?: UserRole[];
  }) => {
    if (!guardWritable('تحديث إعدادات أمان المستخدمين')) return;
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...(updates.roleSpecialPermissions !== undefined
          ? { roleSpecialPermissions: updates.roleSpecialPermissions }
          : {}),
        ...(updates.customRoles !== undefined ? { customRoles: updates.customRoles } : {}),
        ...(updates.rememberMeDays !== undefined
          ? { rememberMeDays: updates.rememberMeDays }
          : {}),
        ...(updates.rememberMeDisabledRoles !== undefined
          ? { rememberMeDisabledRoles: updates.rememberMeDisabledRoles }
          : {}),
      },
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'أمان المستخدمين والجلسات',
          'تحديث الصلاحيات الخاصة أو الأدوار المخصصة أو سياسة تذكرني'
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleImportState = (imported: StoreState) => {
    if (!guardWritable('استعادة نسخة احتياطية')) return;
    if (trainingModeRef.current) {
      notify(
        'أنهِ وضع التدريب أولاً قبل استعادة نسخة احتياطية على البيانات الحقيقية',
        'error'
      );
      return;
    }
    const nextState: StoreState = {
      ...INITIAL_STORE_STATE,
      ...imported,
      settings: {
        ...INITIAL_STORE_STATE.settings,
        ...(imported.settings || {}),
        budgetPlan: imported.settings?.budgetPlan || DEFAULT_BUDGET_PLAN,
        executiveWidgets:
          imported.settings?.executiveWidgets || DEFAULT_EXECUTIVE_WIDGETS,
      },
      invoiceTemplates:
        imported.invoiceTemplates && imported.invoiceTemplates.length > 0
          ? imported.invoiceTemplates
          : INITIAL_STORE_STATE.invoiceTemplates,
      users:
        imported.users && imported.users.length > 0
          ? imported.users
          : INITIAL_STORE_STATE.users,
      rolePermissions: imported.rolePermissions || INITIAL_STORE_STATE.rolePermissions,
      lastSavedAt: new Date().toISOString(),
    };
    storeRef.current = nextState;
    setStoreState(nextState);
    if (isOfflineWorkspace) {
      if (!isDevPreview) {
        try {
          localStorage.setItem(getActiveStorageKey(), JSON.stringify(nextState));
        } catch {
          // ignore quota error
        }
      }
      notify('تمت استعادة النسخة الاحتياطية محلياً بنجاح');
      return;
    }
    syncChainRef.current = syncChainRef.current
      .catch(() => undefined)
      .then(() => commitFullStoreOverwrite(nextState));
    notify('تمت استعادة النسخة الاحتياطية ومزامنتها سحابياً');
  };

  const handleResetDefaults = () => {
    if (!guardWritable('إعادة تهيئة البيانات')) return;
    if (trainingModeRef.current) {
      notify('أنهِ وضع التدريب أولاً قبل إعادة تهيئة بيانات النظام', 'error');
      return;
    }
    const nextState: StoreState = {
      ...INITIAL_STORE_STATE,
      lastSavedAt: new Date().toISOString(),
    };
    storeRef.current = nextState;
    setStoreState(nextState);
    if (isOfflineWorkspace) {
      if (!isDevPreview) {
        try {
          localStorage.setItem(getActiveStorageKey(), JSON.stringify(nextState));
        } catch {
          // ignore quota error
        }
      }
      notify('تمت استعادة البيانات الافتراضية محلياً');
      return;
    }
    syncChainRef.current = syncChainRef.current
      .catch(() => undefined)
      .then(() => commitFullStoreOverwrite(nextState));
    notify('تمت استعادة البيانات الافتراضية على السحابة');
  };

  // --- Phase 13: Environment Switching, Backup History, Error Log & Training Sandbox ---
  const handleSwitchEnvironment = (nextEnv: AppEnvironment) => {
    if (nextEnv === activeEnv) return;
    if (trainingModeRef.current) {
      trainingModeRef.current = false;
      setTrainingMode(false);
      preTrainingSnapshotRef.current = null;
    }
    persistActiveEnvironment(nextEnv);
    setActiveEnv(nextEnv);
    setBackupHistory(listBackupSnapshots(nextEnv));
    setPreviewInvoice(null);
    setAlertsOpen(false);
    dailyBackupCheckedRef.current = '';

    if (isOfflineWorkspace) {
      const nextLocalState =
        readLocalStorageStoreState() ||
        readLocalBackupState() ||
        INITIAL_STORE_STATE;
      storeRef.current = nextLocalState;
      setStoreState(nextLocalState);
      setStoreMissing(false);
      setStoreReady(true);
    } else {
      setStoreMissing(false);
      setStoreReady(false);
    }
    notify(
      `تم التبديل إلى ${getEnvironmentLabel(nextEnv)} (${getStoreIdForEnvironment(nextEnv)})`,
      'info'
    );
  };

  const handleCreateManualBackup = (note?: string) => {
    const sourceState =
      trainingModeRef.current && preTrainingSnapshotRef.current
        ? preTrainingSnapshotRef.current
        : storeRef.current;
    createBackupSnapshot(
      sourceState,
      'manual',
      activeEnv,
      note || 'نسخة احتياطية يدوية'
    );
    setBackupHistory(listBackupSnapshots(activeEnv));
    notify('تم إنشاء وحفظ النسخة الاحتياطية في سجل النسخ بنجاح');
  };

  const handleRestoreBackupSnapshot = (record: BackupSnapshotRecord) => {
    if (trainingModeRef.current) {
      notify(
        'أنهِ وضع التدريب أولاً قبل استعادة نسخة احتياطية على البيانات الحقيقية',
        'error'
      );
      return;
    }
    try {
      createBackupSnapshot(
        storeRef.current,
        'pre_restore',
        activeEnv,
        `نسخة أمان تلقائية قبل استعادة (${record.dateKey})`
      );
      const parsed = parseBackupSnapshotPayload(record.payloadJson);
      handleImportState(parsed);
      setBackupHistory(listBackupSnapshots(activeEnv));
    } catch (err) {
      notify(translateErrorToArabic(err), 'error');
    }
  };

  const handleDeleteBackupSnapshot = (id: string) => {
    setBackupHistory(deleteBackupSnapshot(id, activeEnv));
    notify('تم حذف النسخة الاحتياطية من السجل');
  };

  const handleClearErrorLogs = () => {
    clearAppErrorLogs();
    setErrorLogs([]);
    notify('تم مسح سجل الأخطاء الداخلي');
  };

  const buildTrainingSandboxState = (base: StoreState): StoreState => {
    const cloned = JSON.parse(JSON.stringify(base)) as StoreState;
    if (!cloned.products || cloned.products.length === 0) {
      cloned.products = JSON.parse(JSON.stringify(INITIAL_STORE_STATE.products));
      cloned.warehouseStocks = JSON.parse(
        JSON.stringify(INITIAL_STORE_STATE.warehouseStocks)
      );
    }
    if (!cloned.customers || cloned.customers.length === 0) {
      cloned.customers = JSON.parse(JSON.stringify(INITIAL_STORE_STATE.customers));
    }
    cloned.lastSavedAt = new Date().toISOString();
    return cloned;
  };

  const handleToggleTrainingMode = (enable: boolean) => {
    if (enable) {
      if (trainingModeRef.current) return;
      preTrainingSnapshotRef.current = storeRef.current;
      const sandbox = buildTrainingSandboxState(storeRef.current);
      trainingModeRef.current = true;
      setTrainingMode(true);
      storeRef.current = sandbox;
      setStoreState(sandbox);
      setPreviewInvoice(null);
      notify(
        'تم تفعيل وضع التدريب العملي — يمكنك تجربة البيع والفواتير بحرية دون التأثير على البيانات الحقيقية',
        'info'
      );
      return;
    }

    if (!trainingModeRef.current) return;
    trainingModeRef.current = false;
    setTrainingMode(false);
    const restored = preTrainingSnapshotRef.current;
    preTrainingSnapshotRef.current = null;
    if (restored) {
      storeRef.current = restored;
      setStoreState(restored);
    }
    setPreviewInvoice(null);
    notify('تم إنهاء وضع التدريب والعودة إلى البيانات الحقيقية بنجاح');
  };

  const handleResetTrainingSandbox = () => {
    if (!trainingModeRef.current || !preTrainingSnapshotRef.current) return;
    const fresh = buildTrainingSandboxState(preTrainingSnapshotRef.current);
    storeRef.current = fresh;
    setStoreState(fresh);
    setPreviewInvoice(null);
    notify('تمت إعادة تهيئة جلسة التدريب إلى نقطة البداية');
  };

  const handleEnterOwnerApp = useCallback(() => {
    if (!isOwnerSuperAdmin) return;
    if (impersonationRef.current) {
      impersonationRef.current = null;
      setImpersonationSession(null);
      setActiveTenantStoreOverride(null);
    }
    if (trainingModeRef.current) {
      trainingModeRef.current = false;
      setTrainingMode(false);
      preTrainingSnapshotRef.current = null;
    }
    if (!ownerAppWorkspaceRef.current) {
      preOwnerAppSnapshotRef.current = storeRef.current;
    }
    const sandbox = buildTrainingSandboxState(INITIAL_STORE_STATE);
    ownerAppWorkspaceRef.current = true;
    setOwnerAppWorkspaceOpen(true);
    storeRef.current = sandbox;
    setStoreState(sandbox);
    setPreviewInvoice(null);
    setActiveScreen('home');
    void appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: 'إدارة المنصة',
      action: 'owner_app_enter',
      target: 'التطبيق الرئيسي',
      details: 'دخول المالك إلى التطبيق بكامل الصلاحيات (مساحة معزولة)',
    })
      .then((logs) => setOwnerAuditLogs(logs))
      .catch(() => undefined);
    notify(
      'تم الدخول إلى التطبيق بكامل الصلاحيات — يمكنك تجربة جميع الشاشات بحرية دون التأثير على بيانات العملاء.',
      'info'
    );
  }, [isOwnerSuperAdmin]);

  const handleExitOwnerApp = useCallback(() => {
    setOwnerConsoleOpen(true);
  }, [setOwnerConsoleOpen]);

  const handleResetOwnerAppSandbox = useCallback(() => {
    if (!ownerAppWorkspaceRef.current) return;
    const fresh = buildTrainingSandboxState(INITIAL_STORE_STATE);
    storeRef.current = fresh;
    setStoreState(fresh);
    setPreviewInvoice(null);
    notify('تمت إعادة ضبط بيانات معاينة المالك إلى نقطة البداية');
  }, []);

  // --- Partners, Share Price & Taxes (Phase 3) ---
  const handleAddPartner = (payload: {
    name: string;
    phone: string;
    entryDate: string;
    paidAmount: number;
    depositToTreasury: boolean;
    notes: string;
  }) => {
    const valBefore = computeCompanyValuation(storeRef.current);
    if (valBefore.sharePrice <= 0) {
      notify('لا يمكن احتساب سعر السهم عندما تكون قيمة الشركة غير موجبة', 'error');
      return;
    }
    setStore((prev) => applyAddPartner(prev, payload, getActorName(prev)));
    notify(`تم إضافة الشريك "${payload.name}" وحساب أسهمه بنجاح`);
  };

  const handleDistributeProfits = (payload: {
    totalAmount: number;
    date: string;
    deductFromTreasury: boolean;
    note: string;
  }) => {
    setStore((prev) => applyDistributeProfits(prev, payload, getActorName(prev)));
    notify('تم توزيع الأرباح حسب نسبة الأسهم بنجاح');
  };

  const handleExitPartner = (payload: {
    partnerId: string;
    exitDate: string;
    settlementMethod: 'treasury' | 'liability';
    note: string;
  }) => {
    setStore((prev) => applyExitPartner(prev, payload, getActorName(prev)));
    notify('تم اعتماد خروج الشريك وتسوية حصته بسعر السهم الحالي');
  };

  const handleDeletePartner = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    const target = store.partners.find((p) => p.id === id);
    setStore((prev) => ({
      ...prev,
      partners: prev.partners.filter((p) => p.id !== id),
      journalEntries: (prev.journalEntries || []).filter(
        (j) =>
          !(
            j.sourceType === 'partner' &&
            (j.sourceId === id || j.sourceId === `${id}-exit`)
          )
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الشركاء وسعر السهم',
          `حذف سجل الشريك: ${target?.name || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف سجل الشريك');
  };

  const handleUpdateOwnerConfig = (payload: {
    ownerName: string;
    ownerShares: number;
    otherLiabilities: number;
    inventoryValuationMethod?: 'cost' | 'sell' | 'midpoint';
    valuationMidpointPercent?: number;
    goodwillAmount?: number;
    ownerMonthlySalary?: number;
    ownerEmployeeId?: string;
  }) => {
    setStore((prev) => {
      const nextSettings: StoreSettings = {
        ...prev.settings,
        ...(payload.inventoryValuationMethod !== undefined
          ? { inventoryValuationMethod: payload.inventoryValuationMethod }
          : {}),
        ...(payload.valuationMidpointPercent !== undefined
          ? {
              valuationMidpointPercent: Math.min(
                100,
                Math.max(0, Number(payload.valuationMidpointPercent) || 0)
              ),
            }
          : {}),
        ...(payload.goodwillAmount !== undefined
          ? { goodwillAmount: Math.max(0, Number(payload.goodwillAmount) || 0) }
          : {}),
        ...(payload.ownerMonthlySalary !== undefined
          ? { ownerMonthlySalary: Math.max(0, Number(payload.ownerMonthlySalary) || 0) }
          : {}),
        ...(payload.ownerEmployeeId !== undefined
          ? { ownerEmployeeId: payload.ownerEmployeeId }
          : {}),
      };
      const nextStateBase: StoreState = {
        ...prev,
        ownerName: payload.ownerName,
        ownerShares: payload.ownerShares,
        otherLiabilities: payload.otherLiabilities,
        settings: nextSettings,
      };
      const valAfter = computeCompanyValuation(nextStateBase);
      const snapshot: SharePricePoint = {
        id: `sph-${Date.now()}`,
        date: new Date().toISOString(),
        sharePrice: Number(valAfter.sharePrice.toFixed(2)),
        companyValue: Number(valAfter.companyEquity.toFixed(2)),
        totalShares: Number(valAfter.totalShares.toFixed(2)),
        event: `تحديث إعدادات المالك والتقييم (${formatNumber(payload.ownerShares)} سهم)`,
      };
      return {
        ...nextStateBase,
        sharePriceHistory: [...prev.sharePriceHistory, snapshot],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'partner',
            'الشركاء وسعر السهم',
            `تعديل بيانات المالك (${payload.ownerName}) والأسهم إلى ${payload.ownerShares} وتقييم البضاعة (${nextSettings.inventoryValuationMethod || 'cost'}) والشهرة (${nextSettings.goodwillAmount || 0})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم تحديث بيانات المالك وطريقة التقييم والالتزامات');
  };

  const handleRecordShareSnapshot = (eventLabel: string) => {
    setStore((prev) => {
      const val = computeCompanyValuation(prev);
      const snapshot: SharePricePoint = {
        id: `sph-${Date.now()}`,
        date: new Date().toISOString(),
        sharePrice: Number(val.sharePrice.toFixed(2)),
        companyValue: Number(val.companyEquity.toFixed(2)),
        totalShares: Number(val.totalShares.toFixed(2)),
        event: eventLabel,
      };
      return {
        ...prev,
        sharePriceHistory: [...prev.sharePriceHistory, snapshot],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'partner',
            'الشركاء وسعر السهم',
            `تثبيت نقطة سعر السهم: ${formatCurrency(
              val.sharePrice,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم تثبيت نقطة تقييم سعر السهم في السجل التاريخي');
  };

  const handleUpdateTaxSettings = (vatEnabled: boolean, vatRate: number) => {
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        vatEnabled,
        vatRate,
      },
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'tax',
          'الضرائب',
          `تحديث إعدادات ضريبة ق.م: ${vatEnabled ? 'مفعلة' : 'معطلة'} بنسبة ${vatRate}٪`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حفظ إعدادات ضريبة القيمة المضافة');
  };

  const handleRecordTaxPayment = (amount: number, date: string, note: string) => {
    const cleanAmt = clampNonNegative(roundMoney(amount));
    if (cleanAmt <= 0) return;
    setStore((prev) =>
      applyRecordTaxPayment(prev, cleanAmt, date, note, getActorName(prev))
    );
    notify('تم تسجيل سداد الضريبة وخصمها من الخزينة');
  };

  // --- Phase 5: Sales Returns ---
  const handleCreateSalesReturn = (
    payload: Omit<SalesReturn, 'id' | 'returnNumber' | 'createdBy'>
  ) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'return', isEffectiveOwnerSuperAdmin)) {
      notify('إجراء المرتجعات معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    setStore((prev) => applySalesReturn(prev, payload, getActorName(prev)));
    notify('تم تسجيل مرتجع البيع وإرجاع الكميات للمخزون وتحديث الحسابات');
  };

  const handleDeleteSalesReturn = (id: string) => {
    if (!isActionEnabledForTenant(activeTenantCustomization, 'delete', isEffectiveOwnerSuperAdmin)) {
      notify('زر الحذف معطّل لهذا العميل من قبل صاحب التطبيق.', 'error');
      return;
    }
    if (!store.salesReturns.some((r) => r.id === id)) return;
    setStore((prev) => revertSalesReturn(prev, id, getActorName(prev)));
    notify('تم حذف مرتجع البيع وعكس أثره');
  };

  // --- Phase 5: Quotations ---
  const handleSaveQuotation = (
    payload: Omit<Quotation, 'id' | 'quotationNumber' | 'createdBy'>,
    existingId?: string
  ) => {
    setStore((prev) => {
      if (existingId) {
        const updated = prev.quotations.map((q) =>
          q.id === existingId ? { ...q, ...payload } : q
        );
        return {
          ...prev,
          quotations: updated,
          auditLogs: [
            makeAuditEntry(
              getActorName(prev),
              'quotation',
              'عروض الأسعار',
              `تعديل عرض سعر للعميل "${payload.customerName}"`
            ),
            ...prev.auditLogs,
          ],
          lastSavedAt: new Date().toISOString(),
        };
      }
      const quotationNumber = prev.nextQuotationNumber;
      const created: Quotation = {
        ...payload,
        id: uniqueId('qt'),
        quotationNumber,
        createdBy: getActorName(prev),
      };
      return {
        ...prev,
        quotations: [created, ...prev.quotations],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'quotation',
            'عروض الأسعار',
            `إنشاء عرض سعر #${quotationNumber} للعميل "${payload.customerName}" بقيمة ${formatCurrency(
              payload.total,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        nextQuotationNumber: quotationNumber + 1,
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify(existingId ? 'تم تحديث عرض السعر بنجاح' : 'تم حفظ عرض السعر بنجاح');
  };

  const handleUpdateQuotationStatus = (
    id: string,
    status: Quotation['status']
  ) => {
    setStore((prev) => ({
      ...prev,
      quotations: prev.quotations.map((q) =>
        q.id === id ? { ...q, status } : q
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'quotation',
          'عروض الأسعار',
          `تغيير حالة عرض السعر إلى "${status}"`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم تحديث حالة عرض السعر');
  };

  const handleConvertQuotationToInvoice = (
    quotationId: string,
    paymentMethod: 'cash' | 'credit'
  ) => {
    const targetQ = store.quotations.find((q) => q.id === quotationId);
    if (!targetQ || targetQ.status === 'converted') return;

    const invoiceNumber = store.nextInvoiceNumber;
    const paidAmount = paymentMethod === 'cash' ? targetQ.total : 0;
    const remainingAmount = paymentMethod === 'cash' ? 0 : targetQ.total;
    const nowIso = new Date().toISOString();

    const cartItems: CartItem[] = targetQ.items.map((it) => {
      const prod = store.products.find((p) => p.id === it.productId);
      const factor = it.conversionFactor || 1;
      return {
        productId: it.productId,
        barcode: it.barcode,
        name: it.name,
        unit: it.unit,
        conversionFactor: factor,
        baseQuantity: Number((it.quantity * factor).toFixed(4)),
        sellPrice: it.sellPrice,
        purchasePrice: it.purchasePrice,
        quantity: it.quantity,
        artwork: prod?.artwork || 'toolbox_wrench',
      };
    });

    const activeBranchOuter = resolveEffectiveBranch(store);
    const newInvoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber,
      createdAt: nowIso,
      customerId: targetQ.customerId,
      customerName: targetQ.customerName,
      items: cartItems,
      subtotal: roundMoney(targetQ.subtotal),
      discount: roundMoney(targetQ.discount),
      taxRate: targetQ.taxRate || 0,
      taxAmount: roundMoney(targetQ.taxAmount || 0),
      total: roundMoney(targetQ.total),
      paymentMethod,
      paidAmount: roundMoney(paidAmount),
      remainingAmount: roundMoney(remainingAmount),
      branchId: activeBranchOuter?.id,
      ...(targetQ.projectId ? { projectId: targetQ.projectId } : {}),
      ...(targetQ.projectName ? { projectName: targetQ.projectName } : {}),
      cashierName: getActorName(store),
      notes: `محولة من عرض سعر #${targetQ.quotationNumber}`,
    };

    setStore((prev) => {
      const actor = getActorName(prev);
      const activeBranch = resolveEffectiveBranch(prev);
      const branchId = activeBranch?.id;
      const preferredWhId = activeBranch?.warehouseId || 'wh-main';
      const invoiceStamped: Invoice = { ...newInvoice, branchId };

      const qtySoldMap = new Map<string, number>();
      cartItems.forEach((it) => {
        const baseQty = roundQuantity(
          it.baseQuantity ?? it.quantity * (it.conversionFactor || 1)
        );
        qtySoldMap.set(it.productId, (qtySoldMap.get(it.productId) || 0) + baseQty);
      });

      let nextWhStocks = prev.warehouseStocks;
      qtySoldMap.forEach((soldQty, prodId) => {
        nextWhStocks = adjustWarehouseStockDelta(
          nextWhStocks,
          prev.warehouses,
          prodId,
          -soldQty,
          preferredWhId
        );
      });

      const updatedProducts = prev.products.map((p) => {
        const sold = qtySoldMap.get(p.id);
        if (!sold) return p;
        return { ...p, stock: Math.max(0, roundQuantity(p.stock - sold)) };
      });

      const updatedCustomers = prev.customers.map((c) => {
        if (c.id !== targetQ.customerId || remainingAmount <= 0) return c;
        return {
          ...c,
          balance: roundMoney(c.balance + remainingAmount),
          lastActivity: nowIso,
        };
      });

      const treasuryTransactions: TreasuryTransaction[] =
        paidAmount > 0
          ? [
              {
                id: uniqueId('tr'),
                date: nowIso,
                type: 'in',
                source: 'sale',
                branchId,
                title: `تحصيل فاتورة مبيعات #${invoiceNumber} (عرض سعر #${targetQ.quotationNumber})`,
                amount: roundMoney(paidAmount),
                reference: `#${invoiceNumber}`,
                actor,
              },
              ...prev.treasuryTransactions,
            ]
          : prev.treasuryTransactions;

      const updatedShifts = prev.cashierShifts.map((sh) => {
        if (sh.status !== 'open') return sh;
        const nextCashSales = roundMoney(sh.cashSalesTotal + paidAmount);
        return {
          ...sh,
          cashSalesTotal: nextCashSales,
          creditSalesTotal: roundMoney(sh.creditSalesTotal + remainingAmount),
          expectedCash: roundMoney(
            sh.openingCash +
              nextCashSales +
              sh.receiptsCashTotal -
              sh.cashReturnsTotal
          ),
        };
      });

      const je = createSaleJournalEntry(
        invoiceStamped,
        prev.nextJournalNumber || 1,
        actor
      );

      return {
        ...prev,
        products: updatedProducts,
        warehouseStocks: nextWhStocks,
        customers: updatedCustomers,
        invoices: [invoiceStamped, ...prev.invoices],
        quotations: prev.quotations.map((q) =>
          q.id === quotationId
            ? {
                ...q,
                status: 'converted',
                convertedInvoiceId: invoiceStamped.id,
                convertedInvoiceNumber: invoiceNumber,
              }
            : q
        ),
        cashierShifts: updatedShifts,
        treasuryTransactions,
        journalEntries: [je, ...(prev.journalEntries || [])],
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        auditLogs: [
          makeAuditEntry(
            actor,
            'quotation',
            'عروض الأسعار',
            `تحويل عرض السعر #${targetQ.quotationNumber} إلى فاتورة بيع #${invoiceNumber}`
          ),
          ...prev.auditLogs,
        ],
        nextInvoiceNumber: prev.nextInvoiceNumber + 1,
        lastSavedAt: nowIso,
      };
    });

    setPreviewInvoice(newInvoice);
    notify(`تم تحويل عرض السعر إلى فاتورة بيع #${formatNumber(invoiceNumber)}`);
  };

  const handleDeleteQuotation = (id: string) => {
    const target = store.quotations.find((q) => q.id === id);
    setStore((prev) => ({
      ...prev,
      quotations: prev.quotations.filter((q) => q.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'عروض الأسعار',
          `حذف عرض سعر #${target?.quotationNumber || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف عرض السعر');
  };

  // --- Phase 5: Cheques & Installments ---
  const handleAddCheque = (
    payload: Omit<ChequeRecord, 'id' | 'createdBy'>
  ) => {
    setStore((prev) => {
      const created: ChequeRecord = {
        ...payload,
        id: uniqueId('chq'),
        createdBy: getActorName(prev),
      };
      return {
        ...prev,
        cheques: [created, ...prev.cheques],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'payment',
            'الشيكات والأقساط',
            `تسجيل شيك ${payload.direction === 'incoming' ? 'وارد' : 'صادر'} رقم ${payload.chequeNumber} بقيمة ${formatCurrency(
              payload.amount,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم تسجيل الشيك بنجاح');
  };

  const handleCollectCheque = (chequeId: string) => {
    const target = store.cheques.find((c) => c.id === chequeId);
    if (!target || target.status !== 'pending') return;
    setStore((prev) => applyCollectCheque(prev, chequeId, getActorName(prev)));
    notify('تم تحصيل الشيك وتحديث الخزينة وحساب الطرف');
  };

  const handleBounceCheque = (chequeId: string) => {
    const target = store.cheques.find((c) => c.id === chequeId);
    if (!target || target.status === 'bounced') return;
    setStore((prev) => applyBounceCheque(prev, chequeId, getActorName(prev)));
    notify('تم تسجيل ارتداد الشيك وعكس أثره إن وُجد');
  };

  const handleDeleteCheque = (chequeId: string) => {
    if (!store.cheques.some((c) => c.id === chequeId)) return;
    setStore((prev) => applyDeleteCheque(prev, chequeId, getActorName(prev)));
    notify('تم حذف سجل الشيك');
  };

  const handleCreateInstallmentPlan = (
    payload: Omit<InstallmentPlan, 'id' | 'planNumber' | 'createdBy'>
  ) => {
    setStore((prev) =>
      applyCreateInstallmentPlan(prev, payload, getActorName(prev))
    );
    notify('تم إنشاء جدول الأقساط بنجاح');
  };

  const handlePayInstallment = (
    planId: string,
    installmentId: string,
    amount: number
  ) => {
    if (amount <= 0) return;
    setStore((prev) =>
      applyPayInstallment(prev, planId, installmentId, amount, getActorName(prev))
    );
    notify('تم تحصيل القسط وتحديث الخزينة ومديونية العميل');
  };

  const handleDeleteInstallmentPlan = (planId: string) => {
    const target = store.installmentPlans.find((p) => p.id === planId);
    setStore((prev) => ({
      ...prev,
      installmentPlans: prev.installmentPlans.filter((p) => p.id !== planId),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'الشيكات والأقساط',
          `حذف جدول أقساط #${target?.planNumber || planId}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف جدول الأقساط');
  };

  // --- Phase 5: Purchase Orders ---
  const handleCreatePurchaseOrder = (
    payload: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'createdBy'>
  ) => {
    setStore((prev) => {
      const orderNumber = prev.nextPurchaseOrderNumber;
      const created: PurchaseOrder = {
        ...payload,
        id: uniqueId('po'),
        orderNumber,
        createdBy: getActorName(prev),
      };
      return {
        ...prev,
        purchaseOrders: [created, ...prev.purchaseOrders],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'order',
            'أوامر الشراء',
            `إنشاء أمر شراء #${orderNumber} للمورد "${payload.supplierName}" بقيمة ${formatCurrency(
              payload.total,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        nextPurchaseOrderNumber: orderNumber + 1,
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حفظ أمر الشراء بنجاح');
  };

  const handleUpdatePurchaseOrderStatus = (
    id: string,
    status: PurchaseOrder['status']
  ) => {
    setStore((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.map((po) =>
        po.id === id ? { ...po, status } : po
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'order',
          'أوامر الشراء',
          `تحديث حالة أمر الشراء إلى "${status}"`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم تحديث حالة أمر الشراء');
  };

  const handleConvertPoToPurchase = (
    orderId: string,
    paymentMethod: 'cash' | 'credit' | 'partial',
    paidAmount: number
  ) => {
    const order = store.purchaseOrders.find((po) => po.id === orderId);
    if (!order || order.status === 'received') return;

    const nowIso = new Date().toISOString();
    const effectivePaid =
      paymentMethod === 'cash'
        ? order.total
        : paymentMethod === 'credit'
          ? 0
          : Math.min(order.total, Math.max(0, paidAmount));
    const remainingAmount = Math.max(0, Number((order.total - effectivePaid).toFixed(2)));

    setStore((prev) => {
      const actor = getActorName(prev);
      const activeBranch = resolveEffectiveBranch(prev);
      const branchId = activeBranch?.id;
      const preferredWhId = activeBranch?.warehouseId || 'wh-main';
      const purchaseNumber = prev.nextPurchaseNumber;
      const purchaseId = `pur-${Date.now()}`;

      const purchaseItems = order.items.map((it) => {
        const factor = it.conversionFactor || 1;
        return {
          productId: it.productId,
          barcode: it.barcode,
          name: it.name,
          unit: it.unit,
          conversionFactor: factor,
          baseQuantity: roundQuantity(it.orderedQty * factor),
          quantity: it.orderedQty,
          unitCost: roundMoney(it.unitCost),
          discount: 0,
          lineTotal: roundMoney(it.lineTotal),
        };
      });

      const createdPurchase: PurchaseInvoice = {
        id: purchaseId,
        purchaseNumber,
        supplierInvoiceNumber: `PO-${order.orderNumber}`,
        supplierId: order.supplierId,
        supplierName: order.supplierName,
        date: nowIso,
        additionType: 'new_purchase',
        branchId,
        items: purchaseItems,
        subtotal: roundMoney(order.total),
        discount: 0,
        taxRate: 0,
        taxAmount: 0,
        total: roundMoney(order.total),
        paymentMethod,
        paidAmount: roundMoney(effectivePaid),
        remainingAmount: roundMoney(remainingAmount),
        notes: `محولة من أمر شراء #${order.orderNumber}`,
        createdBy: actor,
      };

      let nextWhStocks = prev.warehouseStocks;
      const purchaseQtyMap = new Map<string, { baseQty: number; effectiveCost: number }>();
      purchaseItems.forEach((line) => {
        const baseQty = roundQuantity(
          line.baseQuantity ?? line.quantity * (line.conversionFactor || 1)
        );
        nextWhStocks = adjustWarehouseStockDelta(
          nextWhStocks,
          prev.warehouses,
          line.productId,
          baseQty,
          preferredWhId
        );
        const curr = purchaseQtyMap.get(line.productId) || { baseQty: 0, effectiveCost: 0 };
        purchaseQtyMap.set(line.productId, {
          baseQty: curr.baseQty + baseQty,
          effectiveCost: curr.effectiveCost + line.lineTotal,
        });
      });

      const updatedProducts = prev.products.map((prod) => {
        const entry = purchaseQtyMap.get(prod.id);
        if (!entry) return prod;
        const safeStockBefore = Math.max(0, prod.stock);
        const nextStock = roundQuantity(prod.stock + entry.baseQty);
        let nextPurchasePrice = prod.purchasePrice;
        if (entry.baseQty > 0) {
          if (safeStockBefore <= 0) {
            nextPurchasePrice = roundMoney(entry.effectiveCost / entry.baseQty);
          } else {
            const totalValueBefore = safeStockBefore * prod.purchasePrice;
            nextPurchasePrice = roundMoney(
              (totalValueBefore + entry.effectiveCost) / (safeStockBefore + entry.baseQty)
            );
          }
        }
        return {
          ...prod,
          stock: nextStock,
          purchasePrice: nextPurchasePrice,
        };
      });

      const updatedCustomers = prev.customers.map((c) => {
        if (c.id !== order.supplierId || remainingAmount <= 0) return c;
        return {
          ...c,
          balance: roundMoney(c.balance + remainingAmount),
          lastActivity: nowIso,
        };
      });

      const treasuryTransactions =
        effectivePaid > 0
          ? [
              {
                id: uniqueId('tr'),
                date: nowIso,
                type: 'out' as const,
                source: 'purchase' as const,
                branchId,
                title: `سداد فاتورة شراء #${purchaseNumber} (أمر #${order.orderNumber})`,
                amount: roundMoney(effectivePaid),
                reference: `#${purchaseNumber}`,
                actor,
              },
              ...prev.treasuryTransactions,
            ]
          : prev.treasuryTransactions;

      const je = createPurchaseJournalEntry(
        createdPurchase,
        prev.nextJournalNumber || 1,
        actor
      );

      return {
        ...prev,
        products: updatedProducts,
        warehouseStocks: nextWhStocks,
        customers: updatedCustomers,
        purchaseInvoices: [createdPurchase, ...prev.purchaseInvoices],
        purchaseOrders: prev.purchaseOrders.map((po) =>
          po.id === orderId
            ? {
                ...po,
                status: 'received',
                convertedPurchaseId: purchaseId,
                items: po.items.map((it) => ({ ...it, receivedQty: it.orderedQty })),
              }
            : po
        ),
        treasuryTransactions,
        journalEntries: [je, ...(prev.journalEntries || [])],
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        auditLogs: [
          makeAuditEntry(
            actor,
            'order',
            'أوامر الشراء',
            `تحويل أمر الشراء #${order.orderNumber} إلى فاتورة شراء #${purchaseNumber}`
          ),
          ...prev.auditLogs,
        ],
        nextPurchaseNumber: purchaseNumber + 1,
        lastSavedAt: nowIso,
      };
    });
    notify('تم تحويل أمر الشراء إلى فاتورة شراء واستلام البضاعة بالمخزن');
  };

  const handleDeletePurchaseOrder = (id: string) => {
    const target = store.purchaseOrders.find((po) => po.id === id);
    setStore((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.filter((po) => po.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'أوامر الشراء',
          `حذف أمر شراء #${target?.orderNumber || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف أمر الشراء');
  };

  // --- Phase 5: Cashier Shifts ---
  const handleOpenShift = (openingCash: number, note: string) => {
    if (store.cashierShifts.some((s) => s.status === 'open')) {
      notify('يوجد وردية مفتوحة بالفعل، يرجى إغلاقها أولاً', 'error');
      return;
    }
    setStore((prev) => {
      const shiftNumber = prev.nextShiftNumber;
      const nowIso = new Date().toISOString();
      const created: CashierShift = {
        id: uniqueId('sh'),
        shiftNumber,
        cashierName: getActorName(prev),
        openedAt: nowIso,
        openingCash,
        cashSalesTotal: 0,
        creditSalesTotal: 0,
        cashReturnsTotal: 0,
        receiptsCashTotal: 0,
        expectedCash: openingCash,
        status: 'open',
        note,
      };
      return {
        ...prev,
        cashierShifts: [created, ...prev.cashierShifts],
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'shift',
            'وردية الكاشير',
            `فتح وردية #${shiftNumber} برصيد افتتاحي ${formatCurrency(
              openingCash,
              prev.settings.currency
            )}`
          ),
          ...prev.auditLogs,
        ],
        nextShiftNumber: shiftNumber + 1,
        lastSavedAt: nowIso,
      };
    });
    notify('تم فتح وردية الكاشير بنجاح');
  };

  const handleCloseShift = (
    shiftId: string,
    actualCountedCash: number,
    adjustTreasury: boolean,
    note: string
  ) => {
    setStore((prev) =>
      applyCloseShift(
        prev,
        shiftId,
        actualCountedCash,
        adjustTreasury,
        note,
        getActorName(prev)
      )
    );
    notify('تم إغلاق الوردية واعتماد تقرير Z بنجاح');
  };

  const handleDeleteShift = (id: string) => {
    const target = store.cashierShifts.find((s) => s.id === id);
    setStore((prev) => ({
      ...prev,
      cashierShifts: prev.cashierShifts.filter((s) => s.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'وردية الكاشير',
          `حذف سجل وردية #${target?.shiftNumber || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف سجل الوردية');
  };

  // --- Phase 5: Partner & Owner Withdrawals ---
  const handleCreatePartnerWithdrawal = (
    payload: Omit<PartnerWithdrawal, 'id' | 'withdrawalNumber' | 'createdBy'>
  ) => {
    setStore((prev) =>
      applyCreatePartnerWithdrawal(prev, payload, getActorName(prev))
    );
    notify('تم تسجيل المسحوبات وخصمها من الخزينة وتحديث حسابات الشركاء');
  };

  const handleDeletePartnerWithdrawal = (id: string) => {
    if (!store.partnerWithdrawals.some((w) => w.id === id)) return;
    setStore((prev) => revertPartnerWithdrawal(prev, id, getActorName(prev)));
    notify('تم حذف السحب وعكس أثره من الخزينة');
  };

  // --- Phase 8: Customer Projects, Deliveries, Price Lists, Attendance, Warranties, UI ---
  const handleAddProject = (payload: Omit<CustomerProject, 'id' | 'createdAt'>) => {
    const created: CustomerProject = {
      ...payload,
      id: uniqueId('proj'),
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      customerProjects: [created, ...(prev.customerProjects || [])],
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'create',
          'مشاريع العملاء',
          `فتح مشروع "${created.name}" للعميل "${created.customerName}"`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم إنشاء المشروع "${created.name}" بنجاح`);
  };

  const handleUpdateProject = (updated: CustomerProject) => {
    setStore((prev) => ({
      ...prev,
      customerProjects: (prev.customerProjects || []).map((p) =>
        p.id === updated.id ? updated : p
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'مشاريع العملاء',
          `تحديث بيانات مشروع "${updated.name}"`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(`تم تحديث بيانات المشروع "${updated.name}"`);
  };

  const handleDeleteProject = (id: string) => {
    const target = (store.customerProjects || []).find((p) => p.id === id);
    setStore((prev) => ({
      ...prev,
      customerProjects: (prev.customerProjects || []).filter((p) => p.id !== id),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'delete',
          'مشاريع العملاء',
          `حذف مشروع: ${target?.name || id}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حذف المشروع');
  };

  const handleCollectProjectPayment = (
    customerId: string,
    projectId: string,
    rawAmount: number,
    note: string
  ) => {
    const cleanAmount = clampNonNegative(roundMoney(rawAmount));
    if (cleanAmount <= 0) return;
    setStore((prev) => {
      const cust = prev.customers.find((c) => c.id === customerId);
      const proj = (prev.customerProjects || []).find((p) => p.id === projectId);
      if (!cust || !proj) return prev;

      const nowIso = new Date().toISOString();
      const actor = getActorName(prev);
      const branchId = resolveEffectiveBranch(prev)?.id;
      const rvNum = prev.nextReceiptNumber;

      // Prioritize open invoices belonging to this project first, then oldest open customer invoices
      const openInvoices = prev.invoices
        .filter((inv) => inv.customerId === cust.id && inv.remainingAmount > 0)
        .sort((a, b) => {
          const aMatch = a.projectId === proj.id ? 0 : 1;
          const bMatch = b.projectId === proj.id ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        });

      let rem = cleanAmount;
      const allocations: ReceiptAllocation[] = [];
      const allocMap = new Map<string, number>();
      openInvoices.forEach((inv) => {
        if (rem <= 0) return;
        const alloc = roundMoney(Math.min(inv.remainingAmount, rem));
        rem = roundMoney(rem - alloc);
        allocMap.set(inv.id, alloc);
        allocations.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          allocatedAmount: alloc,
          invoiceTotal: inv.total,
          remainingAfter: clampNonNegative(inv.remainingAmount - alloc),
        });
      });

      const updatedInvoices = prev.invoices.map((inv) => {
        const alloc = allocMap.get(inv.id);
        if (!alloc) return inv;
        return {
          ...inv,
          paidAmount: roundMoney(inv.paidAmount + alloc),
          remainingAmount: clampNonNegative(inv.remainingAmount - alloc),
        };
      });

      const updatedCustomers = prev.customers.map((c) =>
        c.id === cust.id
          ? {
              ...c,
              balance: clampNonNegative(c.balance - cleanAmount),
              lastActivity: nowIso,
            }
          : c
      );

      const newRv: ReceiptVoucher = {
        id: uniqueId('rv'),
        receiptNumber: rvNum,
        customerId: cust.id,
        customerName: cust.name,
        amount: cleanAmount,
        date: nowIso,
        method: 'cash',
        allocations,
        unallocatedToOpening: rem,
        projectId: proj.id,
        projectName: proj.name,
        note: note || `دفعة على حساب مشروع: ${proj.name}`,
        createdBy: actor,
        ...(branchId ? { branchId } : {}),
      };

      const treasuryTx: TreasuryTransaction = {
        id: uniqueId('tr'),
        date: nowIso,
        type: 'in',
        source: 'customer_payment',
        title: `سند قبض #${rvNum} (مشروع ${proj.name}) — ${cust.name}`,
        amount: cleanAmount,
        reference: `RV-${rvNum}`,
        actor,
        notes: note,
        ...(branchId ? { branchId } : {}),
      };

      const je = createReceiptJournalEntry(
        newRv,
        prev.nextJournalNumber || 1,
        actor
      );

      const updatedShifts = prev.cashierShifts.map((sh) => {
        if (sh.status !== 'open') return sh;
        const nextReceipts = roundMoney(sh.receiptsCashTotal + cleanAmount);
        return {
          ...sh,
          receiptsCashTotal: nextReceipts,
          expectedCash: roundMoney(
            sh.openingCash + sh.cashSalesTotal + nextReceipts - sh.cashReturnsTotal
          ),
        };
      });

      return {
        ...prev,
        customers: updatedCustomers,
        invoices: updatedInvoices,
        receiptVouchers: [newRv, ...prev.receiptVouchers],
        payments: [
          {
            id: uniqueId('pay'),
            customerId: cust.id,
            customerName: cust.name,
            amount: cleanAmount,
            date: nowIso,
            projectId: proj.id,
            projectName: proj.name,
            note: `سند قبض #${rvNum} · ${note || `دفعة مشروع ${proj.name}`}`,
          },
          ...prev.payments,
        ],
        cashierShifts: updatedShifts,
        treasuryTransactions: [treasuryTx, ...prev.treasuryTransactions],
        journalEntries: [je, ...(prev.journalEntries || [])],
        nextReceiptNumber: rvNum + 1,
        nextJournalNumber: (prev.nextJournalNumber || 1) + 1,
        auditLogs: [
          makeAuditEntry(
            actor,
            'payment',
            'مشاريع العملاء',
            `تحصيل ${formatCurrency(cleanAmount, prev.settings.currency)} لمشروع "${proj.name}" (${cust.name})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify('تم تحصيل الدفعة وربطها بالمشروع وتحديث الخزينة');
  };

  const handleCreateDelivery = (
    payload: Omit<DeliveryOrder, 'id' | 'deliveryNumber' | 'createdAt' | 'createdBy'>
  ) => {
    setStore((prev) => {
      const actor = getActorName(prev);
      const nowIso = new Date().toISOString();
      const branchId = resolveEffectiveBranch(prev)?.id;
      const deliveryNumber = prev.nextDeliveryNumber || 1;
      const cleanCost = clampNonNegative(roundMoney(payload.deliveryCost));

      const created: DeliveryOrder = {
        ...payload,
        deliveryCost: cleanCost,
        id: uniqueId('del'),
        deliveryNumber,
        createdAt: nowIso,
        createdBy: actor,
        ...(branchId ? { branchId } : {}),
      };

      let expenses = prev.expenses;
      let disbursements = prev.disbursements;
      let treasuryTransactions = prev.treasuryTransactions;
      let journalEntries = prev.journalEntries || [];
      let nextDisbursementNumber = prev.nextDisbursementNumber;
      let nextJournalNumber = prev.nextJournalNumber || 1;

      if (payload.recordCostAsExpense && cleanCost > 0) {
        const expId = uniqueId('exp');
        const newExp: Expense = {
          id: expId,
          title: `تكلفة توصيل #${deliveryNumber} (فاتورة #${payload.invoiceNumber})`,
          category: 'transport',
          amount: cleanCost,
          date: nowIso,
          note: `السائق: ${payload.driverName} · ${payload.address}`,
          ...(branchId ? { branchId } : {}),
        };
        const newDisb: DisbursementRecord = {
          id: uniqueId('disb'),
          voucherNumber: nextDisbursementNumber,
          kind: 'expense',
          date: nowIso,
          title: newExp.title,
          amount: cleanCost,
          expenseCategory: 'transport',
          expenseId: expId,
          note: newExp.note,
          createdBy: actor,
          ...(branchId ? { branchId } : {}),
        };
        const trTx: TreasuryTransaction = {
          id: uniqueId('tr'),
          date: nowIso,
          type: 'out',
          source: 'expense',
          title: newExp.title,
          amount: cleanCost,
          reference: `DEL-${deliveryNumber}`,
          actor,
          notes: newExp.note,
          ...(branchId ? { branchId } : {}),
        };
        const je = createExpenseJournalEntry(
          newExp,
          nextJournalNumber,
          actor,
          prev.chartOfAccounts
        );
        expenses = [newExp, ...expenses];
        disbursements = [newDisb, ...disbursements];
        treasuryTransactions = [trTx, ...treasuryTransactions];
        journalEntries = [je, ...journalEntries];
        nextDisbursementNumber += 1;
        nextJournalNumber += 1;
      }

      return {
        ...prev,
        deliveries: [created, ...(prev.deliveries || [])],
        expenses,
        disbursements,
        treasuryTransactions,
        journalEntries,
        nextDeliveryNumber: deliveryNumber + 1,
        nextDisbursementNumber,
        nextJournalNumber,
        auditLogs: [
          makeAuditEntry(
            actor,
            'create',
            'التوصيل والشحن',
            `إنشاء أمر توصيل #${deliveryNumber} للفاتورة #${payload.invoiceNumber} (${payload.customerName})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    setPendingDeliveryInvoiceId(null);
    notify('تم إصدار أمر التوصيل بنجاح');
  };

  const handleUpdateDelivery = (updated: DeliveryOrder) => {
    setStore((prev) => {
      const actor = getActorName(prev);
      const nowIso = new Date().toISOString();
      const refTag = `DEL-${updated.deliveryNumber}`;
      const alreadyRecorded = prev.treasuryTransactions.some(
        (t) => t.reference === refTag
      );

      let expenses = prev.expenses;
      let disbursements = prev.disbursements;
      let treasuryTransactions = prev.treasuryTransactions;
      let journalEntries = prev.journalEntries || [];
      let nextDisbursementNumber = prev.nextDisbursementNumber;
      let nextJournalNumber = prev.nextJournalNumber || 1;

      if (
        updated.recordCostAsExpense &&
        updated.deliveryCost > 0 &&
        !alreadyRecorded
      ) {
        const expId = uniqueId('exp');
        const newExp: Expense = {
          id: expId,
          title: `تكلفة توصيل #${updated.deliveryNumber} (فاتورة #${updated.invoiceNumber})`,
          category: 'transport',
          amount: updated.deliveryCost,
          date: nowIso,
          note: `السائق: ${updated.driverName}`,
          ...(updated.branchId ? { branchId: updated.branchId } : {}),
        };
        const newDisb: DisbursementRecord = {
          id: uniqueId('disb'),
          voucherNumber: nextDisbursementNumber,
          kind: 'expense',
          date: nowIso,
          title: newExp.title,
          amount: updated.deliveryCost,
          expenseCategory: 'transport',
          expenseId: expId,
          note: newExp.note,
          createdBy: actor,
          ...(updated.branchId ? { branchId: updated.branchId } : {}),
        };
        const trTx: TreasuryTransaction = {
          id: uniqueId('tr'),
          date: nowIso,
          type: 'out',
          source: 'expense',
          title: newExp.title,
          amount: updated.deliveryCost,
          reference: refTag,
          actor,
          ...(updated.branchId ? { branchId: updated.branchId } : {}),
        };
        const je = createExpenseJournalEntry(
          newExp,
          nextJournalNumber,
          actor,
          prev.chartOfAccounts
        );
        expenses = [newExp, ...expenses];
        disbursements = [newDisb, ...disbursements];
        treasuryTransactions = [trTx, ...treasuryTransactions];
        journalEntries = [je, ...journalEntries];
        nextDisbursementNumber += 1;
        nextJournalNumber += 1;
      }

      return {
        ...prev,
        deliveries: (prev.deliveries || []).map((d) =>
          d.id === updated.id ? updated : d
        ),
        expenses,
        disbursements,
        treasuryTransactions,
        journalEntries,
        nextDisbursementNumber,
        nextJournalNumber,
        auditLogs: [
          makeAuditEntry(
            actor,
            'update',
            'التوصيل والشحن',
            updated.status === 'delivered'
              ? `تأكيد تسليم أمر توصيل #${updated.deliveryNumber} وتوقيع المستلم (${updated.receiverName || updated.customerName})`
              : `تحديث حالة أمر توصيل #${updated.deliveryNumber} إلى "${updated.status}"`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify(
      updated.status === 'delivered'
        ? 'تم اعتماد التسليم وحفظ التوقيع الإلكتروني'
        : 'تم تحديث بيانات أمر التوصيل'
    );
  };

  const handleDeleteDelivery = (id: string) => {
    const target = (store.deliveries || []).find((d) => d.id === id);
    if (!target) return;
    setStore((prev) => {
      const refTag = `DEL-${target.deliveryNumber}`;
      const matchedTitle = `تكلفة توصيل #${target.deliveryNumber}`;
      const matchedExpIds = new Set(
        prev.expenses
          .filter((e) => e.title.startsWith(matchedTitle))
          .map((e) => e.id)
      );
      return {
        ...prev,
        deliveries: (prev.deliveries || []).filter((d) => d.id !== id),
        treasuryTransactions: prev.treasuryTransactions.filter(
          (t) => t.reference !== refTag
        ),
        expenses: prev.expenses.filter((e) => !matchedExpIds.has(e.id)),
        disbursements: prev.disbursements.filter(
          (d) => !d.expenseId || !matchedExpIds.has(d.expenseId)
        ),
        journalEntries: (prev.journalEntries || []).filter(
          (j) => !matchedExpIds.has(j.sourceId)
        ),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'التوصيل والشحن',
            `حذف أمر توصيل #${target.deliveryNumber}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف أمر التوصيل');
  };

  const handleApplyBulkPriceUpdate = (
    criteria: BulkPriceCriteria,
    rows: BulkPricePreviewRow[]
  ) => {
    if (rows.length === 0) return;
    setStore((prev) => {
      const actor = getActorName(prev);
      const nowIso = new Date().toISOString();
      const rowMap = new Map(rows.map((r) => [r.productId, r]));

      const updatedProducts = prev.products.map((p) => {
        const r = rowMap.get(p.id);
        if (!r) return p;
        return {
          ...p,
          sellPrice: r.newSellPrice,
          wholesalePrice: r.newWholesalePrice,
          contractorPrice: r.newContractorPrice,
        };
      });

      const scopeLabel =
        criteria.scope === 'category' && criteria.category
          ? CATEGORY_MAP[criteria.category]?.label || criteria.category
          : criteria.scope === 'supplier' && criteria.supplierId
            ? prev.customers.find((c) => c.id === criteria.supplierId)?.name || 'مورد'
            : 'جميع الأصناف';

      const newLog: PriceChangeLog = {
        id: uniqueId('pcl'),
        date: nowIso,
        scope: criteria.scope,
        scopeLabel,
        mode: criteria.mode,
        value: criteria.value,
        affectedCount: rows.length,
        summary: `تحديث جماعي لـ ${rows.length} صنف في "${scopeLabel}" (${criteria.value > 0 ? '+' : ''}${criteria.value}${criteria.mode === 'percent' ? '%' : ' ج.م'})`,
        actor,
      };

      return {
        ...prev,
        products: updatedProducts,
        priceChangeLogs: [newLog, ...(prev.priceChangeLogs || [])],
        auditLogs: [
          makeAuditEntry(actor, 'update', 'قوائم الأسعار', newLog.summary),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify(`تم تحديث أسعار ${formatNumber(rows.length)} صنف وحفظ سجل التغيير`);
  };

  const handleSaveSpecialPrice = (
    payload: Omit<CustomerSpecialPrice, 'id' | 'updatedAt'>
  ) => {
    setStore((prev) => {
      const nowIso = new Date().toISOString();
      const existing = (prev.customerSpecialPrices || []).find(
        (sp) => sp.customerId === payload.customerId && sp.productId === payload.productId
      );
      const nextList = existing
        ? (prev.customerSpecialPrices || []).map((sp) =>
            sp.id === existing.id
              ? { ...sp, ...payload, updatedAt: nowIso }
              : sp
          )
        : [
            { ...payload, id: uniqueId('csp'), updatedAt: nowIso },
            ...(prev.customerSpecialPrices || []),
          ];

      return {
        ...prev,
        customerSpecialPrices: nextList,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            existing ? 'update' : 'create',
            'قوائم الأسعار',
            `تعيين سعر خاص للصنف "${payload.productName}" للعميل "${payload.customerName}": ${formatCurrency(payload.specialPrice, prev.settings.currency)}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify(`تم حفظ السعر الخاص للعميل "${payload.customerName}"`);
  };

  const handleDeleteSpecialPrice = (id: string) => {
    setStore((prev) => {
      const target = (prev.customerSpecialPrices || []).find((sp) => sp.id === id);
      return {
        ...prev,
        customerSpecialPrices: (prev.customerSpecialPrices || []).filter(
          (sp) => sp.id !== id
        ),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'قوائم الأسعار',
            `حذف السعر الخاص${target ? ` للصنف "${target.productName}" (${target.customerName})` : ''}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف السعر الخاص');
  };

  const handleUpdateProductSellPrice = (
    productId: string,
    newSellPrice: number
  ) => {
    const cleanPrice = clampNonNegative(roundMoney(newSellPrice));
    setStore((prev) => {
      const target = prev.products.find((p) => p.id === productId);
      if (!target) return prev;
      const actor = getActorName(prev);
      const nowIso = new Date().toISOString();
      const logEntry: PriceChangeLog = {
        id: uniqueId('pcl'),
        date: nowIso,
        scope: 'purchase_cost_alert',
        scopeLabel: target.name,
        mode: 'fixed',
        value: roundMoney(cleanPrice - target.sellPrice),
        affectedCount: 1,
        summary: `تعديل سعر بيع "${target.name}" من ${target.sellPrice} إلى ${cleanPrice} بعد تنبيه تكلفة الشراء`,
        actor,
      };
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, sellPrice: cleanPrice } : p
        ),
        priceChangeLogs: [logEntry, ...(prev.priceChangeLogs || [])],
        auditLogs: [
          makeAuditEntry(actor, 'update', 'قوائم الأسعار', logEntry.summary),
          ...prev.auditLogs,
        ],
        lastSavedAt: nowIso,
      };
    });
    notify('تم تحديث سعر البيع وتوثيقه في سجل الأسعار');
  };

  const handleToggleFavoriteProduct = (product: Product) => {
    const nextFav = !product.isFavorite;
    setStore((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === product.id ? { ...p, isFavorite: nextFav } : p
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'نقطة البيع',
          `${nextFav ? 'إضافة' : 'إزالة'} "${product.name}" ${nextFav ? 'إلى' : 'من'} الأصناف المفضلة`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify(
      nextFav
        ? `تمت إضافة "${product.name}" إلى الأصناف المفضلة`
        : `تمت إزالة "${product.name}" من المفضلة`
    );
  };

  const handleToggleTouchMode = (enabled: boolean) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, posTouchMode: enabled },
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleSaveAttendance = (
    record: Omit<EmployeeAttendanceRecord, 'id'>
  ) => {
    setStore((prev) => {
      const existing = (prev.employeeAttendance || []).find(
        (r) => r.employeeId === record.employeeId && r.date === record.date
      );
      const nextAttendance = existing
        ? (prev.employeeAttendance || []).map((r) =>
            r.id === existing.id ? { ...r, ...record } : r
          )
        : [
            { ...record, id: uniqueId('att') },
            ...(prev.employeeAttendance || []),
          ];

      return {
        ...prev,
        employeeAttendance: nextAttendance,
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'salary',
            'الحضور والانصراف',
            `تسجيل حالة "${record.employeeName}" (${record.date}): ${record.status}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify(`تم حفظ سجل الحضور للموظف "${record.employeeName}"`);
  };

  const handleDeleteAttendance = (id: string) => {
    setStore((prev) => {
      const target = (prev.employeeAttendance || []).find((r) => r.id === id);
      return {
        ...prev,
        employeeAttendance: (prev.employeeAttendance || []).filter(
          (r) => r.id !== id
        ),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'الحضور والانصراف',
            `حذف سجل الحضور${target ? ` للموظف "${target.employeeName}" (${target.date})` : ''}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف سجل الحضور');
  };

  const handleAddWarranty = (
    payload: Omit<WarrantyRecord, 'id' | 'createdAt'>
  ) => {
    const created: WarrantyRecord = {
      ...payload,
      id: uniqueId('war'),
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      warranties: [created, ...(prev.warranties || [])],
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'create',
          'الضمان والصيانة',
          `تسجيل شهادة ضمان لـ "${created.productName}" (${created.customerName})`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم تسجيل شهادة الضمان بنجاح');
  };

  const handleUpdateWarranty = (updated: WarrantyRecord) => {
    setStore((prev) => ({
      ...prev,
      warranties: (prev.warranties || []).map((w) =>
        w.id === updated.id ? updated : w
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'الضمان والصيانة',
          `تحديث شهادة ضمان "${updated.productName}" (${updated.customerName})`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم تحديث بيانات الضمان');
  };

  const handleCreateClaim = (
    payload: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'openedAt' | 'createdBy'>
  ) => {
    setStore((prev) => {
      const claimNumber = prev.nextWarrantyClaimNumber || 1;
      const actor = getActorName(prev);
      const created: WarrantyClaim = {
        ...payload,
        id: uniqueId('wc'),
        claimNumber,
        openedAt: new Date().toISOString(),
        createdBy: actor,
      };
      return {
        ...prev,
        warrantyClaims: [created, ...(prev.warrantyClaims || [])],
        nextWarrantyClaimNumber: claimNumber + 1,
        auditLogs: [
          makeAuditEntry(
            actor,
            'create',
            'الضمان والصيانة',
            `فتح طلب ضمان #${claimNumber} للصنف "${payload.productName}" (${payload.customerName})`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم فتح طلب الضمان والصيانة بنجاح');
  };

  const handleUpdateClaim = (updated: WarrantyClaim) => {
    setStore((prev) => ({
      ...prev,
      warrantyClaims: (prev.warrantyClaims || []).map((c) =>
        c.id === updated.id ? updated : c
      ),
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'الضمان والصيانة',
          `تحديث حالة طلب الضمان #${updated.claimNumber} إلى "${updated.status}"`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم تحديث حالة طلب الضمان');
  };

  const handleDeleteClaim = (id: string) => {
    setStore((prev) => {
      const target = (prev.warrantyClaims || []).find((c) => c.id === id);
      return {
        ...prev,
        warrantyClaims: (prev.warrantyClaims || []).filter((c) => c.id !== id),
        auditLogs: [
          makeAuditEntry(
            getActorName(prev),
            'delete',
            'الضمان والصيانة',
            `حذف طلب الضمان${target ? ` #${target.claimNumber} (${target.productName})` : ''}`
          ),
          ...prev.auditLogs,
        ],
        lastSavedAt: new Date().toISOString(),
      };
    });
    notify('تم حذف طلب الضمان');
  };

  const handleSaveBudgetPlan = (plan: BudgetPlanConfig) => {
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        budgetPlan: plan,
      },
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'الميزانية والتخطيط',
          `تحديث خطة الميزانية ومستهدفات الأقسام لشهر ${plan.month}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حفظ خطة الميزانية والأهداف الشهرية بنجاح');
  };

  const handleSaveMinTreasuryAlert = (minBalance: number) => {
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        budgetPlan: {
          ...(prev.settings.budgetPlan || DEFAULT_BUDGET_PLAN),
          minTreasuryAlertBalance: minBalance,
        },
      },
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'التدفق النقدي',
          `تحديث حد التنبيه الأدنى للخزينة إلى ${formatCurrency(minBalance, prev.settings.currency)}`
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حفظ حد التنبيه الأدنى للخزينة بنجاح');
  };

  const handleSaveExecutiveWidgets = (widgets: ExecutiveWidgetConfig[]) => {
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        executiveWidgets: widgets,
      },
      auditLogs: [
        makeAuditEntry(
          getActorName(prev),
          'update',
          'الداشبورد التنفيذي',
          'تخصيص ترتيب وظهور بطاقات الداشبورد التنفيذي'
        ),
        ...prev.auditLogs,
      ],
      lastSavedAt: new Date().toISOString(),
    }));
    notify('تم حفظ تخصيص الداشبورد التنفيذي بنجاح');
  };

  const handleCloseOnboarding = (markCompleted: boolean) => {
    setOnboardingOpen(false);
    if (markCompleted) {
      writeScopedItem('almakhzan_onboarding_done', '1', activeStoreId, currentUser?.id, {
        isPreview: Boolean(impersonationSession),
      });
      if (!store.settings.onboardingCompleted && !impersonationSession) {
        setStore((prev) => ({
          ...prev,
          settings: { ...prev.settings, onboardingCompleted: true },
        }));
      }
    }
  };

  const handleUpdateSubscriptionRequest = async (
    requestId: string,
    updates: Partial<
      Pick<SubscriptionRequestRecord, 'status' | 'ownerNotes' | 'convertedClientId'>
    >
  ) => {
    const next = await updateSubscriptionRequest(requestId, updates);
    setSubscriptionRequests(next);
  };

  const handleDeleteSubscriptionRequest = async (requestId: string) => {
    const next = await deleteSubscriptionRequest(requestId);
    setSubscriptionRequests(next);
  };

  const handleAppendOwnerAudit = async (
    action: string,
    target: string,
    details: string
  ) => {
    const updatedAudit = await appendOwnerAuditLog({
      id: uniqueId('oaudit'),
      timestamp: new Date().toISOString(),
      actor: 'إدارة المنصة',
      action,
      target,
      details,
    });
    setOwnerAuditLogs(updatedAudit);
  };

  const handleExecuteTenantReset = async (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => {
    const { client, preserveOptions } = params;
    const res = executeTenantResetPure({
      tenantId: client.id,
      clientName: client.storeName,
      actor: 'إدارة المنصة',
      nowMs: trustedClockSnapshot.trustedNowMs,
      preserveOptions,
      currentStoreState: storeRef.current,
      currentAdaptiveState: tenantAdaptiveState,
      currentPlatformControl: platformControl,
    });
    const nextLifecycle = await saveTenantResetBackup(res.backup);
    setLifecycleData(nextLifecycle);
    handleImportState(res.resetStoreState);
    if (res.resetAdaptiveState) {
      handleUpdateTenantAdaptiveState(res.resetAdaptiveState);
    }
    if (res.resetPlatformControl) {
      setPlatformControl(res.resetPlatformControl);
      await savePlatformControl(res.resetPlatformControl).catch(() => undefined);
    }
    const updatedAudit = await appendOwnerAuditLog(res.auditEntry);
    setOwnerAuditLogs(updatedAudit);
    setShowOpeningBalancesWizard(true);
    notify(
      `تم تصفير بيانات "${client.storeName}" بنجاح مع حفظ نسخة احتياطية صالحة لمدة 30 يوماً.`,
      'success'
    );
  };

  const handleRestoreTenantBackup = async (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => {
    const res = restoreTenantFromBackupPure(backup, trustedClockSnapshot.trustedNowMs);
    if (!res.ok || !res.storeState) {
      notify(res.errorMessage || 'تعذر استرجاع النسخة الاحتياطية.', 'error');
      return;
    }
    handleImportState(res.storeState);
    if (res.adaptiveState) {
      handleUpdateTenantAdaptiveState(res.adaptiveState);
    }
    if (res.platformControl) {
      setPlatformControl(res.platformControl);
      await savePlatformControl(res.platformControl).catch(() => undefined);
    }
    await handleAppendOwnerAudit(
      'tenant_backup_restored',
      `${client.storeName} (${client.id})`,
      `استرجاع النسخة الاحتياطية قبل التصفير (${backup.id}).`
    );
    setShowOpeningBalancesWizard(false);
    notify(`تم استرجاع آخر نسخة قبل التصفير لـ "${client.storeName}" بنجاح.`, 'success');
  };

  const handleSaveClientRecord = async (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => {
    const stamped: SaaSClientRecord = {
      ...updatedClient,
      updatedAt: new Date().toISOString(),
    };
    let nextClients: SaaSClientRecord[];
    try {
      nextClients = await savePlatformClient(stamped);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err || '');
      const isPerm = raw.toLowerCase().includes('permission');
      const msg = isPerm
        ? 'تعذر حفظ تعديل العميل في Firestore (مشروع mahaly-77a84) لأن القواعد المنشورة هناك أقدم من ملف firestore.rules المحلي أو غير محدّثة. انسخ محتوى firestore.rules والصقه في mahaly-77a84 ← Firestore Database ← Rules ثم اضغط Publish.'
        : translateErrorToArabic(err);
      notify(msg, 'error');
      throw new Error(msg);
    }
    setPlatformClients(nextClients);
    await syncTenantStatusProjection(stamped);
    await handleAppendOwnerAudit(
      auditAction,
      `${stamped.storeName} (${stamped.id})`,
      auditDetails
    );
  };

  const handleDeleteClientRecord = async (client: SaaSClientRecord) => {
    const res = await deleteClientCompletelyFromFirebase(client);
    setPlatformClients(res.nextClients);
    setLifecycleData((prev) => ({
      ...prev,
      provisionedAccounts: prev.provisionedAccounts.filter((a) => a.tenantId !== client.id),
    }));
    await handleAppendOwnerAudit(
      'client_deleted',
      `${client.storeName} (${client.id})`,
      res.authDeleted
        ? `حذف العميل "${client.storeName}" نهائياً من قاعدة البيانات وFirebase Authentication (${res.authDeletedCount} حساب). يمكن إعادة استخدام البريد.`
        : `حذف سجل العميل "${client.storeName}" وبياناته من Firestore (حذف حساب Auth يتطلب نشر دالة deleteClientAndAuthAccount).`
    );
    if (res.authDeleted) {
      notify(
        `تم حذف العميل "${client.storeName}" نهائياً من قاعدة البيانات وFirebase Authentication — يمكن إعادة استخدام البريد الإلكتروني الآن.`,
        'success'
      );
    } else if (res.cloudFunctionUnavailable) {
      notify(
        `تم حذف العميل "${client.storeName}" وبياناته من Firestore. لحذف البريد (${client.email || '—'}) من Firebase Authentication تلقائياً وإتاحة إعادة تسجيله، انشر دالة deleteClientAndAuthAccount (أو احذفه يدوياً من Authentication ← Users).`,
        'info'
      );
    } else {
      notify(
        `تم حذف العميل "${client.storeName}" من قاعدة البيانات مع تعذر حذف بعض حسابات Auth — راجع Authentication ← Users قبل إعادة استخدام البريد.`,
        'info'
      );
    }
  };

  const initializeNewTenantWorkspace = async (
    tenantId: string,
    storeName: string,
    contactName: string,
    startEmpty: boolean
  ) => {
    const previousOverride = getActiveTenantStoreOverride();
    const nowIso = new Date().toISOString();
    try {
      setActiveTenantStoreOverride(tenantId);
      const base = startEmpty ? buildEmptyStoreState() : INITIAL_STORE_STATE;
      await initializeCloudStore({
        ...base,
        ownerName: contactName || storeName || 'المدير',
        settings: {
          ...base.settings,
          storeName: storeName || base.settings.storeName,
        },
        lastSavedAt: nowIso,
      });
    } finally {
      setActiveTenantStoreOverride(previousOverride);
    }
    await saveTenantCustomization(createDefaultTenantCustomization(tenantId)).catch(
      () => undefined
    );
  };

  const handleConvertRequestToClient = async (
    req: SubscriptionRequestRecord,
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
  ) => {
    const newClient: SaaSClientRecord = {
      ...convertRequestToClientRecord(req, options),
      approvalStatus: 'pending',
      graceDays: 7,
      updatedAt: new Date().toISOString(),
    };
    const trimmedPassword = (options.password || '').trim();
    let provisionedAuth = false;
    let provisionedEmail = '';

    if (trimmedPassword) {
      provisionedEmail = (req.email || '').trim().toLowerCase();
      if (!provisionedEmail || !provisionedEmail.includes('@')) {
        const msg = 'يرجى توفير بريد إلكتروني صحيح للطلب قبل إنشاء حساب Firebase تلقائياً.';
        notify(msg, 'error');
        throw new Error(msg);
      }
      const authRes = await provisionTenantAdminAccount({
        email: provisionedEmail,
        password: trimmedPassword,
        fullName: req.contactName || req.storeName,
        tenantId: newClient.id,
        phone: req.phone || req.whatsapp,
        role: 'admin',
      });
      if (!authRes.ok) {
        notify(authRes.message, 'error');
        throw new Error(authRes.message);
      }
      await initializeNewTenantWorkspace(
        newClient.id,
        newClient.storeName,
        newClient.contactName,
        Boolean(options.startEmpty)
      );
      provisionedAuth = true;
    }

    const nextClients = await savePlatformClient(newClient);
    setPlatformClients(nextClients);
    await syncTenantStatusProjection(newClient);
    const nextReqs = await updateSubscriptionRequest(req.id, {
      status: options.status === 'active' ? 'subscribed' : 'trial_active',
      convertedClientId: newClient.id,
    });
    setSubscriptionRequests(nextReqs);
    await handleAppendOwnerAudit(
      'request_converted_to_client',
      `${newClient.storeName} (${newClient.id})`,
      `تحويل طلب اشتراك إلى عميل بانتظار الاعتماد (${options.trialDays} يوم)${
        provisionedAuth ? ` + إنشاء حساب Firebase Auth تلقائياً (${provisionedEmail})` : ''
      }. هوية المنصة لم تتأثر.`
    );
    notify(
      provisionedAuth
        ? `تم تحويل "${req.storeName}" إلى عميل وإنشاء حساب الدخول (${provisionedEmail}) تلقائياً في Firebase Authentication.`
        : `تم تحويل "${req.storeName}" إلى عميل بانتظار الاعتماد. يمكنك اعتماده من جدول المشتركين.`,
      'success'
    );
  };

  const handleAddDirectClient = async (payload: {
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
  }): Promise<SaaSClientRecord | null> => {
    const nowIso = new Date().toISOString();
    const startDate = nowIso.slice(0, 10);
    const endMs = Date.now() + payload.trialDays * 86400000;
    const endDate = new Date(endMs).toISOString().slice(0, 10);
    const cleanEmail = payload.email.trim().toLowerCase();
    const trimmedPassword = (payload.password || '').trim();
    const clientId = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let provisionedAuth = false;
    if (trimmedPassword) {
      if (!cleanEmail || !cleanEmail.includes('@')) {
        notify('يرجى إدخال بريد إلكتروني صحيح للعميل لإنشاء حساب الدخول في Firebase.', 'error');
        return null;
      }
      const authRes = await provisionTenantAdminAccount({
        email: cleanEmail,
        password: trimmedPassword,
        fullName: payload.contactName || payload.storeName,
        tenantId: clientId,
        phone: payload.phone,
        role: 'admin',
      });
      if (!authRes.ok) {
        notify(authRes.message, 'error');
        return null;
      }
      try {
        await initializeNewTenantWorkspace(
          clientId,
          payload.storeName,
          payload.contactName,
          payload.startEmpty
        );
      } catch (err) {
        notify(
          err instanceof Error
            ? `تم إنشاء الحساب في Firebase Auth لكن تعذر تهيئة مساحة المتجر: ${translateErrorToArabic(err)}`
            : 'تم إنشاء الحساب في Firebase Auth لكن تعذر تهيئة مساحة المتجر.',
          'error'
        );
      }
      provisionedAuth = true;
    }

    const cleanStoreName = payload.storeName.trim();
    const cleanContactName = payload.contactName.trim() || cleanStoreName || 'مدير المتجر';
    const cleanPhone = payload.phone.trim();
    const newClient: SaaSClientRecord = {
      id: clientId,
      requestId: `direct-${Date.now()}`,
      requestNumber: `DIR-${String(Date.now()).slice(-5)}`,
      storeName: cleanStoreName,
      contactName: cleanContactName,
      phone: cleanPhone,
      whatsapp: cleanPhone,
      email: cleanEmail,
      governorate: payload.governorate.trim(),
      activity: payload.activity.trim(),
      planId: payload.licensePlan,
      planName: PLAN_LABELS_AR[payload.licensePlan] || payload.licensePlan,
      licensePlan: payload.licensePlan,
      trialDays: payload.trialDays,
      maxUsers: payload.maxUsers,
      maxBranches: payload.maxBranches,
      startDate,
      endDate,
      graceDays: 7,
      status: payload.status,
      approvalStatus: 'pending',
      businessProfileId: payload.businessProfileId?.trim() || undefined,
      notes: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    let nextClients: SaaSClientRecord[];
    try {
      nextClients = await savePlatformClient(newClient);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err || '');
      const isPerm = raw.toLowerCase().includes('permission');
      notify(
        isPerm
          ? 'تعذر حفظ العميل في Firestore (مشروع mahaly-77a84) لأن القواعد المنشورة هناك أقدم من ملف firestore.rules المحلي أو غير محدّثة. انسخ محتوى firestore.rules والصقه في mahaly-77a84 ← Firestore Database ← Rules ثم اضغط Publish.'
          : translateErrorToArabic(err),
        'error'
      );
      return null;
    }
    setPlatformClients(nextClients);
    await syncTenantStatusProjection(newClient);
    await handleAppendOwnerAudit(
      'direct_client_created',
      `${newClient.storeName} (${newClient.id})`,
      `إنشاء عميل جديد مباشرة بحالة «بانتظار الاعتماد» (${payload.startEmpty ? 'نسخة فارغة عند التهيئة' : 'بالبيانات الأساسية'})${
        provisionedAuth ? ` + إنشاء حساب Firebase Auth تلقائياً (${cleanEmail})` : ''
      }. هوية المنصة محفوظة ومستقلة.`
    );
    notify(
      provisionedAuth
        ? `تم إنشاء العميل "${newClient.storeName}" وإضافة حساب الدخول (${cleanEmail}) تلقائياً في Firebase Authentication.`
        : `تم إنشاء العميل "${newClient.storeName}" بحالة بانتظار الاعتماد دون التأثير على هوية المنصة.`,
      'success'
    );
    return newClient;
  };

  const handleSaveBusinessProfiles = async (next: BusinessProfile[]) => {
    setBusinessProfiles(next);
    await saveBusinessProfiles(next);
  };

  const handleUpdateTenantAdaptiveState = (next: TenantAdaptiveState) => {
    setTenantAdaptiveState(next);
    void syncTenantAdaptiveStateToCloud(next);
  };

  const handleSelectTenantProfile = (profileId: BusinessProfileId) => {
    const switched = switchTenantProfileNonDestructive(tenantAdaptiveState, profileId);
    handleUpdateTenantAdaptiveState(switched);
    const target = businessProfiles.find((p) => p.id === profileId);
    notify(
      `تم تغيير نشاط المتجر إلى "${target?.shortName || profileId}" بدون حذف أي بيانات.`,
      'success'
    );
  };

  const handleUpdateClientProfile = async (
    client: SaaSClientRecord,
    businessProfileId: string
  ) => {
    const updated: SaaSClientRecord = { ...client, businessProfileId };
    const nextClients = await savePlatformClient(updated);
    setPlatformClients(nextClients);
    const target = businessProfiles.find((p) => p.id === businessProfileId);
    notify(
      `تم تحديث نشاط "${client.storeName}" إلى "${target?.shortName || businessProfileId}" بدون حذف أي بيانات.`,
      'success'
    );
  };

  const handleSaveMarketingSiteConfig = async (next: MarketingSiteConfig) => {
    const saved = await saveMarketingSiteConfig(next);
    setMarketingSiteConfig(saved);
    return saved;
  };

  // Phase 25: Hydrate lifecycle data for owner & tenant screen config / provisioned account status for clients
  useEffect(() => {
    let cancelled = false;
    if (isOwnerSuperAdmin && !impersonationSession) {
      void loadLifecycleData().then((loaded) => {
        if (!cancelled) setLifecycleData(loaded);
      });
      setActiveTenantScreenConfig(null);
      setCurrentProvisionedAccount(null);
      return () => {
        cancelled = true;
      };
    }
    if (isOwnerSuperAdmin && impersonationSession) {
      setCurrentProvisionedAccount(null);
      return () => {
        cancelled = true;
      };
    }
    void loadTenantScreenConfigForClient(activeStoreId).then((cfg) => {
      if (!cancelled) setActiveTenantScreenConfig(cfg);
    });
    const email = (firebaseEmail || cloudUser?.email || '').trim().toLowerCase();
    if (email) {
      void findProvisionedAccountByEmail(email).then((acc) => {
        if (!cancelled) setCurrentProvisionedAccount(acc);
      });
    } else {
      setCurrentProvisionedAccount(null);
    }
    return () => {
      cancelled = true;
    };
  }, [isOwnerSuperAdmin, activeStoreId, firebaseEmail, cloudUser?.email, impersonationSession?.tenantStoreId]);

  useEffect(() => {
    if (!isOwnerSuperAdmin || !impersonationSession) return;
    const targetCfg =
      lifecycleData.screenConfigs[impersonationSession.tenantStoreId] || null;
    setActiveTenantScreenConfig(targetCfg);
  }, [isOwnerSuperAdmin, impersonationSession?.tenantStoreId, lifecycleData.screenConfigs]);

  // Phase 28-B: Live subscription to per-tenant customization config
  useEffect(() => {
    if (isOwnerSuperAdmin && !impersonationSession) {
      setActiveTenantCustomization(null);
      return;
    }
    const targetTenantId = impersonationSession?.tenantStoreId || activeStoreId;
    if (!targetTenantId) {
      setActiveTenantCustomization(null);
      return;
    }
    const unsub = subscribeTenantCustomization(targetTenantId, (cfg) => {
      setActiveTenantCustomization(cfg);
    });
    return () => unsub();
  }, [isOwnerSuperAdmin, impersonationSession?.tenantStoreId, activeStoreId]);

  // Phase 28-B: Apply tenant configured landing screen once after login/impersonation when no URL param is set
  useEffect(() => {
    if (isEffectiveOwnerSuperAdmin || !currentUser || !activeTenantCustomization) return;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('screen') || params.get('tab')) return;
    }
    const sessionKey = `${currentUser.id}_${activeTenantCustomization.tenantId}`;
    if (landingAppliedRef.current === sessionKey) return;
    landingAppliedRef.current = sessionKey;
    const target = activeTenantCustomization.landingScreen;
    if (target && target !== 'home' && canAccess(target, 'view')) {
      setActiveScreen(target);
    }
  }, [isEffectiveOwnerSuperAdmin, currentUser?.id, activeTenantCustomization, canAccess]);

  // Phase 22: Load latest electronic legal acceptance for signed-in client admin
  useEffect(() => {
    if (!firebaseUid || !cloudUser || isOwnerSuperAdmin || cloudUser.role !== 'admin') {
      setLegalAcceptanceCheckedForUid('');
      return;
    }
    let cancelled = false;
    void loadLatestLegalAcceptanceForUser(firebaseUid).then((rec) => {
      if (!cancelled) {
        setUserLatestAcceptance(rec);
        setLegalAcceptanceCheckedForUid(firebaseUid);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUid, cloudUser, isOwnerSuperAdmin]);

  const handleSaveLegalDocument = async (nextDoc: LegalDocumentRecord) => {
    const nextMap = await saveLegalDocument(nextDoc);
    setLegalDocuments(nextMap);
    // Keep public marketing site legal text synced automatically with edited privacy/terms
    if (nextDoc.id === 'privacy') {
      const updatedCfg: MarketingSiteConfig = {
        ...marketingSiteConfig,
        privacyTitle: nextDoc.title,
        privacyContent: nextDoc.content,
        privacyUpdatedAt: nextDoc.updatedAt.slice(0, 10),
      };
      await handleSaveMarketingSiteConfig(updatedCfg);
    } else if (nextDoc.id === 'terms') {
      const updatedCfg: MarketingSiteConfig = {
        ...marketingSiteConfig,
        termsTitle: nextDoc.title,
        termsContent: nextDoc.content,
        termsUpdatedAt: nextDoc.updatedAt.slice(0, 10),
      };
      await handleSaveMarketingSiteConfig(updatedCfg);
    }
  };

  const handleAcceptLegalTerms = async () => {
    if (!firebaseUid || !cloudUser) return;
    const nowIso = new Date().toISOString();
    const record: LegalAcceptanceRecord = {
      id: `lacc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: firebaseUid,
      userName: cloudUser.fullName || 'مدير المتجر',
      userEmail: cloudUser.email || firebaseEmail || '',
      userRole: cloudUser.role,
      clientId: activeStoreId || 'main_store',
      storeName: effectiveSettings.storeName || 'المخزن الشامل',
      acceptedAt: nowIso,
      privacyVersion: legalDocuments.privacy.currentVersion,
      termsVersion: legalDocuments.terms.currentVersion,
      deviceSummary: detectDeviceSummary(),
      deviceId: currentDeviceId || '',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 220) : '',
    };
    const nextList = await recordLegalAcceptance(record);
    setUserLatestAcceptance(record);
    setLegalAcceptances(nextList);
    notify('تم تسجيل موافقتك الإلكترونية بنجاح.', 'success');
  };

  if (catalogMode) {
    return (
      <PublicCatalogView
        onOpenStaffPortal={() => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('catalog');
            window.history.replaceState({}, '', url.toString());
          }
          setCatalogMode(false);
        }}
      />
    );
  }

  // Phase 21: Public standalone preview opened by owner without signing out
  if (publicSitePreviewOpen) {
    if (publicViewMode === 'privacy' || publicViewMode === 'terms') {
      return (
        <PublicLegalPage
          page={publicViewMode}
          config={marketingSiteConfig}
          legalDoc={legalDocuments[publicViewMode]}
          darkMode={effectiveDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
          onBackHome={() => navigatePublicView('marketing')}
          onOpenLogin={() => {
            setPublicSitePreviewOpen(false);
          }}
          onSwitchLegalPage={(p) => navigatePublicView(p)}
        />
      );
    }
    return (
      <div className="relative">
        <div
          dir="rtl"
          className="bg-slate-900 text-white px-4 py-2 text-xs font-bold flex items-center justify-between gap-2"
        >
          <span>معاينة الصفحة التسويقية العامة (وضع المالك)</span>
          <button
            type="button"
            onClick={() => {
              setPublicSitePreviewOpen(false);
              navigatePublicView('marketing');
            }}
            className="px-3 py-1 rounded-lg bg-white text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            العودة للوحة التحكم
          </button>
        </div>
        <PublicMarketingView
          config={marketingSiteConfig}
          darkMode={effectiveDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
          onOpenLogin={() => setPublicSitePreviewOpen(false)}
          onOpenLegalPage={(p) => navigatePublicView(p)}
          onSubmitRequest={submitPublicSubscriptionRequest}
        />
      </div>
    );
  }

  // Strict 404 gate for unknown routes and blocked non-owner /owner attempts (both logged-out & logged-in)
  if (showNotFound404 && !isOwnerSuperAdmin) {
    return (
      <NotFoundPage
        onGoHome={() => {
          setShowNotFound404(false);
          try {
            window.history.replaceState({ almakhzanScreen: 'home' }, '', '/');
          } catch {
            // ignore
          }
          if (!firebaseUid) {
            setPublicViewMode('login');
          } else {
            setActiveScreen('home');
          }
        }}
      />
    );
  }

  // Phase 21: Public legal pages (accessible without login)
  if (!firebaseUid && (publicViewMode === 'privacy' || publicViewMode === 'terms')) {
    return (
      <PublicLegalPage
        page={publicViewMode}
        config={marketingSiteConfig}
        legalDoc={legalDocuments[publicViewMode]}
        darkMode={publicDarkMode}
        onToggleDarkMode={handleTogglePublicDarkMode}
        onBackHome={() => navigatePublicView('login')}
        onOpenLogin={() => navigatePublicView('login')}
        onSwitchLegalPage={(p) => navigatePublicView(p)}
      />
    );
  }

  if (!authReady) {
    return renderWithI18n(
      <LoginScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        mode="loading"
        darkMode={publicDarkMode}
        onToggleDarkMode={handleTogglePublicDarkMode}
        onEmailLogin={handleEmailPasswordLogin}
        onResetPassword={handlePasswordReset}
        onGoogleLogin={handleGoogleLogin}
        onSignOut={handleLogout}
        onOpenLegalPage={(p) => navigatePublicView(p)}
      />
    );
  }

  if (!firebaseUid) {
    if (ownerInitialSetupRequested) {
      return (
        <OwnerInitialSetupScreen
          settings={effectiveSettings}
          publicBranding={publicBranding}
          darkMode={publicDarkMode}
          onToggleDarkMode={handleTogglePublicDarkMode}
          step="verify-owner"
          ownerUsername={readStoredOwnerUsername() || OWNER_DEFAULT_USERNAME}
          onVerifiedOwner={() => {
            setOwnerInitialSetupRequested(true);
            setOwnerInitialSetupDismissed(false);
          }}
          onSecurityRejected={(payload) => {
            void logSecurityAlert({
              attemptedPath: '/owner-initial-setup',
              actorEmail: payload.actorEmail,
              actorUid: payload.actorUid,
              emailVerified: payload.emailVerified,
              deviceSummary: detectDeviceSummary(),
              reason: payload.reason,
            });
          }}
          onComplete={async () => {
            // handled after auth transitions to verified owner
          }}
          onCancel={() => setOwnerInitialSetupRequested(false)}
        />
      );
    }

    return renderWithI18n(
      <LoginScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        mode="login"
        cloudUsers={cloudUsers}
        userInvites={userInvites}
        maxRememberMeDays={platformControl.securityPolicy.maxRememberMeDays}
        maxFailedAttempts={platformControl.securityPolicy.maxFailedAttempts}
        lockoutMinutes={platformControl.securityPolicy.lockoutMinutes}
        darkMode={publicDarkMode}
        onToggleDarkMode={handleTogglePublicDarkMode}
        onEmailLogin={handleEmailPasswordLogin}
        onResetPassword={handlePasswordReset}
        onGoogleLogin={handleGoogleLogin}
        onSignOut={handleLogout}
        onOpenLegalPage={(p) => navigatePublicView(p)}
        onOwnerLoginSecurityEvent={(ev) => {
          void logSecurityAlert({
            attemptedPath: '/login',
            actorEmail: '',
            actorUid: 'anonymous',
            emailVerified: false,
            deviceSummary: detectDeviceSummary(),
            reason: ev.lockedOut
              ? `قفل حساب المالك لمدة 15 دقيقة بعد ${ev.failedAttempts} محاولات دخول فاشلة`
              : `محاولة دخول فاشلة لحساب المالك (${ev.failedAttempts}/5)`,
          });
        }}
      />
    );
  }

  if (ownerEmailUnverified) {
    return (
      <OwnerEmailVerificationScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        email={firebaseEmail || OWNER_EMAIL}
        darkMode={publicDarkMode}
        onToggleDarkMode={handleTogglePublicDarkMode}
        onVerified={() => {
          setOwnerEmailUnverified(false);
          setAuthRetryNonce((n) => n + 1);
        }}
        onSignOut={() => {
          setOwnerEmailUnverified(false);
          setOwnerInitialSetupRequested(false);
          void handleLogout();
        }}
      />
    );
  }

  if (authConnectionError || !cloudUser) {
    return renderWithI18n(
      <LoginScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        mode="error"
        cloudUser={cloudUser}
        firebaseEmail={firebaseEmail}
        connectionErrorMessage={authConnectionError}
        onRetryAuth={() => {
          setAuthConnectionError(null);
          setAuthReady(false);
          setAuthRetryNonce((n) => n + 1);
        }}
        onGoogleLogin={handleGoogleLogin}
        onSignOut={handleLogout}
      />
    );
  }

  const isProvisionedAccountDisabled =
    !isOwnerSuperAdmin &&
    Boolean(currentProvisionedAccount && !currentProvisionedAccount.active);

  if (
    !isOwnerSuperAdmin &&
    (!cloudUser.active || cloudUser.role === 'pending' || isProvisionedAccountDisabled)
  ) {
    return renderWithI18n(
      <LoginScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        mode="pending"
        cloudUser={
          isProvisionedAccountDisabled
            ? { ...cloudUser, active: false }
            : cloudUser
        }
        firebaseEmail={firebaseEmail}
        onRetryAuth={() => {
          setAuthConnectionError(null);
          setAuthReady(false);
          setAuthRetryNonce((n) => n + 1);
        }}
        onGoogleLogin={handleGoogleLogin}
        onSignOut={handleLogout}
      />
    );
  }

  if (!storeReady) {
    return renderWithI18n(<HomeSkeleton darkMode={effectiveDarkMode} />);
  }

  if (storeMissing) {
    return renderWithI18n(
      <LoginScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        mode="setup"
        cloudUser={cloudUser}
        hasLocalBackup={Boolean(readLocalStorageStoreState() || readLocalBackupState())}
        onGoogleLogin={handleGoogleLogin}
        onSignOut={handleLogout}
        onInitializeSeed={handleInitializeSeed}
        onInitializeEmpty={handleInitializeEmpty}
        onMigrateLocal={handleMigrateLocal}
      />
    );
  }

  if (!currentUser) {
    return null;
  }

  const supportWhatsappClean = (platformControl.branding.supportWhatsapp || '').replace(
    /[^0-9]/g,
    ''
  );
  const supportWhatsappHref = supportWhatsappClean
    ? `https://wa.me/${supportWhatsappClean}`
    : '';

  const ownerHasPasswordProvider = Boolean(
    auth.currentUser?.providerData.some((p) => p.providerId === 'password')
  );
  const needsOwnerInitialSetup = Boolean(
    isOwnerSuperAdmin &&
      (ownerRegistry?.mustChangePassword === true ||
        ownerInitialSetupRequested ||
        (!ownerHasPasswordProvider &&
          !ownerRegistry?.passwordChangedAt &&
          !ownerInitialSetupDismissed))
  );

  // First-run owner password setup / mandatory initial password change gate
  if (needsOwnerInitialSetup) {
    const isMandatory = ownerRegistry?.mustChangePassword === true;
    return (
      <OwnerInitialSetupScreen
        settings={effectiveSettings}
        publicBranding={publicBranding}
        darkMode={effectiveDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
        step="set-password"
        mandatory={isMandatory}
        ownerUsername={
          ownerRegistry?.username || readStoredOwnerUsername() || OWNER_DEFAULT_USERNAME
        }
        onComplete={async ({ username, linkedNewPassword }) => {
          const nowIso = new Date().toISOString();
          const cleanUsername = username.trim().toLowerCase();
          saveStoredOwnerUsername(cleanUsername);
          if (firebaseUid) {
            await updateOwnerRegistrySecurity(firebaseUid, {
              username: cleanUsername,
              mustChangePassword: false,
              passwordChangedAt: nowIso,
            });
            await terminateAllOwnerSessions(firebaseUid, currentOwnerSessionId);
          }
          setOwnerRegistry((prev) =>
            prev
              ? {
                  ...prev,
                  username: cleanUsername,
                  mustChangePassword: false,
                  passwordChangedAt: nowIso,
                }
              : prev
          );
          setOwnerInitialSetupRequested(false);
          setOwnerInitialSetupDismissed(true);
          const updatedAudit = await appendOwnerAuditLog({
            id: uniqueId('oaudit'),
            timestamp: nowIso,
            actor: 'إدارة المنصة',
            action: linkedNewPassword
              ? 'owner_initial_password_setup'
              : 'owner_initial_password_changed',
            target: 'حساب المالك',
            details: linkedNewPassword
              ? `إعداد كلمة مرور المالك لأول مرة وربطها عبر Firebase Auth (${cleanUsername}).`
              : 'تغيير كلمة المرور المبدئية بنجاح في أول دخول وإنهاء الجلسات الأخرى.',
          });
          setOwnerAuditLogs(updatedAudit);
          notify('تم حفظ كلمة المرور وتفعيل حساب المالك بنجاح!', 'success');
        }}
        onCancel={
          isMandatory
            ? undefined
            : () => {
                setOwnerInitialSetupRequested(false);
                setOwnerInitialSetupDismissed(true);
              }
        }
        onSignOut={() => {
          setOwnerInitialSetupRequested(false);
          setOwnerInitialSetupDismissed(false);
          void handleLogout();
        }}
      />
    );
  }

  // Phase 19: Standalone Full-Screen Owner Console (opens first on owner login)
  if (isOwnerSuperAdmin && ownerConsoleOpen) {
    return renderWithI18n(
      <div
        className={`h-screen w-screen overflow-hidden ${
          effectiveDarkMode ? 'theme-dark' : ''
        }`}
      >
        {toast && (
          <div
            className={`fixed top-5 left-5 z-[110] px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 transition-all ${
              toast.type === 'error'
                ? 'bg-rose-600 border-rose-700 text-white'
                : toast.type === 'info'
                  ? 'bg-blue-600 border-blue-700 text-white'
                  : 'bg-emerald-600 border-emerald-700 text-white'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}

        {isOwnerSuperAdmin && auth.currentUser?.emailVerified && ownerNewRequestToasts.length > 0 && (
          <OwnerNewRequestToast
            requests={ownerNewRequestToasts}
            onOpenRequest={handleOpenRequestFromToast}
            onDismiss={(id) =>
              setOwnerNewRequestToasts((prev) => prev.filter((item) => item.id !== id))
            }
            onDismissAll={() => setOwnerNewRequestToasts([])}
          />
        )}

        <Suspense fallback={<HomeSkeleton darkMode={effectiveDarkMode} />}>
          <OwnerPanelView
            standaloneMode
            darkMode={effectiveDarkMode}
            currentDeviceId={currentDeviceId}
            onToggleDarkMode={handleToggleDarkMode}
            onEnterApp={isOwnerSuperAdmin ? handleEnterOwnerApp : undefined}
            onLogout={() => void handleLogout()}
            isOwnerSuperAdmin={isOwnerSuperAdmin}
            platformControl={platformControl}
            ownerVault={ownerVault}
            ownerAuditLogs={ownerAuditLogs}
            licenseStatus={licenseStatus}
            clockState={clockState}
            trustedNowMs={trustedClockSnapshot.trustedNowMs}
            storeState={store}
            cloudUsers={cloudUsers}
            errorLogs={platformErrorLogs}
            onSavePlatformControl={handleSavePlatformControl}
            onChangeOwnerPassword={handleChangeOwnerPassword}
            ownerUsername={ownerRegistry?.username || readStoredOwnerUsername()}
            ownerHasPasswordProvider={ownerHasPasswordProvider}
            onChangeOwnerUsername={handleChangeOwnerUsername}
            onGenerateActivationCode={handleGenerateActivationCode}
            onUpdateRolePermissions={handleUpdateRolePermissions}
            onUpdateUser={handleUpdateCloudUser}
            onExportFullBackup={handleExportFullBackup}
            onImportFullBackup={handleImportFullBackup}
            onClearDemoData={handleClearDemoData}
            onClearErrorLogs={handleClearPlatformErrorLogs}
            onNotify={notify}
            subscriptionRequests={subscriptionRequests}
            platformClients={platformClients}
            onEnterClient={handleEnterClient}
            marketingSiteConfig={marketingSiteConfig}
            onUpdateSubscriptionRequest={handleUpdateSubscriptionRequest}
            onDeleteSubscriptionRequest={handleDeleteSubscriptionRequest}
            onConvertRequestToClient={handleConvertRequestToClient}
            onSaveMarketingSiteConfig={handleSaveMarketingSiteConfig}
            onOpenPublicSite={() => {
              navigatePublicView('marketing');
              setPublicSitePreviewOpen(true);
            }}
            legalDocuments={legalDocuments}
            legalAcceptances={legalAcceptances}
            onSaveLegalDocument={handleSaveLegalDocument}
            businessProfiles={businessProfiles}
            activeTenantProfileId={tenantAdaptiveState.activeProfileId}
            onSaveBusinessProfiles={handleSaveBusinessProfiles}
            onSelectTenantProfile={handleSelectTenantProfile}
            onUpdateClientProfile={handleUpdateClientProfile}
            lifecycleData={lifecycleData}
            onUpdateLifecycleData={(next) => {
              setLifecycleData(next);
              saveLocalLifecycleData(next);
            }}
            onExecuteTenantReset={handleExecuteTenantReset}
            onRestoreTenantBackup={handleRestoreTenantBackup}
            onAppendOwnerAudit={handleAppendOwnerAudit}
            onAddDirectClient={handleAddDirectClient}
            onQuickTrialClientCreated={(client) => {
              setPlatformClients((prev) => [
                client,
                ...prev.filter((c) => c.id !== client.id),
              ]);
            }}
            ownerSessions={ownerSessions}
            securityAlerts={securityAlerts}
            currentOwnerSessionId={currentOwnerSessionId}
            onTerminateOwnerSession={async (sessionId) => {
              await terminateOwnerSession(sessionId);
              notify('تم إنهاء الجلسة بنجاح.', 'success');
            }}
            onTerminateAllOwnerSessions={async () => {
              if (!firebaseUid) return;
              await terminateAllOwnerSessions(firebaseUid);
              notify('تم إنهاء جميع الجلسات الأخرى بنجاح.', 'success');
            }}
            onAcknowledgeSecurityAlert={async (alertId) => {
              await acknowledgeSecurityAlert(alertId);
            }}
            onRequestOwnerReauth={requestOwnerReauth}
            onSaveClientRecord={handleSaveClientRecord}
            onDeleteClientRecord={handleDeleteClientRecord}
            requestAlertPrefs={ownerRequestAlertPrefs}
            onChangeRequestAlertPrefs={handleChangeOwnerRequestAlertPrefs}
            onTestRequestAlert={handleTestOwnerRequestAlert}
            requestNavCommand={ownerPanelNavCommand}
            onClearRequestNavCommand={() => setOwnerPanelNavCommand(null)}
          />
        </Suspense>

        <OwnerReauthModal
          open={reauthModal.open}
          actionTitle={reauthModal.title}
          actionDescription={reauthModal.description}
          onSuccess={() => {
            const cb = reauthModal.onConfirmed;
            setReauthModal({ open: false, title: '', description: '', onConfirmed: null });
            if (cb) void cb();
          }}
          onCancel={() =>
            setReauthModal({ open: false, title: '', description: '', onConfirmed: null })
          }
        />
      </div>
    );
  }

  // Phase 33: Full-Screen Approval Gate — ZERO app code/data loaded before owner approval
  if (!isOwnerSuperAdmin && (isTenantUnapprovedPending || isTenantBlockedByOwner)) {
    const isBlocked = isTenantBlockedByOwner;
    return (
      <div
        dir="rtl"
        data-testid={isBlocked ? 'tenant-blocked-gate' : 'tenant-pending-approval-gate'}
        className="min-h-screen bg-[#F4F8FF] text-slate-900 flex items-center justify-center p-6"
      >
        <div
          className={`max-w-lg w-full bg-white rounded-2xl shadow-xl p-7 space-y-5 text-center border ${
            isBlocked ? 'border-rose-200' : 'border-amber-200'
          }`}
        >
          <div
            className={`w-16 h-16 mx-auto rounded-2xl border flex items-center justify-center ${
              isBlocked
                ? 'bg-rose-50 border-rose-200 text-rose-600'
                : 'bg-amber-50 border-amber-200 text-amber-600'
            }`}
          >
            {isBlocked ? <ShieldAlert className="w-8 h-8" /> : <Lock className="w-8 h-8" />}
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black text-slate-900">
              {isBlocked
                ? 'تم حظر هذا الحساب مؤقتاً'
                : 'حسابك قيد المراجعة ولم يتم اعتماده بعد'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed font-semibold">
              {isBlocked
                ? activeTenantStatus?.blockedReason ||
                  'تم إيقاف الوصول إلى هذا الحساب بقرار من الإدارة. يرجى التواصل مع الدعم الفني.'
                : 'حسابك قيد المراجعة ولم يتم اعتماده بعد، تواصل مع الدعم لتفعيل الدخول.'}
            </p>
            <p className="text-[11px] text-slate-500">
              لا يتم تحميل أي بيانات من التطبيق قبل الاعتماد الرسمي من مالك المنصة.
            </p>
          </div>
          {(platformControl.branding.supportPhone || supportWhatsappHref) && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-800 flex flex-wrap items-center justify-center gap-4">
              {platformControl.branding.supportPhone && (
                <a
                  href={`tel:${platformControl.branding.supportPhone}`}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-blue-700"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span dir="ltr">{platformControl.branding.supportPhone}</span>
                </a>
              )}
              {supportWhatsappHref && (
                <a
                  href={supportWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>تواصل عبر واتساب</span>
                </a>
              )}
            </div>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isOwnerSuperAdmin && platformControl.maintenance.enabled) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#F4F8FF] text-slate-900 flex items-center justify-center p-6"
      >
        <div className="max-w-lg w-full bg-white border border-amber-200 rounded-2xl shadow-lg p-7 space-y-5 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <Wrench className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black text-slate-900">
              النظام في وضع الصيانة المؤقتة
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed font-semibold">
              {platformControl.maintenance.message ||
                'نعمل حالياً على صيانة وتحديث النظام. يرجى العودة خلال دقائق.'}
            </p>
          </div>
          {(platformControl.branding.supportPhone || platformControl.branding.supportWhatsapp) && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 flex flex-wrap items-center justify-center gap-4">
              {platformControl.branding.supportPhone && (
                <a
                  href={`tel:${platformControl.branding.supportPhone}`}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-blue-700"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span dir="ltr">{platformControl.branding.supportPhone}</span>
                </a>
              )}
              {supportWhatsappHref && (
                <a
                  href={supportWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>تواصل عبر واتساب</span>
                </a>
              )}
            </div>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isOwnerSuperAdmin && licenseStatus.isBlockedBySuspension) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#F4F8FF] text-slate-900 flex items-center justify-center p-6"
      >
        <div className="max-w-lg w-full bg-white border border-rose-200 rounded-2xl shadow-lg p-7 space-y-5 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black text-rose-900">
              تم إيقاف ترخيص النظام مؤقتاً
            </h1>
            <p className="text-sm text-slate-700 leading-relaxed font-semibold">
              {clientLicenseResolution.suspendReason ||
                'تم تعليق الاشتراك مؤقتاً. تواصل مع الدعم الفني لإعادة التفعيل.'}
            </p>
            <p className="text-[11px] text-slate-500">
              جميع بياناتك وسجلاتك محفوظة بالكامل ولن يتم حذف أي بيانات.
            </p>
          </div>
          {(platformControl.branding.supportPhone || platformControl.branding.supportWhatsapp) && (
            <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3 text-xs text-rose-950 flex flex-wrap items-center justify-center gap-4">
              {platformControl.branding.supportPhone && (
                <a
                  href={`tel:${platformControl.branding.supportPhone}`}
                  className="inline-flex items-center gap-1.5 font-bold hover:underline"
                >
                  <Phone className="w-3.5 h-3.5 text-rose-700" />
                  <span dir="ltr">{platformControl.branding.supportPhone}</span>
                </a>
              )}
              {supportWhatsappHref && (
                <a
                  href={supportWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white font-extrabold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>تجديد عبر واتساب</span>
                </a>
              )}
            </div>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleExportFullBackup}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
            >
              تصدير نسخة احتياطية JSON
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 19: Full-Screen Subscription Expiry Lock Gate (ZERO data deletion)
  if (!isOwnerSuperAdmin && licenseStatus.isFullLockExpired) {
    return (
      <div
        dir="rtl"
        className={`min-h-screen bg-[#F4F8FF] text-slate-900 flex items-center justify-center p-6 ${
          effectiveDarkMode ? 'theme-dark' : ''
        }`}
      >
        <div className="max-w-lg w-full bg-white border border-rose-200 rounded-2xl shadow-xl p-7 space-y-5">
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center p-2">
              <StoreLogo className="w-12 h-12" logoUrl={effectiveSettings.logoUrl} />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500">
                {effectiveSettings.storeName}
              </div>
              <h1 className="text-2xl font-black text-rose-800 mt-0.5">
                انتهى الاشتراك
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed font-semibold">
              انتهت صلاحية ترخيص التطبيق بتاريخ{' '}
              <strong className="text-slate-900 tabular-nums" dir="ltr">
                {isClientLicenseLoading
                  ? SUBSCRIPTION_LOADING_LABEL_AR
                  : activeTenantStatus?.endDate || effectiveClientLicense.endDate || '—'}
              </strong>
              . أدخل كود التفعيل لتشغيل التطبيق فوراً دون فقدان أي بيانات.
            </p>
            <div className="w-full rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
              كافة البيانات والأصناف والفواتير والعملاء والحسابات محفوظة بأمان ولن يتم حذف أي سجل.
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setActivationError(null);
              setActivationBusy(true);
              try {
                const res = await handleRedeemActivationCode(activationCodeInput);
                if (!res.ok) {
                  setActivationError(
                    res.errorMessage || 'تعذر التحقق من كود التفعيل.'
                  );
                } else {
                  setActivationCodeInput('');
                }
              } finally {
                setActivationBusy(false);
              }
            }}
            className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4"
          >
            <label className="block text-xs font-extrabold text-slate-700">
              تفعيل الاشتراك بكود التجديد
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                dir="ltr"
                value={activationCodeInput}
                onChange={(e) => setActivationCodeInput(e.target.value)}
                placeholder="ALM-XXXX-XXXX-XXXX"
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-slate-900 uppercase"
                required
              />
              <button
                type="submit"
                disabled={activationBusy}
                className="px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                {activationBusy ? 'جاري التفعيل...' : 'تفعيل وفتح التطبيق'}
              </button>
            </div>
            {activationError && (
              <div className="text-xs font-bold text-rose-700">{activationError}</div>
            )}
          </form>

          {(platformControl.branding.supportPhone || supportWhatsappHref) && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs text-slate-800 flex flex-wrap items-center justify-center gap-3">
              {platformControl.branding.supportPhone && (
                <a
                  href={`tel:${platformControl.branding.supportPhone}`}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-blue-700"
                >
                  <Phone className="w-3.5 h-3.5 text-blue-700" />
                  <span>الدعم:</span>
                  <span dir="ltr">{platformControl.branding.supportPhone}</span>
                </a>
              )}
              {supportWhatsappHref && (
                <a
                  href={supportWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white font-extrabold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>التواصل لتجديد الاشتراك (واتساب)</span>
                </a>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleExportFullBackup}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold cursor-pointer"
            >
              تصدير نسخة احتياطية JSON
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 19: Full-Screen Unauthorized Device / Copy Protection Gate
  if (!isOwnerSuperAdmin && !deviceAccess.allowed) {
    return (
      <div
        dir="rtl"
        className={`min-h-screen bg-[#F4F8FF] text-slate-900 flex items-center justify-center p-6 ${
          effectiveDarkMode ? 'theme-dark' : ''
        }`}
      >
        <div className="max-w-lg w-full bg-white border border-amber-200 rounded-2xl shadow-xl p-7 space-y-5">
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <Laptop className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500">
                {effectiveSettings.storeName}
              </div>
              <h1 className="text-xl font-black text-slate-900 mt-0.5">
                حماية الأجهزة والنسخ
              </h1>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed font-semibold">
              {deviceAccess.message}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold text-slate-500 block">معرف هذا الجهاز:</span>
              <span className="font-mono font-black text-slate-900" dir="ltr">
                {currentDeviceId}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  void navigator.clipboard.writeText(currentDeviceId);
                  notify('تم نسخ معرف الجهاز');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-extrabold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>نسخ</span>
            </button>
          </div>

          {deviceAccess.reason !== 'copy_bound_mismatch' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setDeviceUnlockError(null);
                setDeviceUnlockBusy(true);
                try {
                  const res = await handleRedeemDeviceCode(deviceCodeInput);
                  if (!res.ok) {
                    setDeviceUnlockError(
                      res.errorMessage || 'تعذر تفعيل هذا الجهاز.'
                    );
                  } else {
                    setDeviceCodeInput('');
                  }
                } finally {
                  setDeviceUnlockBusy(false);
                }
              }}
              className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4"
            >
              <label className="block text-xs font-extrabold text-slate-700">
                لديك كود تفعيل جهاز من الدعم الفني؟
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={deviceCodeInput}
                  onChange={(e) => setDeviceCodeInput(e.target.value)}
                  placeholder="DEV-XXXX-XXXX-XXXX"
                  className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-slate-900 uppercase"
                  required
                />
                <button
                  type="submit"
                  disabled={deviceUnlockBusy}
                  className="px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  {deviceUnlockBusy ? 'جاري التفعيل...' : 'تفعيل الجهاز'}
                </button>
              </div>
              {deviceUnlockError && (
                <div className="text-xs font-bold text-rose-700">
                  {deviceUnlockError}
                </div>
              )}
            </form>
          )}

          {(platformControl.branding.supportPhone || supportWhatsappHref) && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs text-slate-800 flex flex-wrap items-center justify-center gap-3">
              {platformControl.branding.supportPhone && (
                <a
                  href={`tel:${platformControl.branding.supportPhone}`}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-blue-700"
                >
                  <Phone className="w-3.5 h-3.5 text-blue-700" />
                  <span dir="ltr">{platformControl.branding.supportPhone}</span>
                </a>
              )}
              {supportWhatsappHref && (
                <a
                  href={supportWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white font-extrabold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>طلب تصريح عبر واتساب</span>
                </a>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const routerHandlers: AppRouterHandlers = {
    handleAddBranch,
    handleUpdateBranch,
    handleDeleteBranch,
    handleSelectActiveBranch,
    handleRebuildJournalEntries,
    handleRepairIntegrity,
    handleUpdateOnlineOrderStatus,
    handleConvertOnlineOrderToInvoice,
    handleToggleProductCatalogVisibility,
    handleBulkCatalogVisibility,
    handleSyncPublicCatalog,
    handleSaveChartOfAccounts,
    handleAddManualJournalEntry,
    handleAddProduct,
    handleUpdateProduct,
    handleDeleteProduct,
    handleAdjustStock,
    handleCompleteSale,
    handleHoldInvoice,
    handleDeleteHeldInvoice,
    handleAddCustomer,
    handleUpdateCustomer,
    handleDeleteCustomer,
    handleCollectPayment,
    handleCreateReceipt,
    handleDeleteReceipt,
    handleAddEmployee,
    handleUpdateEmployee,
    handleDeleteEmployee,
    handleCreateSalaryDisbursement,
    handleCreateOtherDisbursement,
    handleDeleteDisbursement,
    handleAddWarehouse,
    handleUpdateWarehouse,
    handleDeleteWarehouse,
    handleCreateTransfer,
    handleDeleteTransfer,
    handleSaveStocktake,
    handleDeleteStocktake,
    handleCreateAdjustment,
    handleDeleteAdjustment,
    handleCreatePurchase,
    handleDeletePurchase,
    handleCreatePurchaseReturn,
    handleDeletePurchaseReturn,
    handleAddExpense,
    handleDeleteExpense,
    handleSettleInvoice,
    handleUpdateOpeningBalance,
    handleAddManualTransaction,
    handleDeleteTreasuryTx,
    handleCloseDay,
    handleUpdateSettings,
    handleRollbackBranding,
    handleSaveInvoiceTemplate,
    handleDeleteInvoiceTemplate,
    handleSetDefaultInvoiceTemplate,
    handleUpdateCloudUser,
    handleCloudUserCreated,
    handleCloudUserPatched,
    handleDeleteCloudUser,
    handleUpsertUserInvite,
    handleDeleteUserInvite,
    handleUpdateRolePermissions,
    handleImportState,
    handleResetDefaults,
    handleClearAllData: handleClearDemoData,
    handleMigrateLocalFromSettings,
    handleAddPartner,
    handleDistributeProfits,
    handleExitPartner,
    handleDeletePartner,
    handleUpdateOwnerConfig,
    handleRecordShareSnapshot,
    handleUpdateTaxSettings,
    handleRecordTaxPayment,
    handleCreateSalesReturn,
    handleDeleteSalesReturn,
    handleSaveQuotation,
    handleUpdateQuotationStatus,
    handleConvertQuotationToInvoice,
    handleDeleteQuotation,
    handleAddCheque,
    handleCollectCheque,
    handleBounceCheque,
    handleDeleteCheque,
    handleCreateInstallmentPlan,
    handlePayInstallment,
    handleDeleteInstallmentPlan,
    handleCreatePurchaseOrder,
    handleUpdatePurchaseOrderStatus,
    handleConvertPoToPurchase,
    handleDeletePurchaseOrder,
    handleOpenShift,
    handleCloseShift,
    handleDeleteShift,
    handleCreatePartnerWithdrawal,
    handleDeletePartnerWithdrawal,
    handleAddProject,
    handleUpdateProject,
    handleDeleteProject,
    handleCollectProjectPayment,
    handleCreateDelivery,
    handleUpdateDelivery,
    handleDeleteDelivery,
    handleApplyBulkPriceUpdate,
    handleSaveSpecialPrice,
    handleDeleteSpecialPrice,
    handleUpdateProductSellPrice,
    handleToggleFavoriteProduct,
    handleToggleTouchMode,
    handleSaveAttendance,
    handleDeleteAttendance,
    handleAddWarranty,
    handleUpdateWarranty,
    handleCreateClaim,
    handleUpdateClaim,
    handleDeleteClaim,
    handleSaveBudgetPlan,
    handleSaveMinTreasuryAlert,
    handleSaveExecutiveWidgets,
  };

  const activeMeta =
    activeScreen !== 'home' ? getHomeCardMeta(activeScreen) : null;

  const activeAnnouncement = isAnnouncementActive(
    platformControl.announcement,
    licenseStatus.trustedDateIso
  );
  const currentUserOverride =
    !isOwnerSuperAdmin && firebaseUid ? platformControl.userOverrides[firebaseUid] : undefined;

  return renderWithI18n(
    <div
      dir={effectiveI18nPrefs.language === 'en' ? 'ltr' : 'rtl'}
      className={`h-screen w-screen overflow-hidden bg-[#F4F8FF] text-slate-900 flex flex-col ${
        effectiveDarkMode ? 'theme-dark' : ''
      }`}
    >
      {/* Global Toast Notification */}
      {toast && (
        <div
          className={`fixed top-20 left-5 z-[80] px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 transition-all ${
            toast.type === 'error'
              ? 'bg-rose-600 border-rose-700 text-white'
              : toast.type === 'info'
                ? 'bg-blue-600 border-blue-700 text-white'
                : 'bg-emerald-600 border-emerald-700 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Owner-only floating alert toast for newly arrived subscription requests */}
      {isOwnerSuperAdmin && auth.currentUser?.emailVerified && ownerNewRequestToasts.length > 0 && (
        <OwnerNewRequestToast
          requests={ownerNewRequestToasts}
          onOpenRequest={handleOpenRequestFromToast}
          onDismiss={(id) =>
            setOwnerNewRequestToasts((prev) => prev.filter((item) => item.id !== id))
          }
          onDismissAll={() => setOwnerNewRequestToasts([])}
        />
      )}

      {/* Phase 28-A: Sticky Colored Owner Impersonation Banner */}
      {isOwnerSuperAdmin && impersonationSession && (
        <OwnerImpersonationBar
          session={impersonationSession}
          tenantUsers={cloudUsers}
          onSwitchMode={handleSwitchImpersonationMode}
          onChangeViewAs={handleChangeImpersonationViewAs}
          onChangeViewport={handleChangeImpersonationViewport}
          onExit={() => handleExitClient('manual')}
        />
      )}

      {/* Owner Full-Access App Mode Sticky Bar */}
      {isOwnerFullAppMode && (
        <div
          data-testid="owner-full-app-bar"
          className="bg-gradient-to-l from-indigo-700 to-blue-700 text-white px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 shadow-xs z-40"
        >
          <div className="flex items-center gap-2 font-extrabold">
            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              وضع المالك — كل الصلاحيات مفتوحة (مساحة معزولة لا تؤثر على بيانات العملاء)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetOwnerAppSandbox}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] cursor-pointer"
            >
              تصفير البيانات
            </button>
            <button
              type="button"
              onClick={handleExitOwnerApp}
              data-testid="owner-return-console-btn"
              className="px-3 py-1 rounded-lg bg-white text-indigo-700 hover:bg-indigo-50 font-extrabold text-[11px] cursor-pointer"
            >
              العودة للوحة المالك
            </button>
          </div>
        </div>
      )}

      {/* Phase 33: Notice shown after support updates client credentials */}
      {!isOwnerSuperAdmin &&
        activeTenantStatus?.credentialsUpdatedBySupportAt &&
        activeTenantStatus.credentialsUpdatedBySupportAt > credentialsNoticeDismissedAt && (
          <div
            dir="rtl"
            data-testid="credentials-updated-support-banner"
            className="bg-indigo-600 text-white px-4 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>تم تحديث بيانات الدخول بواسطة الدعم الفني.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const seenAt = activeTenantStatus.credentialsUpdatedBySupportAt || new Date().toISOString();
                setCredentialsNoticeDismissedAt(seenAt);
                writeScopedItem('almakhzan_cred_notice_seen', seenAt, activeStoreId, currentUser?.id, {
                  isPreview: Boolean(impersonationSession),
                });
              }}
              className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white font-extrabold cursor-pointer"
            >
              فهمت
            </button>
          </div>
        )}

      {/* Phase 34: Dismissible banner when owner activates a new perk for client */}
      {!isOwnerSuperAdmin &&
        activeTenantPerks?.featureActivatedNotice &&
        activeTenantPerks?.featureActivatedAt &&
        activeTenantPerks.featureActivatedAt > perkNoticeDismissedAt && (
          <div
            dir="rtl"
            data-testid="tenant-perk-activated-banner"
            className="bg-emerald-600 text-white px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{activeTenantPerks.featureActivatedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const seenAt =
                  activeTenantPerks.featureActivatedAt || new Date().toISOString();
                setPerkNoticeDismissedAt(seenAt);
                writeScopedItem('almakhzan_perk_notice_seen', seenAt, activeStoreId, currentUser?.id, {
                  isPreview: Boolean(impersonationSession),
                });
              }}
              className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white font-extrabold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

      {/* Viewport Frame Wrapper (supports mobile / tablet / desktop preview) */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-0 ${
          impersonationSession && impersonationSession.viewport !== 'desktop'
            ? 'bg-slate-900/90 items-center overflow-auto py-3 px-2'
            : ''
        }`}
      >
        <div
          className={`flex-1 flex flex-col min-w-0 min-h-0 ${
            impersonationSession && impersonationSession.viewport !== 'desktop'
              ? `${getViewportContainerWidthClass(impersonationSession.viewport)} bg-[#F4F8FF] rounded-2xl shadow-2xl border-4 border-slate-700 overflow-hidden`
              : 'w-full'
          }`}
        >
        <AppHeader
          storeName={effectiveSettings.storeName}
          storeSubtitle={effectiveSettings.storeSubtitle}
          logoUrl={effectiveSettings.logoUrl}
          showHeaderLogo={platformControl.branding.showLogoIn.header !== false}
          isOwnerSuperAdmin={isEffectiveOwnerSuperAdmin}
          currentUser={currentUser}
          currency={effectiveSettings.currency}
          branches={store.branches}
          activeBranchId={store.activeBranchId}
          globalSearch={globalSearch}
          onChangeGlobalSearch={setGlobalSearch}
          globalSearchResults={globalSearchResults}
          lowStockProducts={lowStockProducts}
          dueChequesAlerts={dueChequesAlerts}
          overdueInstallmentAlerts={overdueInstallmentAlerts}
          alertsOpen={alertsOpen}
          onToggleAlerts={() => setAlertsOpen((v) => !v)}
          onCloseAlerts={() => setAlertsOpen(false)}
          formattedClock={formattedClock}
          formattedDate={formattedDate}
          isOnline={isOnline}
          syncMeta={syncMeta}
          lastSavedAt={store.lastSavedAt}
          darkMode={effectiveDarkMode}
          canAccess={canAccess}
          onGoHome={handleGoHome}
          onSelectNav={handleSelectNav}
          onSelectProductFromSearch={(cat) => {
            if (canAccess('pos', 'view')) {
              setPosCategory(cat);
              handleSelectNav('pos');
            } else if (canAccess('inventory', 'view')) {
              handleSelectNav('inventory');
            } else {
              notify('ليس لديك صلاحية للوصول إلى نقطة البيع أو المخزون', 'error');
            }
          }}
          onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
          onSelectActiveBranch={handleSelectActiveBranch}
          onSelectLowStock={() => {
            setInventoryInitialFilter('low');
            handleSelectNav('inventory');
          }}
          onOpenOnboarding={() => setOnboardingOpen(true)}
          onOpenAppearance={() => setAppearanceModalOpen(true)}
          onToggleDarkMode={handleToggleDarkMode}
          onLockSession={() => setIsSessionLocked(true)}
          onLogout={() => void handleLogout()}
          activeEnv={activeEnv}
          trainingMode={trainingMode}
          onToggleTrainingMode={isOwnerFullAppMode ? undefined : handleToggleTrainingMode}
        />

        {activeAnnouncement && (
          <div
            className={`px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 border-b ${
              platformControl.announcement.tone === 'urgent'
                ? 'bg-rose-700 text-white border-rose-800'
                : platformControl.announcement.tone === 'warning'
                  ? 'bg-amber-600 text-white border-amber-700'
                  : 'bg-sky-700 text-white border-sky-800'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold">
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>{platformControl.announcement.message}</span>
            </div>
            <span className="text-[11px] font-bold opacity-90 tabular-nums">
              ساري حتى {platformControl.announcement.endDate}
            </span>
          </div>
        )}

        {isOwnerSuperAdmin && trustedClockSnapshot.tamperDetected && (
          <div className="bg-rose-700 text-white px-4 lg:px-6 py-1.5 flex items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                تنبيه حماية التوقيت: {trustedClockSnapshot.tamperReason || 'تم رصد تلاعب محتمل في تاريخ/ساعة الجهاز.'}
              </span>
            </div>
          </div>
        )}

        {currentUserOverride?.forcePasswordReset && (
          <div className="bg-amber-50 border-b border-amber-300 px-4 lg:px-6 py-1.5 flex items-center justify-between gap-2 text-xs text-amber-950 shrink-0">
            <div className="flex items-center gap-2 font-bold">
              <KeyRound className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                تطلب إدارة النظام إعادة تعيين/تحديث بيانات الأمان لحسابك عند أقرب وقت.
              </span>
            </div>
          </div>
        )}

        {!isOwnerSuperAdmin &&
          licenseStatus.shouldShowWarningBanner &&
          licenseStatus.formattedBannerMessage &&
          !licenseStatus.isReadOnly && (
            <div
              className={`px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 border-b ${
                licenseStatus.status === 'grace' || licenseStatus.alertLevel === 'daily'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{licenseStatus.formattedBannerMessage}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {platformControl.branding.supportPhone && (
                  <a
                    href={`tel:${platformControl.branding.supportPhone}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200 text-[11px] font-bold hover:bg-white"
                  >
                    <Phone className="w-3 h-3" />
                    <span dir="ltr">{platformControl.branding.supportPhone}</span>
                  </a>
                )}
                {supportWhatsappHref && (
                  <a
                    href={supportWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-[11px] font-extrabold"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>واتساب التجديد</span>
                  </a>
                )}
                {canAccess('settings', 'view') && (
                  <button
                    type="button"
                    onClick={() => handleSelectNav('settings')}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[11px] cursor-pointer"
                  >
                    تفعيل بكود
                  </button>
                )}
              </div>
            </div>
          )}

        {readOnlyBlocked && (
          <div className="bg-rose-700 text-white px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0 shadow-xs">
            <div className="flex items-center gap-2 font-extrabold">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                {licenseStatus.alertMessage ||
                  'النظام في وضع القراءة فقط لانتهاء الاشتراك — جميع بياناتك محفوظة؛ يمكنك الاستعراض وطباعة التقارير وتصدير النسخ الاحتياطية فقط.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {platformControl.branding.supportPhone && (
                <span className="px-2.5 py-1 rounded-lg bg-white/15 font-bold text-[11px]">
                  للتجديد: {platformControl.branding.supportPhone}
                </span>
              )}
              <button
                type="button"
                onClick={handleExportFullBackup}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-[11px] cursor-pointer"
              >
                نسخة احتياطية JSON
              </button>
              {canAccess('settings', 'view') && (
                <button
                  type="button"
                  onClick={() => handleSelectNav('settings')}
                  className="px-3 py-1 rounded-lg bg-white text-rose-700 hover:bg-rose-50 font-extrabold text-[11px] cursor-pointer"
                >
                  تفعيل الاشتراك
                </button>
              )}
            </div>
          </div>
        )}

        {trainingMode && (
          <div className="bg-indigo-600 text-white px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 shadow-xs">
            <div className="flex items-center gap-2 font-extrabold">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>
                وضع التدريب العملي نشط الآن — أي فواتير بيع أو مشتريات أو تعديلات لا تُحفظ ولا تؤثر إطلاقاً على البيانات الحقيقية.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetTrainingSandbox}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] cursor-pointer"
              >
                تصفير التدريب
              </button>
              <button
                type="button"
                onClick={() => handleToggleTrainingMode(false)}
                className="px-3 py-1 rounded-lg bg-white text-indigo-700 hover:bg-indigo-50 font-extrabold text-[11px] cursor-pointer"
              >
                إنهاء التدريب والعودة للبيانات الحقيقية
              </button>
            </div>
          </div>
        )}

        {activeEnv === 'staging' && !trainingMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 shrink-0">
            <div className="flex items-center gap-2 font-extrabold">
              <FlaskConical className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                أنت الآن داخل بيئة التجربة المستقلة (staging_store) — التعديلات هنا معزولة تماماً عن بيئة التشغيل الفعلية.
              </span>
            </div>
            {canAccess('settings', 'edit') && (
              <button
                type="button"
                onClick={() => handleSwitchEnvironment('live')}
                className="text-[11px] font-extrabold text-amber-800 hover:text-amber-950 underline whitespace-nowrap cursor-pointer"
              >
                العودة إلى بيئة التشغيل الفعلية
              </button>
            )}
          </div>
        )}

        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-6 py-1.5 flex items-center justify-between text-xs text-amber-900 shrink-0">
            <div className="flex items-center gap-2 font-bold">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                وضع العمل بدون إنترنت — يتم حفظ جميع الفواتير والعمليات محلياً وستتم المزامنة تلقائياً فور عودة الاتصال.
              </span>
            </div>
            <span className="text-[11px] font-bold text-amber-700 whitespace-nowrap">
              {syncMeta.hasPendingWrites ? 'عمليات قيد الانتظار للمزامنة' : 'جاهز للعمل المحلي'}
            </span>
          </div>
        )}

        {/* Active Workspace Viewport */}
        <TenantCustomizationProvider
          config={activeTenantCustomization}
          role={currentUser?.role}
          isEffectiveOwner={isEffectiveOwnerSuperAdmin}
          globalLockBranding={platformControl.lockedAdminControls.lockBranding}
        >
        <main className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col overflow-hidden">
          {activeScreen === 'home' ? (
            <div key="home" className="flex-1 min-h-0 module-screen-enter">
              <HomeLauncherView
                sections={visibleHomeSections}
                store={brandedStore}
                branchSlice={branchSlice}
                canAccess={canAccess}
                onOpenModule={handleSelectNav}
                onSelectLowStock={() => {
                  setInventoryInitialFilter('low');
                  handleSelectNav('inventory');
                }}
                onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
                newSubscriptionRequestsCount={isOwnerSuperAdmin ? newSubscriptionRequestsCount : 0}
                tileOverrides={isEffectiveOwnerSuperAdmin ? undefined : activeTenantCustomization?.tileOverrides}
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <PageBackBar
                sectionTitle={activeMeta?.sectionTitle}
                pageTitle={activeMeta?.pageTitle || activeScreen}
                onBack={handleGoHome}
              />
              <div
                key={activeScreen}
                className="flex-1 min-h-0 module-screen-enter"
              >
                <AppRouter
                  activeTab={activeScreen}
                  store={brandedStore}
                  branchSlice={branchSlice}
                  cloudUsers={cloudUsers}
                  userInvites={userInvites}
                  currentUser={currentUser}
                  userPermissions={userPermissions}
                  specialPermissions={effectiveSpecialPermissions}
                  tenantSessions={tenantSessions}
                  currentDeviceId={currentDeviceId}
                  storeId={cloudUser?.tenantId || activeStoreId}
                  ownerMaxRememberMeDays={platformControl.securityPolicy.maxRememberMeDays}
                  onUpdateSecuritySettings={handleUpdateSecuritySettings}
                  suppliers={suppliers}
                  globalSearch={globalSearch}
                  posCategory={posCategory}
                  inventoryInitialFilter={inventoryInitialFilter}
                  inventoryOpenNewNonce={inventoryOpenNewNonce}
                  customersInitialTab={customersInitialTab}
                  customersTabNonce={customersTabNonce}
                  settingsFocusSection={settingsFocusSection}
                  appearancePanelProps={appearancePanelProps}
                  languagePanelProps={languagePanelProps}
                  settingsFocusNonce={settingsFocusNonce}
                  pendingAdjustmentStocktakeId={pendingAdjustmentStocktakeId}
                  projectsFilterCustomerId={projectsFilterCustomerId}
                  pendingDeliveryInvoiceId={pendingDeliveryInvoiceId}
                  treasuryBalance={treasuryBalance}
                  hasLocalBackup={Boolean(
                    readLocalStorageStoreState() || readLocalBackupState()
                  )}
                  canAccess={canAccess}
                  onSelectNav={handleSelectNav}
                  onSelectCategoryForPOS={(cat) => {
                    setPosCategory(cat);
                    handleSelectNav('pos');
                  }}
                  onSelectLowStockInventory={() => {
                    setInventoryInitialFilter('low');
                    handleSelectNav('inventory');
                  }}
                  onGoToAdjustmentFromStocktake={(stocktakeId) => {
                    setPendingAdjustmentStocktakeId(stocktakeId);
                    handleSelectNav('stockAdjustments');
                  }}
                  onOpenCustomerProjects={(custId) => {
                    setProjectsFilterCustomerId(custId);
                    handleSelectNav('projects');
                  }}
                  onCreateDeliveryForInvoice={(inv) => {
                    setPendingDeliveryInvoiceId(inv.id);
                    handleSelectNav('deliveries');
                  }}
                  onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
                  onReplayOnboarding={() => setOnboardingOpen(true)}
                  onNotify={notify}
                  onLogAction={appendAuditLog}
                  activeEnv={activeEnv}
                  trainingMode={trainingMode}
                  backupHistory={backupHistory}
                  errorLogs={errorLogs}
                  onSwitchEnvironment={handleSwitchEnvironment}
                  onCreateManualBackup={handleCreateManualBackup}
                  onRestoreBackupSnapshot={handleRestoreBackupSnapshot}
                  onDeleteBackupSnapshot={handleDeleteBackupSnapshot}
                  onClearErrorLogs={handleClearErrorLogs}
                  onToggleTrainingMode={handleToggleTrainingMode}
                  onResetTrainingSandbox={handleResetTrainingSandbox}
                  isOwnerSuperAdmin={isEffectiveOwnerSuperAdmin}
                  platformControl={platformControl}
                  ownerVault={ownerVault}
                  ownerAuditLogs={ownerAuditLogs}
                  licenseStatus={licenseStatus}
                  effectiveLicenseConfig={
                    isEffectiveOwnerSuperAdmin
                      ? platformControl.license
                      : effectiveClientLicense
                  }
                  licenseStatusLoading={
                    !isEffectiveOwnerSuperAdmin && isClientLicenseLoading
                  }
                  licensePlanLabel={
                    isEffectiveOwnerSuperAdmin
                      ? PLAN_LABELS_AR[platformControl.license.plan]
                      : effectiveClientPlanLabel
                  }
                  hasVerifiedClientLicense={
                    isEffectiveOwnerSuperAdmin ? true : hasVerifiedClientLicense
                  }
                  clockState={clockState}
                  trustedNowMs={trustedClockSnapshot.trustedNowMs}
                  platformErrorLogs={platformErrorLogs}
                  onSavePlatformControl={handleSavePlatformControl}
                  onChangeOwnerPassword={handleChangeOwnerPassword}
                  onGenerateActivationCode={handleGenerateActivationCode}
                  onRedeemActivationCode={handleRedeemActivationCode}
                  onClearPlatformErrorLogs={handleClearPlatformErrorLogs}
                  onExportFullBackup={handleExportFullBackup}
                  onImportFullBackup={handleImportFullBackup}
                  onClearDemoData={handleClearDemoData}
                  subscriptionRequests={subscriptionRequests}
                  platformClients={platformClients}
                  marketingSiteConfig={marketingSiteConfig}
                  onUpdateSubscriptionRequest={handleUpdateSubscriptionRequest}
                  onDeleteSubscriptionRequest={handleDeleteSubscriptionRequest}
                  onConvertRequestToClient={handleConvertRequestToClient}
                  onSaveMarketingSiteConfig={handleSaveMarketingSiteConfig}
                  onOpenPublicSite={() => {
                    navigatePublicView('marketing');
                    setPublicSitePreviewOpen(true);
                  }}
                  legalDocuments={legalDocuments}
                  legalAcceptances={legalAcceptances}
                  onSaveLegalDocument={handleSaveLegalDocument}
                  businessProfiles={businessProfiles}
                  tenantAdaptiveState={tenantAdaptiveState}
                  onUpdateTenantAdaptiveState={handleUpdateTenantAdaptiveState}
                  onSaveBusinessProfiles={handleSaveBusinessProfiles}
                  onSelectTenantProfile={handleSelectTenantProfile}
                  onUpdateClientProfile={handleUpdateClientProfile}
                  lifecycleData={lifecycleData}
                  onUpdateLifecycleData={(next) => {
                    setLifecycleData(next);
                    saveLocalLifecycleData(next);
                  }}
                  onExecuteTenantReset={handleExecuteTenantReset}
                  onRestoreTenantBackup={handleRestoreTenantBackup}
                  onAppendOwnerAudit={handleAppendOwnerAudit}
                  onAddDirectClient={handleAddDirectClient}
                  handlers={routerHandlers}
                  requestAlertPrefs={ownerRequestAlertPrefs}
                  onChangeRequestAlertPrefs={handleChangeOwnerRequestAlertPrefs}
                  onTestRequestAlert={handleTestOwnerRequestAlert}
                  requestNavCommand={ownerPanelNavCommand}
                  onClearRequestNavCommand={() => setOwnerPanelNavCommand(null)}
                />
              </div>
            </div>
          )}
        </main>
        </TenantCustomizationProvider>

        {/* Bottom Desktop App Status Bar */}
        <footer className="h-8 bg-white border-t border-blue-100 px-4 lg:px-6 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <div className="flex items-center gap-4">
            <span>
              المستخدم:{' '}
              <strong className="text-slate-700">{currentUser.fullName}</strong> (
              {isOwnerSuperAdmin ? 'إدارة المنصة' : ROLE_DISPLAY_NAMES[currentUser.role]})
            </span>
            {!isOwnerSuperAdmin && activeTenantPerks?.showVipBadge && (
              <span
                data-testid="client-vip-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black"
              >
                <Crown className="w-3 h-3 text-amber-600" />
                <span>VIP</span>
              </span>
            )}
            {false && !isOwnerSuperAdmin && (
              <button
                type="button"
                onClick={() => setClientSubscriptionModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold cursor-pointer"
              >
                <CreditCard className="w-3 h-3" />
                <span>اشتراكي ومدفوعاتي</span>
              </button>
            )}
            <span className="hidden sm:inline text-slate-300">|</span>
            <span className="hidden sm:inline">
              الوردية:{' '}
              <strong className="text-slate-700">{effectiveSettings.shiftName}</strong>
            </span>
            <span className="hidden md:inline text-slate-300">|</span>
            <span className="hidden md:inline">
              قالب الطباعة:{' '}
              <strong className="text-slate-700">
                {activeInvoiceTemplate?.name || 'الافتراضي'} (
                {activeInvoiceTemplate?.paperSize?.toUpperCase() || 'A4'})
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-4 tabular-nums">
            <div
              className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5"
              data-testid="app-zoom-controls"
            >
              <button
                type="button"
                onClick={() => setAppZoom((z) => Math.max(0, z - 5))}
                disabled={appZoom <= 0}
                title="تصغير الأيقونات"
                className="p-0.5 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={appZoom}
                onChange={(e) => setAppZoom(Number(e.target.value))}
                aria-label="حجم أيقونات وعناصر التطبيق"
                className="w-20 h-1.5 accent-blue-600 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setAppZoom((z) => Math.min(150, z + 5))}
                disabled={appZoom >= 150}
                title="تكبير الأيقونات"
                className="p-0.5 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAppZoom(100)}
                title="إعادة ضبط الحجم إلى 100%"
                className="text-[10px] font-extrabold text-slate-700 hover:text-blue-600 min-w-[32px] text-center cursor-pointer"
              >
                {appZoom}%
              </button>
            </div>
            {!isEffectiveOwnerSuperAdmin &&
              activeTenantCustomization?.brandingPermissions?.showPoweredBy !== false && (
                <span
                  data-testid="app-footer-powered-by"
                  className="text-slate-400 font-semibold"
                >
                  مدعوم من {platformControl.branding.storeName || 'المخزن الشامل'}
                </span>
              )}
            {platformControl.branding.footerCopyright && (
              <span className="hidden lg:inline text-slate-400">
                {platformControl.branding.footerCopyright}
              </span>
            )}
            <span className="hidden xl:inline">
              اختصارات الكاشير: [F2] بحث · [F9] تعليق · [F12] دفع وطباعة
            </span>
            <span className="text-emerald-700 font-semibold">
              آخر تحديث سحابي:{' '}
              {formatTimeArabic(store.lastSavedAt)}
            </span>
          </div>
        </footer>
        </div>
      </div>

      {/* Invoice Print Preview Modal */}
      <InvoicePrintModal
        invoice={previewInvoice}
        settings={effectiveSettings}
        allowInvoiceLogo={platformControl.branding.showLogoIn.invoice !== false}
        platformBrandName={platformControl.branding.storeName || 'المخزن الشامل'}
        showPoweredByOverride={
          !isEffectiveOwnerSuperAdmin
            ? activeTenantCustomization?.brandingPermissions?.showPoweredBy !== false
            : undefined
        }
        template={activeInvoiceTemplate}
        templates={store.invoiceTemplates}
        customers={store.customers}
        onNotify={notify}
        onClose={() => setPreviewInvoice(null)}
      />

      {/* Welcome & Onboarding Tour Modal */}
      <OnboardingTourModal
        open={onboardingOpen}
        storeName={effectiveSettings.storeName}
        logoUrl={effectiveSettings.logoUrl}
        userName={currentUser.fullName}
        onClose={handleCloseOnboarding}
        onNavigate={(tab) => handleSelectNav(tab)}
      />

      {/* Idle / Manual Session Lock Modal */}
      <SessionLockModal
        open={isSessionLocked}
        storeName={effectiveSettings.storeName}
        storeSubtitle={effectiveSettings.storeSubtitle}
        logoUrl={effectiveSettings.logoUrl}
        publicBranding={publicBranding}
        userFullName={currentUser.fullName}
        userUsername={cloudUser?.username}
        userEmail={currentUser.email || firebaseEmail || undefined}
        userRole={currentUser.role}
        isDevPreview={isOfflineWorkspace}
        hasPasswordAuth={Boolean(
          !isOfflineWorkspace &&
            auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
        )}
        onReauthenticate={handleReauthenticateSession}
        onReauthenticateWithPassword={async (password) => {
          const res = await reauthenticateWithPasswordOnly(password);
          if (res.ok) setIsSessionLocked(false);
          return res;
        }}
        onSignOut={handleLogout}
      />

      {/* Re-authentication modal for sensitive owner actions */}
      <OwnerReauthModal
        open={reauthModal.open}
        actionTitle={reauthModal.title}
        actionDescription={reauthModal.description}
        onSuccess={() => {
          const cb = reauthModal.onConfirmed;
          setReauthModal({ open: false, title: '', description: '', onConfirmed: null });
          if (cb) void cb();
        }}
        onCancel={() =>
          setReauthModal({ open: false, title: '', description: '', onConfirmed: null })
        }
      />

      {/* Phase 25 & 27: Forced Password Change Gate for Provisioned / Employee Accounts */}
      {!isOwnerSuperAdmin &&
        currentProvisionedAccount &&
        currentProvisionedAccount.active &&
        currentProvisionedAccount.mustChangePassword && (
          <ForcedPasswordChangeModal
            account={currentProvisionedAccount}
            onComplete={async (updated) => {
              const next = await saveProvisionedAccount(updated);
              setLifecycleData(next);
              setCurrentProvisionedAccount(updated);
              notify('تم تحديث كلمة المرور وتفعيل حسابك بنجاح.', 'success');
            }}
            onSignOut={() => void handleLogout()}
          />
        )}
      {!isOwnerSuperAdmin &&
        !currentProvisionedAccount?.mustChangePassword &&
        cloudUser &&
        cloudUser.active &&
        !cloudUser.deleted &&
        cloudUser.mustChangePassword === true && (
          <ForcedPasswordChangeModal
            employee={{
              uid: cloudUser.uid,
              fullName: cloudUser.fullName,
              username: cloudUser.username,
            }}
            onEmployeeComplete={async () => {
              setCloudUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
              notify('تم تغيير كلمة المرور بنجاح. مرحباً بك!', 'success');
            }}
            onSignOut={() => void handleLogout()}
          />
        )}

      {/* Phase 25: Opening Balances Wizard after Yellow Reset or Empty Start */}
      <OpeningBalancesWizardModal
        open={showOpeningBalancesWizard && !isOwnerSuperAdmin}
        storeName={effectiveSettings.storeName}
        onApplyTreasuryOpening={handleUpdateOpeningBalance}
        onNavigate={(tab) => {
          setShowOpeningBalancesWizard(false);
          handleSelectNav(tab);
        }}
        onClose={() => setShowOpeningBalancesWizard(false)}
      />

      {/* Phase 22: Mandatory Electronic Legal Acceptance Gate for Client Admin */}
      <LegalConsentModal
        open={
          !isOwnerSuperAdmin &&
          Boolean(firebaseUid) &&
          currentUser.role === 'admin' &&
          Boolean(cloudUser?.active) &&
          legalAcceptanceCheckedForUid === firebaseUid &&
          needsLegalReacceptance(
            userLatestAcceptance,
            legalDocuments.privacy.currentVersion,
            legalDocuments.terms.currentVersion
          )
        }
        privacyDoc={legalDocuments.privacy}
        termsDoc={legalDocuments.terms}
        userName={currentUser.fullName}
        isReacceptance={Boolean(userLatestAcceptance)}
        onAccept={handleAcceptLegalTerms}
        onLogout={() => void handleLogout()}
      />

      {/* Daily Urgent Subscription Expiry Modal (last 3 days before expiry) */}
      {!isOwnerSuperAdmin &&
        licenseStatus.requiresUrgentDailyModal &&
        urgentModalOpen && (
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-2xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-black text-rose-900">
                    تنبيه عاجل: الاشتراك قارب على الانتهاء
                  </h2>
                  <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                    {licenseStatus.formattedBannerMessage || licenseStatus.alertMessage}
                  </p>
                </div>
              </div>

              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-center justify-between text-xs">
                <span className="font-bold text-rose-900">تاريخ انتهاء الترخيص:</span>
                <span className="font-black text-rose-700 tabular-nums" dir="ltr">
                  {isClientLicenseLoading
                    ? SUBSCRIPTION_LOADING_LABEL_AR
                    : activeTenantStatus?.endDate || effectiveClientLicense.endDate || '—'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {supportWhatsappHref && (
                  <a
                    href={supportWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>تواصل عبر واتساب</span>
                  </a>
                )}
                {canAccess('settings', 'view') && (
                  <button
                    type="button"
                    onClick={() => {
                      dismissUrgentModal();
                      handleSelectNav('settings');
                    }}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    إدخال كود التفعيل
                  </button>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={dismissUrgentModal}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold cursor-pointer"
                >
                  متابعة العمل
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Unsaved Changes / Open POS Invoice Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingExitConfirm)}
        title="تأكيد المغادرة"
        message={
          pendingExitConfirm?.message ||
          'لديك تغييرات غير محفوظة، هل تريد الخروج؟'
        }
        confirmLabel="نعم، خروج للرئيسية"
        cancelLabel="البقاء في الصفحة"
        danger
        onConfirm={() => pendingExitConfirm?.onConfirm()}
        onCancel={() => setPendingExitConfirm(null)}
      />

      {/* Phase 28-A: First-edit confirmation in Owner Setup Mode */}
      <ConfirmModal
        open={setupConfirmOpen}
        title="أنت تعدّل بيانات عميل حقيقي"
        message={`أنت الآن في وضع التجهيز داخل عميل "${impersonationSession?.client.storeName || ''}". سيتم حفظ كل تعديل في قاعدة البيانات الفعلية للعميل وتسجيله في سجل العميل باسم "دعم فني" وفي سجل المالك. هل تريد المتابعة؟`}
        confirmLabel="نعم، متابعة التجهيز"
        cancelLabel="العودة لوضع المعاينة"
        danger
        onConfirm={() => {
          setSetupConfirmOpen(false);
          setImpersonationSession((prev) => {
            if (!prev) return prev;
            const next = { ...prev, confirmedSetupWrite: true, lastActivityMs: Date.now() };
            impersonationRef.current = next;
            return next;
          });
          notify('تم تفعيل التعديل في وضع التجهيز. يمكنك الآن حفظ التعديلات.', 'info');
        }}
        onCancel={() => {
          setSetupConfirmOpen(false);
          handleSwitchImpersonationMode('preview');
        }}
      />
      {/* Phase 34: Safe read-only client subscription & paid-receipts modal */}
      {!isOwnerSuperAdmin && (
        <ClientSubscriptionPaymentsModal
          open={clientSubscriptionModalOpen}
          onClose={() => setClientSubscriptionModalOpen(false)}
          perks={activeTenantPerks}
          fallbackPlanName={effectiveClientPlanLabel}
          fallbackEndDate={
            isClientLicenseLoading || !activeTenantStatus?.endDate
              ? SUBSCRIPTION_LOADING_LABEL_AR
              : activeTenantStatus.endDate
          }
          daysRemaining={
            isClientLicenseLoading || !hasVerifiedClientLicense
              ? null
              : effectiveClientLicense.plan === 'lifetime'
                ? null
                : licenseStatus.daysRemaining
          }
          isLoading={isClientLicenseLoading || !hasVerifiedClientLicense}
          isLifetime={hasVerifiedClientLicense && effectiveClientLicense.plan === 'lifetime'}
        />
      )}

      {/* Phase 45-A: Quick Appearance & Display Modal (accessible from AppHeader user menu for ALL roles) */}
      {appearanceModalOpen && (
        <div
          dir={effectiveI18nPrefs.language === 'en' ? 'ltr' : 'rtl'}
          role="dialog"
          aria-modal="true"
          aria-label={effectiveI18nPrefs.language === 'en' ? 'Appearance & Display' : 'المظهر والعرض'}
          className="fixed inset-0 z-[115] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setAppearanceModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto desktop-scroll rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AppearancePanel
              {...appearancePanelProps}
              variant="modal"
              onClose={() => setAppearanceModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
