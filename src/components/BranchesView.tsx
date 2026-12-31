import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  Users,
  Vault,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { Branch, CloudUser, StoreState } from '../types/store';
import { computeConsolidatedBranchReport } from '../utils/branches';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface BranchesViewProps {
  store: StoreState;
  cloudUsers: CloudUser[];
  canEdit: boolean;
  onAddBranch: (branch: Omit<Branch, 'id' | 'createdAt'>) => void;
  onUpdateBranch: (branch: Branch) => void;
  onDeleteBranch: (branchId: string) => void;
  onSelectActiveBranch: (branchId: string) => void;
}

export const BranchesView: React.FC<BranchesViewProps> = ({
  store,
  cloudUsers,
  canEdit,
  onAddBranch,
  onUpdateBranch,
  onDeleteBranch,
  onSelectActiveBranch,
}) => {
  const [modalOpen, setModalOpen] = useState(false);

  useUnsavedChangesGuard(modalOpen);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [warehouseId, setWarehouseId] = useState(
    store.warehouses[0]?.id || 'wh-main'
  );
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [managerName, setManagerName] = useState('');
  const [treasuryOpening, setTreasuryOpening] = useState(0);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);

  const report = useMemo(
    () => computeConsolidatedBranchReport(store, cloudUsers),
    [store, cloudUsers]
  );

  const openAdd = () => {
    setEditingBranch(null);
    setName('');
    setCode(`BR-0${store.branches.length + 1}`);
    setWarehouseId(store.warehouses[0]?.id || 'wh-main');
    setLocation('');
    setPhone('');
    setManagerName('');
    setTreasuryOpening(0);
    setSelectedUserIds([]);
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (br: Branch) => {
    setEditingBranch(br);
    setName(br.name);
    setCode(br.code);
    setWarehouseId(br.warehouseId);
    setLocation(br.location);
    setPhone(br.phone);
    setManagerName(br.managerName);
    setTreasuryOpening(br.treasuryOpeningBalance);
    setSelectedUserIds(br.userIds || []);
    setActive(br.active);
    setModalOpen(true);
  };

  const toggleUserSelection = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    if (editingBranch) {
      onUpdateBranch({
        ...editingBranch,
        name: cleanName,
        code: code.trim() || editingBranch.code,
        warehouseId,
        location: location.trim(),
        phone: phone.trim(),
        managerName: managerName.trim() || 'المدير',
        treasuryOpeningBalance: Math.max(0, Number(treasuryOpening) || 0),
        userIds: selectedUserIds,
        active,
      });
    } else {
      onAddBranch({
        name: cleanName,
        code: code.trim() || `BR-${store.branches.length + 1}`,
        warehouseId,
        location: location.trim() || 'فرع جديد',
        phone: phone.trim(),
        managerName: managerName.trim() || 'المدير',
        treasuryOpeningBalance: Math.max(0, Number(treasuryOpening) || 0),
        userIds: selectedUserIds,
        isMain: false,
        active,
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            إدارة الفروع والتقارير المجمعة
          </h1>
          <p className="text-xs text-slate-500">
            لكل فرع مخزنه وخزينته ومستخدموه، مع تقارير مجمعة وتقارير مستقلة لكل فرع
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onSelectActiveBranch('all')}
            className={`px-3.5 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              store.activeBranchId === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            عرض التقرير المجمع (كل الفروع)
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة فرع جديد</span>
            </button>
          )}
        </div>
      </div>

      {/* Consolidated Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 shrink-0 text-xs">
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">عدد الفروع النشطة</div>
          <div className="text-lg font-extrabold text-blue-700 tabular-nums mt-1">
            {formatNumber(store.branches.filter((b) => b.active).length)} /{' '}
            {formatNumber(store.branches.length)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">إجمالي مبيعات الفروع</div>
          <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-1">
            {formatCurrency(report.totalSales, store.settings.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">إجمالي المشتريات</div>
          <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-1">
            {formatCurrency(report.totalPurchases, store.settings.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">رصيد خزائن الفروع</div>
          <div className="text-lg font-extrabold text-blue-800 tabular-nums mt-1">
            {formatCurrency(report.totalTreasury, store.settings.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">قيمة المخزون بالفروع</div>
          <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-1">
            {formatCurrency(report.totalStockValue, store.settings.currency)}
          </div>
        </div>
      </div>

      {/* Branch Cards + Comparison Table */}
      <div className="flex-1 min-h-0 overflow-auto desktop-scroll space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {report.branches.map((m) => {
            const isSelected = store.activeBranchId === m.branch.id;
            return (
              <div
                key={m.branch.id}
                className={`bg-white rounded-2xl border p-4 space-y-3 transition-all ${
                  isSelected
                    ? 'border-blue-600 ring-2 ring-blue-100'
                    : 'border-blue-100'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {m.branch.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">
                          {m.branch.code}
                        </span>
                        {m.branch.isMain && (
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                            رئيسي
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {m.branch.location} · مدير الفرع: {m.branch.managerName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectActiveBranch(isSelected ? 'all' : m.branch.id)
                      }
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      {isSelected ? 'فرع نشط ✓' : 'تفعيل الفرع'}
                    </button>

                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(m.branch)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                          title="تعديل الفرع"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {!m.branch.isMain && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m.branch)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="حذف الفرع"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#F4F8FF] border border-blue-100">
                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                      <WarehouseIcon className="w-3 h-3 text-blue-600" />
                      <span>المخزن المرتبط</span>
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5 truncate">
                      {m.warehouseName}
                    </div>
                    <div className="text-[11px] text-blue-700 tabular-nums">
                      {formatCurrency(m.warehouseStockValue, store.settings.currency)}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                    <div className="text-[10px] text-slate-500">المبيعات ({formatNumber(m.salesCount)})</div>
                    <div className="font-extrabold text-emerald-700 tabular-nums mt-0.5">
                      {formatCurrency(m.salesTotal, store.settings.currency)}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Vault className="w-3 h-3 text-blue-600" />
                      <span>خزينة الفرع</span>
                    </div>
                    <div className="font-extrabold text-blue-900 tabular-nums mt-0.5">
                      {formatCurrency(m.treasuryBalance, store.settings.currency)}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Users className="w-3 h-3 text-slate-600" />
                      <span>المستخدمون</span>
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {m.assignedUsers.length > 0
                        ? `${formatNumber(m.assignedUsers.length)} موظف`
                        : 'كل الموظفين'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingBranch ? 'تعديل بيانات الفرع' : 'إضافة فرع جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">اسم الفرع</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: فرع الدقهلية التجاري"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">كود الفرع</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المخزن المخصص للفرع</label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  >
                    {store.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الرصيد الافتتاحي لخزينة الفرع</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={treasuryOpening}
                    onChange={(e) => setTreasuryOpening(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مدير الفرع</label>
                  <input
                    type="text"
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">هاتف الفرع</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">العنوان / الموقع</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              {cloudUsers.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    مستخدمو الفرع المعينون
                  </label>
                  <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
                    {cloudUsers.map((u) => (
                      <label
                        key={u.uid}
                        className="flex items-center gap-2 px-2 py-1 rounded hover:bg-blue-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedUserIds.includes(u.uid)}
                          onChange={() => toggleUserSelection(u.uid)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <span className="font-bold text-slate-800">{u.fullName}</span>
                        <span className="text-slate-400 font-mono text-[10px]">
                          ({u.role})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>الفرع نشط ومتاح في نقطة البيع والفلاتر</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{editingBranch ? 'حفظ التعديلات' : 'إنشاء الفرع'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف الفرع"
        message={`هل تريد حذف فرع "${deleteTarget?.name}"؟ لن تتأثر الفواتير المسجلة سابقاً.`}
        confirmLabel="حذف"
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteBranch(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
