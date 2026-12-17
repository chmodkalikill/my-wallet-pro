import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Globe, Lock, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import type { AppLanguage } from '../types/finance';

interface AuthScreenProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  language,
  onChangeLanguage,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isAr = language === 'ar';

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed';
      setErrorMsg(
        isAr
          ? `تعذر تسجيل الدخول عبر جوجل: ${msg}`
          : `Google sign-in failed: ${msg}`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight">MyWallet Pro</span>
        </div>

        <button
          type="button"
          onClick={() => onChangeLanguage(isAr ? 'en' : 'ar')}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Globe className="w-3.5 h-3.5" />
          {isAr ? 'English' : 'العربية'}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 mb-2">
                {isAr ? 'نظام إدارة مالية سحابي مؤمّن' : 'Secured Cloud Personal Finance'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug mb-3 text-balance">
                {isAr
                  ? 'تحكم كامل في محافظك وميزانياتك بمزامنة لحظية'
                  : 'Complete control over your wallets, budgets, and cashflow'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-8">
                {isAr
                  ? 'سجّل الدخول بحساب جوجل (Gmail) للوصول إلى لوحة إدارة شاملة لجميع محافظك، الديون، الرواتب، الأهداف المالية، والتنبيهات الذكية.'
                  : 'Sign in with your Google account to access real-time multi-wallet sync, smart category budgets, savings goals, and financial insights.'}
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">
                    {isAr ? 'عزل وحماية تامة للبيانات' : 'Strict Account Isolation'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'كل حساب معزول تماماً بقواعد تحقق صارمة على مستوى قاعدة البيانات.'
                      : 'Every ledger is strictly isolated and verified at the database rules layer.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <RefreshCw className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">
                    {isAr ? 'مزامنة فورية أولاً بأول' : 'Instant Real-Time Sync'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'كل معاملة أو تعديل ينعكس لحظياً على جميع أجهزتك بدون تأخير.'
                      : 'Transactions, wallet balances, and budgets sync instantaneously across devices.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">
                    {isAr ? 'قفل PIN ووضع الخصوصية' : 'PIN Lock & Privacy Mode'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'طبقة حماية إضافية برمز سري مع إمكانية إخفاء الأرصدة بضغطة زر.'
                      : 'Add a secondary PIN gate and mask sensitive balances with one click.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-center">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
                {isAr ? 'تسجيل الدخول إلى MyWallet' : 'Sign in to MyWallet'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'استخدم حساب Google (Gmail) الخاص بك للمتابعة بأمان'
                  : 'Continue securely with your verified Google (Gmail) account'}
              </p>
            </div>

            {errorMsg && (
              <div className="mb-5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.19 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.67 2.85C5.84 6.86 8.67 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.52-1.14 2.82-2.4 3.68l3.73 2.9c2.18-2.01 3.69-4.97 3.69-8.82z"
                />
                <path
                  fill="#FBBC05"
                  d="M4.96 14.54A7.2 7.2 0 0 1 4.59 12c0-.88.15-1.74.37-2.54L1.29 6.61A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.67-2.85z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.73-2.9c-1.08.72-2.45 1.16-4.2 1.16-3.33 0-6.16-1.86-7.04-4.46l-3.67 2.85C3.26 21.31 7.31 24 12 24z"
                />
              </svg>
              <span>
                {loading
                  ? isAr
                    ? 'جارٍ تسجيل الدخول...'
                    : 'Signing in...'
                  : isAr
                    ? 'الدخول باستخدام Google (Gmail)'
                    : 'Continue with Google (Gmail)'}
              </span>
            </button>

            <p className="mt-6 text-xs text-slate-500 dark:text-slate-400 leading-relaxed text-center">
              {isAr
                ? 'عند تسجيل الدخول لأول مرة يتم إنشاء محافظك وفئاتك الافتراضية تلقائياً ومزامنتها سحابياً.'
                : 'Your starter wallets and categories are automatically initialized and synced on first sign-in.'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
