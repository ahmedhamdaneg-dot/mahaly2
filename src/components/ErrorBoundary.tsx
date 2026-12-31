import React from 'react';
import { AlertTriangle, CheckCircle2, LogOut, Mail, RefreshCw, Send } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { FIREBASE_PUBLIC_CONFIG } from '../config/appConfig';
import { auth, FirestoreErrorInfo } from '../firebase';
import { buildDiagnosticReportText, logAppError } from '../utils/errorLogger';
import { translateErrorToArabic } from '../utils/errorMessages';
import { getActiveRuntimeLocale, getDirectionForLanguage, tGlobal } from '../i18n/engine';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  parsedInfo: FirestoreErrorInfo | null;
  componentStack: string;
  reportSent: boolean;
  reportText: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      parsedInfo: null,
      componentStack: '',
      reportSent: false,
      reportText: '',
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const raw = error instanceof Error ? error.message : String(error);
    let parsedInfo: FirestoreErrorInfo | null = null;
    try {
      const candidate = JSON.parse(raw) as FirestoreErrorInfo;
      if (candidate && typeof candidate.error === 'string' && 'operationType' in candidate) {
        parsedInfo = candidate;
      }
    } catch {
      parsedInfo = null;
    }

    return {
      hasError: true,
      message: parsedInfo?.error || raw || tGlobal('errors.fallbackUnexpected'),
      parsedInfo,
      reportSent: false,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    if (!import.meta.env.PROD) {
      console.error('ErrorBoundary caught error:', error, info);
    }
    const componentStack = info?.componentStack || '';
    this.setState({ componentStack });
    logAppError({
      error,
      source: 'error_boundary',
      rawDetails: [
        error instanceof Error ? error.stack || error.message : String(error),
        componentStack ? `Component Stack:${componentStack}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleSignOutAndReload = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out errors during recovery
    }
    window.location.reload();
  };

  handleSendReport = async () => {
    const friendlyMessage = translateErrorToArabic(this.state.message);
    const reportText = buildDiagnosticReportText({
      friendlyMessage,
      rawError: this.state.message,
      path: this.state.parsedInfo?.path || null,
      componentStack: this.state.componentStack,
    });

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(reportText);
      }
    } catch {
      // ignore clipboard restrictions
    }

    try {
      const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `almakhzan-error-report-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download failures in restricted environments
    }

    this.setState({ reportSent: true, reportText });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const rawError = this.state.message;
    const friendlyMessage = translateErrorToArabic(rawError);
    const isQuotaError =
      rawError.includes('Quota exceeded') || rawError.includes('Free daily');
    const isPermissionError =
      rawError.toLowerCase().includes('permission') ||
      rawError.toLowerCase().includes('insufficient');

    const quotaUpgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PUBLIC_CONFIG.projectId}/firestore/databases/${FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId}/data?openUpgradeDialog=true`;
    const activeLang = getActiveRuntimeLocale().language;
    const activeDir = getDirectionForLanguage(activeLang);
    const mailtoHref = `mailto:?subject=${encodeURIComponent(
      tGlobal('errors.reportEmailSubject')
    )}&body=${encodeURIComponent(this.state.reportText || friendlyMessage)}`;

    return (
      <div
        dir={activeDir}
        className="min-h-screen bg-[#F4F8FF] dark:bg-slate-950 flex items-center justify-center p-4"
      >
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/50 shadow-xl p-6 space-y-4 text-start">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-100 dark:border-rose-800/50 flex items-center justify-center text-rose-600 shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {isQuotaError
                  ? tGlobal('errors.quotaExceededTitle')
                  : isPermissionError
                  ? tGlobal('errors.permissionDenied')
                  : tGlobal('errors.unexpectedTitle')}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                {tGlobal('errors.unexpectedSubtitle')}
              </p>
            </div>
          </div>

          <details className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-600 dark:text-slate-300">
            <summary className="cursor-pointer font-bold select-none">
              {tGlobal('errors.technicalDetails')}
            </summary>
            <div className="mt-2 font-mono text-[11px] break-all space-y-1" dir="ltr">
              <div>{rawError}</div>
              {this.state.parsedInfo?.path && (
                <div className="text-slate-500">
                  {this.state.parsedInfo.operationType.toUpperCase()} · {this.state.parsedInfo.path}
                </div>
              )}
            </div>
          </details>

          {this.state.reportSent && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2">
              <div className="flex items-center gap-1.5 font-extrabold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {tGlobal('errors.reportSavedNotice')}
                </span>
              </div>
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 hover:underline"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{tGlobal('errors.openMailClientBtn')}</span>
              </a>
            </div>
          )}

          {isQuotaError && (
            <div className="text-xs bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900">
              {tGlobal('errors.quotaConsoleLabel')}{' '}
              <a
                href={quotaUpgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="underline font-bold text-blue-700 break-all"
              >
                {tGlobal('errors.openFirestoreBtn')}
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{tGlobal('errors.reloadPage')}</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleSendReport()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold rounded-xl cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{tGlobal('errors.sendReportBtn')}</span>
            </button>
            <button
              type="button"
              onClick={this.handleSignOutAndReload}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{tGlobal('auth.logoutBtn')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
