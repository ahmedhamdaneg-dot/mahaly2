import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { auth, db } from '../firebase';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import {
  DEFAULT_REPORT_SCHEDULE_SETTINGS,
  OwnerArchivedReport,
  OwnerInstantAlert,
  OwnerReportData,
  OwnerReportDeliveryLog,
  OwnerReportScheduleSettings,
} from '../types/ownerReports';
import { buildOwnerReportHtml } from '../utils/ownerReports';
import { OWNER_EMAIL } from '../config/ownerConfig';

const LOCAL_ARCHIVE_KEY = 'almakhzan_owner_reports_archive_v1';
const LOCAL_SETTINGS_KEY = 'almakhzan_owner_report_settings_v1';
const LOCAL_LOGS_KEY = 'almakhzan_owner_report_logs_v1';
const LOCAL_ALERTS_KEY = 'almakhzan_owner_instant_alerts_v1';
const SETTINGS_DOC_ID = 'default';

function safeId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

function hasBootstrapOwnerAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalReportSettings(): OwnerReportScheduleSettings {
  const stored = readLocal<Partial<OwnerReportScheduleSettings> | null>(
    LOCAL_SETTINGS_KEY,
    null
  );
  if (!stored) return DEFAULT_REPORT_SCHEDULE_SETTINGS;
  return {
    ...DEFAULT_REPORT_SCHEDULE_SETTINGS,
    ...stored,
    sections: {
      ...DEFAULT_REPORT_SCHEDULE_SETTINGS.sections,
      ...(stored.sections || {}),
    },
    instantAlerts: {
      ...DEFAULT_REPORT_SCHEDULE_SETTINGS.instantAlerts,
      ...(stored.instantAlerts || {}),
    },
  };
}

export async function loadOwnerReportSettings(): Promise<OwnerReportScheduleSettings> {
  const local = loadLocalReportSettings();
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const snap = await getDoc(doc(db, 'ownerReportSettings', SETTINGS_DOC_ID));
    if (snap.exists()) {
      const merged: OwnerReportScheduleSettings = {
        ...DEFAULT_REPORT_SCHEDULE_SETTINGS,
        ...(snap.data() as Partial<OwnerReportScheduleSettings>),
        sections: {
          ...DEFAULT_REPORT_SCHEDULE_SETTINGS.sections,
          ...((snap.data() as Partial<OwnerReportScheduleSettings>).sections || {}),
        },
        instantAlerts: {
          ...DEFAULT_REPORT_SCHEDULE_SETTINGS.instantAlerts,
          ...((snap.data() as Partial<OwnerReportScheduleSettings>).instantAlerts || {}),
        },
      };
      writeLocal(LOCAL_SETTINGS_KEY, merged);
      return merged;
    }
  } catch {
    // fallback to local mirror when offline or rules pending
  }
  return local;
}

export async function saveOwnerReportSettings(
  next: OwnerReportScheduleSettings
): Promise<OwnerReportScheduleSettings> {
  const payload: OwnerReportScheduleSettings = {
    ...next,
    secondaryEmail: (next.secondaryEmail || '').trim().slice(0, 160),
    ownerWhatsappPhone: (next.ownerWhatsappPhone || '').trim().slice(0, 32),
    dayOfMonth: Math.max(1, Math.min(28, Number(next.dayOfMonth) || 1)),
    dayOfWeek: Math.max(0, Math.min(6, Number(next.dayOfWeek) || 0)),
    hourCairo: Math.max(0, Math.min(23, Number(next.hourCairo) || 9)),
    minuteCairo: Math.max(0, Math.min(59, Number(next.minuteCairo) || 0)),
    timezone: 'Africa/Cairo',
    updatedAt: new Date().toISOString(),
    updatedBy: (next.updatedBy || 'المالك').slice(0, 120),
  };
  writeLocal(LOCAL_SETTINGS_KEY, payload);
  if (hasBootstrapOwnerAuth()) {
    try {
      await setDoc(doc(db, 'ownerReportSettings', SETTINGS_DOC_ID), payload);
    } catch {
      // keep local mirror
    }
  }
  return payload;
}

