import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, History, Search } from 'lucide-react';
import { AuditLogEntry } from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';
import { paginateSlice } from '../utils/searchIndex';
import { useI18n } from '../i18n/I18nContext';

interface AuditLogViewProps {
  logs: AuditLogEntry[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const ACTION_STYLES: Record<AuditLogEntry['action'], string> = {
  create: 'bg-emerald-50 text-emerald-700',
  update: 'bg-blue-50 text-blue-700',
  delete: 'bg-rose-50 text-rose-700',
  sale: 'bg-emerald-50 text-emerald-800',
  quotation: 'bg-sky-50 text-sky-700',
  order: 'bg-amber-50 text-amber-800',
  shift: 'bg-indigo-50 text-indigo-800',
  purchase: 'bg-indigo-50 text-indigo-700',
  return: 'bg-amber-50 text-amber-700',
  payment: 'bg-teal-50 text-teal-700',
  treasury: 'bg-blue-50 text-blue-800',
  salary: 'bg-rose-50 text-rose-800',
  stocktake: 'bg-cyan-50 text-cyan-800',
  adjustment: 'bg-purple-50 text-purple-700',
  transfer: 'bg-sky-50 text-sky-800',
  partner: 'bg-indigo-50 text-indigo-800',
  tax: 'bg-amber-50 text-amber-800',
  import: 'bg-sky-50 text-sky-700',
  export: 'bg-slate-100 text-slate-700',
};

export const AuditLogView: React.FC<AuditLogViewProps> = ({ logs, onNotify }) => {
  const { t, dir } = useI18n();
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const entities = useMemo(() => {
    const set = new Set(logs.map((l) => l.entity));
    return Array.from(set);
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = logs.filter((l) => {
      const matchesEntity = entityFilter === 'all' || l.entity === entityFilter;
      const matchesQ =
        !q ||
        l.details.toLowerCase().includes(q) ||
        l.actor.toLowerCase().includes(q) ||
        l.entity.toLowerCase().includes(q);
      return matchesEntity && matchesQ;
    });

    return [...list].sort((a, b) => {
      const cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [logs, search, entityFilter, sortAsc]);

  const { rows: paginatedLogs, meta: paginationMeta } = useMemo(
    () => paginateSlice(filteredLogs, currentPage, pageSize),
    [filteredLogs, currentPage, pageSize]
  );
  const totalPages = paginationMeta.totalPages;
  const safePage = paginationMeta.currentPage;

  const getActionLabel = (action: AuditLogEntry['action']): string => {
    const key = `auditLog.actions.${action}`;
    const label = t(key);
    return label === key ? action : label;
  };

  const handleExport = () => {
    const colDate = t('auditLog.colDate');
    const colUser = t('auditLog.colUser');
    const colAction = t('auditLog.colAction');
    const colSection = t('auditLog.colSection');
    const colDetails = t('auditLog.colDetails');
    const rows = filteredLogs.map((l) => ({
      [colDate]: formatDateTimeArabic(l.timestamp),
      [colUser]: l.actor,
      [colAction]: getActionLabel(l.action),
      [colSection]: l.entity,
      [colDetails]: l.details,
    }));
    exportToExcel(
      rows,
      t('auditLog.sheetName'),
      `audit-log-${new Date().toISOString().slice(0, 10)}.xlsx`,
      dir === 'rtl'
    );
    onNotify(t('auditLog.exportSuccess'));
  };

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('auditLog.title')}</h1>
          <p className="text-xs text-slate-500">{t('auditLog.subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
        >
          <Download className="w-4 h-4 text-slate-600" />
          <span>{t('auditLog.exportExcel')}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={t('auditLog.searchPlaceholder')}
            className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={entityFilter}
          onChange={(e) => {
            setEntityFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
        >
          <option value="all">{t('auditLog.allSections')}</option>
          {entities.map((ent) => (
            <option key={ent} value={ent}>
              {ent}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4 text-start">
                  <button
                    type="button"
                    onClick={() => setSortAsc((v) => !v)}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>{t('auditLog.colDate')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-start">{t('auditLog.colUser')}</th>
                <th className="py-2.5 px-4 text-start">{t('auditLog.colAction')}</th>
                <th className="py-2.5 px-4 text-start">{t('auditLog.colSection')}</th>
                <th className="py-2.5 px-4 text-start">{t('auditLog.colDetails')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <History className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    {t('auditLog.empty')}
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => {
                  const style = ACTION_STYLES[log.action] || 'bg-slate-100 text-slate-700';
                  return (
                    <tr key={log.id} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTimeArabic(log.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-slate-800">{log.actor}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${style}`}
                        >
                          {getActionLabel(log.action)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-blue-700">
                        {log.entity}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{log.details}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              {t('auditLog.totalRecorded', { count: formatNumber(filteredLogs.length) })}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value) || 15);
                setCurrentPage(1);
              }}
              className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 font-semibold"
            >
              {[15, 30, 50].map((size) => (
                <option key={size} value={size}>
                  {t('auditLog.perPage', { count: formatNumber(size) })}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('auditLog.prev')}
            </button>
            {paginationMeta.pages.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setCurrentPage(p)}
                className={`w-7 h-7 rounded font-bold tabular-nums cursor-pointer ${
                  p === safePage
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200 hover:bg-blue-50'
                }`}
              >
                {formatNumber(p)}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('auditLog.next')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
