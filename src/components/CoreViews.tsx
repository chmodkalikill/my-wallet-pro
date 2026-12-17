import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  Download,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  computeDebtsSummary,
  computeMonthSummary,
  computeWalletBalance,
  exportTransactionsCSV,
  exportWorkbookExcel,
  fmtMoney,
  fmtYM,
  getAvailableYears,
  getCurrentYM,
  getDebtPaid,
  getDebtRemaining,
  getTodayISO,
  getYM,
  hashPin,
  isSalaryType,
  MONTHS_AR,
  MONTHS_EN,
  round2,
} from '../lib/financeUtils';
import {
  CHART_COLORS,
  INCOME_TYPES,
  type AppLanguage,
  type AppTheme,
  type AppView,
  type AuditLog,
  type Budget,
  type Category,
  type Debt,
  type DebtKind,
  type FeaturePermissions,
  type RecurringItem,
  type Transaction,
  type TransactionKind,
  type Wallet,
} from '../types/finance';
import { DonutChart, YearBarChart } from './Charts';

// ---------------------------------------------------------------------------
// Dashboard View
// ---------------------------------------------------------------------------
export const DashboardView: React.FC<{
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  budgets: Budget[];
  recurring: RecurringItem[];
  features: FeaturePermissions;
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  dashYM: string;
  onChangeDashYM: (ym: string) => void;
  onOpenTx: (kind: TransactionKind, editTx?: Transaction | null, forceSalary?: boolean, presetW?: string | null) => void;
  onDeleteTx: (tx: Transaction) => void;
  onOpenWallet: (editW?: Wallet | null) => void;
  onProcessRecurring: (item: RecurringItem) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onFilterByWallet: (walletId: string) => void;
}> = ({
  wallets,
  categories,
  transactions,
  debts,
  budgets,
  recurring,
  features,
  currency,
  privacyMode,
  language,
  dashYM,
  onChangeDashYM,
  onOpenTx,
  onDeleteTx,
  onOpenWallet,
  onProcessRecurring,
  onNavigate,
  onFilterByWallet,
}) => {
  const isAr = language === 'ar';
  const [includeDebts, setIncludeDebts] = useState(false);

  const summary = useMemo(
    () => computeMonthSummary(dashYM, wallets, transactions),
    [dashYM, wallets, transactions]
  );
  const debtSum = useMemo(() => computeDebtsSummary(debts), [debts]);
  const years = useMemo(() => getAvailableYears(transactions), [transactions]);
  const months = isAr ? MONTHS_AR : MONTHS_EN;
  const [selYear, selMonth] = dashYM.split('-');

  const today = getTodayISO();
  const dueRecurring = useMemo(
    () => recurring.filter((r) => r.active && r.nextDueDate <= today),
    [recurring, today]
  );

  const budgetWarnings = useMemo(() => {
    const monthBudgets = budgets.filter((b) => b.month === dashYM);
    return monthBudgets
      .map((b) => {
        const spent = summary.expenseByCategory[b.categoryId] || 0;
        const pct = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
        const cat = categories.find((c) => c.id === b.categoryId);
        return { budget: b, spent, pct, cat };
      })
      .filter((x) => x.pct >= x.budget.alertThreshold);
  }, [budgets, dashYM, summary.expenseByCategory, categories]);

  const stepMonth = (delta: number) => {
    let y = parseInt(selYear, 10);
    let m = parseInt(selMonth, 10) + delta;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    onChangeDashYM(`${y}-${String(m).padStart(2, '0')}`);
  };

  const expenseItems = useMemo(
    () =>
      Object.entries(summary.expenseByCategory)
        .map(([cid, val]) => {
          const c = categories.find((x) => x.id === cid) || {
            name: 'Other',
            icon: '📦',
            color: '#64748b',
          };
          return { label: `${c.icon} ${c.name}`, value: val, color: c.color };
        })
        .sort((a, b) => b.value - a.value),
    [summary.expenseByCategory, categories]
  );

  const incomeItems = useMemo(
    () =>
      Object.entries(summary.incomeBySource)
        .map(([src, val], idx) => ({
          label: src,
          value: val,
          color: CHART_COLORS[idx % CHART_COLORS.length],
        }))
        .sort((a, b) => b.value - a.value),
    [summary.incomeBySource]
  );

  const heroAmount = includeDebts
    ? round2(summary.endBalance + debtSum.recTotal - debtSum.payTotal)
    : summary.endBalance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'لوحة المتابعة الشهرية' : 'Monthly Dashboard'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'متابعة فورية للمحافظ والدخل والمصروفات وصافي التدفق الشهري'
              : 'Real-time wallets, monthly cashflow, budget health, and rolled-over balance'}
          </p>
        </div>

        {features.transactions && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenTx('income')}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              + {isAr ? 'دخل' : 'Income'}
            </button>
            <button
              type="button"
              onClick={() => onOpenTx('expense')}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              − {isAr ? 'مصروف' : 'Expense'}
            </button>
            <button
              type="button"
              onClick={() => onOpenTx('transfer')}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-1">
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {isAr ? 'تحويل' : 'Transfer'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Month Controls */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          {isAr ? 'السابق' : 'Prev'}
        </button>
        <select
          value={selMonth}
          onChange={(e) => onChangeDashYM(`${selYear}-${e.target.value}`)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          {months.map((label, idx) => (
            <option key={idx} value={String(idx + 1).padStart(2, '0')}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={selYear}
          onChange={(e) => onChangeDashYM(`${e.target.value}-${selMonth}`)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => stepMonth(1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          {isAr ? 'التالي' : 'Next'}
        </button>
        <button
          type="button"
          onClick={() => onChangeDashYM(getCurrentYM())}
          className="ms-auto px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          {isAr ? 'الشهر الحالي' : 'Current Month'}
        </button>
      </div>

      {/* Hero Balance Anchor */}
      <div className="rounded-2xl p-6 text-white bg-gradient-to-br from-teal-800 via-teal-700 to-slate-900 border border-teal-700/40">
        {features.debts && (
          <div className="inline-flex flex-wrap gap-1 p-1 bg-black/25 rounded-lg mb-4">
            <button
              type="button"
              onClick={() => setIncludeDebts(false)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                !includeDebts ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
              }`}
            >
              {isAr ? 'الإجمالي بدون الديون (الافتراضي)' : 'Total Without Debts (Default)'}
            </button>
            <button
              type="button"
              onClick={() => setIncludeDebts(true)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                includeDebts ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
              }`}
            >
              {isAr ? 'الإجمالي شامل الديون والمستحقات' : 'Total Including Debts & Receivables'}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-teal-100/90 font-medium">
              {includeDebts
                ? isAr
                  ? `الرصيد الشامل للديون (${fmtYM(dashYM, language)})`
                  : `Total Balance Including Debts (${fmtYM(dashYM, language)})`
                : isAr
                  ? `الرصيد المتبقي نهاية ${fmtYM(dashYM, language)}`
                  : `Remaining Balance at End of ${fmtYM(dashYM, language)}`}
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-num mt-1 mb-2">
              {fmtMoney(heroAmount, currency, { privacyMode })}
            </p>
            <p className="text-xs text-teal-100/85 font-num">
              {includeDebts
                ? `${isAr ? 'المحافظ' : 'Wallets'} (${fmtMoney(summary.endBalance, currency, { privacyMode })}) + ${isAr ? 'لي' : 'Owed to Me'} (${fmtMoney(debtSum.recTotal, currency, { privacyMode })}) − ${isAr ? 'عليّ' : 'I Owe'} (${fmtMoney(debtSum.payTotal, currency, { privacyMode })})`
                : `${isAr ? 'البداية' : 'Start'} (${fmtMoney(summary.startBalance, currency, { privacyMode })}) + ${isAr ? 'الدخل' : 'Income'} (${fmtMoney(summary.income, currency, { privacyMode })}) − ${isAr ? 'المصروفات' : 'Expenses'} (${fmtMoney(summary.expense, currency, { privacyMode })})`}
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-2">
            <div className="px-3 py-1.5 rounded-lg bg-white/15 text-xs font-bold font-num">
              {isAr ? 'صافي الشهر:' : 'Monthly Net:'}{' '}
              {fmtMoney(summary.netMonth, currency, { showSign: true, privacyMode })}
            </div>
            {features.debts && (
              <button
                type="button"
                onClick={() => onNavigate('debts')}
                className="px-3 py-1.5 rounded-lg bg-black/25 hover:bg-black/35 text-xs font-semibold font-num cursor-pointer"
              >
                {isAr ? 'لي:' : 'Owed to Me:'} {fmtMoney(debtSum.recTotal, currency, { privacyMode })} ·{' '}
                {isAr ? 'عليّ:' : 'I Owe:'} {fmtMoney(debtSum.payTotal, currency, { privacyMode })}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Due Recurring Bills & Budget Alerts */}
      {(dueRecurring.length > 0 || budgetWarnings.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {features.recurring && dueRecurring.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  <span>
                    {isAr
                      ? `معاملات متكررة مستحقة (${dueRecurring.length})`
                      : `Due Recurring Schedules (${dueRecurring.length})`}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('recurring')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {isAr ? 'إدارة' : 'Manage'}
                </button>
              </div>
              {dueRecurring.slice(0, 3).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {item.title} · {item.nextDueDate}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-num font-bold">
                      {fmtMoney(item.amount, currency, { privacyMode })}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onProcessRecurring(item)}
                      className="px-2.5 py-1 rounded-md bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isAr ? 'تسجيل' : 'Record'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {features.budgets && budgetWarnings.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>
                    {isAr
                      ? `تنبيهات الميزانية (${budgetWarnings.length})`
                      : `Budget Alerts (${budgetWarnings.length})`}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('budgets')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {isAr ? 'عرض الكل' : 'View All'}
                </button>
              </div>
              {budgetWarnings.slice(0, 3).map(({ budget, spent, pct, cat }) => (
                <div key={budget.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {cat?.icon} {cat?.name || 'Category'}
                  </span>
                  <span className="font-num font-bold text-red-600 dark:text-red-400 shrink-0">
                    {pct}% ({fmtMoney(spent, currency, { privacyMode })} /{' '}
                    {fmtMoney(budget.limitAmount, currency, { privacyMode })})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'رصيد بداية الشهر' : 'Start of Month Balance'}
          </p>
          <p className="text-xl font-extrabold font-num text-blue-600 dark:text-blue-400">
            {fmtMoney(summary.startBalance, currency, { privacyMode })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.hasPriorTxs
              ? isAr
                ? 'مرحّل تلقائياً من الشهر السابق'
                : 'Rolled over automatically'
              : isAr
                ? 'مجموع الأرصدة الافتتاحية'
                : 'Opening balances sum'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'الدخل الفعلي المستلم' : 'Actual Income Received'}
          </p>
          <p className="text-xl font-extrabold font-num text-emerald-600 dark:text-emerald-400">
            {fmtMoney(summary.income, currency, { privacyMode })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.incomeCount} {isAr ? 'معاملة دخل' : 'income entries'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي المصروفات' : 'Total Expenses'}
          </p>
          <p className="text-xl font-extrabold font-num text-red-600 dark:text-red-400">
            {fmtMoney(summary.expense, currency, { privacyMode })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.expenseCount} {isAr ? 'معاملة صرف' : 'expense entries'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'صافي الشهر' : 'Monthly Net'}
          </p>
          <p
            className={`text-xl font-extrabold font-num ${
              summary.netMonth >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {fmtMoney(summary.netMonth, currency, { showSign: true, privacyMode })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {isAr ? 'الدخل − المصروفات' : 'Income − Expenses'}
          </p>
        </div>
      </div>

      {/* Wallets Row */}
      {features.wallets && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'محافظك وحساباتك' : 'Your Wallets & Accounts'}
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenWallet(null)}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                + {isAr ? 'محفظة' : 'Add Wallet'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'إدارة الكل' : 'Manage All'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {wallets.map((w) => {
              const bal = computeWalletBalance(w, transactions, dashYM);
              return (
                <div
                  key={w.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {w.icon} {w.name}
                      </span>
                    </div>
                    <p
                      className={`text-lg font-extrabold font-num ${
                        bal < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {fmtMoney(bal, currency, { privacyMode })}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
                      <span>{w.type}</span>
                      <button
                        type="button"
                        onClick={() => onFilterByWallet(w.id)}
                        className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                      >
                        {isAr ? 'كشف حساب' : 'Statement'}
                      </button>
                    </p>
                  </div>

                  {features.transactions && (
                    <div className="grid grid-cols-3 gap-1 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => onOpenTx('income', null, false, w.id)}
                        className="py-1 rounded text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      >
                        + {isAr ? 'إيداع' : 'Add'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTx('expense', null, false, w.id)}
                        className="py-1 rounded text-[11px] font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        − {isAr ? 'صرف' : 'Spend'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTx('transfer', null, false, w.id)}
                        className="py-1 rounded text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                      >
                        {isAr ? 'تحويل' : 'Move'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'المصروفات حسب الفئة' : 'Expenses by Category'}
            </h3>
            <span className="text-xs font-bold font-num text-red-600 dark:text-red-400">
              {fmtMoney(summary.expense, currency, { privacyMode })}
            </span>
          </div>
          <DonutChart
            items={expenseItems}
            currency={currency}
            privacyMode={privacyMode}
            emptyLabel={isAr ? 'لا توجد مصروفات هذا الشهر' : 'No expenses recorded this month'}
            totalLabel={isAr ? 'الإجمالي' : 'Total'}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'الدخل حسب المصدر' : 'Income by Source'}
            </h3>
            <span className="text-xs font-bold font-num text-emerald-600 dark:text-emerald-400">
              {fmtMoney(summary.income, currency, { privacyMode })}
            </span>
          </div>
          <DonutChart
            items={incomeItems}
            currency={currency}
            privacyMode={privacyMode}
            emptyLabel={isAr ? 'لا يوجد دخل مسجل هذا الشهر' : 'No income recorded this month'}
            totalLabel={isAr ? 'الإجمالي' : 'Total'}
          />
        </div>
      </div>

      {/* Recent Transactions */}
      {features.transactions && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'معاملات هذا الشهر' : "This Month's Transactions"}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {isAr ? 'عرض الكل' : 'View All'}
            </button>
          </div>
          <TxTable
            transactions={summary.monthTxs.slice(0, 10)}
            wallets={wallets}
            categories={categories}
            currency={currency}
            privacyMode={privacyMode}
            language={language}
            onEdit={(tx) => onOpenTx(tx.kind, tx)}
            onDelete={onDeleteTx}
          />
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Shared Transactions Table
// ---------------------------------------------------------------------------
export const TxTable: React.FC<{
  transactions: Transaction[];
  wallets: Wallet[];
  categories: Category[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
}> = ({
  transactions,
  wallets,
  categories,
  currency,
  privacyMode,
  language,
  onEdit,
  onDelete,
}) => {
  const isAr = language === 'ar';
  const getW = (id?: string | null) => wallets.find((w) => w.id === id) || wallets[0];
  const getC = (id?: string | null) =>
    categories.find((c) => c.id === id) || { name: 'Other', icon: '📦' };

  if (transactions.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
        {isAr ? 'لا توجد معاملات مطابقة.' : 'No transactions found.'}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
            <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'النوع / الفئة' : 'Type / Category'}</th>
            <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'المحفظة' : 'Wallet'}</th>
            <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'المصدر / الوصف' : 'Source / Description'}</th>
            <th className="py-2.5 px-3 text-end font-semibold">{isAr ? 'المبلغ' : 'Amount'}</th>
            <th className="py-2.5 px-3 text-end font-semibold">{isAr ? 'إجراء' : 'Actions'}</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => {
            if (tx.kind === 'transfer') {
              const fw = getW(tx.fromWalletId);
              const tw = getW(tx.toWalletId);
              return (
                <tr key={tx.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 px-3 font-num whitespace-nowrap">{tx.date}</td>
                  <td className="py-2.5 px-3 text-blue-600 dark:text-blue-400 font-semibold whitespace-nowrap">
                    {isAr ? 'تحويل' : 'Transfer'}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {fw?.icon} {fw?.name} → {tw?.icon} {tw?.name}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {isAr ? 'تحويل بين المحافظ' : 'Wallet Transfer'}
                    </span>
                    {tx.notes && <p className="text-[11px] text-slate-500">{tx.notes}</p>}
                  </td>
                  <td className="py-2.5 px-3 text-end font-num font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                    {fmtMoney(tx.amount, currency, { privacyMode })}
                  </td>
                  <td className="py-2.5 px-3 text-end whitespace-nowrap">
                    <button type="button" onClick={() => onEdit(tx)} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => onDelete(tx)} className="p-1.5 text-red-600 hover:text-red-700 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            }

            const isInc = tx.kind === 'income';
            const w = getW(tx.walletId);
            const c = isInc ? null : getC(tx.categoryId);

            return (
              <tr key={tx.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                <td className="py-2.5 px-3 font-num whitespace-nowrap">{tx.date}</td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className={isInc ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-red-600 dark:text-red-400'}>
                    {isInc ? tx.incomeType || 'Income' : `${c?.icon} ${c?.name}`}
                  </span>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                  {w?.icon} {w?.name}
                </td>
                <td className="py-2.5 px-3">
                  <span className="font-semibold text-slate-900 dark:text-white">{tx.source || '—'}</span>
                  {isInc && tx.forMonth && (
                    <span className="text-[11px] text-slate-500 ms-1.5">
                      · {fmtYM(tx.forMonth, language)}
                    </span>
                  )}
                  {tx.notes && <p className="text-[11px] text-slate-500">{tx.notes}</p>}
                </td>
                <td
                  className={`py-2.5 px-3 text-end font-num font-bold whitespace-nowrap ${
                    isInc ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {fmtMoney(isInc ? tx.amount : -tx.amount, currency, { showSign: true, privacyMode })}
                </td>
                <td className="py-2.5 px-3 text-end whitespace-nowrap">
                  <button type="button" onClick={() => onEdit(tx)} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => onDelete(tx)} className="p-1.5 text-red-600 hover:text-red-700 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Wallets View
// ---------------------------------------------------------------------------
export const WalletsView: React.FC<{
  wallets: Wallet[];
  transactions: Transaction[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  canTransact: boolean;
  onAddWallet: () => void;
  onEditWallet: (w: Wallet) => void;
  onDeleteWallet: (w: Wallet) => void;
  onOpenTx: (kind: TransactionKind, editTx?: Transaction | null, forceSalary?: boolean, presetW?: string | null) => void;
  onFilterByWallet: (wId: string) => void;
}> = ({
  wallets,
  transactions,
  currency,
  privacyMode,
  language,
  canTransact,
  onAddWallet,
  onEditWallet,
  onDeleteWallet,
  onOpenTx,
  onFilterByWallet,
}) => {
  const isAr = language === 'ar';
  const totalNow = round2(wallets.reduce((s, w) => s + computeWalletBalance(w, transactions), 0));
  const totalOpening = round2(wallets.reduce((s, w) => s + round2(w.openingBalance), 0));
  const distItems = wallets
    .map((w) => ({
      label: `${w.icon} ${w.name}`,
      value: computeWalletBalance(w, transactions),
      color: w.color || '#0f766e',
    }))
    .filter((i) => i.value > 0)
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'المحافظ والحسابات' : 'Wallets & Accounts'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'أدر جميع محافظك وحساباتك البنكية والكاش مع الأرصدة الافتتاحية لكل محفظة'
              : 'Manage mobile wallets, cash, prepaid cards, and bank accounts'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canTransact && (
            <button
              type="button"
              onClick={() => onOpenTx('transfer')}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'تحويل بين المحافظ' : 'Transfer'}
            </button>
          )}
          <button
            type="button"
            onClick={onAddWallet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة محفظة' : 'Add Wallet'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'الإجمالي عبر جميع المحافظ' : 'Total Across All Wallets'}</p>
          <p className="text-2xl font-extrabold font-num text-emerald-600 dark:text-emerald-400">
            {fmtMoney(totalNow, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'مجموع الأرصدة الافتتاحية' : 'Total Opening Balances'}</p>
          <p className="text-2xl font-extrabold font-num text-blue-600 dark:text-blue-400">
            {fmtMoney(totalOpening, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'المحافظ النشطة' : 'Active Wallets'}</p>
          <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">{wallets.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {wallets.map((w) => {
          const bal = computeWalletBalance(w, transactions);
          return (
            <div
              key={w.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {w.icon} {w.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{w.type}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onEditWallet(w)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteWallet(w)}
                    className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className={`text-2xl font-extrabold font-num ${bal < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                {fmtMoney(bal, currency, { privacyMode })}
              </p>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {isAr ? 'افتتاحي:' : 'Opening:'} {fmtMoney(w.openingBalance, currency, { privacyMode })}
                </span>
                <button
                  type="button"
                  onClick={() => onFilterByWallet(w.id)}
                  className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                >
                  {isAr ? 'كشف الحساب' : 'Statement'}
                </button>
              </div>

              {canTransact && (
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onOpenTx('income', null, false, w.id)}
                    className="py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer"
                  >
                    + {isAr ? 'إيداع' : 'Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTx('expense', null, false, w.id)}
                    className="py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                  >
                    − {isAr ? 'صرف' : 'Spend'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTx('transfer', null, false, w.id)}
                    className="py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-600 dark:text-blue-400 cursor-pointer"
                  >
                    {isAr ? 'تحويل' : 'Move'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
          {isAr ? 'توزيع الأرصدة بين المحافظ' : 'Wallet Balance Distribution'}
        </h3>
        <DonutChart
          items={distItems}
          currency={currency}
          privacyMode={privacyMode}
          emptyLabel={isAr ? 'لا توجد أرصدة موجبة بعد' : 'No positive wallet balances yet'}
          totalLabel={isAr ? 'الإجمالي' : 'Total'}
        />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Debts & Receivables View
// ---------------------------------------------------------------------------
export const DebtsView: React.FC<{
  debts: Debt[];
  wallets: Wallet[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onAddDebt: (kind: DebtKind) => void;
  onEditDebt: (d: Debt) => void;
  onDeleteDebt: (d: Debt) => void;
  onPayDebt: (d: Debt) => void;
  onDeleteDebtPayment: (d: Debt, paymentId: string) => void;
}> = ({
  debts,
  wallets,
  currency,
  privacyMode,
  language,
  onAddDebt,
  onEditDebt,
  onDeleteDebt,
  onPayDebt,
  onDeleteDebtPayment,
}) => {
  const isAr = language === 'ar';
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'receivable' | 'payable'>('all');
  const [statusFilter, setStatusFilter] = useState<'open' | 'all' | 'settled'>('open');

  const sum = useMemo(() => computeDebtsSummary(debts), [debts]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debts
      .filter((d) => {
        const rem = getDebtRemaining(d);
        if (kindFilter !== 'all' && d.kind !== kindFilter) return false;
        if (statusFilter === 'open' && rem <= 0) return false;
        if (statusFilter === 'settled' && rem > 0) return false;
        if (q && !`${d.person} ${d.notes}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (getDebtRemaining(b) > 0 ? 1 : 0) - (getDebtRemaining(a) > 0 ? 1 : 0) || b.date.localeCompare(a.date));
  }, [debts, search, kindFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'الديون والمستحقات' : 'Debts & Receivables'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'دفتر مستقل للديون والمستحقات لا يؤثر على رصيد المحافظ إلا عند ربط السداد'
              : 'Separate ledger for money owed to you and money you owe'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddDebt('receivable')}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            + {isAr ? 'مستحق لي' : 'Owed to Me'}
          </button>
          <button
            type="button"
            onClick={() => onAddDebt('payable')}
            className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
          >
            + {isAr ? 'دين عليّ' : 'I Owe Someone'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'المتبقي لي عند الغير' : 'Remaining Owed to Me'}</p>
          <p className="text-xl font-extrabold font-num text-emerald-600 dark:text-emerald-400">
            {fmtMoney(sum.recTotal, currency, { privacyMode })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{sum.recOpenCount} {isAr ? 'سجل مفتوح' : 'open'}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'المتبقي عليّ للغير' : 'Remaining I Owe'}</p>
          <p className="text-xl font-extrabold font-num text-red-600 dark:text-red-400">
            {fmtMoney(sum.payTotal, currency, { privacyMode })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{sum.payOpenCount} {isAr ? 'سجل مفتوح' : 'open'}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'صافي موقف الديون' : 'Net Debts Position'}</p>
          <p className={`text-xl font-extrabold font-num ${sum.netDebts >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {fmtMoney(sum.netDebts, currency, { showSign: true, privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'إجمالي المحصّل / المسدد' : 'Total Settled Payments'}</p>
          <p className="text-xl font-extrabold font-num text-blue-600 dark:text-blue-400">
            {fmtMoney(sum.totalPaid, currency, { privacyMode })}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isAr ? 'بحث بالاسم أو الملاحظات...' : 'Search person or notes...'}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        />
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="all">{isAr ? 'الكل (لي وعليّ)' : 'All Types'}</option>
          <option value="receivable">{isAr ? 'مستحق لي فقط' : 'Owed to Me Only'}</option>
          <option value="payable">{isAr ? 'دين عليّ فقط' : 'I Owe Only'}</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="open">{isAr ? 'المفتوحة فقط' : 'Open / Unpaid'}</option>
          <option value="all">{isAr ? 'الكل (شامل المسدد)' : 'All (Including Settled)'}</option>
          <option value="settled">{isAr ? 'المسددة بالكامل' : 'Fully Settled Only'}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          {isAr ? 'لا توجد سجلات ديون مطابقة.' : 'No matching debt records.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((d) => {
            const isRec = d.kind === 'receivable';
            const paid = getDebtPaid(d);
            const rem = getDebtRemaining(d);
            const pct = d.amount > 0 ? Math.min(100, Math.round((paid / d.amount) * 100)) : 100;
            const settled = rem <= 0;

            return (
              <div
                key={d.id}
                className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 ${
                  settled ? 'opacity-80' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{d.person}</p>
                      <span
                        className={`text-[11px] font-bold ${
                          settled
                            ? 'text-slate-500'
                            : isRec
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        · {settled ? (isAr ? 'تمت التسوية' : 'Settled') : isRec ? (isAr ? 'مستحق لي' : 'Owed to Me') : isAr ? 'دين عليّ' : 'I Owe'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {d.date}
                      {d.dueDate ? ` · ${isAr ? 'الاستحقاق:' : 'Due:'} ${d.dueDate}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => onEditDebt(d)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => onDeleteDebt(d)} className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {d.notes && <p className="text-xs text-slate-500 dark:text-slate-400">{d.notes}</p>}

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-center">
                  <div>
                    <p className="text-[11px] text-slate-500">{isAr ? 'الأصل' : 'Original'}</p>
                    <p className="text-xs font-bold font-num">{fmtMoney(d.amount, currency, { privacyMode })}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{isRec ? (isAr ? 'المحصّل' : 'Collected') : isAr ? 'المسدد' : 'Paid'}</p>
                    <p className="text-xs font-bold font-num text-blue-600 dark:text-blue-400">
                      {fmtMoney(paid, currency, { privacyMode })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{isAr ? 'المتبقي' : 'Remaining'}</p>
                    <p className={`text-xs font-bold font-num ${settled ? 'text-slate-500' : isRec ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {fmtMoney(rem, currency, { privacyMode })}
                    </p>
                  </div>
                </div>

                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: isRec ? '#059669' : '#dc2626' }}
                  />
                </div>

                {!settled && (
                  <button
                    type="button"
                    onClick={() => onPayDebt(d)}
                    className={`w-full py-2 rounded-lg text-white text-xs font-semibold cursor-pointer ${
                      isRec ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {isRec
                      ? isAr
                        ? 'تحصيل دفعة'
                        : 'Collect Payment'
                      : isAr
                        ? 'سداد دفعة'
                        : 'Record Payment'}
                  </button>
                )}

                {d.payments && d.payments.length > 0 && (
                  <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      {isAr ? `سجل الدفعات (${d.payments.length})` : `Payment History (${d.payments.length})`}
                    </p>
                    {d.payments
                      .slice()
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((p) => {
                        const pw = p.walletId ? wallets.find((w) => w.id === p.walletId) : null;
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-800/40 px-2.5 py-1.5 rounded-md"
                          >
                            <span className="truncate">
                              <span className="font-num">{p.date}</span> —{' '}
                              <strong className="font-num">{fmtMoney(p.amount, currency, { privacyMode })}</strong>
                              {pw ? ` (${pw.name})` : ''}
                              {p.notes ? ` · ${p.notes}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteDebtPayment(d, p.id)}
                              className="text-red-600 text-[11px] font-bold px-1.5 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Transactions View
// ---------------------------------------------------------------------------
export const TransactionsView: React.FC<{
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  canExport: boolean;
  initialWalletFilter: string;
  onClearInitialWallet: () => void;
  onOpenTx: (kind: TransactionKind, editTx?: Transaction | null) => void;
  onDeleteTx: (tx: Transaction) => void;
}> = ({
  wallets,
  categories,
  transactions,
  debts,
  currency,
  privacyMode,
  language,
  canExport,
  initialWalletFilter,
  onOpenTx,
  onDeleteTx,
}) => {
  const isAr = language === 'ar';
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | TransactionKind>('all');
  const [walletFilter, setWalletFilter] = useState(initialWalletFilter || 'all');
  const [catFilter, setCatFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  React.useEffect(() => {
    if (initialWalletFilter) setWalletFilter(initialWalletFilter);
  }, [initialWalletFilter]);

  const sources = useMemo(
    () => Array.from(new Set(transactions.map((t) => (t.source || '').trim()).filter(Boolean))).sort(),
    [transactions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (kindFilter !== 'all' && tx.kind !== kindFilter) return false;
        if (walletFilter !== 'all') {
          if (tx.kind === 'transfer') {
            if (tx.fromWalletId !== walletFilter && tx.toWalletId !== walletFilter) return false;
          } else if (tx.walletId !== walletFilter) {
            return false;
          }
        }
        if (catFilter.startsWith('inc:')) {
          const t = catFilter.slice(4);
          if (tx.kind !== 'income' || (t === 'Salary' ? !isSalaryType(tx.incomeType) : tx.incomeType !== t)) {
            return false;
          }
        }
        if (catFilter.startsWith('cat:')) {
          if (tx.kind !== 'expense' || tx.categoryId !== catFilter.slice(4)) return false;
        }
        if (sourceFilter !== 'all' && (tx.source || '').trim() !== sourceFilter) return false;
        if (dateFrom && tx.date < dateFrom) return false;
        if (dateTo && tx.date > dateTo) return false;
        if (q) {
          const catName =
            tx.kind === 'expense'
              ? categories.find((c) => c.id === tx.categoryId)?.name || ''
              : tx.incomeType || 'Transfer';
          const blob = `${tx.source} ${tx.notes} ${catName} ${tx.forMonth || ''}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, search, kindFilter, walletFilter, catFilter, sourceFilter, dateFrom, dateTo, categories]);

  const { inc, exp } = useMemo(() => {
    let i = 0;
    let e = 0;
    for (const tx of filtered) {
      if (tx.kind === 'income') i += tx.amount;
      else if (tx.kind === 'expense') e += tx.amount;
    }
    return { inc: round2(i), exp: round2(e) };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'سجل المعاملات' : 'Transactions'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr ? 'بحث، فلترة، تعديل، وتصدير كافة العمليات المالية' : 'Search, filter, edit, and export all records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onOpenTx('income')} className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
            + {isAr ? 'دخل' : 'Income'}
          </button>
          <button type="button" onClick={() => onOpenTx('expense')} className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer">
            − {isAr ? 'مصروف' : 'Expense'}
          </button>
          <button type="button" onClick={() => onOpenTx('transfer')} className="px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
            {isAr ? 'تحويل' : 'Transfer'}
          </button>
          {canExport && (
            <>
              <button
                type="button"
                onClick={() => exportTransactionsCSV(filtered, wallets, categories, currency)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportWorkbookExcel(String(new Date().getFullYear()), wallets, categories, transactions, debts, currency)
                }
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Excel
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث...' : 'Search source, notes...'}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
            <option value="all">{isAr ? 'كل الأنواع' : 'All Types'}</option>
            <option value="income">{isAr ? 'الدخل فقط' : 'Income Only'}</option>
            <option value="expense">{isAr ? 'المصروفات فقط' : 'Expenses Only'}</option>
            <option value="transfer">{isAr ? 'التحويلات فقط' : 'Transfers Only'}</option>
          </select>
          <select value={walletFilter} onChange={(e) => setWalletFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
            <option value="all">{isAr ? 'كل المحافظ' : 'All Wallets'}</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>{w.icon} {w.name}</option>
            ))}
          </select>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
            <option value="all">{isAr ? 'كل الفئات والأنواع' : 'All Categories & Types'}</option>
            <optgroup label={isAr ? 'أنواع الدخل' : 'Income Types'}>
              {INCOME_TYPES.map((t) => (
                <option key={t} value={`inc:${t}`}>{t}</option>
              ))}
            </optgroup>
            <optgroup label={isAr ? 'فئات المصروفات' : 'Expense Categories'}>
              {categories.map((c) => (
                <option key={c.id} value={`cat:${c.id}`}>{c.icon} {c.name}</option>
              ))}
            </optgroup>
          </select>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
            <option value="all">{isAr ? 'كل المصادر' : 'All Sources / Payees'}</option>
            {sources.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setKindFilter('all');
              setWalletFilter('all');
              setCatFilter('all');
              setSourceFilter('all');
              setDateFrom('');
              setDateTo('');
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'مسح الفلاتر' : 'Clear Filters'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold">
          <span>{isAr ? 'العدد:' : 'Count:'} <strong className="font-num">{filtered.length}</strong></span>
          <span className="text-emerald-600 dark:text-emerald-400 font-num">{isAr ? 'الدخل:' : 'Income:'} {fmtMoney(inc, currency, { privacyMode })}</span>
          <span className="text-red-600 dark:text-red-400 font-num">{isAr ? 'المصروفات:' : 'Expenses:'} {fmtMoney(exp, currency, { privacyMode })}</span>
          <span className="font-num">{isAr ? 'الصافي:' : 'Net:'} {fmtMoney(round2(inc - exp), currency, { showSign: true, privacyMode })}</span>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <TxTable
          transactions={filtered}
          wallets={wallets}
          categories={categories}
          currency={currency}
          privacyMode={privacyMode}
          language={language}
          onEdit={(tx) => onOpenTx(tx.kind, tx)}
          onDelete={onDeleteTx}
        />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Salaries View
// ---------------------------------------------------------------------------
export const SalariesView: React.FC<{
  wallets: Wallet[];
  transactions: Transaction[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onAddSalary: () => void;
  onEditTx: (tx: Transaction) => void;
  onDeleteTx: (tx: Transaction) => void;
}> = ({
  wallets,
  transactions,
  currency,
  privacyMode,
  language,
  onAddSalary,
  onEditTx,
  onDeleteTx,
}) => {
  const isAr = language === 'ar';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [forMonth, setForMonth] = useState('');
  const [source, setSource] = useState('all');

  const allSalaries = useMemo(
    () => transactions.filter((t) => t.kind === 'income' && isSalaryType(t.incomeType)),
    [transactions]
  );

  const uniqueSources = useMemo(
    () => Array.from(new Set(allSalaries.map((s) => (s.source || '').trim()).filter(Boolean))).sort(),
    [allSalaries]
  );

  const filtered = useMemo(
    () =>
      allSalaries
        .filter(
          (s) =>
            (!from || s.date >= from) &&
            (!to || s.date <= to) &&
            (!forMonth || s.forMonth === forMonth) &&
            (source === 'all' || (s.source || '').trim() === source)
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [allSalaries, from, to, forMonth, source]
  );

  const total = round2(filtered.reduce((s, x) => s + round2(x.amount), 0));
  const avg = filtered.length ? round2(total / filtered.length) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'متابعة الرواتب' : 'Salary Tracker'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr ? 'سجل الرواتب المستلمة حسب جهة العمل وشهر الراتب والمحفظة' : 'Track received salaries, employer, payroll month, and wallet'}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddSalary}
          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          + {isAr ? 'إضافة راتب' : 'Add Salary'}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          <input type="month" value={forMonth} onChange={(e) => setForMonth(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          <select value={source} onChange={(e) => setSource(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
            <option value="all">{isAr ? 'كل جهات العمل' : 'All Sources'}</option>
            {uniqueSources.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const y = new Date().getFullYear();
              setFrom(`${y}-01-01`);
              setTo(`${y}-12-31`);
              setForMonth('');
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'هذا العام' : 'This Year'}
          </button>
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
              setForMonth('');
              setSource('all');
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'كل الرواتب' : 'All Salaries'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'إجمالي الرواتب في الفترة' : 'Total Salaries'}</p>
          <p className="text-xl font-extrabold font-num text-emerald-600 dark:text-emerald-400">
            {fmtMoney(total, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'عدد الدفعات' : 'Payments Count'}</p>
          <p className="text-xl font-extrabold font-num">{filtered.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'متوسط الراتب' : 'Average Salary'}</p>
          <p className="text-xl font-extrabold font-num text-blue-600 dark:text-blue-400">
            {fmtMoney(avg, currency, { privacyMode })}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {isAr ? 'لا توجد رواتب مسجلة.' : 'No salaries recorded yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-3 text-start">{isAr ? 'الجهة' : 'Employer'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المحفظة' : 'Wallet'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'شهر الراتب' : 'Payroll Month'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'تاريخ الاستلام' : 'Received Date'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'المبلغ' : 'Amount'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const w = wallets.find((x) => x.id === s.walletId) || wallets[0];
                  return (
                    <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2.5 px-3 font-semibold">{s.source || '—'}</td>
                      <td className="py-2.5 px-3">{w?.icon} {w?.name}</td>
                      <td className="py-2.5 px-3 font-num">{fmtYM(s.forMonth || getYM(s.date), language)}</td>
                      <td className="py-2.5 px-3 font-num">{s.date}</td>
                      <td className="py-2.5 px-3 text-end font-num font-bold text-emerald-600 dark:text-emerald-400">
                        {fmtMoney(s.amount, currency, { privacyMode })}
                      </td>
                      <td className="py-2.5 px-3 text-end whitespace-nowrap">
                        <button type="button" onClick={() => onEditTx(s)} className="p-1.5 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => onDeleteTx(s)} className="p-1.5 text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Annual Reports & Comparison View
// ---------------------------------------------------------------------------
export const ReportsView: React.FC<{
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  canExport: boolean;
  onJumpToMonth: (ym: string) => void;
}> = ({
  wallets,
  categories,
  transactions,
  debts,
  currency,
  privacyMode,
  language,
  canExport,
  onJumpToMonth,
}) => {
  const isAr = language === 'ar';
  const years = useMemo(() => getAvailableYears(transactions), [transactions]);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const [cmpA, setCmpA] = useState(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`);
  const [cmpB, setCmpB] = useState(getCurrentYM());

  const monthsSummary = useMemo(() => {
    const arr = [];
    for (let m = 1; m <= 12; m++) {
      arr.push(computeMonthSummary(`${year}-${String(m).padStart(2, '0')}`, wallets, transactions));
    }
    return arr;
  }, [year, wallets, transactions]);

  const yearIncome = round2(monthsSummary.reduce((s, m) => s + m.income, 0));
  const yearExpense = round2(monthsSummary.reduce((s, m) => s + m.expense, 0));
  const yearNet = round2(yearIncome - yearExpense);
  const yearEnd = monthsSummary[11]?.endBalance ?? 0;

  const sumA = useMemo(() => computeMonthSummary(cmpA, wallets, transactions), [cmpA, wallets, transactions]);
  const sumB = useMemo(() => computeMonthSummary(cmpB, wallets, transactions), [cmpB, wallets, transactions]);
  const mLabels = isAr ? MONTHS_AR : MONTHS_EN;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'التقارير السنوية والمقارنة' : 'Annual Reports & Comparison'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr ? 'ملخص سنوي شامل ومقارنة مباشرة بين أي شهرين' : 'Annual cashflow summary and side-by-side month comparison'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select value={year} onChange={(e) => setYear(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold">
            {years.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          {canExport && (
            <>
              <button
                type="button"
                onClick={() => exportTransactionsCSV(transactions, wallets, categories, currency)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() => exportWorkbookExcel(year, wallets, categories, transactions, debts, currency)}
                className="px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Excel
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'الدخل السنوي' : 'Annual Income'}</p>
          <p className="text-xl font-extrabold font-num text-emerald-600 dark:text-emerald-400">
            {fmtMoney(yearIncome, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'المصروفات السنوية' : 'Annual Expenses'}</p>
          <p className="text-xl font-extrabold font-num text-red-600 dark:text-red-400">
            {fmtMoney(yearExpense, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'الصافي السنوي' : 'Annual Net'}</p>
          <p className={`text-xl font-extrabold font-num ${yearNet >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {fmtMoney(yearNet, currency, { showSign: true, privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">{isAr ? 'رصيد نهاية العام' : 'Year-End Balance'}</p>
          <p className="text-xl font-extrabold font-num text-blue-600 dark:text-blue-400">
            {fmtMoney(yearEnd, currency, { privacyMode })}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold">{isAr ? 'الدخل مقابل المصروفات شهرياً' : 'Monthly Income vs Expenses'}</h3>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="text-emerald-600">{isAr ? 'الدخل' : 'Income'}</span>
            <span className="text-red-600">{isAr ? 'المصروفات' : 'Expenses'}</span>
          </div>
        </div>
        <YearBarChart data={monthsSummary} currency={currency} privacyMode={privacyMode} language={language} />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold">{isAr ? 'مقارنة شهرين' : 'Compare Two Months'}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input type="month" value={cmpA} onChange={(e) => setCmpA(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          <input type="month" value={cmpB} onChange={(e) => setCmpB(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-3 text-start">{isAr ? 'البند' : 'Metric'}</th>
                <th className="py-2 px-3 text-end">{fmtYM(cmpA, language)}</th>
                <th className="py-2 px-3 text-end">{fmtYM(cmpB, language)}</th>
                <th className="py-2 px-3 text-end">{isAr ? 'الفرق' : 'Difference'}</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: isAr ? 'إجمالي الدخل' : 'Income', a: sumA.income, b: sumB.income },
                { label: isAr ? 'إجمالي المصروفات' : 'Expenses', a: sumA.expense, b: sumB.expense },
                { label: isAr ? 'صافي الشهر' : 'Monthly Net', a: sumA.netMonth, b: sumB.netMonth },
                { label: isAr ? 'رصيد النهاية' : 'End Balance', a: sumA.endBalance, b: sumB.endBalance },
              ].map((row, idx) => (
                <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-2 px-3 font-semibold">{row.label}</td>
                  <td className="py-2 px-3 text-end font-num">{fmtMoney(row.a, currency, { privacyMode })}</td>
                  <td className="py-2 px-3 text-end font-num">{fmtMoney(row.b, currency, { privacyMode })}</td>
                  <td className="py-2 px-3 text-end font-num font-bold">
                    {fmtMoney(round2(row.b - row.a), currency, { showSign: true, privacyMode })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-3">{isAr ? 'التفصيل الشهري (اضغط لفتح الشهر)' : 'Monthly Breakdown (Click to inspect)'}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-3 text-start">{isAr ? 'الشهر' : 'Month'}</th>
                <th className="py-2 px-3 text-end">{isAr ? 'البداية' : 'Start'}</th>
                <th className="py-2 px-3 text-end">{isAr ? 'الدخل' : 'Income'}</th>
                <th className="py-2 px-3 text-end">{isAr ? 'المصروفات' : 'Expenses'}</th>
                <th className="py-2 px-3 text-end">{isAr ? 'الصافي' : 'Net'}</th>
                <th className="py-2 px-3 text-end">{isAr ? 'النهاية' : 'End'}</th>
              </tr>
            </thead>
            <tbody>
              {monthsSummary.map((s, idx) => (
                <tr
                  key={s.ym}
                  onClick={() => onJumpToMonth(s.ym)}
                  className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-2 px-3 font-bold">{mLabels[idx]} {year}</td>
                  <td className="py-2 px-3 text-end font-num">{fmtMoney(s.startBalance, currency, { privacyMode })}</td>
                  <td className="py-2 px-3 text-end font-num text-emerald-600 dark:text-emerald-400">{fmtMoney(s.income, currency, { privacyMode })}</td>
                  <td className="py-2 px-3 text-end font-num text-red-600 dark:text-red-400">{fmtMoney(s.expense, currency, { privacyMode })}</td>
                  <td className={`py-2 px-3 text-end font-num font-bold ${s.netMonth >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {fmtMoney(s.netMonth, currency, { showSign: true, privacyMode })}
                  </td>
                  <td className="py-2 px-3 text-end font-num font-bold text-teal-700 dark:text-teal-400">
                    {fmtMoney(s.endBalance, currency, { privacyMode })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Settings, Security & Backup View
// ---------------------------------------------------------------------------
export const SettingsView: React.FC<{
  userEmail: string;
  currency: string;
  language: AppLanguage;
  theme: AppTheme;
  privacyMode: boolean;
  pinEnabled: boolean;
  categories: Category[];
  transactions: Transaction[];
  wallets: Wallet[];
  debts: Debt[];
  auditLogs: AuditLog[];
  canExport: boolean;
  onUpdateCurrency: (cur: string) => Promise<void>;
  onUpdateLanguage: (lang: AppLanguage) => Promise<void>;
  onUpdateTheme: (theme: AppTheme) => Promise<void>;
  onTogglePrivacy: () => Promise<void>;
  onSavePin: (hash: string) => Promise<void>;
  onDisablePin: () => Promise<void>;
  onAddCategory: () => void;
  onEditCategory: (c: Category) => void;
  onDeleteCategory: (c: Category) => void;
  onImportBackup: (file: File) => Promise<void>;
  onSignOut: () => void;
}> = ({
  userEmail,
  currency,
  language,
  theme,
  privacyMode,
  pinEnabled,
  categories,
  transactions,
  wallets,
  debts,
  auditLogs,
  canExport,
  onUpdateCurrency,
  onUpdateLanguage,
  onUpdateTheme,
  onTogglePrivacy,
  onSavePin,
  onDisablePin,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onImportBackup,
  onSignOut,
}) => {
  const isAr = language === 'ar';
  const presetCurrencies = ['EGP', 'USD', 'EUR', 'SAR', 'AED', 'KWD', 'GBP'];
  const [curSelect, setCurSelect] = useState(presetCurrencies.includes(currency) ? currency : 'custom');
  const [customCur, setCustomCur] = useState(presetCurrencies.includes(currency) ? '' : currency);
  const [newPin, setNewPin] = useState('');

  const downloadJSON = () => {
    const payload = {
      version: 3,
      exportedAt: new Date().toISOString(),
      settings: { currency },
      wallets,
      categories,
      transactions,
      debts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mywallet-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {isAr ? 'الإعدادات والأمان والنسخ الاحتياطي' : 'Settings, Security & Backup'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {isAr ? 'حساب جوجل المتصل، رمز الحماية PIN، وضع الخصوصية، والنسخ الاحتياطي' : 'Connected Google account, PIN security, privacy mode, and backups'}
        </p>
      </div>

      {/* Connected Google Account */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{isAr ? 'متصل عبر Google (مزامنة سحابية فورية)' : 'Connected via Google (Live Cloud Sync)'}</span>
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">{userEmail}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
        >
          {isAr ? 'تسجيل الخروج' : 'Sign Out'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Preferences */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold">{isAr ? 'العملة والمظهر واللغة' : 'Currency, Theme & Language'}</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={curSelect}
              onChange={(e) => setCurSelect(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {presetCurrencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value="custom">{isAr ? 'أخرى...' : 'Custom...'}</option>
            </select>
            {curSelect === 'custom' && (
              <input
                type="text"
                maxLength={10}
                value={customCur}
                onChange={(e) => setCustomCur(e.target.value)}
                placeholder="JOD"
                className="w-24 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            )}
            <button
              type="button"
              onClick={() => void onUpdateCurrency(curSelect === 'custom' ? customCur.trim() || 'EGP' : curSelect)}
              className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'حفظ العملة' : 'Save'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void onUpdateLanguage(isAr ? 'en' : 'ar')}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'English (LTR)' : 'العربية (RTL)'}
            </button>
            <button
              type="button"
              onClick={() => void onUpdateTheme(theme === 'light' ? 'dark' : 'light')}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              {theme === 'light' ? (isAr ? 'الوضع الليلي' : 'Dark Mode') : isAr ? 'الوضع النهاري' : 'Light Mode'}
            </button>
            <button
              type="button"
              onClick={() => void onTogglePrivacy()}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              {privacyMode ? (isAr ? 'إظهار الأرصدة' : 'Show Balances') : isAr ? 'إخفاء الأرصدة' : 'Hide Balances'}
            </button>
          </div>
        </div>

        {/* PIN Security */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Lock className="w-4 h-4" />
            <span>{isAr ? 'قفل التطبيق برمز PIN' : 'App PIN Security Lock'}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {pinEnabled
              ? isAr
                ? 'قفل التطبيق برمز PIN مفعّل حالياً'
                : 'PIN lock is currently active'
              : isAr
                ? 'قفل PIN غير مفعّل — أضف 4 إلى 8 أرقام لحماية إضافية'
                : 'PIN lock is disabled — set 4 to 8 digits for extra security'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder={isAr ? '4 إلى 8 أرقام' : '4 to 8 digits'}
              className="w-40 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-num"
            />
            <button
              type="button"
              onClick={async () => {
                if (!/^\d{4,8}$/.test(newPin.trim())) return;
                const h = await hashPin(newPin.trim());
                await onSavePin(h);
                setNewPin('');
              }}
              className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'تفعيل / تغيير' : 'Enable / Change'}
            </button>
            {pinEnabled && (
              <button
                type="button"
                onClick={() => void onDisablePin()}
                className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'إلغاء PIN' : 'Disable'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Categories & Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">{isAr ? 'فئات المصروفات' : 'Expense Categories'}</h3>
            <button
              type="button"
              onClick={onAddCategory}
              className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              + {isAr ? 'فئة جديدة' : 'New Category'}
            </button>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs"
              >
                <span className="font-semibold">
                  {c.icon} {c.name}
                </span>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => onEditCategory(c)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer">
                    {isAr ? 'تعديل' : 'Edit'}
                  </button>
                  <button type="button" onClick={() => onDeleteCategory(c)} className="px-2 py-1 rounded border border-red-200 dark:border-red-900 text-red-600 cursor-pointer">
                    {isAr ? 'حذف' : 'Delete'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold">{isAr ? 'النسخ الاحتياطي والاستعادة' : 'Backup & Restore'}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'يمكنك تنزيل نسخة احتياطية كاملة بصيغة JSON أو استيراد بياناتك السابقة من ملف JSON مباشرة إلى السحابة.'
              : 'Download a full JSON backup or import an existing MyWallet JSON backup directly into cloud sync.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <button
                type="button"
                onClick={downloadJSON}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تنزيل نسخة احتياطية (JSON)' : 'Download Backup (JSON)'}</span>
              </button>
            )}
            <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" />
              <span>{isAr ? 'استيراد نسخة (JSON)' : 'Import Backup (JSON)'}</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void onImportBackup(file);
                }}
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              {isAr ? 'سجل الأمان الخاص بحسابك' : 'Account Security Activity'}
            </h4>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">{isAr ? 'لا يوجد نشاط مسجل بعد.' : 'No security events yet.'}</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {auditLogs.slice(0, 10).map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{l.action}</span>
                    <span className="truncate">{l.details}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
