import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  computeWalletBalance,
  fmtMoney,
  getTodayISO,
  getYM,
  isSalaryType,
  isValidDateISO,
  round2,
  uid,
} from '../lib/financeUtils';
import {
  INCOME_TYPES,
  type AppLanguage,
  type Category,
  type Transaction,
  type TransactionKind,
  type Wallet,
} from '../types/finance';

interface TransactionModalProps {
  open: boolean;
  initialKind: TransactionKind;
  editTx: Transaction | null;
  forceSalary?: boolean;
  presetWalletId?: string | null;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
  onOpenNewWallet: () => void;
  onOpenNewCategory: () => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  initialKind,
  editTx,
  forceSalary,
  presetWalletId,
  wallets,
  categories,
  transactions,
  currency,
  privacyMode,
  language,
  onClose,
  onSave,
  onOpenNewWallet,
  onOpenNewCategory,
}) => {
  const isAr = language === 'ar';
  const [kind, setKind] = useState<TransactionKind>(initialKind);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [walletId, setWalletId] = useState('');
  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [incomeType, setIncomeType] = useState<string>('Salary');
  const [forMonth, setForMonth] = useState(getTodayISO().slice(0, 7));
  const [forMonthManual, setForMonthManual] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [source, setSource] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editTx) {
      setKind(editTx.kind);
      setAmount(String(editTx.amount));
      setDate(editTx.date);
      setNotes(editTx.notes || '');
      setSource(editTx.source || '');
      if (editTx.kind === 'transfer') {
        setFromWalletId(editTx.fromWalletId || wallets[0]?.id || '');
        setToWalletId(editTx.toWalletId || wallets[1]?.id || wallets[0]?.id || '');
      } else {
        setWalletId(editTx.walletId || wallets[0]?.id || '');
        if (editTx.kind === 'income') {
          setIncomeType(isSalaryType(editTx.incomeType) ? 'Salary' : editTx.incomeType || 'Other');
          setForMonth(editTx.forMonth || getYM(editTx.date));
          setForMonthManual(true);
        } else {
          setCategoryId(editTx.categoryId || categories[0]?.id || '');
        }
      }
    } else {
      const today = getTodayISO();
      setKind(initialKind);
      setAmount('');
      setDate(today);
      setSource('');
      setNotes('');
      setIncomeType(forceSalary ? 'Salary' : 'Salary');
      setForMonth(today.slice(0, 7));
      setForMonthManual(false);
      const firstW = presetWalletId || wallets[0]?.id || '';
      const secondW = wallets.find((w) => w.id !== firstW)?.id || firstW;
      setWalletId(firstW);
      setFromWalletId(firstW);
      setToWalletId(secondW);
      setCategoryId(categories[0]?.id || '');
    }
  }, [open, editTx, initialKind, forceSalary, presetWalletId, wallets, categories]);

  if (!open) return null;

  const uniqueSources = Array.from(
    new Set(transactions.map((t) => (t.source || '').trim()).filter(Boolean))
  ).slice(0, 30);

  const selectedWallet = wallets.find((w) => w.id === walletId);
  const selectedFromWallet = wallets.find((w) => w.id === fromWalletId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) {
      setError(isAr ? 'أدخل مبلغاً صحيحاً أكبر من صفر' : 'Enter a valid amount greater than 0');
      return;
    }
    if (!isValidDateISO(date)) {
      setError(isAr ? 'اختر تاريخاً صحيحاً' : 'Select a valid date');
      return;
    }

    if (kind === 'transfer') {
      if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
        setError(isAr ? 'اختر محفظتين مختلفتين للتحويل' : 'Choose two different wallets');
        return;
      }
      setSaving(true);
      try {
        await onSave(
          {
            id: editTx?.id || uid('tx'),
            kind: 'transfer',
            amount: round2(num),
            date,
            fromWalletId,
            toWalletId,
            walletId: null,
            source: 'Wallet Transfer',
            notes: notes.trim(),
            incomeType: null,
            forMonth: null,
            categoryId: null,
          },
          Boolean(editTx)
        );
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!source.trim()) {
      setError(isAr ? 'يرجى إدخال المصدر أو الوصف' : 'Source / description is required');
      return;
    }
    if (!walletId) {
      setError(isAr ? 'يرجى اختيار المحفظة' : 'Please select a wallet');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          id: editTx?.id || uid('tx'),
          kind,
          amount: round2(num),
          date,
          walletId,
          fromWalletId: null,
          toWalletId: null,
          source: source.trim(),
          notes: notes.trim(),
          incomeType: kind === 'income' ? incomeType : null,
          forMonth: kind === 'income' ? forMonth || getYM(date) : null,
          categoryId: kind === 'expense' ? categoryId || categories[0]?.id || 'cat_other' : null,
        },
        Boolean(editTx)
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {editTx
              ? isAr
                ? 'تعديل المعاملة'
                : 'Edit Transaction'
              : forceSalary
                ? isAr
                  ? 'إضافة راتب'
                  : 'Add Salary'
                : isAr
                  ? 'معاملة جديدة'
                  : 'New Transaction'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => setKind('income')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              kind === 'income'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {isAr ? 'دخل / وارد' : 'Income'}
          </button>
          <button
            type="button"
            onClick={() => setKind('expense')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              kind === 'expense'
                ? 'bg-red-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {isAr ? 'مصروف' : 'Expense'}
          </button>
          <button
            type="button"
            onClick={() => setKind('transfer')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              kind === 'transfer'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {isAr ? 'تحويل' : 'Transfer'}
          </button>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isAr ? 'المبلغ *' : 'Amount *'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                autoFocus
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-num"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {kind === 'income'
                  ? isAr
                    ? 'تاريخ الاستلام *'
                    : 'Received Date *'
                  : kind === 'expense'
                    ? isAr
                      ? 'تاريخ الصرف *'
                      : 'Spent Date *'
                    : isAr
                      ? 'تاريخ التحويل *'
                      : 'Transfer Date *'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  const val = e.target.value;
                  setDate(val);
                  if (kind === 'income' && !forMonthManual && val.length >= 7) {
                    setForMonth(val.slice(0, 7));
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          {kind === 'transfer' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isAr ? 'من محفظة *' : 'From Wallet *'}
                </label>
                <select
                  value={fromWalletId}
                  onChange={(e) => setFromWalletId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.icon} {w.name}
                    </option>
                  ))}
                </select>
                {selectedFromWallet && (
                  <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400 font-num">
                    {isAr ? 'المتاح:' : 'Available:'}{' '}
                    {fmtMoney(computeWalletBalance(selectedFromWallet, transactions), currency, {
                      privacyMode,
                    })}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isAr ? 'إلى محفظة *' : 'To Wallet *'}
                </label>
                <select
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.icon} {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {kind === 'income'
                      ? isAr
                        ? 'الإيداع في محفظة *'
                        : 'Deposit Into Wallet *'
                      : isAr
                        ? 'الخصم من محفظة *'
                        : 'Deduct From Wallet *'}
                  </label>
                  <button
                    type="button"
                    onClick={onOpenNewWallet}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    + {isAr ? 'محفظة جديدة' : 'New Wallet'}
                  </button>
                </div>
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
                {selectedWallet && (
                  <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400 font-num">
                    {isAr ? 'الرصيد الحالي:' : 'Current balance:'}{' '}
                    {fmtMoney(computeWalletBalance(selectedWallet, transactions), currency, {
                      privacyMode,
                    })}
                  </p>
                )}
              </div>

              {kind === 'income' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {isAr ? 'نوع الدخل *' : 'Income Type *'}
                    </label>
                    <select
                      value={incomeType}
                      onChange={(e) => setIncomeType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    >
                      {INCOME_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {isAr ? 'الشهر الخاص بهذا الدخل *' : 'Payroll / Covered Month *'}
                    </label>
                    <input
                      type="month"
                      value={forMonth}
                      onChange={(e) => {
                        setForMonth(e.target.value);
                        setForMonthManual(true);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAr ? 'فئة المصروف *' : 'Expense Category *'}
                    </label>
                    <button
                      type="button"
                      onClick={onOpenNewCategory}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      + {isAr ? 'فئة جديدة' : 'New Category'}
                    </button>
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {kind === 'income'
                    ? isAr
                      ? 'مصدر الدخل (شركة / عميل / شخص) *'
                      : 'Income Source *'
                    : isAr
                      ? 'الوصف / المستفيد *'
                      : 'Description / Payee *'}
                </label>
                <input
                  type="text"
                  list="tx-source-suggestions"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder={kind === 'income' ? (isAr ? 'مثال: الراتب الشهري' : 'e.g. Monthly Salary') : isAr ? 'مثال: سوبرماركت' : 'e.g. Grocery Store'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <datalist id="tx-source-suggestions">
                  {uniqueSources.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isAr ? 'ملاحظات (اختياري)' : 'Notes (Optional)'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`px-4 py-2 rounded-lg text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                kind === 'income'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : kind === 'expense'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {saving
                ? isAr
                  ? 'جارٍ الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ المعاملة'
                  : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
