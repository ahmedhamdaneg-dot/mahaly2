import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceStatus,
  AuditLogEntry,
  Customer,
  DisbursementRecord,
  Employee,
  EmployeeAttendanceRecord,
  Expense,
  Invoice,
  SalesReturn,
  StoreSettings,
} from '../types/store';
import {
  downloadEmptyExcelTemplate,
  EXCEL_EMPLOYEE_ALIASES,
  exportToExcel,
  isSampleImportName,
  parseExcelFile,
  readExcelAlias,
} from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { computeMonthlyPayrollSummary } from '../utils/phase8';
import { ConfirmModal } from './ConfirmModal';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useI18n } from '../i18n';

interface DisbursementsViewProps {
  employees: Employee[];
  suppliers: Customer[];
  disbursements: DisbursementRecord[];
  invoices?: Invoice[];
  salesReturns?: SalesReturn[];
  employeeAttendance?: EmployeeAttendanceRecord[];
  nextVoucherNumber: number;
  settings: StoreSettings;
  onAddEmployee: (emp: Omit<Employee, 'id'>) => void;
  onUpdateEmployee: (emp: Employee) => void;
  onDeleteEmployee: (id: string) => void;
  onSaveAttendance?: (record: Omit<EmployeeAttendanceRecord, 'id'>) => void;
  onDeleteAttendance?: (id: string) => void;
  onCreateSalaryDisbursement: (payload: {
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
  onCreateOtherDisbursement: (payload: {
    kind: 'expense' | 'supplier';
    title: string;
    amount: number;
    expenseCategory?: Expense['category'];
    supplierId?: string;
    date: string;
    note: string;
  }) => void;
  onDeleteDisbursement: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const EXPENSE_LABEL_KEYS: Record<Expense['category'], string> = {
  rent: 'disbursements.expRent',
  utilities: 'disbursements.expUtilities',
  salaries: 'disbursements.expSalaries',
  transport: 'disbursements.expTransport',
  other: 'disbursements.expOther',
};

const PAGE_SIZE = 8;

export const DisbursementsView: React.FC<DisbursementsViewProps> = ({
  employees,
  suppliers,
  disbursements,
  invoices = [],
  salesReturns = [],
  employeeAttendance = [],
  nextVoucherNumber,
  settings,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onSaveAttendance,
  onDeleteAttendance,
  onCreateSalaryDisbursement,
  onCreateOtherDisbursement,
  onDeleteDisbursement,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const expenseLabel = (cat: Expense['category']) => t(EXPENSE_LABEL_KEYS[cat]);
  const [subTab, setSubTab] = useState<'salary' | 'other' | 'employees' | 'attendance'>(
    'salary'
  );

  // Salary form state
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [salaryMonth, setSalaryMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [baseSalary, setBaseSalary] = useState(0);
  const [advances, setAdvances] = useState(0);
  const [deductions, setDeductions] = useState(0);
  const [bonuses, setBonuses] = useState(0);
  const [salaryDate, setSalaryDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [salaryNote, setSalaryNote] = useState('');

  // Attendance quick recorder state
  const [attEmpId, setAttEmpId] = useState(employees[0]?.id || '');
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');
  const [attCheckIn, setAttCheckIn] = useState('09:00');
  const [attCheckOut, setAttCheckOut] = useState('17:00');
  const [attLateMinutes, setAttLateMinutes] = useState('0');
  const [attNote, setAttNote] = useState('');

  // Other disbursement form state
  const [otherType, setOtherType] = useState<'expense' | 'supplier'>('expense');
  const [expenseCategory, setExpenseCategory] =
    useState<Expense['category']>('rent');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [otherTitle, setOtherTitle] = useState('');
  const [otherAmount, setOtherAmount] = useState<string>('');
  const [otherDate, setOtherDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [otherNote, setOtherNote] = useState('');

  // Employee modal state
  const [empModalOpen, setEmpModalOpen] = useState(false);

  useUnsavedChangesGuard(
    Boolean(otherAmount.trim()) ||
      Boolean(otherTitle.trim()) ||
      Boolean(empModalOpen)
  );
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [empForm, setEmpForm] = useState<Omit<Employee, 'id'>>({
    name: '',
    role: '',
    phone: '',
    baseSalary: 3500,
    commissionRate: 0,
    dailyWorkingHours: 8,
    active: true,
  });

  // Table filter/sort/pagination
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | DisbursementRecord['kind']>('all');
  const [sortField, setSortField] = useState<'number' | 'date' | 'amount'>('number');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [previewVoucher, setPreviewVoucher] = useState<DisbursementRecord | null>(null);
  const [deleteVoucherTarget, setDeleteVoucherTarget] =
    useState<DisbursementRecord | null>(null);
  const [deleteEmpTarget, setDeleteEmpTarget] = useState<Employee | null>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const monthlyPayrollSummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeMonthlyPayrollSummary>>();
    employees.forEach((emp) => {
      map.set(
        emp.id,
        computeMonthlyPayrollSummary({
          employee: emp,
          monthKey: salaryMonth,
          attendanceRecords: employeeAttendance,
          invoices,
          salesReturns,
        })
      );
    });
    return map;
  }, [employees, salaryMonth, employeeAttendance, invoices, salesReturns]);

  const selectedEmpPayroll = useMemo(
    () => (selectedEmpId ? monthlyPayrollSummaries.get(selectedEmpId) || null : null),
    [selectedEmpId, monthlyPayrollSummaries]
  );

  const netSalary = useMemo(
    () => Math.max(0, baseSalary + bonuses - advances - deductions),
    [baseSalary, bonuses, advances, deductions]
  );

  const handleSelectEmployee = (id: string, monthOverride?: string) => {
    setSelectedEmpId(id);
    const emp = employees.find((e) => e.id === id);
    if (emp) {
      const summary = computeMonthlyPayrollSummary({
        employee: emp,
        monthKey: monthOverride || salaryMonth,
        attendanceRecords: employeeAttendance,
        invoices,
        salesReturns,
      });
      setBaseSalary(emp.baseSalary);
      setAdvances(0);
      setDeductions(summary.attendanceDeduction);
      setBonuses(summary.commissionAmount);
    } else {
      setBaseSalary(0);
      setDeductions(0);
      setBonuses(0);
    }
  };

  const handleSalarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      onNotify(t('disbursements.errSelectEmpFirst'), 'error');
      return;
    }
    if (netSalary <= 0) {
      onNotify(t('disbursements.errNetSalaryPositive'), 'error');
      return;
    }
    onCreateSalaryDisbursement({
      employeeId: selectedEmpId,
      salaryMonth,
      baseSalary,
      advances,
      deductions,
      bonuses,
      commissionAmount: selectedEmpPayroll?.commissionAmount || 0,
      attendanceDeduction: selectedEmpPayroll?.attendanceDeduction || 0,
      absenceDays: selectedEmpPayroll?.absentDays || 0,
      lateMinutes: selectedEmpPayroll?.totalLateMinutes || 0,
      date: new Date(`${salaryDate}T12:00:00`).toISOString(),
      note: salaryNote.trim(),
    });
    setSelectedEmpId('');
    setBaseSalary(0);
    setAdvances(0);
    setDeductions(0);
    setBonuses(0);
    setSalaryNote('');
  };

  const handleAttendanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAttendance) return;
    const emp = employees.find((x) => x.id === attEmpId);
    if (!emp) {
      onNotify(t('disbursements.errSelectEmp'), 'error');
      return;
    }
    onSaveAttendance({
      employeeId: emp.id,
      employeeName: emp.name,
      date: attDate,
      status: attStatus,
      checkIn: attStatus === 'present' ? attCheckIn : undefined,
      checkOut: attStatus === 'present' ? attCheckOut : undefined,
      lateMinutes:
        attStatus === 'present' ? Math.max(0, Number(attLateMinutes) || 0) : 0,
      note: attNote.trim() || undefined,
    });
    setAttLateMinutes('0');
    setAttNote('');
  };

  const handleOtherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.max(0, Number(otherAmount) || 0);
    if (numeric <= 0) {
      onNotify(t('disbursements.errAmountPositive'), 'error');
      return;
    }
    if (otherType === 'supplier') {
      const sup = suppliers.find((s) => s.id === selectedSupplierId);
      if (!sup) {
        onNotify(t('disbursements.errSelectSupplierFirst'), 'error');
        return;
      }
      onCreateOtherDisbursement({
        kind: 'supplier',
        title: otherTitle.trim() || t('disbursements.defaultSupplierTitle', { name: sup.name }),
        amount: numeric,
        supplierId: sup.id,
        date: new Date(`${otherDate}T12:00:00`).toISOString(),
        note: otherNote.trim(),
      });
    } else {
      if (!otherTitle.trim()) {
        onNotify(t('disbursements.errEnterTitle'), 'error');
        return;
      }
      onCreateOtherDisbursement({
        kind: 'expense',
        title: otherTitle.trim(),
        amount: numeric,
        expenseCategory,
        date: new Date(`${otherDate}T12:00:00`).toISOString(),
        note: otherNote.trim(),
      });
    }
    setOtherTitle('');
    setOtherAmount('');
    setOtherNote('');
    setSelectedSupplierId('');
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empForm.name.trim()) {
      onNotify(t('disbursements.errEnterEmpName'), 'error');
      return;
    }
    if (editingEmployee) {
      onUpdateEmployee({ ...empForm, id: editingEmployee.id });
    } else {
      onAddEmployee(empForm);
    }
    setEmpModalOpen(false);
  };

  const filteredDisbursements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = disbursements.filter((d) => {
      const matchesKind = kindFilter === 'all' || d.kind === kindFilter;
      const matchesQ =
        !q ||
        d.title.toLowerCase().includes(q) ||
        String(d.voucherNumber).includes(q) ||
        (d.employeeName || '').toLowerCase().includes(q) ||
        (d.supplierName || '').toLowerCase().includes(q);
      return matchesKind && matchesQ;
    });
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'number') cmp = a.voucherNumber - b.voucherNumber;
      else if (sortField === 'amount') cmp = a.amount - b.amount;
      else cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [disbursements, search, kindFilter, sortField, sortDir]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDisbursements.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const pagedDisbursements = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDisbursements.slice(start, start + PAGE_SIZE);
  }, [filteredDisbursements, safePage]);

  const totalPaid = useMemo(
    () => filteredDisbursements.reduce((s, d) => s + d.amount, 0),
    [filteredDisbursements]
  );

  const toggleSort = (field: 'number' | 'date' | 'amount') => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const handleExportExcel = () => {
    if (subTab === 'employees') {
      const rows = employees.map((emp) => ({
        [t('disbursements.excelColName')]: emp.name,
        [t('disbursements.excelColRole')]: emp.role,
        [t('disbursements.excelColPhone')]: emp.phone,
        [t('disbursements.excelColBaseSalary')]: emp.baseSalary,
        [t('disbursements.excelColStatus')]: emp.active
          ? t('disbursements.statusActive')
          : t('disbursements.statusStopped'),
      }));
      exportToExcel(rows, t('disbursements.exportEmpSheet'), 'employees.xlsx');
      onLogAction(
        'export',
        t('disbursements.exportLogEntity'),
        t('disbursements.exportEmpLog', { count: rows.length })
      );
      onNotify(t('disbursements.exportEmpSuccess'));
    } else {
      const rows = filteredDisbursements.map((d) => ({
        [t('disbursements.excelColVoucherNo')]: d.voucherNumber,
        [t('disbursements.excelColDate')]: formatDateTimeArabic(d.date),
        [t('disbursements.excelColKind')]:
          d.kind === 'salary'
            ? t('disbursements.kindSalaryShort')
            : d.kind === 'supplier'
            ? t('disbursements.kindSupplierShort')
            : t('disbursements.kindExpenseExcel'),
        [t('disbursements.excelColTitle')]: d.title,
        [t('disbursements.excelColAmount')]: d.amount,
        [t('disbursements.excelColActor')]: d.createdBy,
      }));
      exportToExcel(rows, t('disbursements.exportLedgerSheet'), 'disbursements.xlsx');
      onLogAction(
        'export',
        t('disbursements.exportLogEntity'),
        t('disbursements.exportLedgerLog', { count: rows.length })
      );
      onNotify(t('disbursements.exportLedgerSuccess'));
    }
  };

  const handleDownloadEmpTemplate = () => {
    downloadEmptyExcelTemplate(
      [
        t('disbursements.excelColName'),
        t('disbursements.excelColRole'),
        t('disbursements.excelColPhone'),
        t('disbursements.excelColBaseSalary'),
      ],
      {
        [t('disbursements.excelColName')]: t('disbursements.tplSampleName'),
        [t('disbursements.excelColRole')]: t('disbursements.tplSampleRole'),
        [t('disbursements.excelColPhone')]: '01099887766',
        [t('disbursements.excelColBaseSalary')]: 4000,
      },
      t('disbursements.tplSheetName'),
      'employees-template.xlsx'
    );
    onNotify(t('disbursements.tplDownloaded'));
  };

  const handleImportEmployees = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      let count = 0;
      const samplePrefix = t('disbursements.tplSampleName').split(':')[0];
      rows.forEach((r) => {
        const name = String(
          readExcelAlias(r, t('disbursements.excelColName'), EXCEL_EMPLOYEE_ALIASES.name) || ''
        ).trim();
        if (!name || isSampleImportName(name, samplePrefix)) {
          return;
        }
        onAddEmployee({
          name,
          role: String(
            readExcelAlias(r, t('disbursements.excelColRole'), EXCEL_EMPLOYEE_ALIASES.role) ||
              t('disbursements.defaultRole')
          ),
          phone: String(
            readExcelAlias(r, t('disbursements.excelColPhone'), EXCEL_EMPLOYEE_ALIASES.phone) || ''
          ),
          baseSalary: Math.max(
            0,
            Number(
              readExcelAlias(
                r,
                t('disbursements.excelColBaseSalary'),
                EXCEL_EMPLOYEE_ALIASES.baseSalary
              ) || 0
            )
          ),
          active: true,
        });
        count++;
      });
      if (count > 0) {
        onLogAction(
          'import',
          t('disbursements.exportLogEntity'),
          t('disbursements.importLogDetails', { count })
        );
        onNotify(t('disbursements.importSuccess', { count: formatNumber(count) }));
      } else {
        onNotify(t('disbursements.importNoData'), 'error');
      }
    } catch {
      onNotify(t('b3Common.excelReadError'), 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto desktop-scroll pe-1">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('disbursements.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('disbursements.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportEmployees}
            className="hidden"
          />
          {subTab === 'employees' && (
            <>
              <button
                type="button"
                onClick={handleDownloadEmpTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{t('b3Common.emptyTemplate')}</span>
              </button>
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>{t('disbursements.importEmployeesBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingEmployee(null);
                  setEmpForm({
                    name: '',
                    role: '',
                    phone: '',
                    baseSalary: 3500,
                    commissionRate: 0,
                    dailyWorkingHours: 8,
                    active: true,
                  });
                  setEmpModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('disbursements.addEmployeeBtn')}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('b3Common.exportExcel')}</span>
          </button>
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="bg-white rounded-xl border border-blue-100 p-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg text-xs flex-wrap">
          <button
            type="button"
            onClick={() => setSubTab('salary')}
            className={`px-3.5 py-1.5 font-bold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'salary'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{t('disbursements.tabSalary')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`px-3.5 py-1.5 font-bold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'attendance'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{t('disbursements.tabAttendance')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('other')}
            className={`px-3.5 py-1.5 font-bold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'other'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>{t('disbursements.tabOther')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`px-3.5 py-1.5 font-bold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'employees'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t('disbursements.tabEmployees', { count: formatNumber(employees.length) })}</span>
          </button>
        </div>

        <div className="text-xs font-bold text-slate-600 px-2 tabular-nums">
          {t('disbursements.nextVoucherLabel')}{' '}
          <span className="text-blue-700">#{formatNumber(nextVoucherNumber)}</span>
        </div>
      </div>

      {/* Top Entry Form OR Employees Table */}
      {subTab === 'salary' && (
        <form
          onSubmit={handleSalarySubmit}
          className="bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs shrink-0"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.employeeLabel')}</label>
              <select
                required
                value={selectedEmpId}
                onChange={(e) => handleSelectEmployee(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">{t('disbursements.selectEmployeePlaceholder')}</option>
                {employees
                  .filter((e) => e.active)
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.role})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.forMonthLabel')}
              </label>
              <input
                type="month"
                required
                value={salaryMonth}
                onChange={(e) => {
                  setSalaryMonth(e.target.value);
                  if (selectedEmpId) handleSelectEmployee(selectedEmpId, e.target.value);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.disbursementDateLabel')}
              </label>
              <input
                type="date"
                required
                value={salaryDate}
                onChange={(e) => setSalaryDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.baseSalaryLabel', { currency })}
              </label>
              <input
                type="number"
                min="0"
                step="50"
                required
                value={baseSalary || ''}
                onChange={(e) => setBaseSalary(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.bonusesLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={bonuses || ''}
                onChange={(e) => setBonuses(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-emerald-700 tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.advancesLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={advances || ''}
                onChange={(e) => setAdvances(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-amber-700 tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.deductionsLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={deductions || ''}
                onChange={(e) => setDeductions(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-rose-600 tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.notes')}</label>
              <input
                type="text"
                value={salaryNote}
                onChange={(e) => setSalaryNote(e.target.value)}
                placeholder={t('disbursements.notesPlaceholderSalary')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {selectedEmpPayroll && (
            <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-100 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
              <div className="text-slate-700">
                {t('disbursements.payrollSummaryLine', {
                  month: salaryMonth,
                  present: formatNumber(selectedEmpPayroll.presentDays),
                  absent: formatNumber(selectedEmpPayroll.absentDays),
                  late: formatNumber(selectedEmpPayroll.totalLateMinutes),
                  deduction: formatCurrency(selectedEmpPayroll.attendanceDeduction, currency),
                  rate: formatNumber(selectedEmpPayroll.commissionRate),
                  sales: formatCurrency(selectedEmpPayroll.attributedSalesTotal, currency),
                  commission: formatCurrency(selectedEmpPayroll.commissionAmount, currency),
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeductions(selectedEmpPayroll.attendanceDeduction);
                  setBonuses(selectedEmpPayroll.commissionAmount);
                }}
                className="px-2.5 py-1 bg-blue-600 text-white rounded font-bold cursor-pointer whitespace-nowrap"
              >
                {t('disbursements.recalcBtn')}
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <span className="text-slate-600 font-semibold">{t('disbursements.netSalaryDueLabel')}</span>
              <span className="text-lg font-extrabold text-blue-700 tabular-nums">
                {formatCurrency(netSalary, currency)}
              </span>
            </div>

            <button
              type="submit"
              disabled={!selectedEmpId || netSalary <= 0}
              className="inline-flex items-center gap-2 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('disbursements.submitSalaryBtn')}</span>
            </button>
          </div>
        </form>
      )}

      {subTab === 'attendance' && (
        <div className="space-y-4 shrink-0">
          {onSaveAttendance && (
            <form
              onSubmit={handleAttendanceSubmit}
              className="bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs"
            >
              <div className="font-bold text-sm text-slate-900 pb-2 border-b border-slate-100">
                {t('disbursements.attFormTitle')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.employeeLabel')}</label>
                  <select
                    value={attEmpId}
                    onChange={(e) => setAttEmpId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.date')}</label>
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.status')}</label>
                  <select
                    value={attStatus}
                    onChange={(e) =>
                      setAttStatus(e.target.value as AttendanceStatus)
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="present">{t('disbursements.attStatusPresent')}</option>
                    <option value="absent">{t('disbursements.attStatusAbsent')}</option>
                    <option value="leave">{t('disbursements.attStatusLeave')}</option>
                  </select>
                </div>
                {attStatus === 'present' ? (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.attCheckIn')}</label>
                        <input
                          type="time"
                          value={attCheckIn}
                          onChange={(e) => setAttCheckIn(e.target.value)}
                          className="w-full px-2 py-2 border border-slate-200 rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.attCheckOut')}</label>
                        <input
                          type="time"
                          value={attCheckOut}
                          onChange={(e) => setAttCheckOut(e.target.value)}
                          className="w-full px-2 py-2 border border-slate-200 rounded-lg tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('disbursements.attLateMinutes')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={attLateMinutes}
                        onChange={(e) => setAttLateMinutes(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                  </>
                ) : (
                  <div className="lg:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.attReasonLabel')}</label>
                    <input
                      type="text"
                      value={attNote}
                      onChange={(e) => setAttNote(e.target.value)}
                      placeholder={t('disbursements.attReasonPlaceholder')}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className="py-2 px-4 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('disbursements.attSaveBtn')}
                </button>
              </div>
            </form>
          )}

          {/* Monthly Payroll & Commission Summary */}
          <div className="bg-white rounded-xl border border-blue-100 overflow-hidden">
            <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-slate-900">
                {t('disbursements.attSummaryTitle')}
              </div>
              <input
                type="month"
                value={salaryMonth}
                onChange={(e) => setSalaryMonth(e.target.value)}
                className="px-2.5 py-1 border border-slate-200 rounded-lg bg-white font-bold tabular-nums"
              />
            </div>
            <div className="overflow-auto desktop-scroll">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-100">
                  <tr>
                    <th className="py-2 px-3">{t('disbursements.employeeLabel')}</th>
                    <th className="py-2 px-3 text-center">{t('disbursements.colAttCounts')}</th>
                    <th className="py-2 px-3">{t('disbursements.colAttDeduction')}</th>
                    <th className="py-2 px-3">{t('disbursements.colEmpSales')}</th>
                    <th className="py-2 px-3">{t('disbursements.colEmpCommission')}</th>
                    <th className="py-2 px-3">{t('disbursements.colSuggestedNet')}</th>
                    <th className="py-2 px-3 text-center">{t('disbursements.colPreparePay')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {employees.map((emp) => {
                    const s = monthlyPayrollSummaries.get(emp.id);
                    if (!s) return null;
                    return (
                      <tr key={emp.id} className="hover:bg-blue-50/30">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          <div>{emp.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {emp.role} · {t('disbursements.baseShort', { amount: formatCurrency(emp.baseSalary, currency) })}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="text-emerald-700 font-bold">{formatNumber(s.presentDays)}</span> /{' '}
                          <span className="text-rose-600 font-bold">{formatNumber(s.absentDays)}</span> /{' '}
                          <span className="text-blue-700 font-bold">{formatNumber(s.leaveDays)}</span>
                          {s.totalLateMinutes > 0 && (
                            <div className="text-[10px] text-amber-700">
                              {t('disbursements.latePrefix', { minutes: formatNumber(s.totalLateMinutes) })}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-rose-600 font-bold">
                          {s.attendanceDeduction > 0
                            ? `-${formatCurrency(s.attendanceDeduction, currency)}`
                            : formatNumber(0)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {formatCurrency(s.attributedSalesTotal, currency)} (
                          {formatNumber(s.commissionRate)}%)
                        </td>
                        <td className="py-2.5 px-3 text-emerald-700 font-bold">
                          +{formatCurrency(s.commissionAmount, currency)}
                        </td>
                        <td className="py-2.5 px-3 font-extrabold text-blue-700">
                          {formatCurrency(s.suggestedNetSalary, currency)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectEmployee(emp.id, salaryMonth);
                              setSubTab('salary');
                            }}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold cursor-pointer whitespace-nowrap"
                          >
                            {t('disbursements.preparePayBtn')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recorded daily logs */}
          {employeeAttendance.length > 0 && (
            <div className="bg-white rounded-xl border border-blue-100 p-3">
              <div className="font-bold text-xs text-slate-800 mb-2">
                {t('disbursements.recentAttTitle', { count: formatNumber(employeeAttendance.length) })}
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                {employeeAttendance.slice(0, 12).map((rec) => (
                  <div
                    key={rec.id}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-2 tabular-nums"
                  >
                    <strong className="text-slate-800">{rec.employeeName}</strong>
                    <span className="text-slate-500">{formatDateArabic(rec.date)}</span>
                    <span
                      className={`font-bold ${
                        rec.status === 'absent'
                          ? 'text-rose-600'
                          : rec.status === 'leave'
                          ? 'text-blue-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {rec.status === 'present'
                        ? `${t('disbursements.attStatusPresent')}${
                            rec.lateMinutes
                              ? t('disbursements.lateBadge', { minutes: formatNumber(rec.lateMinutes) })
                              : ''
                          }`
                        : rec.status === 'absent'
                        ? t('disbursements.attStatusAbsentShort')
                        : t('disbursements.attStatusLeaveShort')}
                    </span>
                    {onDeleteAttendance && (
                      <button
                        type="button"
                        onClick={() => onDeleteAttendance(rec.id)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        title={t('disbursements.deleteRecordTitle')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'other' && (
        <form
          onSubmit={handleOtherSubmit}
          className="bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs shrink-0"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.otherTypeLabel')}</label>
              <select
                value={otherType}
                onChange={(e) =>
                  setOtherType(e.target.value as 'expense' | 'supplier')
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="expense">{t('disbursements.otherTypeExpense')}</option>
                <option value="supplier">{t('disbursements.otherTypeSupplier')}</option>
              </select>
            </div>

            {otherType === 'expense' ? (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('disbursements.expenseCategoryLabel')}
                </label>
                <select
                  value={expenseCategory}
                  onChange={(e) =>
                    setExpenseCategory(e.target.value as Expense['category'])
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="rent">{t('disbursements.expRent')}</option>
                  <option value="utilities">{t('disbursements.expUtilities')}</option>
                  <option value="transport">{t('disbursements.expTransport')}</option>
                  <option value="other">{t('disbursements.expOtherShort')}</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('disbursements.selectSupplierLabel')}
                </label>
                <select
                  required
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">{t('disbursements.selectSupplierPlaceholder')}</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {t('disbursements.supplierDueOption', {
                        name: sup.name,
                        balance: formatCurrency(sup.balance, currency),
                      })}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.otherTitleLabel')}
              </label>
              <input
                type="text"
                required={otherType === 'expense'}
                value={otherTitle}
                onChange={(e) => setOtherTitle(e.target.value)}
                placeholder={
                  otherType === 'supplier'
                    ? t('disbursements.otherTitlePlaceholderSup')
                    : t('disbursements.otherTitlePlaceholderExp')
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('disbursements.amountLabel', { currency })}
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                required
                value={otherAmount}
                onChange={(e) => setOtherAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.date')}</label>
              <input
                type="date"
                required
                value={otherDate}
                onChange={(e) => setOtherDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.notes')}</label>
              <input
                type="text"
                value={otherNote}
                onChange={(e) => setOtherNote(e.target.value)}
                placeholder={t('disbursements.otherNotePlaceholder')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-2 px-4 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('disbursements.submitOtherBtn')}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {subTab === 'employees' ? (
        <div className="bg-white rounded-xl border border-blue-100 flex-1 min-h-[260px] overflow-auto desktop-scroll">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4">{t('disbursements.colEmpName')}</th>
                <th className="py-2.5 px-4">{t('disbursements.colEmpRole')}</th>
                <th className="py-2.5 px-4">{t('disbursements.colEmpPhone')}</th>
                <th className="py-2.5 px-4">{t('disbursements.colEmpBaseSalary')}</th>
                <th className="py-2.5 px-4 text-center">{t('b3Common.status')}</th>
                <th className="py-2.5 px-4 text-center">{t('b3Common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-blue-50/40">
                  <td className="py-2.5 px-4 font-bold text-slate-900">{emp.name}</td>
                  <td className="py-2.5 px-4 text-slate-600">{emp.role}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                    {emp.phone}
                  </td>
                  <td className="py-2.5 px-4 font-extrabold text-blue-700 tabular-nums">
                    {formatCurrency(emp.baseSalary, currency)}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                        emp.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {emp.active ? t('disbursements.statusActive') : t('disbursements.statusInactive')}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center justify-center gap-1">
                      <InteractiveIconButton
                        onClick={() => {
                          setEditingEmployee(emp);
                          setEmpForm({
                            name: emp.name,
                            role: emp.role,
                            phone: emp.phone,
                            baseSalary: emp.baseSalary,
                            commissionRate: emp.commissionRate || 0,
                            dailyWorkingHours: emp.dailyWorkingHours || 8,
                            active: emp.active,
                          });
                          setEmpModalOpen(true);
                        }}
                        title={t('disbursements.editEmpTitle')}
                        className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                      >
                        <Edit3 className="w-4 h-4" />
                      </InteractiveIconButton>
                      <InteractiveIconButton
                        onClick={() => setDeleteEmpTarget(emp)}
                        title={t('disbursements.deleteEmpTitle')}
                        rippleColor="bg-rose-400/40"
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </InteractiveIconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Disbursements Ledger Table */
        <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden flex-1 min-h-[260px]">
          <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('disbursements.searchPlaceholder')}
                  className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                value={kindFilter}
                onChange={(e) => {
                  setKindFilter(
                    e.target.value as 'all' | DisbursementRecord['kind']
                  );
                  setPage(1);
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                <option value="all">{t('disbursements.allKinds')}</option>
                <option value="salary">{t('disbursements.kindSalary')}</option>
                <option value="expense">{t('disbursements.kindExpense')}</option>
                <option value="supplier">{t('disbursements.kindSupplier')}</option>
              </select>
            </div>

            <div className="font-bold text-slate-700 tabular-nums">
              {t('disbursements.totalPaidLabel')}{' '}
              <span className="text-rose-600 text-sm">
                {formatCurrency(totalPaid, currency)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto desktop-scroll">
            <table className="w-full text-start border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('number')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('disbursements.colVoucherNo')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('b3Common.date')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">{t('disbursements.colKind')}</th>
                  <th className="py-2.5 px-4">{t('disbursements.colTitle')}</th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('amount')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('disbursements.colAmountPaid')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-center">{t('b3Common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedDisbursements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      {t('disbursements.emptyDisbursements')}
                    </td>
                  </tr>
                ) : (
                  pagedDisbursements.map((d) => (
                    <tr key={d.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                        #{formatNumber(d.voucherNumber)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                        {formatDateTimeArabic(d.date)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                            d.kind === 'salary'
                              ? 'bg-indigo-50 text-indigo-700'
                              : d.kind === 'supplier'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {d.kind === 'salary'
                            ? t('disbursements.kindSalaryShort')
                            : d.kind === 'supplier'
                            ? t('disbursements.kindSupplierShort')
                            : expenseLabel(d.expenseCategory || 'other')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        <div>{d.title}</div>
                        {d.kind === 'salary' && (
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            {t('disbursements.salaryBreakdown', {
                              base: formatCurrency(d.baseSalary || 0, currency),
                              bonuses: formatCurrency(d.bonuses || 0, currency),
                              deductions: formatCurrency(
                                (d.advances || 0) + (d.deductions || 0),
                                currency
                              ),
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-extrabold text-rose-600 tabular-nums">
                        {formatCurrency(d.amount, currency)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <InteractiveIconButton
                            onClick={() => setPreviewVoucher(d)}
                            title={t('disbursements.viewPrintTitle')}
                            className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                          >
                            <Eye className="w-4 h-4" />
                          </InteractiveIconButton>
                          <InteractiveIconButton
                            onClick={() => setDeleteVoucherTarget(d)}
                            title={t('disbursements.deleteVoucherTitle')}
                            rippleColor="bg-rose-400/40"
                            className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </InteractiveIconButton>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 bg-[#F8FAFF] flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              {t('disbursements.paginationInfo', {
                total: formatNumber(filteredDisbursements.length),
                page: formatNumber(safePage),
                pages: formatNumber(totalPages),
              })}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                {dir === 'rtl' ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5" />
                )}
                <span>{t('b3Common.prev')}</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{t('b3Common.next')}</span>
                {dir === 'rtl' ? (
                  <ChevronLeft className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Employee Modal */}
      {empModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingEmployee ? t('disbursements.editEmpTitle') : t('disbursements.empModalAddTitle')}
              </h3>
              <InteractiveIconButton
                onClick={() => setEmpModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleSaveEmployee} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.fieldName')}</label>
                <input
                  type="text"
                  required
                  value={empForm.name}
                  onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.fieldRole')}</label>
                <input
                  type="text"
                  required
                  value={empForm.role}
                  onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })}
                  placeholder={t('disbursements.fieldRolePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('disbursements.fieldPhone')}</label>
                  <input
                    type="text"
                    value={empForm.phone}
                    onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('disbursements.baseSalaryLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    required
                    value={empForm.baseSalary}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        baseSalary: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('disbursements.fieldCommissionRate')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="25"
                    step="0.25"
                    value={empForm.commissionRate || 0}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        commissionRate: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('disbursements.fieldDailyHours')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    value={empForm.dailyWorkingHours || 8}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        dailyWorkingHours: Math.max(1, Number(e.target.value) || 8),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={empForm.active}
                  onChange={(e) => setEmpForm({ ...empForm, active: e.target.checked })}
                />
                <span>{t('disbursements.fieldActiveCheck')}</span>
              </label>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('b3Common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('disbursements.saveEmpBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Voucher Modal */}
      {previewVoucher && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                {t('disbursements.voucherModalTitle', { number: formatNumber(previewVoucher.voucherNumber) })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('b3Common.print')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setPreviewVoucher(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="printable-section p-6 text-xs space-y-4">
              <div className="flex items-start justify-between border-b-2 border-rose-600 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {settings.storeName}
                  </h2>
                  <p className="text-slate-500">{settings.address}</p>
                </div>
                <div className="text-end">
                  <div className="inline-block px-3 py-1 rounded-lg bg-rose-50 text-rose-700 font-extrabold text-sm">
                    {previewVoucher.kind === 'salary'
                      ? t('disbursements.slipSalaryTitle')
                      : t('disbursements.slipCashTitle')}
                  </div>
                  <div className="font-bold mt-1 tabular-nums">
                    {t('disbursements.slipVoucherNo', { number: formatNumber(previewVoucher.voucherNumber) })}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {formatDateTimeArabic(previewVoucher.date)}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('disbursements.slipTitleColon')}</span>
                  <strong className="text-slate-900">{previewVoucher.title}</strong>
                </div>
                {previewVoucher.kind === 'salary' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t('disbursements.slipEmpColon')}</span>
                      <strong>{previewVoucher.employeeName}</strong>
                    </div>
                    <div className="flex justify-between tabular-nums">
                      <span className="text-slate-500">{t('disbursements.slipBaseColon')}</span>
                      <span>{formatCurrency(previewVoucher.baseSalary || 0, currency)}</span>
                    </div>
                    <div className="flex justify-between tabular-nums text-emerald-700">
                      <span>{t('disbursements.slipBonusesColon')}</span>
                      <span>+{formatCurrency(previewVoucher.bonuses || 0, currency)}</span>
                    </div>
                    <div className="flex justify-between tabular-nums text-rose-600">
                      <span>{t('disbursements.slipDeductionsColon')}</span>
                      <span>
                        -
                        {formatCurrency(
                          (previewVoucher.advances || 0) +
                            (previewVoucher.deductions || 0),
                          currency
                        )}
                      </span>
                    </div>
                  </>
                )}
                <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
                  <span className="font-bold text-slate-800">{t('disbursements.slipNetPaidColon')}</span>
                  <span className="text-lg font-extrabold text-rose-600 tabular-nums">
                    {formatCurrency(previewVoucher.amount, currency)}
                  </span>
                </div>
              </div>

              {previewVoucher.note && (
                <div>
                  <strong>{t('disbursements.slipNotesColon')}</strong> {previewVoucher.note}
                </div>
              )}

              <div className="pt-6 grid grid-cols-2 gap-8 text-center text-slate-600">
                <div className="border-t border-dashed border-slate-300 pt-2">
                  {t('disbursements.sigTreasurer', { name: previewVoucher.createdBy })}
                </div>
                <div className="border-t border-dashed border-slate-300 pt-2">
                  {t('disbursements.sigReceiver')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteVoucherTarget)}
        title={t('disbursements.confirmDeleteVoucherTitle')}
        message={
          deleteVoucherTarget
            ? t('disbursements.confirmDeleteVoucherMsg', {
                number: formatNumber(deleteVoucherTarget.voucherNumber),
              })
            : ''
        }
        confirmLabel={t('disbursements.confirmDeleteBtn')}
        onConfirm={() => {
          if (deleteVoucherTarget) {
            onDeleteDisbursement(deleteVoucherTarget.id);
            setDeleteVoucherTarget(null);
          }
        }}
        onCancel={() => setDeleteVoucherTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteEmpTarget)}
        title={t('disbursements.confirmDeleteEmpTitle')}
        message={
          deleteEmpTarget
            ? t('disbursements.confirmDeleteEmpMsg', { name: deleteEmpTarget.name })
            : ''
        }
        confirmLabel={t('disbursements.confirmDeleteBtn')}
        onConfirm={() => {
          if (deleteEmpTarget) {
            onDeleteEmployee(deleteEmpTarget.id);
            setDeleteEmpTarget(null);
          }
        }}
        onCancel={() => setDeleteEmpTarget(null)}
      />
    </div>
  );
};
