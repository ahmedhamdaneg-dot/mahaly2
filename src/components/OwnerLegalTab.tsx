import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Diff,
  FileSignature,
  History,
  Lock,
  RotateCcw,
  Save,
  Scale,
  ScrollText,
  UserCheck,
} from 'lucide-react';
import {
  LegalAcceptanceRecord,
  LegalDocumentId,
  LegalDocumentRecord,
  LegalDocumentsMap,
} from '../types/legal';
import { formatDateTimeArabic } from '../utils/formatters';
import {
  computeLineDiff,
  extractLegalPlaceholders,
  LEGAL_DOC_LABELS,
  LEGAL_DRAFT_NOTICE,
  LEGAL_REVIEW_CHECKLIST,
  saveLegalDocumentRevision,
} from '../utils/legal';
import { LegalDraftBanner } from './LegalDraftBanner';

export interface OwnerLegalTabProps {
  legalDocuments: LegalDocumentsMap;
  legalAcceptances: LegalAcceptanceRecord[];
  ownerUsername: string;
  onSaveLegalDocument: (next: LegalDocumentRecord) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const DOC_ORDER: LegalDocumentId[] = ['saas_contract', 'privacy', 'terms'];

const DOC_ICONS: Record<LegalDocumentId, React.FC<{ className?: string }>> = {
  saas_contract: FileSignature,
  privacy: Lock,
  terms: ScrollText,
};

export const OwnerLegalTab: React.FC<OwnerLegalTabProps> = ({
  legalDocuments,
  legalAcceptances,
  ownerUsername,
  onSaveLegalDocument,
  onNotify,
}) => {
  const [selectedDocId, setSelectedDocId] = useState<LegalDocumentId>('saas_contract');
  const [subView, setSubView] = useState<'editor' | 'diff' | 'acceptances' | 'checklist'>('editor');

  const activeDoc = legalDocuments[selectedDocId];

  const [titleDraft, setTitleDraft] = useState(activeDoc.title);
  const [contentDraft, setContentDraft] = useState(activeDoc.content);
  const [changeNote, setChangeNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [compareFromVer, setCompareFromVer] = useState('');
  const [compareToVer, setCompareToVer] = useState('');

  useEffect(() => {
    setTitleDraft(activeDoc.title);
    setContentDraft(activeDoc.content);
    setChangeNote('');
    const vers = activeDoc.versions || [];
    if (vers.length >= 2) {
      setCompareFromVer(vers[vers.length - 2].version);
      setCompareToVer(vers[vers.length - 1].version);
    } else if (vers.length === 1) {
      setCompareFromVer(vers[0].version);
      setCompareToVer(vers[0].version);
    } else {
      setCompareFromVer('');
      setCompareToVer('');
    }
  }, [activeDoc.id, activeDoc.currentVersion, activeDoc.title, activeDoc.content, activeDoc.versions]);

  const extractedPlaceholders = useMemo(
    () => extractLegalPlaceholders(contentDraft),
    [contentDraft]
  );

  const hasUnsavedChanges =
    titleDraft.trim() !== activeDoc.title.trim() ||
    contentDraft.trim() !== activeDoc.content.trim();

  const fromVersionObj = useMemo(
    () => activeDoc.versions.find((v) => v.version === compareFromVer) || activeDoc.versions[0],
    [activeDoc.versions, compareFromVer]
  );
  const toVersionObj = useMemo(
    () =>
      activeDoc.versions.find((v) => v.version === compareToVer) ||
      activeDoc.versions[activeDoc.versions.length - 1],
    [activeDoc.versions, compareToVer]
  );

  const diffEntries = useMemo(() => {
    if (!fromVersionObj || !toVersionObj) return [];
    return computeLineDiff(fromVersionObj.content, toVersionObj.content);
  }, [fromVersionObj, toVersionObj]);

  const diffStats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const d of diffEntries) {
      if (d.type === 'added') added++;
      if (d.type === 'removed') removed++;
    }
    return { added, removed };
  }, [diffEntries]);

  const handleSaveNewRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contentDraft.trim()) {
      onNotify('لا يمكن حفظ وثيقة قانونية فارغة.', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = saveLegalDocumentRevision(activeDoc, {
        title: titleDraft,
        content: contentDraft,
        changeNote: changeNote.trim() || 'تعديل الصياغة من لوحة المالك',
        updatedBy: ownerUsername || 'صاحب التطبيق',
      });
      await onSaveLegalDocument(updated);
      setChangeNote('');
      onNotify(
        `تم حفظ "${updated.title}" بالإصدار ${updated.currentVersion}${
          selectedDocId === 'privacy' || selectedDocId === 'terms'
            ? ' وتحديث الصفحة العامة وإلزام العملاء بالموافقة الجديدة.'
            : '.'
        }`,
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreVersion = (version: string) => {
    const found = activeDoc.versions.find((v) => v.version === version);
    if (!found) return;
    setTitleDraft(found.title);
    setContentDraft(found.content);
    setChangeNote(`استعادة نص الإصدار ${found.version}`);
    setSubView('editor');
    onNotify(`تم تحميل نص الإصدار ${found.version} داخل المحرر — اضغط حفظ لإنشاء إصدار جديد.`, 'info');
  };

  return (
    <div className="space-y-5 text-xs" data-testid="owner-legal-tab">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                الوثائق القانونية والعقود والإصدارات
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                تحرير المسودات القانونية الثلاث، حفظ الإصدارات، مقارنة التعديلات، ومتابعة الموافقات الإلكترونية للعملاء.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSubView('editor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                subView === 'editor'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>المحرر</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('diff')}
              data-testid="legal-subtab-diff"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                subView === 'diff'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Diff className="w-3.5 h-3.5" />
              <span>الإصدارات والمقارنة ({activeDoc.versions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('acceptances')}
              data-testid="legal-subtab-acceptances"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                subView === 'acceptances'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>سجل الموافقات ({legalAcceptances.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('checklist')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                subView === 'checklist'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>نقاط المراجعة</span>
            </button>
          </div>
        </div>

        <LegalDraftBanner text={LEGAL_DRAFT_NOTICE} />

        {/* Document Selector */}
        {subView !== 'acceptances' && subView !== 'checklist' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {DOC_ORDER.map((docId) => {
              const docObj = legalDocuments[docId];
              const Icon = DOC_ICONS[docId];
              const isSelected = selectedDocId === docId;
              return (
                <button
                  key={docId}
                  type="button"
                  data-testid={`legal-doc-btn-${docId}`}
                  onClick={() => setSelectedDocId(docId)}
                  className={`text-right rounded-xl border p-3.5 transition cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-500/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-slate-900 dark:text-white truncate">
                      {LEGAL_DOC_LABELS[docId]}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span dir="ltr" className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        v{docObj.currentVersion}
                      </span>
                      <span>·</span>
                      <span dir="ltr" className="font-mono tabular-nums">
                        {docObj.updatedAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sub-view 1: Document Editor */}
      {subView === 'editor' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => void handleSaveNewRevision(e)}
            className="xl:col-span-8 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                  تحرير: {LEGAL_DOC_LABELS[selectedDocId]}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  الإصدار الحالي:{' '}
                  <span dir="ltr" className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    v{activeDoc.currentVersion}
                  </span>{' '}
                  · آخر تعديل: {formatDateTimeArabic(activeDoc.updatedAt)} ({activeDoc.updatedBy})
                </div>
              </div>
              {hasUnsavedChanges && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-[11px]">
                  توجد تعديلات غير محفوظة
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  عنوان الوثيقة
                </label>
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  وصف التعديل (يُحفظ في سجل الإصدارات)
                </label>
                <input
                  type="text"
                  data-testid="legal-change-note-input"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="مثال: تحديث بيانات الشركة أو مهلة الإخطار..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {selectedDocId === 'saas_contract' && (
              <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3 text-[11px] text-blue-900 dark:text-blue-200 leading-5">
                <strong>متغيرات تُملأ تلقائياً عند توليد عقد عميل:</strong>{' '}
                <span dir="ltr" className="font-mono inline-block">
                  {'{{clientStoreName}}, {{clientContactName}}, {{clientPhone}}, {{clientGovernorate}}, {{clientActivity}}, {{planName}}, {{planPrice}}, {{planCurrency}}, {{planDuration}}, {{maxUsers}}, {{maxBranches}}, {{startDate}}, {{endDate}}, {{contractNumber}}, {{contractDate}}'}
                </span>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                نص الوثيقة القانونية
              </label>
              <textarea
                rows={20}
                data-testid="legal-content-textarea"
                value={contentDraft}
                onChange={(e) => setContentDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3.5 py-3 text-xs sm:text-[13px] leading-7 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">
                عند حفظ إصدار جديد لسياسة الخصوصية أو شروط الاستخدام، يُطلب من مدير العميل إعادة الموافقة الإلكترونية تلقائياً.
              </div>
              <button
                type="submit"
                disabled={saving}
                data-testid="legal-save-revision-btn"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold cursor-pointer transition"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'جاري الحفظ...' : 'حفظ كإصدار جديد'}</span>
              </button>
            </div>
          </form>

          {/* Side panel: Open placeholders & Quick History */}
          <aside className="xl:col-span-4 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-amber-600" />
                <span>الأقواس المفتوحة للمراجعة ({extractedPlaceholders.length})</span>
              </h4>
              <p className="text-[11px] text-slate-500">
                نقاط تحتاج إدخال بياناتك الفعلية أو مراجعة محامٍ قبل الاعتماد النهائي:
              </p>
              {extractedPlaceholders.length === 0 ? (
                <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>لا توجد أقواس معلّقة داخل هذا النص.</span>
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-64 overflow-y-auto pl-1">
                  {extractedPlaceholders.map((ph) => (
                    <li
                      key={ph}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200 font-semibold"
                    >
                      {ph}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-blue-600" />
                <span>أحدث الإصدارات</span>
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {[...activeDoc.versions].reverse().map((v) => (
                  <div
                    key={v.version}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1 bg-slate-50/60 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="font-mono font-extrabold text-blue-600 dark:text-blue-400">
                        v{v.version}
                      </span>
                      <span dir="ltr" className="text-[10px] font-mono text-slate-500">
                        {v.updatedAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-5">
                      {v.changeNote}
                    </p>
                    <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
                      <span>{v.updatedBy}</span>
                      {v.version !== activeDoc.currentVersion && (
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(v.version)}
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>تحميل في المحرر</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Sub-view 2: Version Diff Comparator */}
      {subView === 'diff' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  الإصدار الأقدم
                </label>
                <select
                  value={compareFromVer}
                  onChange={(e) => setCompareFromVer(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
                >
                  {activeDoc.versions.map((v) => (
                    <option key={`from-${v.version}`} value={v.version}>
                      v{v.version} — {v.updatedAt.slice(0, 10)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  الإصدار الأحدث
                </label>
                <select
                  value={compareToVer}
                  onChange={(e) => setCompareToVer(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
                >
                  {activeDoc.versions.map((v) => (
                    <option key={`to-${v.version}`} value={v.version}>
                      v{v.version} — {v.updatedAt.slice(0, 10)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                + {diffStats.added} أسطر مضافة
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                - {diffStats.removed} أسطر محذوفة
              </span>
            </div>
          </div>

          <div
            data-testid="legal-diff-output"
            className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[520px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
          >
            {diffEntries.map((entry, idx) => (
              <div
                key={`diff-${idx}`}
                className={`px-3 py-1.5 flex items-start gap-2.5 text-xs leading-6 ${
                  entry.type === 'added'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : entry.type === 'removed'
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 line-through'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="w-5 shrink-0 font-mono font-bold text-center opacity-70">
                  {entry.type === 'added' ? '+' : entry.type === 'removed' ? '-' : '·'}
                </span>
                <span className="whitespace-pre-wrap break-words flex-1">
                  {entry.text || ' '}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-view 3: Electronic Legal Acceptances Registry */}
      {subView === 'acceptances' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                سجل القبول الإلكتروني للشروط وسياسة الخصوصية
              </h4>
              <p className="text-[11px] text-slate-500">
                يُوثق كل قبول تلقائياً بالاسم، التاريخ، رقم الإصدار، والجهاز المستخدم.
              </p>
            </div>
          </div>

          {legalAcceptances.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <UserCheck className="w-9 h-9 mx-auto mb-2 opacity-40" />
              <p className="font-bold">لا توجد موافقات إلكترونية مسجلة بعد.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-3 px-3 font-bold">المستخدم / المتجر</th>
                    <th className="py-3 px-3 font-bold">الدور</th>
                    <th className="py-3 px-3 font-bold">إصدار الخصوصية</th>
                    <th className="py-3 px-3 font-bold">إصدار الشروط</th>
                    <th className="py-3 px-3 font-bold">تاريخ القبول</th>
                    <th className="py-3 px-3 font-bold">الجهاز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {legalAcceptances.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {acc.userName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {acc.storeName} · <span dir="ltr" className="font-mono">{acc.userEmail}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">{acc.userRole}</td>
                      <td className="py-3 px-3 font-mono font-bold text-blue-600 dark:text-blue-400" dir="ltr">
                        v{acc.privacyVersion}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                        v{acc.termsVersion}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {formatDateTimeArabic(acc.acceptedAt)}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-500">
                        <div>{acc.deviceSummary}</div>
                        {acc.deviceId && (
                          <div dir="ltr" className="font-mono text-[10px] opacity-75">
                            {acc.deviceId}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Sub-view 4: Lawyer/Owner Review Checklist */}
      {subView === 'checklist' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
            قائمة النقاط التي تحتاج قرار المالك أو مراجعة محامٍ مصري (الأقواس [ ])
          </h4>
          <ul className="space-y-2">
            {LEGAL_REVIEW_CHECKLIST.map((item, idx) => (
              <li
                key={`chk-${idx}`}
                className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-slate-800 dark:text-slate-200 leading-6"
              >
                <span className="w-5 h-5 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
