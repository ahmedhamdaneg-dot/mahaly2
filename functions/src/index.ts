import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as nodemailer from 'nodemailer';
import PDFDocument from 'pdfkit';

const OWNER_EMAIL = 'ahmed.hamdan.eg@gmail.com';
const DATABASE_ID = (process.env.FIRESTORE_DATABASE_ID || '(default)').trim();
const REGION = 'europe-west1';
const SUBSCRIPTION_ALERT_MAX_PER_MINUTE = 5;
const SUBSCRIPTION_ALERT_WINDOW_MS = 60_000;
const DEFAULT_OWNER_PANEL_URL =
  'https://ais-pre-seoyoncupyoff35bpc7iup-503539140221.europe-west2.run.app';

// Secrets stored ONLY in Google Cloud Secret Manager — never hardcoded in code or UI.
// Configure via: firebase functions:secrets:set SMTP_HOST (etc.)
const SMTP_HOST = defineSecret('SMTP_HOST');
const SMTP_USER = defineSecret('SMTP_USER');
const SMTP_PASS = defineSecret('SMTP_PASS');
const SMTP_FROM = defineSecret('SMTP_FROM');
const SENDGRID_API_KEY = defineSecret('SENDGRID_API_KEY');

const app = getApps().length ? getApp() : initializeApp();
const db = getFirestore(app, DATABASE_ID);

interface OwnerReportSettingsDoc {
  enabled: boolean;
  frequency: 'monthly' | 'weekly' | 'daily';
  dayOfMonth: number;
  dayOfWeek: number;
  hourCairo: number;
  minuteCairo: number;
  timezone: 'Africa/Cairo';
  sections?: Record<string, boolean>;
  secondaryEmail?: string;
  emailProvider: 'trigger_email_extension' | 'smtp_secret' | 'sendgrid_secret';
  instantAlerts?: {
    enabled: boolean;
    overdueDaysThreshold: number;
    notifyOnExpiry: boolean;
    notifyOnLimitPct: number;
  };
}

function getCairoNowParts(date = new Date()): {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
} {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const pick = (t: string) => parts.find((p) => p.type === t)?.value || '0';
  const wkMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year: Number(pick('year')),
    month: Number(pick('month')),
    day: Number(pick('day')),
    weekday: wkMap[pick('weekday')] ?? 0,
    hour: Number(pick('hour')) % 24,
  };
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function verifyOwnerCallable(auth: { token?: Record<string, unknown> } | undefined): void {
  const email = String(auth?.token?.email || '').trim().toLowerCase();
  const verified = auth?.token?.email_verified === true;
  if (!auth || !verified || email !== OWNER_EMAIL) {
    throw new HttpsError(
      'permission-denied',
      'Access denied. This endpoint is restricted strictly to the verified platform owner.'
    );
  }
}

async function generateSummaryPdfBuffer(params: {
  title: string;
  periodStart: string;
  periodEnd: string;
  lines: string[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).text('Al-Makhzan Al-Shamel — Owner SaaS Report', { align: 'left' });
    doc.moveDown(0.3);
    doc.fontSize(11).text(`Period: ${params.periodStart} to ${params.periodEnd}`);
    doc.text(`Generated: ${new Date().toISOString()}`);
    doc.moveDown(0.8);
    doc.fontSize(12).text(params.title);
    doc.moveDown(0.5);
    doc.fontSize(10);
    for (const line of params.lines) {
      doc.text(`• ${line}`);
      doc.moveDown(0.2);
    }
    doc.moveDown(1);
    doc
      .fontSize(9)
      .fillColor('#64748b')
      .text(
        'Confidential owner summary. Contains SaaS subscription metrics only — zero passwords and zero client store sales/profit data.'
      );
    doc.end();
  });
}

