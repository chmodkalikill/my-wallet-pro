import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  computeWalletBalance,
  fmtMoney,
  getCurrentYM,
  getDebtRemaining,
  getTodayISO,
  isValidDateISO,
  round2,
  uid,
} from '../lib/financeUtils';
import {
  CHART_COLORS,
  INCOME_TYPES,
  WALLET_TYPES,
  type AppLanguage,
  type Budget,
  type Category,
  type Debt,
  type DebtKind,
  type RecurringFrequency,
  type RecurringItem,
  type SavingsGoal,
  type Transaction,
  type Wallet,
  type WalletType,
} from '../types/finance';

// ---------------------------------------------------------------------------
// Wallet Modal
// ---------------------------------------------------------------------------
export const WalletModal: React.FC<{
  open: boolean;
  editWallet: Wallet | null;
  language: AppLanguage;
  nextColorIdx: number;
  onClose: () => void;
  onSave: (
    data: Omit<Wallet, 'ownerId' | 'ownerEmail' | 'createdAt' | 'updatedAt'>,
    isEdit: boolean
  ) => Promise<void>;
}> = ({ open, editWallet, language, nextColorIdx, onClose, onSave }) => {
  const isAr = language === 'ar';
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('Mobile Wallet');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [icon, setIcon] = useState('👛');
  const [color, setColor] = useState('#0f766e');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editWallet) {
      setName(editWallet.name);
      setType(editWallet.type);
      setOpeningBalance(String(editWallet.openingBalance));
      setIcon(editWallet.icon);
      setColor(editWallet.color);
    } else {
      setName('');
      setType('Mobile Wallet');
      setOpeningBalance('0');
      setIcon('👛');
      setColor(CHART_COLORS[nextColorIdx % CHART_COLORS.length]);
    }
  }, [open, editWallet, nextColorIdx]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const openBal = parseFloat(openingBalance);
    if (!name.trim() || isNaN(openBal)) return;
    setSaving(true);
    try {
      await onSave(
        {
          id: editWallet?.id || uid('w'),
          name: name.trim(),
          type,
          openingBalance: round2(openBal),
          currentBalance: editWallet?.currentBalance ?? round2(openBal),
          icon: icon.trim() || '👛',
          color,
        },
        Boolean(editWallet)
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editWallet ? (isAr ? 'تعديل المحفظة' : 'Edit Wallet') : isAr ? 'إضافة محفظة جديدة' : 'Add Wallet'}
      isAr={isAr}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'اسم المحفظة / الحساب *' : 'Wallet Name *'}</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isAr ? 'مثال: فودافون كاش، البنك الأهلي...' : 'e.g. Orange Cash, Bank Account...'}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'النوع' : 'Type'}</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as WalletType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {WALLET_TYPES.map((wt) => (
                <option key={wt} value={wt}>{wt}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الرصيد الافتتاحي *' : 'Opening Balance *'}</label>
            <input
              type="number"
              step="0.01"
              required
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الأيقونة' : 'Icon'}</label>
            <input
              type="text"
              maxLength={4}
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'اللون' : 'Color'}</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-full h-10 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Category Modal
// ---------------------------------------------------------------------------
export const CategoryModal: React.FC<{
  open: boolean;
  editCat: Category | null;
  language: AppLanguage;
  nextColorIdx: number;
  onClose: () => void;
  onSave: (data: Omit<Category, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
}> = ({ open, editCat, language, nextColorIdx, onClose, onSave }) => {
  const isAr = language === 'ar';
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🏷️');
  const [color, setColor] = useState('#0f766e');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editCat) {
      setName(editCat.name);
      setIcon(editCat.icon);
      setColor(editCat.color);
    } else {
      setName('');
      setIcon('🏷️');
      setColor(CHART_COLORS[nextColorIdx % CHART_COLORS.length]);
    }
  }, [open, editCat, nextColorIdx]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          id: editCat?.id || uid('cat'),
          name: name.trim(),
          icon: icon.trim() || '🏷️',
          color,
        },
        Boolean(editCat)
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editCat ? (isAr ? 'تعديل الفئة' : 'Edit Category') : isAr ? 'إضافة فئة مصروفات' : 'Add Expense Category'}
      isAr={isAr}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'اسم الفئة *' : 'Category Name *'}</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الأيقونة' : 'Icon'}</label>
            <input
              type="text"
              maxLength={4}
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'اللون' : 'Color'}</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-full h-10 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Debt Modal & Debt Payment Modal
// ---------------------------------------------------------------------------
export const DebtModal: React.FC<{
  open: boolean;
  initialKind: DebtKind;
  editDebt: Debt | null;
  language: AppLanguage;
  onClose: () => void;
  onSave: (data: Omit<Debt, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
}> = ({ open, initialKind, editDebt, language, onClose, onSave }) => {
  const isAr = language === 'ar';
  const [kind, setKind] = useState<DebtKind>(initialKind);
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editDebt) {
      setKind(editDebt.kind);
      setPerson(editDebt.person);
      setAmount(String(editDebt.amount));
      setDate(editDebt.date);
      setDueDate(editDebt.dueDate || '');
      setNotes(editDebt.notes || '');
    } else {
      setKind(initialKind);
      setPerson('');
      setAmount('');
      setDate(getTodayISO());
      setDueDate('');
      setNotes('');
    }
  }, [open, initialKind, editDebt]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!person.trim() || isNaN(num) || num <= 0 || !isValidDateISO(date)) return;
    setSaving(true);
    try {
      await onSave(
        {
          id: editDebt?.id || uid('debt'),
          kind,
          person: person.trim(),
          amount: round2(num),
          date,
          dueDate,
          notes: notes.trim(),
          payments: editDebt?.payments || [],
        },
        Boolean(editDebt)
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editDebt ? (isAr ? 'تعديل الدين / المستحق' : 'Edit Debt / Receivable') : isAr ? 'سجل دين / مستحق جديد' : 'New Debt / Receivable'}
      isAr={isAr}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4">
        <button
          type="button"
          onClick={() => setKind('receivable')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
            kind === 'receivable' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {isAr ? 'مستحق لي (لي فلوس)' : 'Owed to Me'}
        </button>
        <button
          type="button"
          onClick={() => setKind('payable')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
            kind === 'payable' ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {isAr ? 'دين عليّ' : 'I Owe Someone'}
        </button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'الشخص / الجهة *' : 'Person / Entity *'}</label>
          <input
            type="text"
            required
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'المبلغ الإجمالي *' : 'Total Amount *'}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'التاريخ *' : 'Date *'}</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'تاريخ الاستحقاق المتوقع (اختياري)' : 'Due Date (Optional)'}</label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'ملاحظات' : 'Notes'}</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