export async function loadOwnerReportsArchive(): Promise<OwnerArchivedReport[]> {
  const local = readLocal<OwnerArchivedReport[]>(LOCAL_ARCHIVE_KEY, []);
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const q = query(
      collection(db, 'ownerReports'),
      orderBy('savedAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    const cloud: OwnerArchivedReport[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as OwnerArchivedReport;
      if (data && data.id && data.report) {
        cloud.push(data);
      }
    });
    const mergedMap = new Map<string, OwnerArchivedReport>();
    for (const item of [...cloud, ...local]) {
      if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
    }
    const merged = Array.from(mergedMap.values())
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      .slice(0, 60);
    writeLocal(LOCAL_ARCHIVE_KEY, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function saveOwnerReportToArchive(
  report: OwnerReportData,
  options?: { source?: 'manual' | 'scheduled'; savedBy?: string; customLabel?: string }
): Promise<OwnerArchivedReport> {
  const monthKey = report.periodStart.slice(0, 7);
  const archiveId = safeId(
    options?.source === 'scheduled'
      ? `monthly_${monthKey}`
      : `rpt_${monthKey}_${Date.now()}`
  );
  const entry: OwnerArchivedReport = {
    id: archiveId,
    monthKey,
    label: (options?.customLabel || report.title).slice(0, 160),
    savedAt: new Date().toISOString(),
    savedBy: (options?.savedBy || 'المالك').slice(0, 120),
    source: options?.source || 'manual',
    report: {
      ...report,
      id: archiveId,
      // Keep archived docs compact for Firestore (<1MB)
      profitabilityRows: report.profitabilityRows.slice(0, 200),
      overdueClients: report.overdueClients.slice(0, 200),
      expiringSoon: report.expiringSoon.slice(0, 200),
      expiredOrLocked: report.expiredOrLocked.slice(0, 200),
      usageAlerts: report.usageAlerts.slice(0, 200),
    },
  };

  const local = readLocal<OwnerArchivedReport[]>(LOCAL_ARCHIVE_KEY, []);
  const nextLocal = [entry, ...local.filter((i) => i.id !== entry.id)].slice(0, 60);
  writeLocal(LOCAL_ARCHIVE_KEY, nextLocal);

  if (hasBootstrapOwnerAuth()) {
    try {
      await setDoc(doc(db, 'ownerReports', archiveId), entry);
    } catch {
      // keep local copy
    }
  }
  return entry;
}

export async function deleteOwnerArchivedReport(id: string): Promise<void> {
  const cleanId = safeId(id);
  const local = readLocal<OwnerArchivedReport[]>(LOCAL_ARCHIVE_KEY, []);
  writeLocal(
    LOCAL_ARCHIVE_KEY,
    local.filter((i) => i.id !== cleanId)
  );
  if (hasBootstrapOwnerAuth()) {
    try {
      await deleteDoc(doc(db, 'ownerReports', cleanId));
    } catch {
      // ignore offline
    }
  }
}

export async function loadOwnerReportDeliveryLogs(): Promise<OwnerReportDeliveryLog[]> {
  const local = readLocal<OwnerReportDeliveryLog[]>(LOCAL_LOGS_KEY, []);
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const q = query(
      collection(db, 'ownerReportDeliveryLogs'),
      orderBy('timestamp', 'desc'),
      limit(80)
    );
    const snap = await getDocs(q);
    const cloud: OwnerReportDeliveryLog[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as OwnerReportDeliveryLog;
      if (data && data.id) cloud.push(data);
    });
    const map = new Map<string, OwnerReportDeliveryLog>();
    for (const item of [...cloud, ...local]) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    const merged = Array.from(map.values())
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 80);
    writeLocal(LOCAL_LOGS_KEY, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function appendOwnerReportDeliveryLog(
  entry: Omit<OwnerReportDeliveryLog, 'id' | 'timestamp'>
): Promise<OwnerReportDeliveryLog> {
  const log: OwnerReportDeliveryLog = {
    ...entry,
    id: safeId(`rlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    timestamp: new Date().toISOString(),
    periodLabel: (entry.periodLabel || '').slice(0, 140),
    reason: (entry.reason || '').slice(0, 400),
    triggeredBy: (entry.triggeredBy || 'المالك').slice(0, 120),
    recipients: (entry.recipients || []).slice(0, 5),
  };
  const local = readLocal<OwnerReportDeliveryLog[]>(LOCAL_LOGS_KEY, []);
  writeLocal(LOCAL_LOGS_KEY, [log, ...local].slice(0, 80));
  if (hasBootstrapOwnerAuth()) {
    try {
      await setDoc(doc(db, 'ownerReportDeliveryLogs', log.id), log);
    } catch {
      // keep local mirror
    }
  }
  return log;
}

export async function loadOwnerInstantAlerts(): Promise<OwnerInstantAlert[]> {
  const local = readLocal<OwnerInstantAlert[]>(LOCAL_ALERTS_KEY, []);
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const q = query(
      collection(db, 'ownerAlerts'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    const cloud: OwnerInstantAlert[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as OwnerInstantAlert;
      if (data && data.id) cloud.push(data);
    });
    if (cloud.length === 0) return local;
    writeLocal(LOCAL_ALERTS_KEY, cloud);
    return cloud;
  } catch {
    return local;
  }
}

export async function saveOwnerInstantAlerts(
  alerts: OwnerInstantAlert[]
): Promise<void> {
  const trimmed = alerts.slice(0, 100);
  writeLocal(LOCAL_ALERTS_KEY, trimmed);
  if (!hasBootstrapOwnerAuth()) return;
  try {
    // Sync only up to 20 most recent changes per run to conserve write quota
    for (const alert of trimmed.slice(0, 20)) {
      await setDoc(doc(db, 'ownerAlerts', safeId(alert.id)), alert);
    }
  } catch {
    // keep local mirror
  }
}

/**
 * Triggers server-side Cloud Function `sendOwnerReportNow`.
 * Falls back gracefully with clear Arabic guidance when Functions are not yet deployed (Spark/unconfigured Blaze).
 */
export async function triggerServerSendOwnerReportNow(params: {
  report: OwnerReportData;
  settings: OwnerReportScheduleSettings;
}): Promise<{ ok: boolean; status: 'success' | 'queued' | 'failed'; message: string; recipients: string[] }> {
  const recipients = [OWNER_EMAIL];
  if (params.settings.secondaryEmail && params.settings.secondaryEmail.includes('@')) {
    recipients.push(params.settings.secondaryEmail.trim().toLowerCase());
  }

  if (!hasBootstrapOwnerAuth()) {
    return {
      ok: false,
      status: 'failed',
      recipients,
      message: 'مرفوض: يتطلب حساب المالك الموثّق فقط.',
    };
  }

  try {
    const functions = getFunctions(undefined, 'europe-west1');
    const callable = httpsCallable<
      {
        reportId: string;
        periodStart: string;
        periodEnd: string;
        html: string;
        title: string;
        recipients: string[];
      },
      { ok: boolean; status?: 'success' | 'queued'; message?: string }
    >(functions, 'sendOwnerReportNow');

    const html = buildOwnerReportHtml(params.report, params.settings.sections);
    const res = await callable({
      reportId: params.report.id,
      periodStart: params.report.periodStart,
      periodEnd: params.report.periodEnd,
      title: params.report.title,
      html,
      recipients,
    });

    const ok = Boolean(res.data?.ok);
    const status = res.data?.status || (ok ? 'success' : 'failed');
    return {
      ok,
      status,
      recipients,
      message:
        res.data?.message ||
        (ok
          ? `تم إرسال التقرير إلى ${recipients.join('، ')}`
          : 'تعذر إرسال التقرير من السيرفر.'),
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    return {
      ok: false,
      status: 'failed',
      recipients,
      message:
        rawMsg.includes('not-found') ||
        rawMsg.includes('internal') ||
        rawMsg.includes('CORS') ||
        rawMsg.includes('Failed to fetch')
          ? 'دالة الإرسال السحابية غير منشورة بعد على Blaze. يمكنك حفظ التقرير في الأرشيف أو تصديره PDF/إرساله عبر واتساب الآن، أو نشر الدوال حسب دليل الإعداد.'
          : `فشل الإرسال السحابي: ${rawMsg.slice(0, 180)}`,
    };
  }
}