async function buildServerReportSnapshot(periodStart: string, periodEnd: string) {
  const clientsSnap = await db.collection('platformClients').get();
  const c360Snap = await db.collection('ownerClient360').get();

  const c360Map = new Map<string, Record<string, any>>();
  c360Snap.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, any>;
    if (data.clientId) c360Map.set(String(data.clientId), data);
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  let totalClients = 0;
  let activeClients = 0;
  let expiredClients = 0;
  let collectedTotal = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  let expiring30Count = 0;

  clientsSnap.forEach((docSnap) => {
    const c = docSnap.data() as Record<string, any>;
    if (c.archived) return;
    totalClients += 1;
    const endDate = String(c.endDate || '').slice(0, 10);
    const isExpired = c.licensePlan !== 'lifetime' && endDate && endDate < todayIso;
    if (c.status === 'suspended' || c.approvalStatus === 'blocked' || isExpired) {
      expiredClients += 1;
    } else {
      activeClients += 1;
      if (c.licensePlan !== 'lifetime' && endDate) {
        const days = Math.floor(
          (new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${todayIso}T00:00:00Z`).getTime()) /
            86400000
        );
        if (days >= 0 && days <= 30) expiring30Count += 1;
      }
    }

    const r = c360Map.get(String(c.id || docSnap.id));
    if (r?.billing) {
      const payments = Array.isArray(r.billing.payments) ? r.billing.payments : [];
      let paid = 0;
      for (const p of payments) {
        const amt = Math.max(0, Number(p.amount) || 0);
        paid += amt;
        const pDate = String(p.date || '').slice(0, 10);
        if (pDate >= periodStart && pDate <= periodEnd) {
          collectedTotal += amt;
        }
      }
      const agreed = Math.max(0, Number(r.billing.agreedPackagePrice) || 0);
      const dueDate = String(r.billing.nextDueDate || '').slice(0, 10);
      const remaining = Math.max(0, agreed - paid);
      if (remaining > 0 && dueDate && dueDate < todayIso) {
        overdueCount += 1;
        overdueTotal += remaining;
      }
    }
  });

  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/></head>
  <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;background:#f1f5f9;padding:24px;color:#0f172a">
    <div style="max-width:680px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e2e8f0;padding:24px">
      <h1 style="margin:0 0 6px;color:#047857;font-size:20px">المخزن الشامل — التقرير الدوري التلقائي</h1>
      <p style="margin:0 0 16px;font-size:12px;color:#475569">الفترة: ${escapeHtml(periodStart)} إلى ${escapeHtml(periodEnd)}</p>
      <p style="background:#ecfdf5;border:1px solid #a7f3d0;padding:12px;border-radius:10px;font-size:13px;font-weight:700">
        إجمالي المحصّل: ${Math.round(collectedTotal).toLocaleString('en-US')} ج.م · متأخرون: ${overdueCount} بإجمالي ${Math.round(overdueTotal).toLocaleString('en-US')} ج.م · ينتهي خلال 30 يوماً: ${expiring30Count}
      </p>
      <ul style="font-size:13px;line-height:1.9">
        <li>إجمالي العملاء: <strong>${totalClients}</strong></li>
        <li>النشطون: <strong>${activeClients}</strong></li>
        <li>المنتهية/الموقوفة: <strong>${expiredClients}</strong></li>
      </ul>
      <p style="font-size:11px;color:#64748b;margin-top:16px">لا يحتوي هذا البريد على أي كلمات مرور أو أرقام مبيعات من داخل متاجر العملاء.</p>
    </div>
  </body></html>`;

  const summaryLines = [
    `Total Clients: ${totalClients} (Active: ${activeClients}, Expired/Suspended: ${expiredClients})`,
    `Collected Revenue (${periodStart}..${periodEnd}): ${Math.round(collectedTotal)} EGP`,
    `Overdue Clients: ${overdueCount} | Total Overdue: ${Math.round(overdueTotal)} EGP`,
    `Expiring within 30 days: ${expiring30Count}`,
  ];

  return {
    totalClients,
    activeClients,
    expiredClients,
    collectedTotal,
    overdueCount,
    overdueTotal,
    expiring30Count,
    html,
    summaryLines,
  };
}

async function dispatchEmail(params: {
  provider: OwnerReportSettingsDoc['emailProvider'];
  recipients: string[];
  subject: string;
  html: string;
  pdfBuffer?: Buffer;
  filename?: string;
}): Promise<{ status: 'success' | 'queued'; detail: string }> {
  const safeRecipients = params.recipients.filter((e) => e && e.includes('@')).slice(0, 5);
  if (safeRecipients.length === 0) {
    throw new Error('No valid email recipients provided.');
  }
  const hasPdf = Boolean(params.pdfBuffer && params.filename);

  if (params.provider === 'trigger_email_extension') {
    await db.collection('mail').add({
      to: safeRecipients,
      message: {
        subject: params.subject,
        html: params.html,
        ...(hasPdf
          ? {
              attachments: [
                {
                  filename: params.filename,
                  content: params.pdfBuffer!.toString('base64'),
                  encoding: 'base64',
                  contentType: 'application/pdf',
                },
              ],
            }
          : {}),
      },
      createdAt: new Date().toISOString(),
    });
    return {
      status: 'queued',
      detail: 'Queued in Firestore mail collection (Firebase Trigger Email extension).',
    };
  }

  if (params.provider === 'sendgrid_secret') {
    const apiKey = SENDGRID_API_KEY.value();
    const fromEmail = SMTP_FROM.value() || OWNER_EMAIL;
    if (!apiKey) throw new Error('SENDGRID_API_KEY secret is not configured.');
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: safeRecipients.map((email) => ({ email })) }],
        from: { email: fromEmail, name: 'المخزن الشامل' },
        subject: params.subject,
        content: [{ type: 'text/html', value: params.html }],
        ...(hasPdf
          ? {
              attachments: [
                {
                  content: params.pdfBuffer!.toString('base64'),
                  filename: params.filename,
                  type: 'application/pdf',
                  disposition: 'attachment',
                },
              ],
            }
          : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`SendGrid responded with HTTP ${res.status}`);
    }
    return { status: 'success', detail: `Sent via SendGrid to ${safeRecipients.join(', ')}` };
  }

  // Default SMTP via Secret Manager
  const host = SMTP_HOST.value();
  const user = SMTP_USER.value();
  const pass = SMTP_PASS.value();
  const from = SMTP_FROM.value() || user || OWNER_EMAIL;
  if (!host || !user || !pass) {
    throw new Error('SMTP secrets (SMTP_HOST/SMTP_USER/SMTP_PASS) are not configured.');
  }
  const transporter = nodemailer.createTransport({
    host,
    port: 465,
    secure: true,
    auth: { user, pass },
  });
  await transporter.sendMail({
    from,
    to: safeRecipients.join(', '),
    subject: params.subject,
    html: params.html,
    ...(hasPdf
      ? {
          attachments: [
            {
              filename: params.filename,
              content: params.pdfBuffer!,
              contentType: 'application/pdf',
            },
          ],
        }
      : {}),
  });
  return { status: 'success', detail: `Sent via SMTP to ${safeRecipients.join(', ')}` };
}

/**
 * Callable endpoint strictly restricted to the verified owner account.
 * Rejects any non-owner or unverified caller immediately with `permission-denied`.
 */
export const sendOwnerReportNow = onCall(
  {
    region: REGION,
    secrets: [SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, SENDGRID_API_KEY],
  },
  async (request) => {
    verifyOwnerCallable(request.auth);

    const data = request.data as {
      reportId?: string;
      periodStart?: string;
      periodEnd?: string;
      title?: string;
      html?: string;
      recipients?: string[];
    };

    const settingsSnap = await db.collection('ownerReportSettings').doc('default').get();
    const settings = settingsSnap.data() as OwnerReportSettingsDoc | undefined;
    const provider = settings?.emailProvider || 'trigger_email_extension';

    const recipients = [OWNER_EMAIL];
    const extra = settings?.secondaryEmail?.trim().toLowerCase();
    if (extra && extra.includes('@') && extra !== OWNER_EMAIL) {
      recipients.push(extra);
    }

    const periodStart = String(data.periodStart || new Date().toISOString().slice(0, 10));
    const periodEnd = String(data.periodEnd || new Date().toISOString().slice(0, 10));
    const title = String(data.title || `تقرير المالك (${periodStart} - ${periodEnd})`).slice(0, 160);
    const snapshot = await buildServerReportSnapshot(periodStart, periodEnd);
    const html = typeof data.html === 'string' && data.html.length > 0 ? data.html : snapshot.html;
    const pdfBuffer = await generateSummaryPdfBuffer({
      title,
      periodStart,
      periodEnd,
      lines: snapshot.summaryLines,
    });

    const logId = `rlog_manual_${Date.now()}`;
    try {
      const dispatch = await dispatchEmail({
        provider,
        recipients,
        subject: `المخزن الشامل — ${title}`,
        html,
        pdfBuffer,
        filename: `almakhzan-report-${periodStart}_${periodEnd}.pdf`,
      });

      await db.collection('ownerReportDeliveryLogs').doc(logId).set({
        id: logId,
        reportId: String(data.reportId || ''),
        periodLabel: `${periodStart} → ${periodEnd}`,
        channel: 'email',
        status: dispatch.status,
        recipients,
        reason: dispatch.detail,
        triggeredBy: OWNER_EMAIL,
        timestamp: new Date().toISOString(),
      });

      await db.collection('ownerAuditLogs').doc(`aud_rpt_${Date.now()}`).set({
        id: `aud_rpt_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: OWNER_EMAIL,
        action: 'owner_report_sent',
        target: title,
        details: `Provider: ${provider} | Status: ${dispatch.status} | Recipients: ${recipients.join(', ')}`,
      });

      return { ok: true, status: dispatch.status, message: dispatch.detail };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown error';
      await db.collection('ownerReportDeliveryLogs').doc(logId).set({
        id: logId,
        reportId: String(data.reportId || ''),
        periodLabel: `${periodStart} → ${periodEnd}`,
        channel: 'email',
        status: 'failed',
        recipients,
        reason: reason.slice(0, 400),
        triggeredBy: OWNER_EMAIL,
        timestamp: new Date().toISOString(),
      });
      throw new HttpsError('internal', reason);
    }
  }
);

/**
 * Hourly Cloud Scheduler check (Africa/Cairo timezone).
 * Fires ONLY on the owner's configured frequency/day/hour, archives snapshot, and dispatches email.
 * Never publicly callable from any browser client.
 */
export const scheduledOwnerReport = onSchedule(
  {
    schedule: '0 * * * *',
    timeZone: 'Africa/Cairo',
    region: REGION,
    secrets: [SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, SENDGRID_API_KEY],
  },
  async () => {
    const settingsSnap = await db.collection('ownerReportSettings').doc('default').get();
    if (!settingsSnap.exists) return;
    const settings = settingsSnap.data() as OwnerReportSettingsDoc;
    if (!settings.enabled) return;

    const nowCairo = getCairoNowParts();
    if (nowCairo.hour !== settings.hourCairo) return;
    if (settings.frequency === 'weekly' && nowCairo.weekday !== settings.dayOfWeek) return;
    if (settings.frequency === 'monthly' && nowCairo.day !== settings.dayOfMonth) return;

    const monthKey = `${nowCairo.year}-${String(nowCairo.month).padStart(2, '0')}`;
    const periodStart = `${monthKey}-01`;
    const periodEnd = new Date(Date.UTC(nowCairo.year, nowCairo.month, 0))
      .toISOString()
      .slice(0, 10);

    const snapshot = await buildServerReportSnapshot(periodStart, periodEnd);
    const pdfBuffer = await generateSummaryPdfBuffer({
      title: `Scheduled Report (${monthKey})`,
      periodStart,
      periodEnd,
      lines: snapshot.summaryLines,
    });

    const recipients = [OWNER_EMAIL];
    if (settings.secondaryEmail && settings.secondaryEmail.includes('@')) {
      recipients.push(settings.secondaryEmail.trim().toLowerCase());
    }

    const logId = `rlog_sched_${Date.now()}`;
    try {
      const dispatch = await dispatchEmail({
        provider: settings.emailProvider || 'trigger_email_extension',
        recipients,
        subject: `المخزن الشامل — التقرير الدوري (${monthKey})`,
        html: snapshot.html,
        pdfBuffer,
        filename: `almakhzan-report-${monthKey}.pdf`,
      });

      await db.collection('ownerReports').doc(`scheduled_${monthKey}_${nowCairo.day}`).set({
        id: `scheduled_${monthKey}_${nowCairo.day}`,
        monthKey,
        label: `التقرير التلقائي (${monthKey})`,
        savedAt: new Date().toISOString(),
        savedBy: 'Cloud Scheduler',
        source: 'scheduled',
        report: {
          id: `scheduled_${monthKey}_${nowCairo.day}`,
          title: `التقرير التلقائي (${monthKey})`,
          preset: 'current_month',
          periodStart,
          periodEnd,
          generatedAt: new Date().toISOString(),
          currency: 'ج.م',
          collectedTotal: snapshot.collectedTotal,
          overdueClientsCount: snapshot.overdueCount,
          totalOverdueAmount: snapshot.overdueTotal,
          expiring30Count: snapshot.expiring30Count,
          clientStats: {
            total: snapshot.totalClients,
            active: snapshot.activeClients,
            expired: snapshot.expiredClients,
          },
        },
      });

      await db.collection('ownerReportDeliveryLogs').doc(logId).set({
        id: logId,
        periodLabel: `${periodStart} → ${periodEnd}`,
        channel: 'scheduler',
        status: dispatch.status,
        recipients,
        reason: dispatch.detail,
        triggeredBy: 'Cloud Scheduler',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Scheduler send failed';
      await db.collection('ownerReportDeliveryLogs').doc(logId).set({
        id: logId,
        periodLabel: `${periodStart} → ${periodEnd}`,
        channel: 'scheduler',
        status: 'failed',
        recipients,
        reason: reason.slice(0, 400),
        triggeredBy: 'Cloud Scheduler',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

function normalizeDigitsForWa(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('20') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length >= 10) return `2${digits}`;
  if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
  return digits;
}

function getSafeOwnerPanelUrl(): string {
  const candidate = String(
    process.env.OWNER_PANEL_URL || process.env.APP_URL || DEFAULT_OWNER_PANEL_URL
  ).trim();
  return candidate.startsWith('https://') ? candidate : DEFAULT_OWNER_PANEL_URL;
}

/**
 * Firestore trigger: sends an instant owner-only email alert whenever a new
 * subscription request document is created from the public landing page.
 *
 * Security & abuse protection:
 * - Strictly delivers ONLY to OWNER_EMAIL (ahmed.hamdan.eg@gmail.com).
 * - Escapes every user-supplied field to prevent HTML/script injection.
 * - Transactional rate limit: max 5 emails per 60 seconds (prevents inbox flooding).
 * - Credentials live exclusively in Secret Manager (SMTP_* / SENDGRID_API_KEY)
 *   or via Firebase "Trigger Email from Firestore" extension (`mail` collection).
 */
export const onSubscriptionRequestCreated = onDocumentCreated(
  {
    document: 'subscriptionRequests/{requestId}',
    database: DATABASE_ID,
    region: REGION,
    secrets: [SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, SENDGRID_API_KEY],
  },
  async (event) => {
    const data = event.data?.data() as Record<string, unknown> | undefined;
    if (!data) return;

    const status = String(data.status || 'new').trim().toLowerCase();
    if (status !== 'new') return;

    const requestId = String(event.params.requestId || data.id || '');
    const nowMs = Date.now();
    const rateRef = db.collection('ownerMeta').doc('subscriptionRequestEmailRateLimit');

    const rateAllowed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(rateRef);
      const curr = snap.exists ? (snap.data() as Record<string, unknown>) : null;
      const windowStartMs = Number(curr?.windowStartMs) || 0;
      const countInWindow = Number(curr?.countInWindow) || 0;

      if (!curr || nowMs - windowStartMs >= SUBSCRIPTION_ALERT_WINDOW_MS) {
        tx.set(rateRef, {
          windowStartMs: nowMs,
          countInWindow: 1,
          updatedAt: new Date(nowMs).toISOString(),
        });
        return true;
      }

      if (countInWindow >= SUBSCRIPTION_ALERT_MAX_PER_MINUTE) {
        return false;
      }

      tx.set(rateRef, {
        windowStartMs,
        countInWindow: countInWindow + 1,
        updatedAt: new Date(nowMs).toISOString(),
      });
      return true;
    });

    if (!rateAllowed) {
      await db.collection('ownerReportDeliveryLogs').doc(`reqalert_rl_${nowMs}`).set({
        id: `reqalert_rl_${nowMs}`,
        reportId: requestId,
        periodLabel: 'subscription_request_alert',
        channel: 'email',
        status: 'rate_limited',
        recipients: [OWNER_EMAIL],
        reason: `Skipped email alert: exceeded max ${SUBSCRIPTION_ALERT_MAX_PER_MINUTE} emails/minute.`,
        triggeredBy: 'Firestore Trigger',
        timestamp: new Date(nowMs).toISOString(),
      });
      return;
    }

    const requestNumber = String(data.requestNumber || requestId).slice(0, 80);
    const storeName = String(data.storeName || 'غير محدد').slice(0, 160);
    const contactName = String(data.contactName || 'غير محدد').slice(0, 160);
    const phone = String(data.phone || 'غير محدد').slice(0, 60);
    const whatsapp = String(data.whatsapp || data.phone || 'غير محدد').slice(0, 60);
    const governorate = String(data.governorate || 'غير محددة').slice(0, 100);
    const activity = String(data.activity || 'غير محدد').slice(0, 160);
    const planName = String(data.planName || 'غير محددة').slice(0, 120);
    const notes = String(data.notes || 'لا توجد ملاحظات').slice(0, 1500);
    const createdAt = String(data.createdAt || new Date(nowMs).toISOString()).slice(0, 60);

    const waDigits = normalizeDigitsForWa(whatsapp);
    const waLink = waDigits ? `https://wa.me/${waDigits}` : '';
    const ownerPanelUrl = getSafeOwnerPanelUrl();

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/></head>
<body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;background:#f1f5f9;padding:24px;color:#0f172a">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#e11d48;color:#ffffff;padding:18px 24px">
      <div style="font-size:12px;opacity:0.9;font-weight:700">المخزن الشامل — تنبيه فوري للمالك</div>
      <h1 style="margin:6px 0 0;font-size:20px">طلب اشتراك جديد: ${escapeHtml(storeName)}</h1>
    </div>
    <div style="padding:22px 24px;font-size:13px;line-height:1.9">
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:6px 0;color:#64748b;width:140px"><strong>رقم الطلب</strong></td><td style="padding:6px 0;font-family:monospace">${escapeHtml(requestNumber)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>اسم المحل</strong></td><td style="padding:6px 0"><strong>${escapeHtml(storeName)}</strong></td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>المسؤول</strong></td><td style="padding:6px 0">${escapeHtml(contactName)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>الهاتف</strong></td><td style="padding:6px 0" dir="ltr" align="right">${escapeHtml(phone)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>الواتساب</strong></td><td style="padding:6px 0" dir="ltr" align="right">${escapeHtml(whatsapp)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>المحافظة</strong></td><td style="padding:6px 0">${escapeHtml(governorate)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>النشاط</strong></td><td style="padding:6px 0">${escapeHtml(activity)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>الباقة</strong></td><td style="padding:6px 0"><strong>${escapeHtml(planName)}</strong></td></tr>
        <tr><td style="padding:6px 0;color:#64748b"><strong>تاريخ الطلب</strong></td><td style="padding:6px 0" dir="ltr" align="right">${escapeHtml(createdAt)}</td></tr>
      </table>
      <div style="margin-top:14px;padding:12px 14px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0">
        <div style="color:#475569;font-size:12px;margin-bottom:4px"><strong>الملاحظات:</strong></div>
        <div style="white-space:pre-wrap">${escapeHtml(notes)}</div>
      </div>
      <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap">
        <a href="${escapeHtml(ownerPanelUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;margin-left:8px">فتح لوحة المالك</a>
        ${waLink ? `<a href="${escapeHtml(waLink)}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px">تواصل واتساب</a>` : ''}
      </div>
      <p style="margin-top:18px;font-size:11px;color:#64748b">
        تم إرسال هذا الإشعار تلقائياً إلى البريد الموثّق للمالك فقط (بحد أقصى ${SUBSCRIPTION_ALERT_MAX_PER_MINUTE} إشعارات في الدقيقة للحماية من الرسائل المزيفة).
      </p>
    </div>
  </div>
</body></html>`;

    const settingsSnap = await db.collection('ownerReportSettings').doc('default').get();
    const settings = settingsSnap.data() as OwnerReportSettingsDoc | undefined;
    const provider = settings?.emailProvider || 'trigger_email_extension';

    const logId = `reqalert_${nowMs}_${requestId.slice(0, 12)}`;
    try {
      const dispatch = await dispatchEmail({
        provider,
        recipients: [OWNER_EMAIL],
        subject: `طلب اشتراك جديد (${requestNumber}): ${storeName} — ${governorate}`,
        html,
      });

      await db.collection('ownerReportDeliveryLogs').doc(logId).set({
        id: logId,
        reportId: requestId,
        periodLabel: `request:${requestNumber}`,
        channel: 'email',
        status: dispatch.status,
        recipients: [OWNER_EMAIL],
        reason: dispatch.detail,
        triggeredBy: 'onSubscriptionRequestCreated',
        timestamp: new Date(nowMs).toISOString(),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Request alert email failed';
      await db.collection('ownerReportDeliveryLogs').doc(logId).set({
        id: logId,
        reportId: requestId,
        periodLabel: `request:${requestNumber}`,
        channel: 'email',
        status: 'failed',
        recipients: [OWNER_EMAIL],
        reason: reason.slice(0, 400),
        triggeredBy: 'onSubscriptionRequestCreated',
        timestamp: new Date(nowMs).toISOString(),
      });
    }
  }
);

/**
 * Hardened Owner-Only Callable: Permanently deletes a tenant client from:
 * 1) Firebase Authentication (all Auth accounts bound to that tenantId + safe matching email)
 *    so the exact same email can register/subscribe again.
 * 2) Firestore: users/{uid}, provisionedAccounts, platformClients/{tenantId},
 *    tenantStatus/{tenantId}, tenantCustomizations/{tenantId}, ownerClient360/{tenantId},
 *    and recursive deletion of stores/{tenantId}.
 *
 * Strictly forbids deleting owner email, owner_store, or main_store.
 */
export const deleteClientAndAuthAccount = onCall(
  {
    region: REGION,
  },
  async (request) => {
    verifyOwnerCallable(request.auth);

    const rawTenantId = String(request.data?.tenantId || '').trim();
    const rawEmail = String(request.data?.email || '').trim().toLowerCase();

    if (
      !rawTenantId ||
      rawTenantId.length > 128 ||
      !/^[a-zA-Z0-9_-]+$/.test(rawTenantId) ||
      rawTenantId === 'owner_store' ||
      rawTenantId === 'main_store'
    ) {
      throw new HttpsError('invalid-argument', 'Invalid tenantId for client deletion.');
    }

    if (rawEmail && rawEmail === OWNER_EMAIL) {
      throw new HttpsError('permission-denied', 'Cannot delete the platform owner account.');
    }

    const adminAuth = getAuth(app);
    const uidsToDelete = new Set<string>();
    const emailsToCheck = new Set<string>();
    if (rawEmail && rawEmail.includes('@')) {
      emailsToCheck.add(rawEmail);
    }

    let deletedFirestoreCount = 0;
    const deletedAuthUsers: string[] = [];
    const failedAuthEmails: string[] = [];

    // 1) Collect all /users docs belonging strictly to this tenantId
    const usersSnap = await db.collection('users').where('tenantId', '==', rawTenantId).get();
    const userDocRefsToDelete: FirebaseFirestore.DocumentReference[] = [];
    for (const userDoc of usersSnap.docs) {
      const data = userDoc.data() as Record<string, unknown>;
      const docEmail = String(data.email || '').trim().toLowerCase();
      if (docEmail === OWNER_EMAIL) {
        continue;
      }
      uidsToDelete.add(userDoc.id);
      if (docEmail && docEmail.includes('@')) {
        emailsToCheck.add(docEmail);
      }
      userDocRefsToDelete.push(userDoc.ref);
    }

    // 2) Collect all /provisionedAccounts docs belonging to this tenantId
    const provSnap = await db
      .collection('provisionedAccounts')
      .where('tenantId', '==', rawTenantId)
      .get();
    const provRefsToDelete: FirebaseFirestore.DocumentReference[] = [];
    for (const provDoc of provSnap.docs) {
      const data = provDoc.data() as Record<string, unknown>;
      const docEmail = String(data.email || '').trim().toLowerCase();
      if (docEmail === OWNER_EMAIL) {
        continue;
      }
      if (docEmail && docEmail.includes('@')) {
        emailsToCheck.add(docEmail);
      }
      provRefsToDelete.push(provDoc.ref);
    }

    // 3) Check Auth by email only if account is NOT owner and NOT linked to another tenant
    for (const email of emailsToCheck) {
      if (email === OWNER_EMAIL) continue;
      try {
        const userRecord = await adminAuth.getUserByEmail(email);
        const recEmail = String(userRecord.email || '').trim().toLowerCase();
        if (recEmail === OWNER_EMAIL) continue;
        const userProfile = await db.collection('users').doc(userRecord.uid).get();
        if (userProfile.exists) {
          const profTenant = String(userProfile.data()?.tenantId || '').trim();
          if (profTenant && profTenant !== rawTenantId) {
            // Protect accounts belonging to another tenant
            continue;
          }
          userDocRefsToDelete.push(userProfile.ref);
        }
        uidsToDelete.add(userRecord.uid);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code !== 'auth/user-not-found') {
          failedAuthEmails.push(email);
        }
      }
    }

    // 4) Delete Firebase Auth users (frees their emails for future re-registration)
    for (const uid of uidsToDelete) {
      try {
        const rec = await adminAuth.getUser(uid);
        if (String(rec.email || '').trim().toLowerCase() === OWNER_EMAIL) {
          continue;
        }
        await adminAuth.deleteUser(uid);
        deletedAuthUsers.push(rec.email || uid);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code !== 'auth/user-not-found') {
          failedAuthEmails.push(uid);
        }
      }
    }

    // 5) Delete Firestore docs (users, provisionedAccounts, client metadata, recursive store)
    const uniqueRefs = new Map<string, FirebaseFirestore.DocumentReference>();
    for (const r of [...userDocRefsToDelete, ...provRefsToDelete]) {
      uniqueRefs.set(r.path, r);
    }
    const directPaths = [
      `platformClients/${rawTenantId}`,
      `tenantStatus/${rawTenantId}`,
      `tenantCustomizations/${rawTenantId}`,
      `ownerClient360/${rawTenantId}`,
    ];
    for (const p of directPaths) {
      const ref = db.doc(p);
      uniqueRefs.set(ref.path, ref);
    }

    for (const ref of uniqueRefs.values()) {
      await ref.delete().catch(() => undefined);
      deletedFirestoreCount += 1;
    }

    await db.recursiveDelete(db.collection('stores').doc(rawTenantId)).catch(() => undefined);
    deletedFirestoreCount += 1;

    return {
      ok: true,
      tenantId: rawTenantId,
      deletedAuthUsers,
      deletedAuthCount: deletedAuthUsers.length,
      deletedFirestoreCount,
      failedAuthEmails,
    };
  }
);

/**
 * Hardened Owner-Only Callable: Sets or resets a client user's password directly
 * in Firebase Authentication and revokes refresh tokens so old sessions sign out.
 * - Strictly restricted to verified platform owner (`OWNER_EMAIL`).
 * - Blocks modifying owner account or system workspaces (`owner_store`, `main_store`).
 * - Enforces tenant isolation against `/users/{uid}` before mutating an Auth user.
 * - Never stores or logs the plaintext password anywhere.
 */
export const setClientUserPassword = onCall(
  {
    region: REGION,
  },
  async (request) => {
    verifyOwnerCallable(request.auth);

    const rawTenantId = String(request.data?.tenantId || '').trim();
    const rawEmail = String(request.data?.email || '').trim().toLowerCase();
    const rawTargetUid = String(request.data?.targetUid || '').trim();
    const rawFullName = String(request.data?.fullName || '').trim().slice(0, 120);
    const rawRole = String(request.data?.role || 'admin').trim();
    const newPassword = String(request.data?.newPassword || '');
    const mustChangePassword = Boolean(request.data?.mustChangePassword);

    if (
      !rawTenantId ||
      rawTenantId.length > 128 ||
      !/^[a-zA-Z0-9_-]+$/.test(rawTenantId) ||
      rawTenantId === 'owner_store' ||
      rawTenantId === 'main_store'
    ) {
      throw new HttpsError('invalid-argument', 'Invalid tenantId.');
    }

    if (!rawEmail || !rawEmail.includes('@') || rawEmail.length > 200) {
      throw new HttpsError('invalid-argument', 'Valid client email is required.');
    }

    if (rawEmail === OWNER_EMAIL) {
      throw new HttpsError(
        'permission-denied',
        'Cannot reset the platform owner password via this endpoint.'
      );
    }

    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new HttpsError('invalid-argument', 'Password must be between 6 and 128 characters.');
    }

    const safeRole = ['admin', 'accountant', 'cashier', 'warehouse'].includes(rawRole)
      ? rawRole
      : 'admin';

    const adminAuth = getAuth(app);
    let targetRecord: import('firebase-admin/auth').UserRecord | null = null;

    if (rawTargetUid && /^[a-zA-Z0-9_-]{1,128}$/.test(rawTargetUid)) {
      try {
        const byUid = await adminAuth.getUser(rawTargetUid);
        if (String(byUid.email || '').trim().toLowerCase() === OWNER_EMAIL) {
          throw new HttpsError('permission-denied', 'Cannot modify the platform owner account.');
        }
        targetRecord = byUid;
      } catch (err: unknown) {
        if (err instanceof HttpsError) throw err;
        const code = (err as { code?: string })?.code || '';
        if (code !== 'auth/user-not-found') {
          throw new HttpsError('internal', 'Failed to look up target user.');
        }
      }
    }

    if (!targetRecord) {
      try {
        const byEmail = await adminAuth.getUserByEmail(rawEmail);
        if (String(byEmail.email || '').trim().toLowerCase() === OWNER_EMAIL) {
          throw new HttpsError('permission-denied', 'Cannot modify the platform owner account.');
        }
        targetRecord = byEmail;
      } catch (err: unknown) {
        if (err instanceof HttpsError) throw err;
        const code = (err as { code?: string })?.code || '';
        if (code !== 'auth/user-not-found') {
          throw new HttpsError('internal', 'Failed to look up user by email.');
        }
      }
    }

    const nowIso = new Date().toISOString();

    if (targetRecord) {
      const userDocRef = db.collection('users').doc(targetRecord.uid);
      const userDoc = await userDocRef.get();
      if (userDoc.exists) {
        const existingTenant = String(userDoc.data()?.tenantId || '').trim();
        if (existingTenant && existingTenant !== rawTenantId) {
          throw new HttpsError(
            'permission-denied',
            'This email belongs to a different client workspace.'
          );
        }
      }

      await adminAuth.updateUser(targetRecord.uid, { password: newPassword });
      await adminAuth.revokeRefreshTokens(targetRecord.uid);

      if (userDoc.exists) {
        await userDocRef.update({
          mustChangePassword,
          sessionRevokedBefore: nowIso,
          updatedAt: new Date(),
        });
      }

      return {
        ok: true,
        action: 'updated',
        uid: targetRecord.uid,
        email: targetRecord.email || rawEmail,
      };
    }

    // Account does not exist in Firebase Auth yet — create it bound to this tenant
    const created = await adminAuth.createUser({
      email: rawEmail,
      password: newPassword,
      displayName: rawFullName || rawEmail.split('@')[0] || 'مدير المتجر',
      disabled: false,
    });

    await db.collection('users').doc(created.uid).set({
      uid: created.uid,
      email: rawEmail,
      fullName: rawFullName || rawEmail.split('@')[0] || 'مدير المتجر',
      role: safeRole,
      active: true,
      tenantId: rawTenantId,
      provisionedByOwner: true,
      mustChangePassword,
      createdByUid: request.auth?.uid || '',
      createdAtIso: nowIso,
      lastLoginAt: nowIso,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return {
      ok: true,
      action: 'created',
      uid: created.uid,
      email: rawEmail,
    };
  }
);

/**
 * Hardened Owner-Only Callable: Permanently deletes a single non-owner user
 * from Firebase Authentication and `/users/{uid}` so the email can be reused.
 * Never deletes the verified platform owner account or the caller's own UID.
 */
export const deleteCloudUserAndAuth = onCall(
  {
    region: REGION,
  },
  async (request) => {
    verifyOwnerCallable(request.auth);

    const targetUid = String(request.data?.uid || '').trim();
    const targetEmail = String(request.data?.email || '').trim().toLowerCase();

    if (!targetUid || targetUid.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(targetUid)) {
      throw new HttpsError('invalid-argument', 'Invalid user UID.');
    }
    if (targetUid === request.auth?.uid) {
      throw new HttpsError('permission-denied', 'Cannot delete your own owner account.');
    }
    if (targetEmail && targetEmail === OWNER_EMAIL) {
      throw new HttpsError('permission-denied', 'Cannot delete the platform owner account.');
    }

    const adminAuth = getAuth(app);
    const userDocRef = db.collection('users').doc(targetUid);
    const userDoc = await userDocRef.get();
    let emailToLookup = targetEmail;
    if (userDoc.exists) {
      const docEmail = String(userDoc.data()?.email || '').trim().toLowerCase();
      if (docEmail === OWNER_EMAIL) {
        throw new HttpsError('permission-denied', 'Cannot delete the platform owner account.');
      }
      if (!emailToLookup && docEmail && docEmail.includes('@')) {
        emailToLookup = docEmail;
      }
    }

    let authDeleted = false;
    let deletedByUid = false;
    try {
      const rec = await adminAuth.getUser(targetUid);
      if (String(rec.email || '').trim().toLowerCase() === OWNER_EMAIL) {
        throw new HttpsError('permission-denied', 'Cannot delete the platform owner account.');
      }
      await adminAuth.deleteUser(targetUid);
      authDeleted = true;
      deletedByUid = true;
    } catch (err: unknown) {
      if (err instanceof HttpsError) throw err;
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/user-not-found') {
        throw new HttpsError('internal', 'Failed to delete Firebase Auth user.');
      }
    }

    // Fallback: if Firestore UID differed from Auth UID, safely remove the matching Auth email
    // only if it is not the owner, not the caller, and not owned by another active /users doc.
    if (!deletedByUid && emailToLookup && emailToLookup.includes('@') && emailToLookup !== OWNER_EMAIL) {
      try {
        const byEmail = await adminAuth.getUserByEmail(emailToLookup);
        const recEmail = String(byEmail.email || '').trim().toLowerCase();
        if (recEmail === OWNER_EMAIL || byEmail.uid === request.auth?.uid) {
          throw new HttpsError('permission-denied', 'Cannot delete the platform owner account.');
        }
        const otherUserDoc = await db.collection('users').doc(byEmail.uid).get();
        if (otherUserDoc.exists && byEmail.uid !== targetUid) {
          // Another active user profile owns this email — do not delete it automatically.
          authDeleted = false;
        } else {
          await adminAuth.deleteUser(byEmail.uid);
          authDeleted = true;
        }
      } catch (err: unknown) {
        if (err instanceof HttpsError) throw err;
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/user-not-found') {
          authDeleted = true;
        } else {
          throw new HttpsError('internal', 'Failed to delete Firebase Auth user by email.');
        }
      }
    } else if (!deletedByUid && !emailToLookup) {
      authDeleted = true;
    }

    if (userDoc.exists) {
      await userDocRef.delete();
    }

    return {
      ok: true,
      uid: targetUid,
      authDeleted,
    };
  }
);

/**
 * A store admin permanently removes an employee of their own store
 * from Firebase Authentication and `/users/{uid}`.
 */
export const deleteTenantEmployee = onCall({ region: REGION }, async (request) => {
  const callerUid = request.auth?.uid;
  if (!callerUid) throw new HttpsError('unauthenticated', 'Sign in required.');

  const targetUid = String(request.data?.uid || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid) || targetUid === callerUid) {
    throw new HttpsError('invalid-argument', 'Invalid user UID.');
  }

  const caller = (await db.collection('users').doc(callerUid).get()).data();
  if (!caller || caller.role !== 'admin' || caller.active !== true || caller.deleted === true) {
    throw new HttpsError('permission-denied', 'Store admin only.');
  }

  const targetRef = db.collection('users').doc(targetUid);
  const target = (await targetRef.get()).data();
  if (
    !target ||
    (target.tenantId || 'main_store') !== (caller.tenantId || 'main_store') ||
    target.provisionedByOwner === true ||
    String(target.email || '').toLowerCase() === OWNER_EMAIL
  ) {
    throw new HttpsError('permission-denied', 'This account cannot be deleted here.');
  }

  try {
    await getAuth(app).deleteUser(targetUid);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code !== 'auth/user-not-found') {
      throw new HttpsError('internal', 'Failed to delete Firebase Auth user.');
    }
  }
  await targetRef.delete();
  return { ok: true };
});
