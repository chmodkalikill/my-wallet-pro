import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { hashPin } from '../lib/financeUtils';
import type { AppLanguage } from '../types/finance';

interface PinLockScreenProps {
  expectedHash: string;
  language: AppLanguage;
  onUnlock: () => void;
  onSignOut: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedHash,
  language,
  onUnlock,
  onSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const isAr = language === 'ar';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hashed = await hashPin(pin.trim());
    if (hashed === expectedHash) {
      setError(false);
      setPin('');
      onUnlock();
    } else {
      setError(true);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center shadow-2xl"
      >
        <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
          {isAr ? 'التطبيق مقفل برمز الحماية' : 'MyWallet Locked'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          {isAr ? 'أدخل رمز PIN للمتابعة' : 'Enter your PIN to unlock'}
        </p>

        <input
          type="password"
          inputMode="numeric"
          maxLength={8}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setError(false);
          }}
          autoFocus
          placeholder="••••"
          className="w-full text-center text-2xl tracking-[0.5em] py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-num mb-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
        />

        {error && (
          <p className="text-xs font-semibold text-red-600 dark:text-red-400 mb-3">
            {isAr ? 'رمز PIN غير صحيح' : 'Incorrect PIN'}
          </p>
        )}

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors mb-3 cursor-pointer"
        >
          {isAr ? 'فتح التطبيق' : 'Unlock App'}
        </button>

        <button
          type="button"
          onClick={onSignOut}
          className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
        >
          {isAr ? 'تسجيل الخروج' : 'Sign out'}
        </button>
      </form>
    </div>
  );
};
