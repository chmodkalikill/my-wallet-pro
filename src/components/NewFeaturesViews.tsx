import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  advanceDateISO,
  computeDebtsSummary,
  computeMonthSummary,
  fmtMoney,
  fmtYM,
  getCurrentYM,
  getTodayISO,
  getYM,
  round2,
  uid,
} from '../lib/financeUtils';
import type {
  AppLanguage,
  Budget,
  Category,
  Debt,
  RecurringItem,
  SavingsGoal,
  Transaction,
  Wallet,
} from '../types/finance';

// ---------------------------------------------------------------------------
// 1. Budgets & Overspend Alerts View
// ---------------------------------------------------------------------------
export const BudgetsView: React.FC<{
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onAdd: () => void;
  onEdit: (b: Budget) => void;
  onDelete: (b: Budget) => void;
}> = ({
  budgets,
  categories,
  transactions,
  currency,
  privacyMode,
  language,
  onAdd,
  onEdit,
  onDelete,
}) => {
  const isAr = language === 'ar';
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYM());

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month === selectedMonth),
    [budgets, selectedMonth]
  );

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of transactions) {
      if (tx.kind === 'expense' && getYM(tx.date) === selectedMonth) {
        const cid = tx.categoryId || 'cat_other';
        map[cid] = round2((map[cid] || 0) + round2(tx.amount));
      }
    }
    return map;
  }, [transactions, selectedMonth]);

  const totalLimit = round2(monthBudgets.reduce((s, b) => s + b.limitAmount, 0));
  const totalSpentInBudgets = round2(
    monthBudgets.reduce((s, b) => s + (spentByCategory[b.categoryId] || 0), 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'الميزانيات الشهرية وتنبيهات الصرف' : 'Monthly Budgets & Alerts'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'حدد سقفاً شهرياً لكل فئة مصروفات وتابع تنبيهات الاقتراب أو التجاوز تلقائياً'
              : 'Set spending caps per category with real-time threshold and overspend alerts'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
          />
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'ميزانية جديدة' : 'Add Budget'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي الميزانيات المحددة' : 'Total Budgeted Cap'}
          </p>
          <p className="text-xl font-extrabold font-num text-slate-900 dark:text-white">
            {fmtMoney(totalLimit, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'المصروف الفعلي ضمن الميزانيات' : 'Actual Spend in Budgets'}
          </p>
          <p className="text-xl font-extrabold font-num text-red-600 dark:text-red-400">
            {fmtMoney(totalSpentInBudgets, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'المتبقي المتاح' : 'Remaining Allowance'}
          </p>
          <p
            className={`text-xl font-extrabold font-num ${
              totalLimit - totalSpentInBudgets >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {fmtMoney(totalLimit - totalSpentInBudgets, currency, { privacyMode })}
          </p>
        </div>
      </div>

      {monthBudgets.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            {isAr
              ? `لا توجد ميزانيات محددة لشهر ${fmtYM(selectedMonth, language)}`
              : `No budgets configured for ${fmtYM(selectedMonth, language)} yet.`}
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'إنشاء أول ميزانية' : 'Create First Budget'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {monthBudgets.map((b) => {
            const cat = categories.find((c) => c.id === b.categoryId) || {
              name: 'Other',
              icon: '📦',
              color: '#64748b',
            };
            const spent = spentByCategory[b.categoryId] || 0;
            const pct = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
            const isOver = pct >= 100;
            const isWarn = !isOver && pct >= b.alertThreshold;

            return (
              <div
                key={b.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl">{cat.icon}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {cat.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {fmtYM(b.month, language)} · {isAr ? 'تنبيه عند' : 'Alert at'} {b.alertThreshold}%
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEdit(b)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(b)}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-num">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {fmtMoney(spent, currency, { privacyMode })} /{' '}
                    {fmtMoney(b.limitAmount, currency, { privacyMode })}
                  </span>
                  <span
                    className={`font-bold ${
                      isOver
                        ? 'text-red-600 dark:text-red-400'
                        : isWarn
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {pct}%
                  </span>
                </div>

                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, pct)}%`,
                      backgroundColor: isOver ? '#dc2626' : isWarn ? '#d97706' : '#059669',
                    }}
                  />
                </div>

                {(isOver || isWarn) && (
                  <p
                    className={`flex items-center gap-1.5 text-xs font-semibold ${
                      isOver ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isOver
                        ? isAr
                          ? `تم تجاوز الميزانية بمقدار ${fmtMoney(spent - b.limitAmount, currency, { privacyMode })}`
                          : `Exceeded budget by ${fmtMoney(spent - b.limitAmount, currency, { privacyMode })}`
                        : isAr
                          ? 'اقتربت من الحد الأقصى للميزانية'
                          : 'Approaching budget limit'}
                    </span>
                  </p>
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
// 2. Savings Goals View
// ---------------------------------------------------------------------------
export const GoalsView: React.FC<{
  goals: SavingsGoal[];
  wallets: Wallet[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onAdd: () => void;
  onEdit: (g: SavingsGoal) => void;
  onDelete: (g: SavingsGoal) => void;
  onContribute: (g: SavingsGoal, amount: number) => Promise<void>;
}> = ({
  goals,
  wallets,
  currency,
  privacyMode,
  language,
  onAdd,
  onEdit,
  onDelete,
  onContribute,
}) => {
  const isAr = language === 'ar';
  const [contribAmounts, setContribAmounts] = useState<Record<string, string>>({});

  const totalTarget = round2(goals.reduce((s, g) => s + g.targetAmount, 0));
  const totalSaved = round2(goals.reduce((s, g) => s + g.savedAmount, 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'أهداف الادخار' : 'Savings Goals'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'خطط لأهدافك المالية وتابع نسبة الإنجاز خطوة بخطوة'
              : 'Track emergency funds, purchases, and long-term milestones'}
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'هدف جديد' : 'New Goal'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي المدخرات في الأهداف' : 'Total Saved Across Goals'}
          </p>
          <p className="text-xl font-extrabold font-num text-emerald-600 dark:text-emerald-400">
            {fmtMoney(totalSaved, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي المبالغ المستهدفة' : 'Total Target Amount'}
          </p>
          <p className="text-xl font-extrabold font-num text-slate-900 dark:text-white">
            {fmtMoney(totalTarget, currency, { privacyMode })}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'الأهداف المكتملة' : 'Completed Goals'}
          </p>
          <p className="text-xl font-extrabold font-num text-teal-700 dark:text-teal-400">
            {goals.filter((g) => g.savedAmount >= g.targetAmount).length} / {goals.length}
          </p>
        </div>
      </div>

      {goals.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Target className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            {isAr ? 'لم تضف أي أهداف ادخار بعد.' : 'No savings goals created yet.'}
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'إنشاء هدف ادخار' : 'Create Savings Goal'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 100;
            const remaining = round2(Math.max(0, g.targetAmount - g.savedAmount));
            const linkedW = wallets.find((w) => w.id === g.walletId);
            const done = remaining <= 0;

            return (
              <div
                key={g.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl">{g.icon}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {g.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {linkedW ? `${linkedW.icon} ${linkedW.name}` : isAr ? 'هدف عام' : 'General Goal'}
                        {g.targetDate ? ` · ${g.targetDate}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEdit(g)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(g)}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-num">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {fmtMoney(g.savedAmount, currency, { privacyMode })} /{' '}
                    {fmtMoney(g.targetAmount, currency, { privacyMode })}
                  </span>
                  <span className="font-bold text-teal-700 dark:text-teal-400">{pct}%</span>
                </div>

                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: g.color || '#0f766e' }}
                  />
                </div>

                {done ? (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تم تحقيق الهدف بالكامل!' : 'Goal achieved!'}</span>
                  </p>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={contribAmounts[g.id] || ''}
                      onChange={(e) =>
                        setContribAmounts((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      placeholder={isAr ? 'إضافة مبلغ ادخار...' : 'Add contribution...'}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-num"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const val = parseFloat(contribAmounts[g.id] || '0');
                        if (isNaN(val) || val <= 0) return;
                        await onContribute(g, round2(val));
                        setContribAmounts((prev) => ({ ...prev, [g.id]: '' }));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      + {isAr ? 'إضافة للهدف' : 'Deposit'}
                    </button>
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
// 3. Recurring Bills & Scheduled Transactions View
// ---------------------------------------------------------------------------
export const RecurringView: React.FC<{
  items: RecurringItem[];
  wallets: Wallet[];
  categories: Category[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onAdd: () => void;
  onEdit: (item: RecurringItem) => void;
  onDelete: (item: RecurringItem) => void;
  onToggleActive: (item: RecurringItem) => Promise<void>;
  onProcessNow: (item: RecurringItem) => Promise<void>;
}> = ({
  items,
  wallets,
  categories,
  currency,
  privacyMode,
  language,
  onAdd,
  onEdit,
  onDelete,
  onToggleActive,
  onProcessNow,
}) => {
  const isAr = language === 'ar';
  const today = getTodayISO();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'المعاملات المتكررة وتذكيرات الفواتير' : 'Recurring Bills & Schedules'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'جدولة الإيجار والاشتراكات والراتب الشهري وتسجيلها بضغطة واحدة في موعدها'
              : 'Schedule rent, subscriptions, or salaries and record them with one click when due'}
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'إضافة معاملة متكررة' : 'New Schedule'}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <CalendarClock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            {isAr ? 'لا توجد فواتير أو معاملات متكررة مجدولة.' : 'No recurring schedules added yet.'}
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'إضافة أول جدول متكرر' : 'Create First Schedule'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => {
            const w = wallets.find((x) => x.id === item.walletId);
            const cat = categories.find((c) => c.id === item.categoryId);
            const isDue = item.active && item.nextDueDate <= today;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                      {isDue && (
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          · {isAr ? 'مستحق الآن' : 'Due Now'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.frequency} · {w ? `${w.icon} ${w.name}` : ''}
                      {item.kind === 'expense' && cat ? ` · ${cat.icon} ${cat.name}` : ''}
                    </p>
                  </div>
                  <p
                    className={`text-base font-extrabold font-num ${
                      item.kind === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {fmtMoney(item.kind === 'income' ? item.amount : -item.amount, currency, {
                      showSign: true,
                      privacyMode,
                    })}
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>
                    {isAr ? 'الاستحقاق القادم:' : 'Next due:'}{' '}
                    <strong className="font-num text-slate-800 dark:text-slate-200">
                      {item.nextDueDate}
                    </strong>
                  </span>
                  <span>
                    {item.lastProcessedDate
                      ? `${isAr ? 'آخر تسجيل:' : 'Last:'} ${item.lastProcessedDate}`
                      : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void onProcessNow(item)}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {isAr
                      ? `تسجيل الآن (${advanceDateISO(item.nextDueDate, item.frequency, item.dayOfMonth).slice(0, 7)})`
                      : 'Record Now'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void onToggleActive(item)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {item.active ? (isAr ? 'إيقاف مؤقت' : 'Pause') : isAr ? 'تفعيل' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. AI Financial Insights View (Server-side Gemini Interactions API)
// ---------------------------------------------------------------------------
interface AiInsightResult {
  headline: string;
  healthLabel: 'strong' | 'balanced' | 'caution';
  summary: string;
  insights: Array<{ title: string; detail: string; priority: 'high' | 'medium' | 'low' }>;
  savingsPlan: string;
}

export const AiInsightsView: React.FC<{
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  budgets: Budget[];
  goals: SavingsGoal[];
  currency: string;
  language: AppLanguage;
}> = ({
  wallets,
  categories,
  transactions,
  debts,
  budgets,
  goals,
  currency,
  language,
}) => {
  const isAr = language === 'ar';
  const [selectedYM, setSelectedYM] = useState(getCurrentYM());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiInsightResult | null>(null);

  const generateInsights = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error(isAr ? 'يرجى تسجيل الدخول أولاً' : 'Authentication required');

      const summary = computeMonthSummary(selectedYM, wallets, transactions);
      const debtSum = computeDebtsSummary(debts);
      const monthBudgets = budgets.filter((b) => b.month === selectedYM);

      const topCategories = Object.entries(summary.expenseByCategory)
        .map(([cid, spent]) => {
          const cat = categories.find((c) => c.id === cid);
          const bdg = monthBudgets.find((b) => b.categoryId === cid);
          return {
            name: cat?.name || 'Other',
            spent,
            budgetLimit: bdg ? bdg.limitAmount : null,
          };
        })
        .sort((a, b) => b.spent - a.spent);

      const resp = await fetch('/api/insights', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          language,
          currency,
          monthLabel: fmtYM(selectedYM, language),
          totalBalance: summary.endBalance,
          monthIncome: summary.income,
          monthExpense: summary.expense,
          monthNet: summary.netMonth,
          receivables: debtSum.recTotal,
          payables: debtSum.payTotal,
          topCategories,
          goalsSummary: goals.map((g) => ({
            name: g.name,
            saved: g.savedAmount,
            target: g.targetAmount,
          })),
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate insights');
      }
      setResult(data as AiInsightResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error generating insights');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            <span>{isAr ? 'المساعد المالي الذكي' : 'AI Financial Insights'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'تحليل ذكي لأنماط الصرف والميزانيات وأهداف الادخار بناءً على أرقامك الفعلية'
              : 'Personalized spending analysis, overspend warnings, and savings plan from your real ledger'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={selectedYM}
            onChange={(e) => setSelectedYM(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => void generateInsights()}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {loading
              ? isAr
                ? 'جارٍ التحليل...'
                : 'Analyzing...'
              : isAr
                ? 'تحليل الوضع المالي'
                : 'Analyze Finances'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {!result && !loading && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <BrainCircuit className="w-9 h-9 text-teal-700 dark:text-teal-400 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            {isAr ? 'جاهز لتحليل شهرك المالي' : 'Ready to analyze your financial snapshot'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-5">
            {isAr
              ? 'اضغط على "تحليل الوضع المالي" لقراءة تدفقاتك ومقارنتها بالميزانيات والديون وتقديم خطة توفير مخصصة.'
              : 'Click "Analyze Finances" to evaluate your monthly cashflow, category budgets, debts, and savings goals.'}
          </p>
          <button
            type="button"
            onClick={() => void generateInsights()}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'ابدأ التحليل الآن' : 'Run Financial Analysis'}
          </button>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{result.headline}</h3>
              <span
                className={`text-xs font-bold ${
                  result.healthLabel === 'strong'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : result.healthLabel === 'caution'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {result.healthLabel === 'strong'
                  ? isAr
                    ? 'وضع مالي قوي'
                    : 'Strong Health'
                  : result.healthLabel === 'caution'
                    ? isAr
                      ? 'يحتاج انتباه'
                      : 'Needs Attention'
                    : isAr
                      ? 'متوازن'
                      : 'Balanced'}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{result.summary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {result.insights.map((ins, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{ins.title}</p>
                  <span
                    className={`text-[11px] font-bold uppercase ${
                      ins.priority === 'high'
                        ? 'text-red-600 dark:text-red-400'
                        : ins.priority === 'medium'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {ins.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{ins.detail}</p>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h4 className="text-xs font-bold text-teal-700 dark:text-teal-400 mb-1.5">
              {isAr ? 'خطة التوفير المقترحة' : 'Recommended Savings Action Plan'}
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{result.savingsPlan}</p>
          </div>
        </div>
      )}
    </div>
  );
};