export const DebtPayModal: React.FC<{
  debt: Debt | null;
  wallets: Wallet[];
  transactions: Transaction[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onClose: () => void;
  onConfirm: (params: {
    debt: Debt;
    amount: number;
    date: string;
    notes: string;
    syncWallet: boolean;
    walletId: string;
  }) => Promise<void>;
}> = ({ debt, wallets, transactions, currency, privacyMode, language, onClose, onConfirm }) => {
  const isAr = language === 'ar';
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');
  const [syncWallet, setSyncWallet] = useState(false);
  const [walletId, setWalletId] = useState(wallets[0]?.id || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!debt) return;
    setAmount('');
    setDate(getTodayISO());
    setNotes('');
    setSyncWallet(false);
    setWalletId(wallets[0]?.id || '');
  }, [debt, wallets]);

  if (!debt) return null;

  const remaining = getDebtRemaining(debt);
  const isRec = debt.kind === 'receivable';
  const selectedW = wallets.find((w) => w.id === walletId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = round2(parseFloat(amount));
    if (isNaN(num) || num <= 0 || num > remaining || !isValidDateISO(date)) return;
    setSaving(true);
    try {
      await onConfirm({ debt, amount: num, date, notes: notes.trim(), syncWallet, walletId });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={isRec ? (isAr ? 'تحصيل دفعة' : 'Collect Payment') : isAr ? 'سداد دفعة' : 'Record Repayment'}
      isAr={isAr}
      onClose={onClose}
    >
      <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 mb-3">
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-white">{debt.person}</p>
          <p className="text-xs text-slate-500 font-num">
            {isAr ? 'المتبقي:' : 'Remaining:'} {fmtMoney(remaining, currency, { privacyMode })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAmount(String(remaining))}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-600 text-xs font-semibold hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
        >
          {isAr ? 'سداد الكل' : 'Pay Full'}
        </button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'مبلغ الدفعة *' : 'Payment Amount *'}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={remaining}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'تاريخ الدفع *' : 'Payment Date *'}</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={syncWallet}
              onChange={(e) => setSyncWallet(e.target.checked)}
            />
            <span>
              {isRec
                ? isAr
                  ? 'إضافة المبلغ تلقائياً إلى محفظة'
                  : 'Also deposit amount into a wallet'
                : isAr
                  ? 'خصم المبلغ تلقائياً من محفظة'
                  : 'Also deduct amount from a wallet'}
            </span>
          </label>
          {syncWallet && (
            <>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.icon} {w.name}
                  </option>
                ))}
              </select>
              {selectedW && (
                <p className="text-xs text-teal-700 dark:text-teal-400 font-num">
                  {fmtMoney(computeWalletBalance(selectedW, transactions), currency, { privacyMode })}
                </p>
              )}
            </>
          )}
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'ملاحظات' : 'Notes'}</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Budget Modal
// ---------------------------------------------------------------------------
export const BudgetModal: React.FC<{
  open: boolean;
  editBudget: Budget | null;
  categories: Category[];
  language: AppLanguage;
  onClose: () => void;
  onSave: (data: Omit<Budget, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
}> = ({ open, editBudget, categories, language, onClose, onSave }) => {
  const isAr = language === 'ar';
  const [categoryId, setCategoryId] = useState('');
  const [month, setMonth] = useState(getCurrentYM());
  const [limitAmount, setLimitAmount] = useState('');
  const [alertThreshold, setAlertThreshold] = useState('80');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editBudget) {
      setCategoryId(editBudget.categoryId);
      setMonth(editBudget.month);
      setLimitAmount(String(editBudget.limitAmount));
      setAlertThreshold(String(editBudget.alertThreshold));
    } else {
      setCategoryId(categories[0]?.id || '');
      setMonth(getCurrentYM());
      setLimitAmount('');
      setAlertThreshold('80');
    }
  }, [open, editBudget, categories]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(limitAmount);
    const thresh = parseFloat(alertThreshold);
    if (!categoryId || isNaN(num) || num <= 0) return;
    setSaving(true);
    try {
      await onSave(
        {
          id: editBudget?.id || uid('bdg'),
          categoryId,
          month: month || getCurrentYM(),
          limitAmount: round2(num),
          alertThreshold: isNaN(thresh) ? 80 : Math.min(100, Math.max(10, Math.round(thresh))),
        },
        Boolean(editBudget)
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editBudget ? (isAr ? 'تعديل الميزانية' : 'Edit Budget') : isAr ? 'إضافة ميزانية شهرية' : 'Add Monthly Budget'}
      isAr={isAr}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'الفئة *' : 'Category *'}</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الشهر *' : 'Month *'}</label>
            <input
              type="month"
              required
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الحد الأقصى *' : 'Budget Limit *'}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={limitAmount}
              onChange={(e) => setLimitAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            {isAr ? `نسبة التنبيه عند الاستهلاك (${alertThreshold}%)` : `Alert Threshold (${alertThreshold}%)`}
          </label>
          <input
            type="range"
            min="50"
            max="100"
            step="5"
            value={alertThreshold}
            onChange={(e) => setAlertThreshold(e.target.value)}
            className="w-full"
          />
        </div>
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Savings Goal Modal
// ---------------------------------------------------------------------------
export const GoalModal: React.FC<{
  open: boolean;
  editGoal: SavingsGoal | null;
  wallets: Wallet[];
  language: AppLanguage;
  onClose: () => void;
  onSave: (data: Omit<SavingsGoal, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
}> = ({ open, editGoal, wallets, language, onClose, onSave }) => {
  const isAr = language === 'ar';
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🎯');
  const [color, setColor] = useState('#0f766e');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [walletId, setWalletId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editGoal) {
      setName(editGoal.name);
      setIcon(editGoal.icon);
      setColor(editGoal.color);
      setTargetAmount(String(editGoal.targetAmount));
      setSavedAmount(String(editGoal.savedAmount));
      setTargetDate(editGoal.targetDate || '');
      setWalletId(editGoal.walletId || '');
    } else {
      setName('');
      setIcon('🎯');
      setColor('#0f766e');
      setTargetAmount('');
      setSavedAmount('0');
      setTargetDate('');
      setWalletId(wallets[0]?.id || '');
    }
  }, [open, editGoal, wallets]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    const saved = parseFloat(savedAmount) || 0;
    if (!name.trim() || isNaN(target) || target <= 0) return;
    setSaving(true);
    try {
      await onSave(
        {
          id: editGoal?.id || uid('goal'),
          name: name.trim(),
          icon: icon.trim() || '🎯',
          color,
          targetAmount: round2(target),
          savedAmount: round2(Math.max(0, saved)),
          targetDate,
          walletId: walletId || null,
          status: saved >= target ? 'completed' : 'active',
        },
        Boolean(editGoal)
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editGoal ? (isAr ? 'تعديل هدف الادخار' : 'Edit Savings Goal') : isAr ? 'هدف ادخار جديد' : 'New Savings Goal'}
      isAr={isAr}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'اسم الهدف *' : 'Goal Name *'}</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isAr ? 'مثال: صندوق طوارئ، سفر، لابتوب...' : 'e.g. Emergency Fund, Laptop...'}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'المبلغ المستهدف *' : 'Target Amount *'}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'المدخر حالياً' : 'Saved So Far'}</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={savedAmount}
              onChange={(e) => setSavedAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'التاريخ المستهدف' : 'Target Date'}</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'المحفظة المرتبطة' : 'Linked Wallet'}</label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="">{isAr ? 'بدون ربط' : 'None'}</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.icon} {w.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الأيقونة' : 'Icon'}</label>
            <input
              type="text"
              maxLength={4}
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'اللون' : 'Color'}</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-full h-10 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Recurring Item Modal
// ---------------------------------------------------------------------------
export const RecurringModal: React.FC<{
  open: boolean;
  editItem: RecurringItem | null;
  wallets: Wallet[];
  categories: Category[];
  language: AppLanguage;
  onClose: () => void;
  onSave: (data: Omit<RecurringItem, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
}> = ({ open, editItem, wallets, categories, language, onClose, onSave }) => {
  const isAr = language === 'ar';
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(getTodayISO());
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [incomeType, setIncomeType] = useState('Salary');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editItem) {
      setTitle(editItem.title);
      setKind(editItem.kind);
      setAmount(String(editItem.amount));
      setFrequency(editItem.frequency);
      setNextDueDate(editItem.nextDueDate);
      setWalletId(editItem.walletId);
      setCategoryId(editItem.categoryId || categories[0]?.id || '');
      setIncomeType(editItem.incomeType || 'Salary');
    } else {
      setTitle('');
      setKind('expense');
      setAmount('');
      setFrequency('monthly');
      setNextDueDate(getTodayISO());
      setWalletId(wallets[0]?.id || '');
      setCategoryId(categories[0]?.id || '');
      setIncomeType('Salary');
    }
  }, [open, editItem, wallets, categories]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!title.trim() || isNaN(num) || num <= 0 || !isValidDateISO(nextDueDate) || !walletId) return;
    const day = parseInt(nextDueDate.slice(8, 10), 10) || 1;
    setSaving(true);
    try {
      await onSave(
        {
          id: editItem?.id || uid('rec'),
          title: title.trim(),
          kind,
          amount: round2(num),
          frequency,
          dayOfMonth: day,
          nextDueDate,
          walletId,
          categoryId: kind === 'expense' ? categoryId : null,
          incomeType: kind === 'income' ? incomeType : null,
          active: editItem ? editItem.active : true,
          lastProcessedDate: editItem?.lastProcessedDate || '',
        },
        Boolean(editItem)
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editItem ? (isAr ? 'تعديل الفاتورة / المعاملة المتكررة' : 'Edit Recurring Item') : isAr ? 'إضافة معاملة متكررة' : 'New Recurring Transaction'}
      isAr={isAr}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4">
        <button
          type="button"
          onClick={() => setKind('expense')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
            kind === 'expense' ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {isAr ? 'مصروف / فاتورة' : 'Expense / Bill'}
        </button>
        <button
          type="button"
          onClick={() => setKind('income')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
            kind === 'income' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {isAr ? 'دخل متكرر / راتب' : 'Recurring Income'}
        </button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">{isAr ? 'العنوان *' : 'Title *'}</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isAr ? 'مثال: إيجار الشقة، اشتراك الإنترنت...' : 'e.g. Apartment Rent, Internet...'}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'المبلغ *' : 'Amount *'}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'التكرار' : 'Frequency'}</label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
              <option value="weekly">{isAr ? 'أسبوعي' : 'Weekly'}</option>
              <option value="yearly">{isAr ? 'سنوي' : 'Yearly'}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'تاريخ الاستحقاق القادم *' : 'Next Due Date *'}</label>
            <input
              type="date"
              required
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'المحفظة *' : 'Wallet *'}</label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.icon} {w.name}</option>
              ))}
            </select>
          </div>
        </div>
        {kind === 'expense' ? (
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'الفئة' : 'Category'}</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold mb-1">{isAr ? 'نوع الدخل' : 'Income Type'}</label>
            <select
              value={incomeType}
              onChange={(e) => setIncomeType(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {INCOME_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        )}
        <ModalFooter isAr={isAr} saving={saving} onClose={onClose} />
      </form>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Confirm Dialog
// ---------------------------------------------------------------------------
export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  isAr: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ open, title, message, confirmLabel, isAr, onCancel, onConfirm }) => {
  if (!open) return null;
  return (
    <ModalFrame title={title} isAr={isAr} onClose={onCancel}>
      <p className="text-sm text-slate-600 dark:text-slate-300 mb-5 leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
        >
          {isAr ? 'إلغاء' : 'Cancel'}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
        >
          {confirmLabel}
        </button>
      </div>
    </ModalFrame>
  );
};

// ---------------------------------------------------------------------------
// Shared Modal Chrome
// ---------------------------------------------------------------------------
const ModalFrame: React.FC<{
  title: string;
  isAr: boolean;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, isAr, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl"
    >
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

const ModalFooter: React.FC<{ isAr: boolean; saving: boolean; onClose: () => void }> = ({
  isAr,
  saving,
  onClose,
}) => (
  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
    <button
      type="button"
      onClick={onClose}
      className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
    >
      {isAr ? 'إلغاء' : 'Cancel'}
    </button>
    <button
      type="submit"
      disabled={saving}
      className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
    >
      {saving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : isAr ? 'حفظ' : 'Save'}
    </button>
  </div>
);
