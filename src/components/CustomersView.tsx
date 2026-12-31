import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Banknote,
  Building2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Customer,
  CustomerProject,
  Invoice,
  PaymentRecord,
  PurchaseInvoice,
  PurchaseReturn,
  SalesReturn,
  StoreSettings,
} from '../types/store';
import {
  downloadEmptyExcelTemplate,
  exportToExcel,
  parseExcelFile,
} from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { DEFAULT_WHATSAPP_TEMPLATES, renderWhatsAppTemplate } from '../utils/whatsapp';
import { AccountStatementModal } from './AccountStatementModal';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { WhatsAppSendModal } from './WhatsAppSendModal';
import { ActionBar } from './layout/AdaptiveLayout';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface CustomersViewProps {
  customers: Customer[];
  payments: PaymentRecord[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns: PurchaseReturn[];
  customerProjects?: CustomerProject[];
  settings: StoreSettings;
  initialTab?: 'customers' | 'suppliers';
  tabNonce?: number;
  onAddCustomer: (customer: Omit<Customer, 'id' | 'lastActivity'>) => void;
  onUpdateCustomer: (customer: Customer) => void;
  onDeleteCustomer: (id: string) => void;
  onCollectPayment: (customerId: string, amount: number, note: string) => void;
  onOpenCustomerProjects?: (customerId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'import' | 'export',
    entity: string,
    details: string
  ) => void;
}

type SortKey = 'name' | 'balance' | 'creditLimit';

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  payments,
  invoices,
  salesReturns = [],
  purchaseInvoices,
  purchaseReturns,
  customerProjects = [],
  settings,
  initialTab = 'customers',
  tabNonce = 0,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onCollectPayment,
  onOpenCustomerProjects,
  onNotify,
  onLogAction,
}) => {
  const {
    canAction,
    isFieldVisible,
    isFieldReadOnly,
    isFieldRequired,
    getFieldLabel,
  } = useTenantCustomization();
  const canDeleteAction = canAction('delete');
  const canEditAction = canAction('edit');
  const canWhatsappAction = canAction('whatsapp');
  const canPrintAction = canAction('print');
  const currency = settings.currency;
  const [tab, setTab] = useState<'customers' | 'suppliers'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, tabNonce]);
  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'with_balance' | 'clear'>(
    'all'
  );
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [statementCustomer, setStatementCustomer] = useState<Customer | null>(null);
  const [paymentModalCustomer, setPaymentModalCustomer] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [waCustomer, setWaCustomer] = useState<Customer | null>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  useUnsavedChangesGuard(modalOpen || Boolean(paymentModalCustomer));

  const [formState, setFormState] = useState<{
    name: string;
    type: 'contractor' | 'retail' | 'supplier';
    phone: string;
    address: string;
    taxNumber: string;
    commercialRegister: string;
    nationalId: string;
    buyerType: 'B' | 'P' | 'F';
    openingBalance: number;
    balance: number;
    creditLimit: number;
  }>({
    name: '',
    type: 'contractor',
    phone: '',
    address: '',
    taxNumber: '',
    commercialRegister: '',
    nationalId: '',
    buyerType: 'P',
    openingBalance: 0,
    balance: 0,
    creditLimit: 10000,
  });

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      const isSupplier = c.type === 'supplier';
      const matchesTab = tab === 'suppliers' ? isSupplier : !isSupplier;
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q);
      const matchesBalance =
        balanceFilter === 'all' ||
        (balanceFilter === 'with_balance' && c.balance > 0) ||
        (balanceFilter === 'clear' && c.balance === 0);
      return matchesTab && matchesQuery && matchesBalance;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'ar');
      else cmp = a[sortKey] - b[sortKey];
      return sortAsc ? cmp : -cmp;
    });
  }, [customers, tab, search, balanceFilter, sortKey, sortAsc]);

  useEffect(() => {
    setCurrentPage(1);
  }, [tab, search, balanceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredList.slice(start, start + pageSize);
  }, [filteredList, safePage]);

  const totalDebt = useMemo(() => {
    return customers
      .filter((c) => (tab === 'suppliers' ? c.type === 'supplier' : c.type !== 'supplier'))
      .reduce((sum, c) => sum + c.balance, 0);
  }, [customers, tab]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const openAddModal = () => {
    setEditingCustomer(null);
    setFormState({
      name: '',
      type: tab === 'suppliers' ? 'supplier' : 'contractor',
      phone: '',
      address: '',
      taxNumber: '',
      commercialRegister: '',
      nationalId: '',
      buyerType: 'P',
      openingBalance: 0,
      balance: 0,
      creditLimit: tab === 'suppliers' ? 30000 : 10000,
    });
    setModalOpen(true);
  };

  const openEditModal = (cust: Customer) => {
    setEditingCustomer(cust);
    setFormState({
      name: cust.name,
      type: cust.type,
      phone: cust.phone,
      address: cust.address || '',
      taxNumber: cust.taxNumber || '',
      commercialRegister: cust.commercialRegister || '',
      nationalId: cust.nationalId || '',
      buyerType: cust.buyerType || (cust.taxNumber ? 'B' : 'P'),
      openingBalance: cust.openingBalance ?? cust.balance,
      balance: cust.balance,
      creditLimit: cust.creditLimit,
    });
    setModalOpen(true);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) {
      onNotify('يرجى إدخال الاسم الكامل', 'error');
      return;
    }
    const formId = tab === 'suppliers' ? 'supplier' : 'customer';
    const phoneRequired = isFieldRequired(formId, 'phone');
    if (phoneRequired && !formState.phone.trim()) {
      onNotify(`يرجى إدخال ${getFieldLabel(formId, 'phone', 'رقم الهاتف')}`, 'error');
      return;
    }

    const cleanTaxPayload = {
      taxNumber: formState.taxNumber.trim() || undefined,
      commercialRegister: formState.commercialRegister.trim() || undefined,
      nationalId: formState.nationalId.trim() || undefined,
      buyerType: formState.buyerType,
    };

    if (editingCustomer) {
      onUpdateCustomer({
        ...editingCustomer,
        ...formState,
        ...cleanTaxPayload,
        type: tab === 'suppliers' ? 'supplier' : formState.type,
      });
    } else {
      onAddCustomer({
        ...formState,
        ...cleanTaxPayload,
        balance: formState.openingBalance,
        type: tab === 'suppliers' ? 'supplier' : formState.type,
      });
    }
    setModalOpen(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalCustomer) return;
    const amt = Number(paymentAmount) || 0;
    if (amt <= 0) {
      onNotify('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
      return;
    }
    onCollectPayment(
      paymentModalCustomer.id,
      amt,
      paymentNote.trim() ||
        (paymentModalCustomer.type === 'supplier'
          ? 'سداد دفعة للمورد'
          : 'دفعة نقدية محصلة')
    );
    setPaymentModalCustomer(null);
    setPaymentAmount('');
    setPaymentNote('');
  };

  const handleExportExcel = () => {
    const label = tab === 'suppliers' ? 'الموردين' : 'العملاء والمقاولين';
    const rows = filteredList.map((c) => ({
      الاسم: c.name,
      التصنيف:
        c.type === 'supplier' ? 'مورد' : c.type === 'contractor' ? 'مقاول' : 'عميل',
      الهاتف: c.phone,
      العنوان: c.address || '',
      'الرصيد الافتتاحي': c.openingBalance ?? 0,
      'الرصيد المستحق': c.balance,
      'الحد الائتماني': c.creditLimit,
    }));
    exportToExcel(
      rows,
      label,
      `${tab}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction('export', label, `تصدير ${filteredList.length} سجل إلى Excel`);
    onNotify(`تم تصدير جدول ${label} إلى Excel بنجاح`);
  };

  const handleDownloadTemplate = () => {
    const isSup = tab === 'suppliers';
    downloadEmptyExcelTemplate(
      ['الاسم', 'التصنيف', 'الهاتف', 'العنوان', 'الرصيد الافتتاحي', 'الحد الائتماني'],
      {
        الاسم: isSup ? 'مثال: شركة التوريدات الهندسية' : 'مثال: م. طارق محمود',
        التصنيف: isSup ? 'مورد' : 'مقاول',
        الهاتف: '01011223344',
        العنوان: 'شارع النيل',
        'الرصيد الافتتاحي': 0,
        'الحد الائتماني': 15000,
      },
      isSup ? 'نموذج الموردين' : 'نموذج العملاء',
      `${tab}-import-template.xlsx`
    );
    onNotify('تم تحميل نموذج Excel الفارغ بنجاح');
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      let added = 0;
      rows.forEach((row) => {
        const name = String(row['الاسم'] || '').trim();
        if (!name || name.startsWith('مثال:')) return;
        const typeStr = String(row['التصنيف'] || '');
        const resolvedType: Customer['type'] =
          tab === 'suppliers' || typeStr.includes('مورد')
            ? 'supplier'
            : typeStr.includes('تجزئة') || typeStr.includes('عميل')
            ? 'retail'
            : 'contractor';
        const opening = Math.max(0, Number(row['الرصيد الافتتاحي'] || 0));
        onAddCustomer({
          name,
          type: resolvedType,
          phone: String(row['الهاتف'] || '01000000000'),
          address: String(row['العنوان'] || ''),
          openingBalance: opening,
          balance: opening,
          creditLimit: Math.max(0, Number(row['الحد الائتماني'] || 10000)),
        });
        added++;
      });
      if (added > 0) {
        onLogAction(
          'import',
          tab === 'suppliers' ? 'الموردين' : 'العملاء',
          `استيراد ${added} حساب من ملف Excel`
        );
        onNotify(`تم استيراد ${formatNumber(added)} حساب بنجاح`);
      } else {
        onNotify('لم يتم العثور على بيانات صالحة للاستيراد', 'error');
      }
    } catch {
      onNotify('تعذر قراءة ملف Excel', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">العملاء والمقاولين والموردين</h1>
          <p className="text-xs text-slate-500">
            إدارة الحسابات، الأرصدة الافتتاحية، التحصيل والسداد، وكشوف الحساب القابلة للطباعة
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportExcel}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>نموذج فارغ</span>
          </button>
          <button
            type="button"
            onClick={() => excelInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Upload className="w-4 h-4 text-blue-600" />
            <span>استيراد Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{tab === 'suppliers' ? 'إضافة مورد جديد' : 'إضافة عميل / مقاول'}</span>
          </button>
        </div>
      </div>

      {/* Tabs + Search + Balance Filter + Summary */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`px-3.5 py-1.5 font-bold rounded-md transition-colors cursor-pointer ${
                tab === 'customers'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              العملاء والمقاولين
            </button>
            <button
              type="button"
              onClick={() => setTab('suppliers')}
              className={`px-3.5 py-1.5 font-bold rounded-md transition-colors cursor-pointer ${
                tab === 'suppliers'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              الموردين والشركات
            </button>
          </div>

          <div className="relative w-56">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم، الهاتف، أو العنوان..."
              className="w-full pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1 text-xs">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'with_balance', label: 'عليه رصيد' },
                { id: 'clear', label: 'خالص' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBalanceFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  balanceFilter === f.id
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs font-bold text-slate-700 tabular-nums">
          {tab === 'suppliers' ? 'إجمالي مستحقات الموردين: ' : 'إجمالي الآجل لدى العملاء: '}
          <span className="text-amber-700 text-sm">
            {formatCurrency(totalDebt, currency)}
          </span>
        </div>
      </div>

      {/* Grid: Table + Recent Collections */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto desktop-scroll">
            <table className="w-full text-right border-collapse">
              <thead className="bg-[#F4F8FF] text-slate-600 text-xs font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>الاسم</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  {isFieldVisible(tab === 'suppliers' ? 'supplier' : 'customer', 'phone') && (
                    <th className="py-2.5 px-3">الهاتف</th>
                  )}
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('creditLimit')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>الحد الائتماني</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('balance')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>الرصيد المستحق</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isFieldVisible(tab === 'suppliers' ? 'supplier' : 'customer', 'phone') ? 5 : 4}
                      className="py-10 text-center text-slate-400"
                    >
                      لا توجد حسابات مطابقة.
                    </td>
                  </tr>
                ) : (
                  paginatedList.map((cust) => (
                    <tr key={cust.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 inline-flex items-center justify-center shrink-0">
                            {cust.type === 'supplier' ? (
                              <Building2 className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </span>
                          <div>
                            <div className="font-bold text-slate-900">{cust.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {cust.type === 'supplier'
                                ? 'مورد'
                                : cust.type === 'contractor'
                                ? 'مقاول'
                                : 'عميل'}
                              {cust.address ? ` · ${cust.address}` : ''}
                              {cust.type !== 'supplier' &&
                              customerProjects.some((p) => p.customerId === cust.id)
                                ? ` · ${formatNumber(
                                    customerProjects.filter(
                                      (p) => p.customerId === cust.id
                                    ).length
                                  )} مشروع`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      {isFieldVisible(tab === 'suppliers' ? 'supplier' : 'customer', 'phone') && (
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {cust.phone}
                          </span>
                        </td>
                      )}
                      <td className="py-2.5 px-3 tabular-nums text-slate-600">
                        {formatCurrency(cust.creditLimit, currency)}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums font-extrabold">
                        <span
                          className={
                            cust.balance > 0 ? 'text-amber-700' : 'text-emerald-600'
                          }
                        >
                          {formatCurrency(cust.balance, currency)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <ActionBar
                          align="center"
                          wrap={false}
                          items={[
                            {
                              key: 'pay',
                              node: (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPaymentModalCustomer(cust);
                                    setPaymentAmount(cust.balance > 0 ? String(cust.balance) : '');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  <Banknote className="w-3.5 h-3.5" />
                                  <span>{cust.type === 'supplier' ? 'سداد' : 'تحصيل'}</span>
                                </button>
                              ),
                            },
                            {
                              key: 'projects',
                              visible: cust.type !== 'supplier' && Boolean(onOpenCustomerProjects),
                              node: (
                                <InteractiveIconButton
                                  onClick={() => onOpenCustomerProjects?.(cust.id)}
                                  title="مشاريع ومواقع العميل"
                                  className="w-7 h-7 rounded-lg text-emerald-700 hover:bg-emerald-50"
                                >
                                  <FolderKanban className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'whatsapp',
                              visible: canWhatsappAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => setWaCustomer(cust)}
                                  title="إرسال رسالة / تذكير واتساب"
                                  className="w-7 h-7 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'statement',
                              visible: canPrintAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => setStatementCustomer(cust)}
                                  title="كشف حساب تفصيلي وطباعة"
                                  className="w-7 h-7 rounded-lg text-blue-700 hover:bg-blue-100"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'edit',
                              visible: canEditAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => openEditModal(cust)}
                                  title="تعديل"
                                  className="w-7 h-7 rounded-lg text-slate-600 hover:bg-slate-100"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'delete',
                              visible: canDeleteAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => setDeleteTarget(cust)}
                                  title="حذف"
                                  rippleColor="bg-rose-400/40"
                                  className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
            <span className="tabular-nums">
              إجمالي السجلات: {formatNumber(filteredList.length)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                السابق
              </button>
              <span className="px-2 font-bold tabular-nums">
                {formatNumber(safePage)} / {formatNumber(totalPages)}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                التالي
              </button>
            </div>
          </div>
        </div>

        {/* Payment Records History */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-blue-100 p-4 flex flex-col overflow-hidden">
          <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
            سجل التحصيلات والمدفوعات
          </h2>
          <div className="flex-1 overflow-y-auto desktop-scroll divide-y divide-slate-100 mt-1">
            {payments.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                لا توجد دفعات مسجلة بعد.
              </div>
            ) : (
              payments.map((pay) => (
                <div key={pay.id} className="py-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {pay.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{pay.note}</div>
                    <div className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateTimeArabic(pay.date)}
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-600 tabular-nums shrink-0">
                    {formatCurrency(pay.amount, currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingCustomer
                  ? 'تعديل بيانات الحساب'
                  : tab === 'suppliers'
                  ? 'إضافة مورد جديد'
                  : 'إضافة عميل أو مقاول'}
              </h3>
              <InteractiveIconButton
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleSaveSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الاسم الكامل</label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              {tab !== 'suppliers' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">التصنيف</label>
                  <select
                    value={formState.type}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        type: e.target.value as 'contractor' | 'retail',
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="contractor">مقاول / صنايعي</option>
                    <option value="retail">عميل تجزئة</option>
                  </select>
                </div>
              )}
              {isFieldVisible(tab === 'suppliers' ? 'supplier' : 'customer', 'phone') && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {getFieldLabel(tab === 'suppliers' ? 'supplier' : 'customer', 'phone', 'رقم الهاتف')}
                    {isFieldRequired(tab === 'suppliers' ? 'supplier' : 'customer', 'phone') && (
                      <span className="text-rose-600 mr-1">*</span>
                    )}
                  </label>
                  <input
                    type="text"
                    required={isFieldRequired(tab === 'suppliers' ? 'supplier' : 'customer', 'phone')}
                    readOnly={isFieldReadOnly(tab === 'suppliers' ? 'supplier' : 'customer', 'phone')}
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums read-only:bg-slate-100"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">العنوان</label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) =>
                    setFormState({ ...formState, address: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {editingCustomer ? 'الرصيد الحالي' : 'الرصيد الافتتاحي'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editingCustomer ? formState.balance : formState.openingBalance}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      if (editingCustomer) {
                        setFormState({ ...formState, balance: val });
                      } else {
                        setFormState({
                          ...formState,
                          openingBalance: val,
                          balance: val,
                        });
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    الحد الائتماني
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formState.creditLimit}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        creditLimit: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              {/* Egyptian E-Invoice / Tax Fields */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-700 text-[11px]">
                  البيانات الضريبية (للفاتورة الإلكترونية B2B/B2C)
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      صفة المشتري
                    </label>
                    <select
                      value={formState.buyerType}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          buyerType: e.target.value as 'B' | 'P' | 'F',
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="P">فرد / مستهلك (B2C)</option>
                      <option value="B">شركة / منشأة (B2B)</option>
                      <option value="F">أجنبي (F)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      الرقم الضريبي (٩ أرقام)
                    </label>
                    <input
                      type="text"
                      value={formState.taxNumber}
                      onChange={(e) =>
                        setFormState({ ...formState, taxNumber: e.target.value })
                      }
                      placeholder="123-456-789"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      السجل التجاري
                    </label>
                    <input
                      type="text"
                      value={formState.commercialRegister}
                      onChange={(e) =>
                        setFormState({ ...formState, commercialRegister: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      الرقم القومي (لأكثر من ٥٠ ألف)
                    </label>
                    <input
                      type="text"
                      value={formState.nationalId}
                      onChange={(e) =>
                        setFormState({ ...formState, nationalId: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  حفظ الحساب
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      {paymentModalCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {paymentModalCustomer.type === 'supplier'
                  ? 'سداد دفعة لمورد'
                  : 'تحصيل دفعة نقدية'}
              </h3>
              <InteractiveIconButton
                onClick={() => setPaymentModalCustomer(null)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handlePaymentSubmit} className="p-5 space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div className="font-bold text-slate-900">{paymentModalCustomer.name}</div>
                <div className="text-slate-500 mt-0.5 tabular-nums">
                  الرصيد المستحق حالياً:{' '}
                  <strong className="text-amber-700">
                    {formatCurrency(paymentModalCustomer.balance, currency)}
                  </strong>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  المبلغ ({currency})
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="مثال: دفعة تحت الحساب"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalCustomer(null)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  تأكيد العملية ({formatNumber(Number(paymentAmount) || 0)})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Account Statement Modal */}
      <AccountStatementModal
        customer={statementCustomer}
        invoices={invoices}
        salesReturns={salesReturns}
        purchaseInvoices={purchaseInvoices}
        purchaseReturns={purchaseReturns}
        payments={payments}
        settings={settings}
        onClose={() => setStatementCustomer(null)}
      />

      {/* WhatsApp Quick Message / Debt Reminder Modal */}
      <WhatsAppSendModal
        open={Boolean(waCustomer)}
        title={waCustomer ? `واتساب — ${waCustomer.name}` : 'واتساب'}
        initialPhone={waCustomer?.phone}
        initialMessage={
          waCustomer
            ? renderWhatsAppTemplate(
                settings.whatsappTemplates?.debtReminder ||
                  DEFAULT_WHATSAPP_TEMPLATES.debtReminder,
                {
                  name: waCustomer.name,
                  balance: formatCurrency(waCustomer.balance, currency),
                  oldestDays: 0,
                  store: settings.storeName,
                }
              )
            : ''
        }
        onClose={() => setWaCustomer(null)}
        onNotify={onNotify}
      />

      {/* Delete Confirmation */}
      <ConfirmModal
        open={deleteTarget !== null}
        title="تأكيد حذف الحساب"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف حساب "${deleteTarget.name}"؟`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteCustomer(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
