import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  BellRing,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Lock,
  Mail,
  MessageCircle,
  Printer,
  RefreshCw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { OWNER_EMAIL } from '../config/ownerConfig';
import {
  loadAllOwnerClient360,
  loadLocalFirebasePricing,
} from '../services/client360Sync';
import {
  appendOwnerReportDeliveryLog,
  deleteOwnerArchivedReport,
  loadOwnerInstantAlerts,
  loadOwnerReportDeliveryLogs,
  loadOwnerReportsArchive,
  loadOwnerReportSettings,
  saveOwnerInstantAlerts,
  saveOwnerReportSettings,
  saveOwnerReportToArchive,
  triggerServerSendOwnerReportNow,
} from '../services/ownerReportsSync';
import { Client360Record, CLIENT_TIER_META } from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import {
  DEFAULT_REPORT_SCHEDULE_SETTINGS,
  OverdueClientRow,
  OwnerArchivedReport,
  OwnerInstantAlert,
  OwnerReportData,
  OwnerReportDeliveryLog,
  OwnerReportScheduleSettings,
  REPORT_SECTION_META,
  ReportFrequency,
  ReportPeriodPreset,
  ReportSectionKey,
} from '../types/ownerReports';
import {
  buildOverdueReminderText,
  buildOwnerReport,
  buildOwnerReportHtml,
  buildOwnerWhatsAppSummaryText,
  buildOwnerWhatsAppUrl,
  evaluateInstantOwnerAlerts,
  exportOwnerReportToExcel,
} from '../utils/ownerReports';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';

interface OwnerReportsTabProps {
  clients: SaaSClientRecord[];
  trustedNowMs: number;
  defaultSupportPhone?: string;
  onBack: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onAppendOwnerAudit?: (action: string, target: string, details: string) => Promise<void>;
}

type ReportsSubTab = 'report' | 'archive' | 'schedule' | 'alerts';

const WEEKDAY_LABELS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const FREQUENCY_LABELS: Record<ReportFrequency, string> = {
  monthly: 'شهري',
  weekly: 'أسبوعي',
  daily: 'يومي',
};

