import { Branch, CloudUser, StoreState } from '../types/store';
import { computeCartLineCost, roundMoney } from './rounding';

export interface BranchMetrics {
  branch: Branch;
  warehouseName: string;
  warehouseStockQty: number;
  warehouseStockValue: number;
  salesCount: number;
  salesTotal: number;
  purchasesTotal: number;
  expensesTotal: number;
  treasuryBalance: number;
  netProfitEstimate: number;
  assignedUsers: CloudUser[];
}

export interface ConsolidatedBranchReport {
  branches: BranchMetrics[];
  totalSales: number;
  totalPurchases: number;
  totalExpenses: number;
  totalTreasury: number;
  totalStockValue: number;
  unassignedSalesTotal: number;
}

export function getBranchLabel(branches: Branch[], branchId?: string): string {
  if (!branchId || branchId === 'all') return 'جميع الفروع';
  return branches.find((b) => b.id === branchId)?.name || 'الفرع الرئيسي';
}

export function resolveEffectiveBranch(
  state: Pick<StoreState, 'branches' | 'activeBranchId'>,
  explicitBranchId?: string
): Branch | undefined {
  const id = explicitBranchId && explicitBranchId !== 'all'
    ? explicitBranchId
    : state.activeBranchId !== 'all'
      ? state.activeBranchId
      : undefined;
  if (id) {
    return state.branches.find((b) => b.id === id) || state.branches.find((b) => b.isMain) || state.branches[0];
  }
  return state.branches.find((b) => b.isMain) || state.branches[0];
}

export function computeConsolidatedBranchReport(
  state: StoreState,
  cloudUsers: CloudUser[] = []
): ConsolidatedBranchReport {
  const productMap = new Map(state.products.map((p) => [p.id, p]));
  const mainBranchId = state.branches.find((b) => b.isMain)?.id || state.branches[0]?.id;

  const branchMetrics: BranchMetrics[] = state.branches.map((branch) => {
    const warehouse = state.warehouses.find((w) => w.id === branch.warehouseId);
    const whMap = state.warehouseStocks[branch.warehouseId] || {};

    let warehouseStockQty = 0;
    let warehouseStockValue = 0;
    Object.entries(whMap).forEach(([pid, qty]) => {
      const q = Math.max(0, Number(qty) || 0);
      if (q <= 0) return;
      const p = productMap.get(pid);
      warehouseStockQty += q;
      warehouseStockValue += q * (p?.purchasePrice || 0);
    });

    const matchesBranch = (itemBranchId?: string) => {
      if (!itemBranchId) return branch.id === mainBranchId;
      return itemBranchId === branch.id;
    };

    const branchInvoices = state.invoices.filter((i) => matchesBranch(i.branchId));
    const salesTotal = roundMoney(
      branchInvoices.reduce((s, i) => s + i.total, 0)
    );
    const cogs = roundMoney(
      branchInvoices.reduce(
        (sum, inv) =>
          sum + inv.items.reduce((s, it) => s + computeCartLineCost(it), 0),
        0
      )
    );

    const branchPurchases = state.purchaseInvoices.filter((p) =>
      matchesBranch(p.branchId)
    );
    const purchasesTotal = roundMoney(
      branchPurchases.reduce((s, p) => s + p.total, 0)
    );

    const branchExpenses = state.expenses.filter((e) =>
      matchesBranch(e.branchId)
    );
    const expensesTotal = roundMoney(
      branchExpenses.reduce((s, e) => s + e.amount, 0)
    );

    const branchTreasury = state.treasuryTransactions.filter((t) =>
      matchesBranch(t.branchId)
    );
    const trIn = branchTreasury
      .filter((t) => t.type === 'in')
      .reduce((s, t) => s + t.amount, 0);
    const trOut = branchTreasury
      .filter((t) => t.type === 'out')
      .reduce((s, t) => s + t.amount, 0);
    const treasuryBalance = roundMoney(branch.treasuryOpeningBalance + trIn - trOut);

    const netRevenue = roundMoney(
      branchInvoices.reduce((s, i) => s + (i.subtotal - i.discount), 0)
    );
    const netProfitEstimate = roundMoney(netRevenue - cogs - expensesTotal);

    const assignedUsers = cloudUsers.filter((u) => branch.userIds.includes(u.uid));

    return {
      branch,
      warehouseName: warehouse?.name || 'مخزن غير مربوط',
      warehouseStockQty: roundMoney(warehouseStockQty),
      warehouseStockValue: roundMoney(warehouseStockValue),
      salesCount: branchInvoices.length,
      salesTotal,
      purchasesTotal,
      expensesTotal,
      treasuryBalance,
      netProfitEstimate,
      assignedUsers,
    };
  });

  const unassignedSalesTotal = roundMoney(
    state.invoices
      .filter((i) => i.branchId && !state.branches.some((b) => b.id === i.branchId))
      .reduce((s, i) => s + i.total, 0)
  );

  return {
    branches: branchMetrics,
    totalSales: roundMoney(branchMetrics.reduce((s, b) => s + b.salesTotal, 0)),
    totalPurchases: roundMoney(branchMetrics.reduce((s, b) => s + b.purchasesTotal, 0)),
    totalExpenses: roundMoney(branchMetrics.reduce((s, b) => s + b.expensesTotal, 0)),
    totalTreasury: roundMoney(branchMetrics.reduce((s, b) => s + b.treasuryBalance, 0)),
    totalStockValue: roundMoney(
      branchMetrics.reduce((s, b) => s + b.warehouseStockValue, 0)
    ),
    unassignedSalesTotal,
  };
}

export function filterStoreSliceByBranch(
  state: StoreState,
  branchId: string
): {
  products: StoreState['products'];
  invoices: StoreState['invoices'];
  purchaseInvoices: StoreState['purchaseInvoices'];
  treasuryTransactions: StoreState['treasuryTransactions'];
  expenses: StoreState['expenses'];
  treasuryOpeningBalance: number;
} {
  if (!branchId || branchId === 'all') {
    return {
      products: state.products,
      invoices: state.invoices,
      purchaseInvoices: state.purchaseInvoices,
      treasuryTransactions: state.treasuryTransactions,
      expenses: state.expenses,
      treasuryOpeningBalance: state.treasuryOpeningBalance,
    };
  }

  const branch = state.branches.find((b) => b.id === branchId);
  const mainBranchId = state.branches.find((b) => b.isMain)?.id || state.branches[0]?.id;
  const matches = (bId?: string) => (bId ? bId === branchId : branchId === mainBranchId);
  const whMap = branch ? state.warehouseStocks[branch.warehouseId] || {} : {};

  return {
    products: branch
      ? state.products.map((p) => ({
          ...p,
          stock: Math.max(0, Number(whMap[p.id] ?? 0)),
        }))
      : state.products,
    invoices: state.invoices.filter((i) => matches(i.branchId)),
    purchaseInvoices: state.purchaseInvoices.filter((p) => matches(p.branchId)),
    treasuryTransactions: state.treasuryTransactions.filter((t) =>
      matches(t.branchId)
    ),
    expenses: state.expenses.filter((e) => matches(e.branchId)),
    treasuryOpeningBalance: branch
      ? branch.treasuryOpeningBalance
      : state.treasuryOpeningBalance,
  };
}
