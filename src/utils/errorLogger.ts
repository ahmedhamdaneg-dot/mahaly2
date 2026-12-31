import { NavTab } from '../types/store';
import {
  APP_VERSION,
  AppEnvironment,
  getActiveEnvironment,
  getActiveStoreId,
  getEnvironmentLabel,
} from './appEnvironment';
import { translateErrorToArabic } from './errorMessages';

export type ErrorLogSource =
  | 'error_boundary'
  | 'window_error'
  | 'unhandled_rejection'
  | 'cloud_sync'
  | 'app_action';

export interface AppErrorLogEntry {
  id: string;
  timestamp: string;
  page: string;
  tabId?: NavTab;
  userName: string;
  userRole?: string;
  message: string;
  rawDetails?: string;
  source: ErrorLogSource;
  env: AppEnvironment;
}

const ERROR_LOG_STORAGE_KEY = 'almakhzan_error_log_v1';
const MAX_ERROR_LOGS = 100;
export const ERROR_LOGGED_EVENT = 'almakhzan:error-logged';

function getScopedErrorLogKey(): string {
  const tid = (getActiveStoreId() || 'default')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  return `${ERROR_LOG_STORAGE_KEY}__t_${tid}`;
}

interface LoggerRuntimeContext {
  page: string;
  tabId?: NavTab;
  userName: string;
  userRole?: string;
  env: AppEnvironment;
}

let runtimeContext: LoggerRuntimeContext = {
  page: 'النظام العام',
  userName: 'زائر / غير مسجل',
  env: getActiveEnvironment(),
};

let listenersInstalled = false;

export function setErrorLoggerContext(
  partial: Partial<LoggerRuntimeContext>
): void {
  runtimeContext = {
    ...runtimeContext,
    ...partial,
  };
}

export function getErrorLoggerContext(): LoggerRuntimeContext {
  return { ...runtimeContext };
}

export function listAppErrorLogs(): AppErrorLogEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getScopedErrorLogKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AppErrorLogEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.message === 'string')
    );
  } catch {
    return [];
  }
}

function saveAppErrorLogs(entries: AppErrorLogEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  const key = getScopedErrorLogKey();
  try {
    localStorage.setItem(key, JSON.stringify(entries.slice(0, MAX_ERROR_LOGS)));
  } catch {
    // fallback: keep last 25 entries if storage is tight
    try {
      localStorage.setItem(key, JSON.stringify(entries.slice(0, 25)));
    } catch {
      // ignore storage failure
    }
  }
}

export function clearAppErrorLogs(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getScopedErrorLogKey());
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ERROR_LOGGED_EVENT));
  }
}

function extractRawErrorText(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    return error.stack ? `${error.message}\n${error.stack}` : error.message;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error ?? '');
  }
}

export function logAppError(params: {
  error: unknown;
  source?: ErrorLogSource;
  page?: string;
  tabId?: NavTab;
  userName?: string;
  userRole?: string;
  rawDetails?: string;
}): AppErrorLogEntry {
  const rawMessage =
    params.error instanceof Error
      ? params.error.message
      : typeof params.error === 'string'
        ? params.error
        : extractRawErrorText(params.error);

  const friendly = translateErrorToArabic(rawMessage);
  const rawCombined =
    params.rawDetails ||
    (params.error instanceof Error ? extractRawErrorText(params.error) : rawMessage);

  const entry: AppErrorLogEntry = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    page: params.page || runtimeContext.page || 'النظام العام',
    tabId: params.tabId || runtimeContext.tabId,
    userName: params.userName || runtimeContext.userName || 'غير محدد',
    userRole: params.userRole || runtimeContext.userRole,
    message: friendly,
    rawDetails: rawCombined ? rawCombined.slice(0, 1200) : undefined,
    source: params.source || 'app_action',
    env: runtimeContext.env || getActiveEnvironment(),
  };

  const existing = listAppErrorLogs();
  saveAppErrorLogs([entry, ...existing]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ERROR_LOGGED_EVENT, { detail: entry }));
  }
  return entry;
}

function isIgnorableNoise(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('resizeobserver loop') ||
    lower.includes('websocket') ||
    lower.includes('hmr')
  );
}

export function installGlobalErrorListeners(): void {
  if (typeof window === 'undefined' || listenersInstalled) return;
  listenersInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event.message || (event.error instanceof Error ? event.error.message : '');
    if (!msg || isIgnorableNoise(msg)) return;
    logAppError({
      error: event.error || msg,
      source: 'window_error',
      rawDetails: event.filename
        ? `${msg} (${event.filename}:${event.lineno}:${event.colno})`
        : msg,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
    if (msg && isIgnorableNoise(msg)) return;
    if (msg === 'OFFLINE_FALLBACK') return;
    logAppError({
      error: reason || 'Unhandled Promise Rejection',
      source: 'unhandled_rejection',
    });
  });
}

export function buildDiagnosticReportText(params: {
  friendlyMessage: string;
  rawError?: string;
  path?: string | null;
  componentStack?: string;
}): string {
  const ctx = getErrorLoggerContext();
  const payload = {
    app: 'المخزن الشامل',
    version: APP_VERSION,
    environment: getEnvironmentLabel(ctx.env),
    timestamp: new Date().toISOString(),
    page: ctx.page,
    tabId: ctx.tabId || null,
    user: ctx.userName,
    role: ctx.userRole || null,
    friendlyMessage: params.friendlyMessage,
    rawError: params.rawError || null,
    firestorePath: params.path || null,
    componentStack: params.componentStack ? params.componentStack.slice(0, 600) : null,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
  };

  return [
    '=== تقرير خطأ تطبيق المخزن الشامل ===',
    `الإصدار: v${payload.version} | البيئة: ${payload.environment}`,
    `الوقت: ${payload.timestamp}`,
    `الصفحة: ${payload.page}`,
    `المستخدم: ${payload.user}${payload.role ? ` (${payload.role})` : ''}`,
    `الرسالة: ${payload.friendlyMessage}`,
    payload.firestorePath ? `المسار السحابي: ${payload.firestorePath}` : '',
    payload.rawError ? `التفاصيل التقنية:\n${payload.rawError}` : '',
    '',
    'JSON:',
    JSON.stringify(payload, null, 2),
  ]
    .filter(Boolean)
    .join('\n');
}