export const OwnerReportsTab: React.FC<OwnerReportsTabProps> = ({
  clients,
  trustedNowMs,
  defaultSupportPhone,
  onBack,
  onNotify,
  onAppendOwnerAudit,
}) => {
  const [subTab, setSubTab] = useState<ReportsSubTab>('report');
  const [preset, setPreset] = useState<ReportPeriodPreset>('current_month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(trustedNowMs);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() =>
    new Date(trustedNowMs).toISOString().slice(0, 10)
  );

  const [recordsMap, setRecordsMap] = useState<Record<string, Client360Record>>({});
  const [archive, setArchive] = useState<OwnerArchivedReport[]>([]);
  const [viewedArchived, setViewedArchived] = useState<OwnerArchivedReport | null>(null);
  const [settings, setSettings] = useState<OwnerReportScheduleSettings>(
    DEFAULT_REPORT_SCHEDULE_SETTINGS
  );
  const [deliveryLogs, setDeliveryLogs] = useState<OwnerReportDeliveryLog[]>([]);
  const [alerts, setAlerts] = useState<OwnerInstantAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingArchive, setSavingArchive] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);

  // Editable WhatsApp reminder modal
  const [reminderTarget, setReminderTarget] = useState<OverdueClientRow | null>(null);
  const [reminderMessage, setReminderMessage] = useState('');
  const [showWaApiNote, setShowWaApiNote] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const printFrameRef = useRef<HTMLIFrameElement | null>(null);
  const firebasePricing = useMemo(() => loadLocalFirebasePricing(), []);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [c360, arch, sett, logs, storedAlerts] = await Promise.all([
          loadAllOwnerClient360(),
          loadOwnerReportsArchive(),
          loadOwnerReportSettings(),
          loadOwnerReportDeliveryLogs(),
          loadOwnerInstantAlerts(),
        ]);
        if (!active) return;
        setRecordsMap(c360);
        setArchive(arch);
        setSettings({
          ...sett,
          ownerWhatsappPhone: sett.ownerWhatsappPhone || defaultSupportPhone || '',
        });
        setDeliveryLogs(logs);
        setAlerts(storedAlerts);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [defaultSupportPhone]);

  const liveReport = useMemo<OwnerReportData>(
    () =>
      buildOwnerReport({
        clients,
        recordsMap,
        preset,
        customStart,
        customEnd,
        trustedNowMs,
        firebasePricing,
      }),
    [clients, recordsMap, preset, customStart, customEnd, trustedNowMs, firebasePricing]
  );

  const activeReport = viewedArchived ? viewedArchived.report : liveReport;

  // Evaluate instant alerts without spamming writes
  const computedInstantAlerts = useMemo(
    () => evaluateInstantOwnerAlerts(liveReport, settings, trustedNowMs),
    [liveReport, settings, trustedNowMs]
  );

  const mergedAlerts = useMemo(() => {
    const ackMap = new Map(alerts.map((a) => [a.id, a.acknowledged]));
    return computedInstantAlerts.map((a) => ({
      ...a,
      acknowledged: ackMap.get(a.id) ?? false,
    }));
  }, [computedInstantAlerts, alerts]);

  const unreadAlertsCount = mergedAlerts.filter((a) => !a.acknowledged).length;

  const ownerWaSummaryText = useMemo(
    () => buildOwnerWhatsAppSummaryText(activeReport),
    [activeReport]
  );
  const ownerWaHref = useMemo(
    () => buildOwnerWhatsAppUrl(settings.ownerWhatsappPhone || defaultSupportPhone, ownerWaSummaryText),
    [settings.ownerWhatsappPhone, defaultSupportPhone, ownerWaSummaryText]
  );

  const reportHtml = useMemo(
    () => buildOwnerReportHtml(activeReport, settings.sections),
    [activeReport, settings.sections]
  );

  const handleSaveToArchive = async () => {
    setSavingArchive(true);
    try {
      const saved = await saveOwnerReportToArchive(activeReport, {
        source: 'manual',
        savedBy: OWNER_EMAIL,
      });
      setArchive((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)]);
      const log = await appendOwnerReportDeliveryLog({
        reportId: saved.id,
        periodLabel: `${activeReport.periodStart} → ${activeReport.periodEnd}`,
        channel: 'archive',
        status: 'success',
        reason: 'حفظ يدوي في أرشيف تقارير المالك',
        triggeredBy: OWNER_EMAIL,
      });
      setDeliveryLogs((prev) => [log, ...prev]);
      if (onAppendOwnerAudit) {
        await onAppendOwnerAudit(
          'حفظ تقرير في الأرشيف',
          saved.label,
          `الفترة ${activeReport.periodStart} إلى ${activeReport.periodEnd}`
        );
      }
      onNotify('تم حفظ التقرير في الأرشيف بنجاح.', 'success');
    } finally {
      setSavingArchive(false);
    }
  };

  const handleDeleteArchive = async (item: OwnerArchivedReport) => {
    await deleteOwnerArchivedReport(item.id);
    setArchive((prev) => prev.filter((i) => i.id !== item.id));
    if (viewedArchived?.id === item.id) setViewedArchived(null);
    if (onAppendOwnerAudit) {
      await onAppendOwnerAudit('حذف تقرير مؤرشف', item.label, item.monthKey);
    }
    onNotify('تم حذف التقرير من الأرشيف.', 'info');
  };

  const handlePrintPdf = () => {
    const iframe = printFrameRef.current;
    if (iframe?.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      return;
    }
    setShowPdfPreview(true);
  };

  const handleDownloadHtmlReport = () => {
    const blob = new Blob([reportHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `almakhzan-owner-report-${activeReport.periodStart}_${activeReport.periodEnd}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('تم تنزيل نسخة التقرير HTML/PDF الجاهزة للطباعة.', 'success');
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const saved = await saveOwnerReportSettings({
        ...settings,
        updatedBy: OWNER_EMAIL,
      });
      setSettings(saved);
      if (onAppendOwnerAudit) {
        await onAppendOwnerAudit(
          'تحديث إعدادات التقرير الدوري',
          saved.enabled ? FREQUENCY_LABELS[saved.frequency] : 'موقوف',
          `التوقيت: ${saved.hourCairo}:00 بتوقيت القاهرة · اليوم: ${saved.frequency === 'monthly' ? saved.dayOfMonth : WEEKDAY_LABELS[saved.dayOfWeek]}`
        );
      }
      onNotify('تم حفظ إعدادات التقرير الدوري والتنبيهات.', 'success');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSendReportNow = async () => {
    setSendingNow(true);
    try {
      const res = await triggerServerSendOwnerReportNow({
        report: activeReport,
        settings,
      });
      const log = await appendOwnerReportDeliveryLog({
        reportId: activeReport.id,
        periodLabel: `${activeReport.periodStart} → ${activeReport.periodEnd}`,
        channel: 'email',
        status: res.status,
        recipients: res.recipients,
        reason: res.message,
        triggeredBy: OWNER_EMAIL,
      });
      setDeliveryLogs((prev) => [log, ...prev]);
      if (onAppendOwnerAudit) {
        await onAppendOwnerAudit(
          'إرسال تقرير المالك الآن',
          activeReport.title,
          `الحالة: ${res.status} — ${res.message}`
        );
      }
      onNotify(res.message, res.ok ? 'success' : 'info');
    } finally {
      setSendingNow(false);
    }
  };

  const handleAcknowledgeAllAlerts = async () => {
    const next = mergedAlerts.map((a) => ({ ...a, acknowledged: true }));
    setAlerts(next);
    await saveOwnerInstantAlerts(next);
    onNotify('تم تعليم جميع التنبيهات كمقروءة.', 'success');
  };

  const handleAcknowledgeOne = async (alertId: string) => {
    const next = mergedAlerts.map((a) =>
      a.id === alertId ? { ...a, acknowledged: true } : a
    );
    setAlerts(next);
    await saveOwnerInstantAlerts(next);
  };

  const openReminderModal = (row: OverdueClientRow) => {
    setReminderTarget(row);
    setReminderMessage(buildOverdueReminderText(row, activeReport.currency));
  };

  const showSection = (k: ReportSectionKey) => settings.sections[k] !== false;

  const sectionKeys = Object.keys(REPORT_SECTION_META) as ReportSectionKey[];

  return (
    <div dir="rtl" className="space-y-4 text-xs">
      {/* Hidden iframe for safe print-to-PDF without popups */}
      <iframe
        ref={printFrameRef}
        srcDoc={reportHtml}
        title="طباعة تقرير المالك"
        className="hidden"
      />

      {/* Top Header Bar with Green Back Button */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer shadow-sm"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-600" />
              <span>تقارير المالك والاشتراكات</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              بيانات اشتراكات المنصة فقط — لا يعرض أي مبيعات أو أرباح من داخل متاجر العملاء
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('report')}
            className={`px-3 py-2 rounded-xl font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'report'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>التقرير</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('archive')}
            className={`px-3 py-2 rounded-xl font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'archive'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>الأرشيف ({archive.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            className={`px-3 py-2 rounded-xl font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'schedule'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>التقرير الدوري والإرسال</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('alerts')}
            className={`px-3 py-2 rounded-xl font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'alerts'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>التنبيهات</span>
            {unreadAlertsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-600 text-white font-black tabular-nums">
                {unreadAlertsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {loading && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-slate-500 font-bold flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>جارٍ تحميل بيانات التقارير والمدفوعات...</span>
        </div>
      )}

      {/* SUBTAB 1: LIVE OR ARCHIVED REPORT */}
      {!loading && subTab === 'report' && (
        <div className="space-y-4">
          {viewedArchived && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200 font-bold">
              <span>
                تعرض الآن تقريراً مؤرشفاً: <strong>{viewedArchived.label}</strong> (حُفظ في{' '}
                {formatDateTimeArabic(viewedArchived.savedAt)})
              </span>
              <button
                type="button"
                onClick={() => setViewedArchived(null)}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold cursor-pointer"
              >
                العودة للتقرير المباشر
              </button>
            </div>
          )}

          {/* Period & Export Controls */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['current_month', 'previous_month', 'custom'] as ReportPeriodPreset[]).map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setViewedArchived(null);
                      setPreset(p);
                    }}
                    className={`px-3 py-1.5 rounded-xl font-extrabold cursor-pointer border ${
                      preset === p && !viewedArchived
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-transparent'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {p === 'current_month'
                      ? 'الشهر الحالي'
                      : p === 'previous_month'
                        ? 'الشهر السابق'
                        : 'فترة مخصصة'}
                  </button>
                )
              )}
              {preset === 'custom' && !viewedArchived && (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  />
                  <span className="text-slate-400">إلى</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>تصدير PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPdfPreview(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-extrabold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>معاينة الإيميل</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportOwnerReportToExcel(activeReport);
                  onNotify('تم تصدير ملف Excel بنجاح.', 'success');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                disabled={savingArchive}
                onClick={() => void handleSaveToArchive()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{savingArchive ? 'جارٍ الحفظ...' : 'حفظ بالأرشيف'}</span>
              </button>
              <a
                href={ownerWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-extrabold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>إرسال لواتساب</span>
              </a>
              <button
                type="button"
                disabled={sendingNow}
                onClick={() => void handleSendReportNow()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingNow ? 'جارٍ الإرسال...' : 'أرسل التقرير الآن'}</span>
              </button>
            </div>
          </div>

          {/* Executive Summary Sentence */}
          {showSection('summary') && (
            <div className="bg-gradient-to-l from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 mb-1">
                  الملخص التنفيذي — {activeReport.title}
                </div>
                <p className="text-sm font-black text-slate-900 dark:text-white leading-relaxed">
                  {activeReport.summaryText}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWaApiNote((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
                <span>wa.me مقابل API الرسمي</span>
              </button>
            </div>
          )}

          {showWaApiNote && (
            <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-[11px] space-y-1.5 text-slate-700 dark:text-slate-200 leading-relaxed">
              <div className="font-black text-slate-900 dark:text-white">
                الفرق بين الإرسال الحالي (wa.me) والإرسال الآلي عبر WhatsApp Business API:
              </div>
              <p>
                • <strong>الحالي (wa.me):</strong> مجاني تماماً، لا يحتاج موافقة ميتا أو توثيق شركة، يفتح المحادثة بالنص الجاهز وتضغط "إرسال" بنفسك.
              </p>
              <p>
                • <strong>WhatsApp Business API:</strong> إرسال آلي كامل دون تدخّل، لكنه يتطلب توثيق نشاط تجاري في Meta Business، رقم هاتف مخصص، قوالب رسائل معتمدة مسبقاً، وتكلفة تقريبية لكل محادثة (نحو 0.01–0.06 دولار/محادثة حسب الدولة والفئة، إضافة لرسوم مزوّد الخدمة مثل Twilio أو Meta Cloud API).
              </p>
            </div>
          )}

          {/* KPI Cards */}
          {showSection('revenue') && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-500">المحصّل في الفترة</div>
                <div className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatNumber(activeReport.collectedTotal)} {activeReport.currency}
                </div>
                <div className="mt-1 text-[11px] font-bold flex items-center gap-1">
                  {activeReport.revenueChangePercent === null ? (
                    <span className="text-emerald-600">فترة جديدة</span>
                  ) : activeReport.revenueChangePercent >= 0 ? (
                    <span className="text-emerald-600 inline-flex items-center gap-0.5">
                      <TrendingUp className="w-3.5 h-3.5" />+{activeReport.revenueChangePercent}% عن السابقة
                    </span>
                  ) : (
                    <span className="text-rose-600 inline-flex items-center gap-0.5">
                      <TrendingDown className="w-3.5 h-3.5" />{activeReport.revenueChangePercent}% عن السابقة
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-500">MRR الشهري التقديري</div>
                <div className="mt-1 text-xl font-black text-blue-700 dark:text-blue-400 tabular-nums">
                  {formatNumber(activeReport.estimatedMrr)} {activeReport.currency}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {activeReport.paymentsCount} دفعة مسجلة
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-800/70 p-4">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">المتأخرون في السداد</div>
                <div className="mt-1 text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums">
                  {formatNumber(activeReport.totalOverdueAmount)} {activeReport.currency}
                </div>
                <div className="mt-1 text-[11px] font-bold text-rose-600">
                  {activeReport.overdueClients.length} عميل متأخر
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-800/70 p-4">
                <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">ينتهي خلال 30 يوماً</div>
                <div className="mt-1 text-xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
                  {activeReport.expiringSoon.length} اشتراك
                </div>
                <div className="mt-1 text-[11px] font-bold text-slate-500 tabular-nums">
                  متوقع: {formatNumber(activeReport.expectedRenewalTotal)} {activeReport.currency}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-500">صافي الربح بعد Firebase</div>
                <div
                  className={`mt-1 text-xl font-black tabular-nums ${
                    activeReport.totalMonthlyProfitEgp >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {formatNumber(activeReport.totalMonthlyProfitEgp)} {activeReport.currency}
                </div>
                <div className="mt-1 text-[11px] font-bold text-slate-500">
                  هامش {activeReport.overallMarginPercent}% · تكلفة {activeReport.totalMonthlyFirebaseCostEgp.toFixed(1)} ج.م
                </div>
              </div>
            </div>
          )}

          {/* Revenue Breakdown by Plan & Payment Method */}
          {showSection('revenue') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  توزيع الإيرادات حسب الباقة
                </h3>
                {activeReport.revenueByPlan.length === 0 ? (
                  <p className="text-slate-400 py-3">لا توجد دفعات في هذه الفترة.</p>
                ) : (
                  <div className="space-y-2.5">
                    {activeReport.revenueByPlan.map((item) => (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{item.label} ({item.count})</span>
                          <span className="tabular-nums">
                            {formatNumber(item.amount)} {activeReport.currency} ({item.percent}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${Math.min(100, item.percent)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  توزيع الإيرادات حسب طريقة الدفع
                </h3>
                {activeReport.revenueByMethod.length === 0 ? (
                  <p className="text-slate-400 py-3">لا توجد دفعات في هذه الفترة.</p>
                ) : (
                  <div className="space-y-2.5">
                    {activeReport.revenueByMethod.map((item) => (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{item.label} ({item.count})</span>
                          <span className="tabular-nums">
                            {formatNumber(item.amount)} {activeReport.currency} ({item.percent}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full"
                            style={{ width: `${Math.min(100, item.percent)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Overdue Clients */}
          {showSection('overdue') && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/60 overflow-hidden">
              <div className="px-4 py-3 bg-rose-50/70 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900/60 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-rose-900 dark:text-rose-200">
                  المتأخرون في السداد ({activeReport.overdueClients.length}) — الإجمالي:{' '}
                  {formatNumber(activeReport.totalOverdueAmount)} {activeReport.currency}
                </h3>
              </div>
              {activeReport.overdueClients.length === 0 ? (
                <div className="p-5 text-center text-emerald-700 font-bold">
                  ممتاز! لا يوجد عملاء متأخرون في السداد حالياً.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="p-3 font-bold">العميل</th>
                        <th className="p-3 font-bold">الباقة</th>
                        <th className="p-3 font-bold">المتبقي عليه</th>
                        <th className="p-3 font-bold">التأخير</th>
                        <th className="p-3 font-bold">آخر دفعة</th>
                        <th className="p-3 font-bold">تذكير</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeReport.overdueClients.map((row) => (
                        <tr key={row.clientId}>
                          <td className="p-3 font-black text-slate-900 dark:text-white">
                            {row.storeName}
                            <div className="text-[10px] font-bold text-slate-500">
                              {row.contactName}
                            </div>
                          </td>
                          <td className="p-3">{row.planName}</td>
                          <td className="p-3 font-black text-rose-700 dark:text-rose-400 tabular-nums">
                            {formatNumber(row.remainingDue)} {activeReport.currency}
                          </td>
                          <td className="p-3 font-bold text-rose-600 tabular-nums">
                            {row.overdueDays} يوم
                          </td>
                          <td className="p-3 tabular-nums">
                            {row.lastPaymentDate
                              ? `${row.lastPaymentDate} (${formatNumber(row.lastPaymentAmount)})`
                              : 'لم يدفع بعد'}
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => openReminderModal(row)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>تذكير واتساب</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Expiring Soon & Expired/Locked */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {showSection('expiring') && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 overflow-hidden">
                <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/60 font-black text-amber-900 dark:text-amber-200 text-sm">
                  قريبو انتهاء الاشتراك خلال 30 يوماً ({activeReport.expiringSoon.length})
                </div>
                {activeReport.expiringSoon.length === 0 ? (
                  <p className="p-4 text-slate-400">لا توجد اشتراكات تنتهي خلال 30 يوماً.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right">
                      <thead className="bg-slate-50 dark:bg-slate-800">
                        <tr>
                          <th className="p-2.5">العميل</th>
                          <th className="p-2.5">الانتهاء</th>
                          <th className="p-2.5">المتبقي</th>
                          <th className="p-2.5">تجديد متوقع</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeReport.expiringSoon.map((c) => (
                          <tr key={c.clientId}>
                            <td className="p-2.5 font-bold">{c.storeName}</td>
                            <td className="p-2.5 tabular-nums">{c.endDate}</td>
                            <td className="p-2.5 font-black text-amber-700 tabular-nums">
                              {c.daysRemaining} يوم
                            </td>
                            <td className="p-2.5 tabular-nums font-bold">
                              {formatNumber(c.expectedRenewalAmount)} {activeReport.currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {showSection('expired') && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-black text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-600" />
                  <span>المنتهية والمقفولة ({activeReport.expiredOrLocked.length})</span>
                </div>
                {activeReport.expiredOrLocked.length === 0 ? (
                  <p className="p-4 text-slate-400">لا توجد اشتراكات منتهية أو مقفولة.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeReport.expiredOrLocked.map((c) => (
                      <div key={c.clientId} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{c.storeName}</div>
                          <div className="text-[11px] text-slate-500">{c.reason}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                          {c.status === 'expired'
                            ? 'منتهٍ'
                            : c.status === 'blocked'
                              ? 'محظور'
                              : 'موقوف'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Client Lifecycle Stats */}
          {showSection('clients') && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
              <h3 className="text-sm font-black mb-3 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <span>إحصاءات العملاء والاعتماد</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-center">
                {[
                  { label: 'الإجمالي', val: activeReport.clientStats.total, cls: 'text-slate-900 dark:text-white' },
                  { label: 'نشط', val: activeReport.clientStats.active, cls: 'text-emerald-700 dark:text-emerald-400' },
                  { label: 'جدد بالفترة', val: activeReport.clientStats.newInPeriod, cls: 'text-blue-700 dark:text-blue-400' },
                  { label: 'مجددون', val: activeReport.clientStats.renewedInPeriod, cls: 'text-indigo-700 dark:text-indigo-400' },
                  { label: 'موقوف/محظور', val: activeReport.clientStats.churnedOrSuspended, cls: 'text-rose-700 dark:text-rose-400' },
                  { label: 'معتمدون', val: activeReport.clientStats.approved, cls: 'text-emerald-700 dark:text-emerald-400' },
                  { label: 'بانتظار الاعتماد', val: activeReport.clientStats.pendingApproval, cls: 'text-amber-700 dark:text-amber-400' },
                  { label: 'VIP', val: activeReport.clientStats.vipCount, cls: 'text-amber-600 dark:text-amber-300' },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="text-[10px] font-bold text-slate-500">{k.label}</div>
                    <div className={`text-lg font-black tabular-nums ${k.cls}`}>{k.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Usage Alerts */}
          {showSection('usage') && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between font-black text-sm">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>تنبيهات الاستهلاك وعدم النشاط ({activeReport.usageAlerts.length})</span>
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  100%+: {activeReport.limitExceededCount} · 80%+: {activeReport.limitNearCount} · غير نشط 14+ يوم: {activeReport.inactive14dCount}
                </span>
              </div>
              {activeReport.usageAlerts.length === 0 ? (
                <p className="p-4 text-slate-400">جميع العملاء ضمن حدودهم ونشطون بشكل طبيعي.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeReport.usageAlerts.map((u, idx) => (
                    <div
                      key={`${u.clientId}-${u.alertKind}-${idx}`}
                      className="p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-black text-slate-900 dark:text-white">{u.storeName}</span>
                        <span className="mx-2 text-slate-300">|</span>
                        <span className="text-slate-600 dark:text-slate-300">{u.detail}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          u.alertKind === 'limit_100'
                            ? 'bg-rose-100 text-rose-800'
                            : u.alertKind === 'limit_80'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-orange-100 text-orange-900'
                        }`}
                      >
                        {u.alertKind === 'limit_100'
                          ? 'تجاوز 100%'
                          : u.alertKind === 'limit_80'
                            ? 'تجاوز 80%'
                            : 'غير نشط 14+ يوم'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Profitability vs Firebase Cost */}
          {showSection('profitability') && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 font-black text-sm">
                <span>هامش الربح الشهري مقابل تكلفة Firebase التقديرية</span>
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  إيراد: {formatNumber(activeReport.totalMonthlyRevenueEgp)} · تكلفة: {activeReport.totalMonthlyFirebaseCostEgp.toFixed(2)} · صافي: {formatNumber(activeReport.totalMonthlyProfitEgp)} {activeReport.currency} ({activeReport.overallMarginPercent}%)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="p-3">العميل</th>
                      <th className="p-3">الباقة</th>
                      <th className="p-3">إيراد شهري</th>
                      <th className="p-3">تكلفة Firebase</th>
                      <th className="p-3">صافي الربح</th>
                      <th className="p-3">الهامش</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeReport.profitabilityRows.map((r) => (
                      <tr key={r.clientId}>
                        <td className="p-3 font-bold">{r.storeName}</td>
                        <td className="p-3">{r.planName}</td>
                        <td className="p-3 tabular-nums">{formatNumber(r.monthlyRevenueEgp)}</td>
                        <td className="p-3 tabular-nums text-slate-600">{r.monthlyFirebaseCostEgp.toFixed(2)}</td>
                        <td
                          className={`p-3 tabular-nums font-black ${
                            r.monthlyProfitEgp >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700'
                          }`}
                        >
                          {r.monthlyProfitEgp.toFixed(2)} {activeReport.currency}
                        </td>
                        <td className="p-3 tabular-nums font-bold">{r.marginPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Top 5 & VIP */}
          {showSection('top_vip') && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-sm font-black">أعلى 5 عملاء إيراداً</h3>
                {activeReport.topByRevenue.map((c, idx) => (
                  <div key={c.clientId} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span className="font-bold">{idx + 1}. {c.storeName}</span>
                    <span className="font-black text-emerald-700 tabular-nums">
                      {formatNumber(c.periodPaid)} {activeReport.currency}
                    </span>
                  </div>
                ))}
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-sm font-black">أعلى 5 عملاء استخداماً</h3>
                {activeReport.topByUsage.map((c, idx) => (
                  <div key={c.clientId} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span className="font-bold">{idx + 1}. {c.storeName}</span>
                    <span className="font-bold text-blue-700 tabular-nums">
                      {c.monthlyInvoices} فاتورة · {c.estimatedDbMb} MB
                    </span>
                  </div>
                ))}
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 p-4 space-y-2.5">
                <h3 className="text-sm font-black flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <Crown className="w-4 h-4" />
                  <span>عملاء VIP ({activeReport.vipClients.length})</span>
                </h3>
                {activeReport.vipClients.length === 0 ? (
                  <p className="text-slate-400">لا يوجد عملاء مصنفون VIP حالياً.</p>
                ) : (
                  activeReport.vipClients.map((c) => (
                    <div key={c.clientId} className="flex items-center justify-between py-1.5 border-b border-amber-100 dark:border-slate-800 last:border-0">
                      <span className="font-black">{c.storeName}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${CLIENT_TIER_META[c.tier].badgeCls}`}>
                        صحة {c.healthScore}/100
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: ARCHIVE */}
      {!loading && subTab === 'archive' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-black text-sm flex items-center justify-between">
            <span>أرشيف التقارير المحفوظة ({archive.length})</span>
            <button
              type="button"
              onClick={() => void handleSaveToArchive()}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
            >
              + حفظ التقرير الحالي الآن
            </button>
          </div>
          {archive.length === 0 ? (
            <div className="p-8 text-center text-slate-400 font-bold">
              لا توجد تقارير مؤرشفة بعد. اضغط "حفظ بالأرشيف" لحفظ تقرير أي شهر والرجوع إليه لاحقاً.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {archive.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{item.label}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {item.source === 'scheduled' ? 'تلقائي' : 'يدوي'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      الفترة: {item.report.periodStart} → {item.report.periodEnd} · المحصّل:{' '}
                      {formatNumber(item.report.collectedTotal)} {item.report.currency} · حُفظ:{' '}
                      {formatDateTimeArabic(item.savedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setViewedArchived(item);
                        setSubTab('report');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      فتح التقرير
                    </button>
                    <button
                      type="button"
                      onClick={() => exportOwnerReportToExcel(item.report)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                    >
                      Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteArchive(item)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: SCHEDULE, EMAIL & DELIVERY LOGS */}
      {!loading && subTab === 'schedule' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Schedule Config Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span>التقرير الدوري التلقائي (Cloud Scheduler)</span>
                </h3>
                <label className="inline-flex items-center gap-2 cursor-pointer font-extrabold">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>{settings.enabled ? 'مفعّل' : 'موقوف'}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600 dark:text-slate-300">التكرار</span>
                  <select
                    value={settings.frequency}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, frequency: e.target.value as ReportFrequency }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    <option value="monthly">شهري</option>
                    <option value="weekly">أسبوعي</option>
                    <option value="daily">يومي</option>
                  </select>
                </label>

                {settings.frequency === 'monthly' && (
                  <label className="space-y-1">
                    <span className="font-bold text-slate-600 dark:text-slate-300">اليوم من الشهر</span>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={settings.dayOfMonth}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, dayOfMonth: Number(e.target.value) || 1 }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold tabular-nums"
                    />
                  </label>
                )}

                {settings.frequency === 'weekly' && (
                  <label className="space-y-1">
                    <span className="font-bold text-slate-600 dark:text-slate-300">يوم الأسبوع</span>
                    <select
                      value={settings.dayOfWeek}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, dayOfWeek: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                    >
                      {WEEKDAY_LABELS.map((lbl, idx) => (
                        <option key={lbl} value={idx}>{lbl}</option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="space-y-1">
                  <span className="font-bold text-slate-600 dark:text-slate-300">الساعة (بتوقيت القاهرة)</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settings.hourCairo}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, hourCairo: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-600 dark:text-slate-300">الأقسام المضمّنة في التقرير</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sectionKeys.map((key) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer font-bold"
                    >
                      <input
                        type="checkbox"
                        checked={settings.sections[key]}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            sections: { ...s.sections, [key]: e.target.checked },
                          }))
                        }
                        className="accent-emerald-600"
                      />
                      <span>{REPORT_SECTION_META[key]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600 dark:text-slate-300">بريد المالك الأساسي (ثابت)</span>
                  <input
                    type="email"
                    disabled
                    value={OWNER_EMAIL}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-500 font-mono"
                    dir="ltr"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600 dark:text-slate-300">بريد إضافي اختياري</span>
                  <input
                    type="email"
                    placeholder="extra@example.com"
                    value={settings.secondaryEmail || ''}
                    onChange={(e) => setSettings((s) => ({ ...s, secondaryEmail: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                    dir="ltr"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600 dark:text-slate-300">رقم واتساب المالك (للملخص)</span>
                  <input
                    type="text"
                    placeholder="01000000000"
                    value={settings.ownerWhatsappPhone || ''}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, ownerWhatsappPhone: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                    dir="ltr"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600 dark:text-slate-300">طريقة الإرسال من السيرفر</span>
                  <select
                    value={settings.emailProvider}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        emailProvider: e.target.value as OwnerReportScheduleSettings['emailProvider'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    <option value="trigger_email_extension">إضافة Trigger Email from Firestore</option>
                    <option value="smtp_secret">SMTP عبر Secret Manager</option>
                    <option value="sendgrid_secret">SendGrid عبر Secret Manager</option>
                  </select>
                </label>
              </div>

              {/* Instant alerts settings */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <label className="inline-flex items-center gap-2 font-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.instantAlerts.enabled}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        instantAlerts: { ...s.instantAlerts, enabled: e.target.checked },
                      }))
                    }
                    className="accent-emerald-600"
                  />
                  <span>تفعيل التنبيهات الفورية داخل مركز إشعارات المالك</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-600 dark:text-slate-300">تنبيه عند تأخر سداد أكثر من (أيام)</span>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={settings.instantAlerts.overdueDaysThreshold}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          instantAlerts: {
                            ...s.instantAlerts,
                            overdueDaysThreshold: Number(e.target.value) || 7,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-600 dark:text-slate-300">تنبيه عند تجاوز حدود الباقة بنسبة (%)</span>
                    <select
                      value={settings.instantAlerts.notifyOnLimitPct}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          instantAlerts: {
                            ...s.instantAlerts,
                            notifyOnLimitPct: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                    >
                      <option value={80}>80%</option>
                      <option value={100}>100%</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSettings ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}</span>
                </button>
                <button
                  type="button"
                  disabled={sendingNow}
                  onClick={() => void handleSendReportNow()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-4 h-4" />
                  <span>{sendingNow ? 'جارٍ الإرسال...' : 'أرسل التقرير الآن للتجربة'}</span>
                </button>
              </div>
            </div>

            {/* Setup Guide Card (No secrets ever stored here!) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 leading-relaxed">
              <h3 className="text-sm font-black flex items-center gap-2 text-indigo-800 dark:text-indigo-300">
                <ShieldCheck className="w-4 h-4" />
                <span>خطوات تفعيل الإرسال الآلي من السيرفر (بدون أي مفاتيح في الكود)</span>
              </h3>
              <ol className="list-decimal pr-5 space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                <li>
                  ترقية مشروع Firebase إلى خطة <strong>Blaze</strong> (مطلوبة لـ Cloud Functions و Cloud Scheduler؛ يوجد حد مجاني شهري كبير).
                </li>
                <li>
                  <strong>إعداد مفاتيح الخدمة في Secret Manager</strong> (ممنوع كتابتها في الواجهة أو الكود):
                  <div className="mt-1 p-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px]" dir="ltr">
                    firebase functions:secrets:set SMTP_HOST<br />
                    firebase functions:secrets:set SMTP_USER<br />
                    firebase functions:secrets:set SMTP_PASS<br />
                    firebase functions:secrets:set SMTP_FROM
                  </div>
                  أو لـ SendGrid: <code className="font-mono" dir="ltr">firebase functions:secrets:set SENDGRID_API_KEY</code>.
                </li>
                <li>
                  <strong>أو خيار إضافة Firebase (الأسهل):</strong> تثبيت إضافة <em>Trigger Email from Firestore</em> على مجموعة <code className="font-mono">mail</code>.
                </li>
                <li>
                  نشر الدوال من مجلد المشروع:
                  <div className="mt-1 p-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px]" dir="ltr">
                    cd functions &amp;&amp; npm install &amp;&amp; npm run build<br />
                    firebase deploy --only functions,firestore:rules
                  </div>
                </li>
                <li>
                  جميع المفاتيح تبقى معزولة داخل Google Secret Manager، والدالة تتحقق من أن المتصل هو <code className="font-mono">{OWNER_EMAIL}</code> موثّقاً وترفض غيره.
                </li>
              </ol>
            </div>
          </div>

          {/* Delivery Logs */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-black text-sm">
              سجل الإرسالات والأرشفة ({deliveryLogs.length})
            </div>
            {deliveryLogs.length === 0 ? (
              <p className="p-5 text-center text-slate-400">لا توجد محاولات إرسال مسجلة بعد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="p-3">الوقت</th>
                      <th className="p-3">الفترة</th>
                      <th className="p-3">القناة</th>
                      <th className="p-3">الحالة</th>
                      <th className="p-3">السبب / التفاصيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {deliveryLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="p-3 tabular-nums whitespace-nowrap">
                          {formatDateTimeArabic(log.timestamp)}
                        </td>
                        <td className="p-3">{log.periodLabel}</td>
                        <td className="p-3 font-bold">
                          {log.channel === 'email'
                            ? 'إيميل'
                            : log.channel === 'scheduler'
                              ? 'مجدول'
                              : log.channel === 'archive'
                                ? 'أرشيف'
                                : 'تنبيه فوري'}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              log.status === 'success'
                                ? 'bg-emerald-100 text-emerald-800'
                                : log.status === 'queued'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {log.status === 'success'
                              ? 'نجاح'
                              : log.status === 'queued'
                                ? 'بالانتظار'
                                : 'فشل'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600 dark:text-slate-300">{log.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: INSTANT ALERTS CENTER */}
      {!loading && subTab === 'alerts' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black">
              مركز تنبيهات المالك الفورية ({unreadAlertsCount} غير مقروء)
            </h3>
            {unreadAlertsCount > 0 && (
              <button
                type="button"
                onClick={() => void handleAcknowledgeAllAlerts()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>تعليم الكل كمقروء</span>
              </button>
            )}
          </div>
          {mergedAlerts.length === 0 ? (
            <p className="p-6 text-center text-emerald-700 font-bold">
              لا توجد تنبيهات نشطة حالياً.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {mergedAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                    alert.acknowledged ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          alert.severity === 'critical' ? 'bg-rose-600' : 'bg-amber-500'
                        }`}
                      />
                      <span>{alert.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      {alert.message}
                    </div>
                  </div>
                  {!alert.acknowledged && (
                    <button
                      type="button"
                      onClick={() => void handleAcknowledgeOne(alert.id)}
                      className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold cursor-pointer"
                    >
                      تمت المراجعة
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editable WhatsApp Reminder Modal */}
      {reminderTarget && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setReminderTarget(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black">تذكير واتساب: {reminderTarget.storeName}</h4>
              <button
                type="button"
                onClick={() => setReminderTarget(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={6}
              value={reminderMessage}
              onChange={(e) => setReminderMessage(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium leading-relaxed"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReminderTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <a
                href={buildOwnerWhatsAppUrl(reminderTarget.whatsapp, reminderMessage)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setReminderTarget(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-extrabold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>فتح واتساب وإرسال</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Email HTML / Print Preview Modal */}
      {showPdfPreview && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowPdfPreview(false)}
        >
          <div
            className="w-full max-w-4xl h-[85vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <span className="font-black text-sm">معاينة التقرير (HTML / PDF)</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadHtmlReport}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  تنزيل الملف
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  طباعة / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfPreview(false)}
                  className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              srcDoc={reportHtml}
              title="معاينة التقرير"
              className="flex-1 w-full bg-slate-100 border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
};
