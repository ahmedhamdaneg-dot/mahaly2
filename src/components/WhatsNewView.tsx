import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FlaskConical,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { NavTab } from '../types/store';
import {
  APP_VERSION,
  AppEnvironment,
  getStoreIdForEnvironment,
} from '../utils/appEnvironment';
import { formatNumber } from '../utils/formatters';
import { useI18n } from '../i18n/I18nContext';

interface WhatsNewViewProps {
  onNavigate: (tab: NavTab) => void;
  activeEnv?: AppEnvironment;
  canSwitchEnv?: boolean;
  onSwitchEnvironment?: (env: AppEnvironment) => void;
}

interface ReleaseNote {
  version: string;
  phaseTitle: string;
  highlights: { label: string; tab?: NavTab }[];
}

interface PreLaunchItem {
  id: string;
  title: string;
  detail: string;
  tab: NavTab;
  tabLabel: string;
}

const PRE_LAUNCH_CHECKLIST_STORAGE_KEY = 'almakhzan_prelaunch_checklist_v1';

export const WhatsNewView: React.FC<WhatsNewViewProps> = ({
  onNavigate,
  activeEnv = 'live',
  canSwitchEnv = false,
  onSwitchEnvironment,
}) => {
  const { t, dir } = useI18n();
  const [selectedVer, setSelectedVer] = useState<string>('all');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(PRE_LAUNCH_CHECKLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage restrictions
    }
    return {};
  });

  const preLaunchItems: PreLaunchItem[] = useMemo(
    () => [
      { id: 'chk-env', title: t('whatsNew.chkEnvTitle'), detail: t('whatsNew.chkEnvDetail'), tab: 'settings', tabLabel: t('whatsNew.chkEnvTab') },
      { id: 'chk-backup', title: t('whatsNew.chkBackupTitle'), detail: t('whatsNew.chkBackupDetail'), tab: 'settings', tabLabel: t('whatsNew.chkBackupTab') },
      { id: 'chk-security', title: t('whatsNew.chkSecurityTitle'), detail: t('whatsNew.chkSecurityDetail'), tab: 'users', tabLabel: t('whatsNew.chkSecurityTab') },
      { id: 'chk-integrity', title: t('whatsNew.chkIntegrityTitle'), detail: t('whatsNew.chkIntegrityDetail'), tab: 'dataIntegrity', tabLabel: t('whatsNew.chkIntegrityTab') },
      { id: 'chk-taxes', title: t('whatsNew.chkTaxesTitle'), detail: t('whatsNew.chkTaxesDetail'), tab: 'taxes', tabLabel: t('whatsNew.chkTaxesTab') },
      { id: 'chk-training', title: t('whatsNew.chkTrainingTitle'), detail: t('whatsNew.chkTrainingDetail'), tab: 'userGuide', tabLabel: t('whatsNew.chkTrainingTab') },
    ],
    [t]
  );

  const releaseHistory: ReleaseNote[] = useMemo(
    () => [
      {
        version: '13.0.0',
        phaseTitle: t('whatsNew.r13Title'),
        highlights: [
          { label: t('whatsNew.r13H1'), tab: 'settings' },
          { label: t('whatsNew.r13H2'), tab: 'settings' },
          { label: t('whatsNew.r13H3'), tab: 'settings' },
          { label: t('whatsNew.r13H4'), tab: 'userGuide' },
          { label: t('whatsNew.r13H5'), tab: 'whatsNew' },
        ],
      },
      {
        version: '12.0.0',
        phaseTitle: t('whatsNew.r12Title'),
        highlights: [
          { label: t('whatsNew.r12H1'), tab: 'users' },
          { label: t('whatsNew.r12H2'), tab: 'users' },
        ],
      },
      {
        version: '11.0.0',
        phaseTitle: t('whatsNew.r11Title'),
        highlights: [
          { label: t('whatsNew.r11H1'), tab: 'dataIntegrity' },
          { label: t('whatsNew.r11H2'), tab: 'journalLedger' },
        ],
      },
      {
        version: '10.0',
        phaseTitle: t('whatsNew.r10Title'),
        highlights: [
          { label: t('whatsNew.r10H1'), tab: 'budgetPlanning' },
          { label: t('whatsNew.r10H2'), tab: 'profitabilityDeep' },
          { label: t('whatsNew.r10H3'), tab: 'cashFlowForecast' },
          { label: t('whatsNew.r10H4'), tab: 'partnerReport' },
          { label: t('whatsNew.r10H5'), tab: 'executiveDashboard' },
          { label: t('whatsNew.r10H6'), tab: 'userGuide' },
        ],
      },
      {
        version: '9.0',
        phaseTitle: t('whatsNew.r9Title'),
        highlights: [
          { label: t('whatsNew.r9H1'), tab: 'onlineOrders' },
          { label: t('whatsNew.r9H2'), tab: 'onlineOrders' },
          { label: t('whatsNew.r9H3'), tab: 'debtAging' },
          { label: t('whatsNew.r9H4'), tab: 'journalLedger' },
          { label: t('whatsNew.r9H5'), tab: 'invoiceDesigner' },
        ],
      },
      {
        version: '8.0',
        phaseTitle: t('whatsNew.r8Title'),
        highlights: [
          { label: t('whatsNew.r8H1'), tab: 'projects' },
          { label: t('whatsNew.r8H2'), tab: 'deliveries' },
          { label: t('whatsNew.r8H3'), tab: 'priceLists' },
          { label: t('whatsNew.r8H4'), tab: 'disbursements' },
          { label: t('whatsNew.r8H5'), tab: 'warranties' },
        ],
      },
      {
        version: '7.0',
        phaseTitle: t('whatsNew.r7Title'),
        highlights: [
          { label: t('whatsNew.r7H1'), tab: 'settings' },
          { label: t('whatsNew.r7H2'), tab: 'journalLedger' },
          { label: t('whatsNew.r7H3'), tab: 'dataIntegrity' },
        ],
      },
      {
        version: '1.0 – 6.0',
        phaseTitle: t('whatsNew.r1Title'),
        highlights: [
          { label: t('whatsNew.r1H1'), tab: 'pos' },
          { label: t('whatsNew.r1H2'), tab: 'inventory' },
          { label: t('whatsNew.r1H3'), tab: 'treasury' },
          { label: t('whatsNew.r1H4'), tab: 'partners' },
        ],
      },
    ],
    [t]
  );

  const toggleCheckItem = (id: string) => {
    setCheckedMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(PRE_LAUNCH_CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const completedCount = preLaunchItems.filter((it) => checkedMap[it.id]).length;

  const visibleReleases = useMemo(
    () =>
      selectedVer === 'all'
        ? releaseHistory
        : releaseHistory.filter((r) => r.version === selectedVer),
    [releaseHistory, selectedVer]
  );

  return (
    <div dir={dir} className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pe-1">
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              <span>{t('whatsNew.title')}</span>
            </h1>
            <span className="px-2.5 py-0.5 rounded-lg bg-blue-600 text-white text-xs font-extrabold tabular-nums">
              v{APP_VERSION}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${
                activeEnv === 'staging'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {activeEnv === 'staging' ? t('whatsNew.envStaging') : t('whatsNew.envLive')} ({getStoreIdForEnvironment(activeEnv)})
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('whatsNew.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setSelectedVer('all')}
            className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
              selectedVer === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-700'
            }`}
          >
            {t('whatsNew.allVersions')}
          </button>
          {releaseHistory.map((r) => (
            <button
              key={r.version}
              type="button"
              onClick={() => setSelectedVer(r.version)}
              className={`px-3 py-1.5 rounded-xl font-bold tabular-nums cursor-pointer ${
                selectedVer === r.version
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-50 border border-slate-200 text-slate-700'
              }`}
            >
              v{r.version}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-amber-50/80 rounded-2xl border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="space-y-1 max-w-3xl">
          <div className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
            <span>{t('whatsNew.policyTitle')}</span>
          </div>
          <p className="text-xs text-amber-900 leading-relaxed">
            <strong>{t('whatsNew.policyRuleStrong')}</strong>{' '}
            {t('whatsNew.policyRuleBodyPrefix')}
            <span className="font-mono font-bold">staging_store</span>
            {t('whatsNew.policyRuleBodySuffix')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSwitchEnv && onSwitchEnvironment && activeEnv !== 'staging' && (
            <button
              type="button"
              onClick={() => onSwitchEnvironment('staging')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
            >
              <FlaskConical className="w-4 h-4" />
              <span>{t('whatsNew.switchToStaging')}</span>
            </button>
          )}
          {canSwitchEnv && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer"
            >
              <span>{t('whatsNew.manageEnvBackup')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-emerald-600" />
              <span>{t('whatsNew.checklistTitle')}</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {t('whatsNew.checklistSubtitle')}
            </p>
          </div>
          <span className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums">
            {t('whatsNew.checklistProgress', {
              done: formatNumber(completedCount),
              total: formatNumber(preLaunchItems.length),
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {preLaunchItems.map((item) => {
            const done = Boolean(checkedMap[item.id]);
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex items-start justify-between gap-3 transition-colors ${
                  done
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => toggleCheckItem(item.id)}
                    className="mt-1 w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                  />
                  <div>
                    <div
                      className={`font-extrabold ${
                        done ? 'text-emerald-900 line-through' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 text-[11px] font-bold hover:bg-blue-50 shrink-0 cursor-pointer"
                >
                  <span>{item.tabLabel}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-4 pb-4">
        {visibleReleases.map((rel) => (
          <div
            key={rel.version}
            className="bg-white rounded-2xl border border-blue-100 p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">{rel.phaseTitle}</h2>
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 text-xs font-extrabold tabular-nums">
                {t('whatsNew.versionLabel', { ver: rel.version })}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {rel.highlights.map((h, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-slate-50/80 border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-2 text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{h.label}</span>
                  </div>
                  {h.tab && (
                    <button
                      type="button"
                      onClick={() => onNavigate(h.tab!)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 font-bold text-[11px] hover:bg-blue-50 shrink-0 cursor-pointer"
                    >
                      <span>{t('whatsNew.openBtn')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
