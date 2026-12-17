import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowLeftRight,
  BarChart3,
  BrainCircuit,
  CalendarClock,
  Eye,
  EyeOff,
  Globe,
  Handshake,
  LayoutDashboard,
  Moon,
  PiggyBank,
  Receipt,
  Settings,
  Shield,
  Sun,
  Target,
  Wallet as WalletIcon,
} from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthScreen } from './components/AuthScreen';
import {
  DebtsView,
  DashboardView,
  ReportsView,
  SalariesView,
  SettingsView,
  TransactionsView,
  WalletsView,
} from './components/CoreViews';
import {
  BudgetModal,
  CategoryModal,
  ConfirmModal,
  DebtModal,
  DebtPayModal,
  GoalModal,
  RecurringModal,
  WalletModal,
} from './components/EntityModals';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AiInsightsView, BudgetsView, GoalsView, RecurringView } from './components/NewFeaturesViews';
import { PinLockScreen } from './components/PinLockScreen';
import { TransactionModal } from './components/TransactionModal';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  advanceDateISO,
  getCurrentYM,
  getDebtPaid,
  getTodayISO,
  getYM,
  round2,
  uid,
} from './lib/financeUtils';
import {
  deleteBudgetDoc,
  deleteCategoryDoc,
  deleteDebtDoc,
  deleteGoalDoc,
  deleteRecurringDoc,
  deleteTransactionDoc,
  deleteWalletDoc,
  ensureUserInitialized,
  importJsonBackupToFirestore,
  recordAuditLog,
  saveBudgetDoc,
  saveCategoryDoc,
  saveDebtDoc,
  saveGoalDoc,
  saveRecurringDoc,
  saveTransactionDoc,
  saveWalletDoc,
  updateUserPreferences,
} from './lib/firestoreService';
import {
  ADMIN_EMAIL,
  DEFAULT_FEATURES,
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
  type SavingsGoal,
  type Transaction,
  type TransactionKind,
  type UserProfile,
  type Wallet,
} from './types/finance';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLang, setAuthLang] = useState<AppLanguage>('ar');
  const [initializingProfile, setInitializingProfile] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [dashYM, setDashYM] = useState(getCurrentYM());
  const [txInitialWalletFilter, setTxInitialWalletFilter] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Modal states
  const [txModalState, setTxModalState] = useState<{
    open: boolean;
    kind: TransactionKind;
    editTx: Transaction | null;
    forceSalary?: boolean;
    presetWallet?: string | null;
  }>({ open: false, kind: 'income', editTx: null });

  const [walletModal, setWalletModal] = useState<{ open: boolean; edit: Wallet | null }>({
    open: false,
    edit: null,
  });
  const [catModal, setCatModal] = useState<{ open: boolean; edit: Category | null }>({
    open: false,
    edit: null,
  });
  const [debtModal, setDebtModal] = useState<{
    open: boolean;
    kind: DebtKind;
    edit: Debt | null;
  }>({ open: false, kind: 'receivable', edit: null });
  const [debtPayTarget, setDebtPayTarget] = useState<Debt | null>(null);
  const [budgetModal, setBudgetModal] = useState<{ open: boolean; edit: Budget | null }>({
    open: false,
    edit: null,
  });
  const [goalModal, setGoalModal] = useState<{ open: boolean; edit: SavingsGoal | null }>({
    open: false,
    edit: null,
  });
  const [recurringModal, setRecurringModal] = useState<{
    open: boolean;
    edit: RecurringItem | null;
  }>({ open: false, edit: null });
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  }>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    onConfirm: () => {},
  });

  const notify = (message: string, type: ToastItem['type'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  };

  // Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setPinUnlocked(false);
      if (user) {
        setInitializingProfile(true);
        try {
          await ensureUserInitialized(user);
        } finally {
          setInitializingProfile(false);
        }
      } else {
        setProfile(null);
        setWallets([]);
        setCategories([]);
        setTransactions([]);
        setDebts([]);
        setBudgets([]);
        setGoals([]);
        setRecurring([]);
        setAuditLogs([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Real-time Firestore Subscriptions
  useEffect(() => {
    if (!authReady || !firebaseUser || initializingProfile) return;
    const userId = firebaseUser.uid;

    const unsubs = [
      onSnapshot(
        doc(db, 'users', userId),
        (snap) => {
          if (snap.exists()) {
            setProfile({ ...(snap.data() as UserProfile), uid: snap.id });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${userId}`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'wallets'), limit(200)),
        (snap) => {
          setWallets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wallet, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/wallets`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'categories'), limit(200)),
        (snap) => {
          setCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/categories`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'transactions'), limit(1000)),
        (snap) => {
          setTransactions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/transactions`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'debts'), limit(200)),
        (snap) => {
          setDebts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Debt, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/debts`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'budgets'), limit(200)),
        (snap) => {
          setBudgets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Budget, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/budgets`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'goals'), limit(100)),
        (snap) => {
          setGoals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/goals`)
      ),
      onSnapshot(
        query(collection(db, 'users', userId, 'recurring'), limit(100)),
        (snap) => {
          setRecurring(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecurringItem, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${userId}/recurring`)
      ),
      onSnapshot(
        query(collection(db, 'auditLogs'), where('targetUid', '==', userId), limit(50)),
        (snap) => {
          setAuditLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, initializingProfile]);

  const language: AppLanguage = profile?.language || authLang;
  const theme: AppTheme = profile?.theme || 'light';
  const currency = profile?.currency || 'EGP';
  const privacyMode = Boolean(profile?.privacyMode);
  const isAr = language === 'ar';

  const isAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email?.toLowerCase() === ADMIN_EMAIL;

  const features: FeaturePermissions = useMemo(
    () => ({ ...DEFAULT_FEATURES, ...(profile?.features || {}) }),
    [profile?.features]
  );

  // Sync theme and RTL/LTR direction on document root
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [theme, isAr, language]);

  // Redirect away from a feature view if admin disables it in real time
  useEffect(() => {
    const gated: Partial<Record<AppView, boolean>> = {
      wallets: features.wallets,
      transactions: features.transactions,
      debts: features.debts,
      salaries: features.salaries,
      budgets: features.budgets,
      goals: features.goals,
      recurring: features.recurring,
      reports: features.reports,
      ai: features.aiInsights,
      admin: isAdmin,
    };
    if (gated[activeView] === false) {
      setActiveView('dashboard');
    }
  }, [activeView, features, isAdmin]);

  if (!authReady || (firebaseUser && initializingProfile)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm font-semibold">
        {authLang === 'ar' ? 'جارٍ تحميل MyWallet Pro...' : 'Loading MyWallet Pro...'}
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen language={authLang} onChangeLanguage={setAuthLang} />;
  }

  if (profile?.status === 'suspended') {
    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6"
      >
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-2xl p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-red-600 dark:text-red-400">
            {isAr ? 'الحساب معلق مؤقتاً' : 'Account Suspended'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isAr
              ? 'تم إيقاف صلاحية الوصول لهذا الحساب من قبل مسؤول النظام. يرجى التواصل مع الإدارة للمراجعة.'
              : 'Access to this account has been temporarily suspended by the administrator.'}
          </p>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            {isAr ? 'تسجيل الخروج' : 'Sign Out'}
          </button>
        </div>
      </div>
    );
  }

  const showPinScreen = Boolean(profile?.pinEnabled && profile?.pinHash && !pinUnlocked);

  type NavItem = {
    id: AppView;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
    visible: boolean;
  };

  const allNavItems: NavItem[] = [
    {
      id: 'dashboard',
      labelAr: 'لوحة المتابعة',
      labelEn: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'wallets',
      labelAr: 'المحافظ والحسابات',
      labelEn: 'Wallets',
      icon: <WalletIcon className="w-4 h-4" />,
      visible: features.wallets,
    },
    {
      id: 'transactions',
      labelAr: 'المعاملات',
      labelEn: 'Transactions',
      icon: <Receipt className="w-4 h-4" />,
      visible: features.transactions,
    },
    {
      id: 'debts',
      labelAr: 'الديون والمستحقات',
      labelEn: 'Debts',
      icon: <Handshake className="w-4 h-4" />,
      visible: features.debts,
    },
    {
      id: 'salaries',
      labelAr: 'الرواتب',
      labelEn: 'Salaries',
      icon: <PiggyBank className="w-4 h-4" />,
      visible: features.salaries,
    },
    {
      id: 'budgets',
      labelAr: 'الميزانيات',
      labelEn: 'Budgets',
      icon: <BarChart3 className="w-4 h-4" />,
      visible: features.budgets,
    },
    {
      id: 'goals',
      labelAr: 'أهداف الادخار',
      labelEn: 'Savings Goals',
      icon: <Target className="w-4 h-4" />,
      visible: features.goals,
    },
    {
      id: 'recurring',
      labelAr: 'الفواتير المتكررة',
      labelEn: 'Recurring',
      icon: <CalendarClock className="w-4 h-4" />,
      visible: features.recurring,
    },
    {
      id: 'reports',
      labelAr: 'التقارير السنوية',
      labelEn: 'Reports',
      icon: <BarChart3 className="w-4 h-4" />,
      visible: features.reports,
    },
    {
      id: 'ai',
      labelAr: 'المحلل الذكي',
      labelEn: 'AI Insights',
      icon: <BrainCircuit className="w-4 h-4" />,
      visible: features.aiInsights,
    },
    {
      id: 'settings',
      labelAr: 'الإعدادات والأمان',
      labelEn: 'Settings',
      icon: <Settings className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'admin',
      labelAr: 'لوحة الأدمن',
      labelEn: 'Admin Panel',
      icon: <Shield className="w-4 h-4" />,
      visible: isAdmin,
    },
  ];
  const navItems = allNavItems.filter((item) => item.visible);

  const handleProcessRecurring = async (item: RecurringItem) => {
    const today = getTodayISO();
    await saveTransactionDoc(
      firebaseUser.uid,
      {
        id: uid('tx'),
        kind: item.kind,
        amount: item.amount,
        date: item.nextDueDate || today,
        walletId: item.walletId,
        fromWalletId: null,
        toWalletId: null,
        source: item.title,
        notes: isAr ? 'مسجل من جدول المعاملات المتكررة' : 'Recorded from recurring schedule',
        incomeType: item.kind === 'income' ? item.incomeType || 'Salary' : null,
        forMonth: item.kind === 'income' ? getYM(item.nextDueDate || today) : null,
        categoryId: item.kind === 'expense' ? item.categoryId || categories[0]?.id || 'cat_other' : null,
      },
      false,
      wallets,
      transactions
    );
    const nextDate = advanceDateISO(item.nextDueDate, item.frequency, item.dayOfMonth);
    await saveRecurringDoc(
      firebaseUser.uid,
      {
        ...item,
        nextDueDate: nextDate,
        lastProcessedDate: today,
      },
      true
    );
    notify(isAr ? 'تم تسجيل المعاملة وتحديث الموعد القادم' : 'Recorded and advanced next due date', 'success');
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex"
    >
      {showPinScreen && profile?.pinHash && (
        <PinLockScreen
          expectedHash={profile.pinHash}
          language={language}
          onUnlock={() => setPinUnlocked(true)}
          onSignOut={() => void signOut(auth)}
        />
      )}

      {/* Toasts */}
      <div className="fixed top-4 end-4 z-[60] space-y-2 max-w-xs">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold text-white shadow-lg ${
              t.type === 'error'
                ? 'bg-red-600'
                : t.type === 'success'
                  ? 'bg-emerald-600'
                  : 'bg-slate-900 dark:bg-slate-800'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800 p-4 sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-2 pb-4 mb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <WalletIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold tracking-tight truncate">MyWallet Pro</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {firebaseUser.email}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
              </button>
            );
          })}
        </nav>

        {features.transactions && (
          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTxModalState({ open: true, kind: 'income', editTx: null })}
              className="py-2 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              + {isAr ? 'دخل' : 'Income'}
            </button>
            <button
              type="button"
              onClick={() => setTxModalState({ open: true, kind: 'expense', editTx: null })}
              className="py-2 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              − {isAr ? 'مصروف' : 'Expense'}
            </button>
            <button
              type="button"
              onClick={() => setTxModalState({ open: true, kind: 'transfer', editTx: null })}
              className="col-span-2 py-2 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isAr ? 'تحويل بين المحافظ' : 'Transfer Wallets'}</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 3-zone Top Bar */}
        <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden text-sm font-extrabold tracking-tight whitespace-nowrap shrink-0">
              MyWallet Pro
            </span>
            <span className="hidden lg:inline text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              {navItems.find((n) => n.id === activeView)?.[isAr ? 'labelAr' : 'labelEn']}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              title={isAr ? 'وضع الخصوصية' : 'Privacy Mode'}
              onClick={() =>
                void updateUserPreferences(firebaseUser.uid, { privacyMode: !privacyMode })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {privacyMode ? (isAr ? 'إظهار' : 'Show') : isAr ? 'إخفاء' : 'Hide'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                void updateUserPreferences(firebaseUser.uid, {
                  language: isAr ? 'en' : 'ar',
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isAr ? 'EN' : 'عربي'}</span>
            </button>

            <button
              type="button"
              aria-label="Toggle theme"
              onClick={() =>
                void updateUserPreferences(firebaseUser.uid, {
                  theme: theme === 'light' ? 'dark' : 'light',
                })
              }
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  activeView === 'admin'
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-900 dark:bg-teal-700 text-white'
                }`}
              >
                {isAr ? 'الأدمن' : 'Admin'}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeView === 'dashboard' && (
            <DashboardView
              wallets={wallets}
              categories={categories}
              transactions={transactions}
              debts={debts}
              budgets={budgets}
              recurring={recurring}
              features={features}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              dashYM={dashYM}
              onChangeDashYM={setDashYM}
              onOpenTx={(kind, editTx = null, forceSalary = false, presetW = null) =>
                setTxModalState({ open: true, kind, editTx, forceSalary, presetWallet: presetW })
              }
              onDeleteTx={(tx) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف المعاملة' : 'Delete Transaction',
                  message: isAr
                    ? `هل تريد حذف "${tx.source}" (${tx.amount})؟`
                    : `Delete "${tx.source}" (${tx.amount})?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteTransactionDoc(firebaseUser.uid, tx.id, wallets, transactions);
                    notify(isAr ? 'تم الحذف وتحديث الأرصدة' : 'Deleted and recalculated', 'success');
                  },
                })
              }
              onOpenWallet={(edit) => setWalletModal({ open: true, edit: edit || null })}
              onProcessRecurring={handleProcessRecurring}
              onNavigate={setActiveView}
              onFilterByWallet={(wId) => {
                setTxInitialWalletFilter(wId);
                setActiveView('transactions');
              }}
            />
          )}

          {activeView === 'wallets' && features.wallets && (
            <WalletsView
              wallets={wallets}
              transactions={transactions}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              canTransact={features.transactions}
              onAddWallet={() => setWalletModal({ open: true, edit: null })}
              onEditWallet={(w) => setWalletModal({ open: true, edit: w })}
              onDeleteWallet={(w) => {
                if (wallets.length <= 1) {
                  notify(isAr ? 'لا يمكن حذف آخر محفظة' : 'Cannot delete the last wallet', 'error');
                  return;
                }
                const fb = wallets.find((x) => x.id !== w.id)!;
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف المحفظة' : 'Delete Wallet',
                  message: isAr
                    ? `سيتم نقل معاملات "${w.name}" إلى "${fb.name}". متابعة؟`
                    : `Transactions in "${w.name}" will move to "${fb.name}". Continue?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteWalletDoc(firebaseUser.uid, w.id, fb.id, wallets, transactions);
                    notify(isAr ? 'تم حذف المحفظة' : 'Wallet deleted', 'success');
                  },
                });
              }}
              onOpenTx={(kind, editTx = null, forceSalary = false, presetW = null) =>
                setTxModalState({ open: true, kind, editTx, forceSalary, presetWallet: presetW })
              }
              onFilterByWallet={(wId) => {
                setTxInitialWalletFilter(wId);
                setActiveView('transactions');
              }}
            />
          )}

          {activeView === 'transactions' && features.transactions && (
            <TransactionsView
              wallets={wallets}
              categories={categories}
              transactions={transactions}
              debts={debts}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              canExport={features.exportData}
              initialWalletFilter={txInitialWalletFilter}
              onClearInitialWallet={() => setTxInitialWalletFilter('')}
              onOpenTx={(kind, editTx = null) =>
                setTxModalState({ open: true, kind, editTx })
              }
              onDeleteTx={(tx) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف المعاملة' : 'Delete Transaction',
                  message: isAr
                    ? `حذف "${tx.source}" بتاريخ ${tx.date}؟`
                    : `Delete "${tx.source}" on ${tx.date}?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteTransactionDoc(firebaseUser.uid, tx.id, wallets, transactions);
                    notify(isAr ? 'تم الحذف' : 'Deleted', 'success');
                  },
                })
              }
            />
          )}

          {activeView === 'debts' && features.debts && (
            <DebtsView
              debts={debts}
              wallets={wallets}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              onAddDebt={(kind) => setDebtModal({ open: true, kind, edit: null })}
              onEditDebt={(d) => setDebtModal({ open: true, kind: d.kind, edit: d })}
              onDeleteDebt={(d) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف السجل' : 'Delete Record',
                  message: isAr ? `حذف سجل "${d.person}"؟` : `Delete record "${d.person}"?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteDebtDoc(firebaseUser.uid, d.id);
                    notify(isAr ? 'تم الحذف' : 'Deleted', 'success');
                  },
                })
              }
              onPayDebt={(d) => setDebtPayTarget(d)}
              onDeleteDebtPayment={(d, paymentId) => {
                const pay = d.payments.find((p) => p.id === paymentId);
                if (!pay) return;
                setConfirmState({
                  open: true,
                  title: isAr ? 'تراجع عن الدفعة' : 'Undo Payment',
                  message: isAr
                    ? `التراجع عن دفعة بمبلغ ${pay.amount}؟`
                    : `Undo payment of ${pay.amount}?`,
                  confirmLabel: isAr ? 'تراجع' : 'Undo',
                  onConfirm: async () => {
                    await saveDebtDoc(
                      firebaseUser.uid,
                      { ...d, payments: d.payments.filter((p) => p.id !== paymentId) },
                      true
                    );
                    if (pay.txId) {
                      await deleteTransactionDoc(firebaseUser.uid, pay.txId, wallets, transactions);
                    }
                    notify(isAr ? 'تم التراجع عن الدفعة' : 'Payment undone', 'success');
                  },
                });
              }}
            />
          )}

          {activeView === 'salaries' && features.salaries && (
            <SalariesView
              wallets={wallets}
              transactions={transactions}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              onAddSalary={() =>
                setTxModalState({ open: true, kind: 'income', editTx: null, forceSalary: true })
              }
              onEditTx={(tx) => setTxModalState({ open: true, kind: 'income', editTx: tx })}
              onDeleteTx={(tx) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف الراتب' : 'Delete Salary',
                  message: isAr ? `حذف "${tx.source}"؟` : `Delete "${tx.source}"?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteTransactionDoc(firebaseUser.uid, tx.id, wallets, transactions);
                    notify(isAr ? 'تم الحذف' : 'Deleted', 'success');
                  },
                })
              }
            />
          )}

          {activeView === 'budgets' && features.budgets && (
            <BudgetsView
              budgets={budgets}
              categories={categories}
              transactions={transactions}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              onAdd={() => setBudgetModal({ open: true, edit: null })}
              onEdit={(b) => setBudgetModal({ open: true, edit: b })}
              onDelete={(b) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف الميزانية' : 'Delete Budget',
                  message: isAr ? 'هل تريد حذف هذه الميزانية؟' : 'Delete this budget?',
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteBudgetDoc(firebaseUser.uid, b.id);
                    notify(isAr ? 'تم حذف الميزانية' : 'Budget deleted', 'success');
                  },
                })
              }
            />
          )}

          {activeView === 'goals' && features.goals && (
            <GoalsView
              goals={goals}
              wallets={wallets}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              onAdd={() => setGoalModal({ open: true, edit: null })}
              onEdit={(g) => setGoalModal({ open: true, edit: g })}
              onDelete={(g) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف الهدف' : 'Delete Goal',
                  message: isAr ? `حذف هدف "${g.name}"؟` : `Delete goal "${g.name}"?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteGoalDoc(firebaseUser.uid, g.id);
                    notify(isAr ? 'تم حذف الهدف' : 'Goal deleted', 'success');
                  },
                })
              }
              onContribute={async (g, amount) => {
                const nextSaved = round2(g.savedAmount + amount);
                await saveGoalDoc(
                  firebaseUser.uid,
                  {
                    ...g,
                    savedAmount: nextSaved,
                    status: nextSaved >= g.targetAmount ? 'completed' : 'active',
                  },
                  true
                );
                notify(isAr ? 'تمت إضافة المبلغ للهدف' : 'Goal contribution added', 'success');
              }}
            />
          )}

          {activeView === 'recurring' && features.recurring && (
            <RecurringView
              items={recurring}
              wallets={wallets}
              categories={categories}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              onAdd={() => setRecurringModal({ open: true, edit: null })}
              onEdit={(item) => setRecurringModal({ open: true, edit: item })}
              onDelete={(item) =>
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف الجدول المتكرر' : 'Delete Schedule',
                  message: isAr ? `حذف "${item.title}"؟` : `Delete "${item.title}"?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteRecurringDoc(firebaseUser.uid, item.id);
                    notify(isAr ? 'تم الحذف' : 'Deleted', 'success');
                  },
                })
              }
              onToggleActive={async (item) => {
                await saveRecurringDoc(firebaseUser.uid, { ...item, active: !item.active }, true);
              }}
              onProcessNow={handleProcessRecurring}
            />
          )}

          {activeView === 'reports' && features.reports && (
            <ReportsView
              wallets={wallets}
              categories={categories}
              transactions={transactions}
              debts={debts}
              currency={currency}
              privacyMode={privacyMode}
              language={language}
              canExport={features.exportData}
              onJumpToMonth={(ym) => {
                setDashYM(ym);
                setActiveView('dashboard');
              }}
            />
          )}

          {activeView === 'ai' && features.aiInsights && (
            <AiInsightsView
              wallets={wallets}
              categories={categories}
              transactions={transactions}
              debts={debts}
              budgets={budgets}
              goals={goals}
              currency={currency}
              language={language}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              userEmail={firebaseUser.email || ''}
              currency={currency}
              language={language}
              theme={theme}
              privacyMode={privacyMode}
              pinEnabled={Boolean(profile?.pinEnabled)}
              categories={categories}
              transactions={transactions}
              wallets={wallets}
              debts={debts}
              auditLogs={auditLogs}
              canExport={features.exportData}
              onUpdateCurrency={async (cur) => {
                await updateUserPreferences(firebaseUser.uid, { currency: cur });
                notify(isAr ? 'تم تحديث العملة' : 'Currency updated', 'success');
              }}
              onUpdateLanguage={async (lang) => {
                await updateUserPreferences(firebaseUser.uid, { language: lang });
              }}
              onUpdateTheme={async (th) => {
                await updateUserPreferences(firebaseUser.uid, { theme: th });
              }}
              onTogglePrivacy={async () => {
                await updateUserPreferences(firebaseUser.uid, { privacyMode: !privacyMode });
              }}
              onSavePin={async (pinHash) => {
                await updateUserPreferences(firebaseUser.uid, { pinEnabled: true, pinHash });
                setPinUnlocked(true);
                await recordAuditLog({
                  actorUid: firebaseUser.uid,
                  actorEmail: firebaseUser.email || '',
                  targetUid: firebaseUser.uid,
                  targetEmail: firebaseUser.email || '',
                  action: 'PIN_ENABLED',
                  details: 'Updated secondary PIN lock.',
                });
                notify(isAr ? 'تم تفعيل رمز الحماية' : 'PIN lock enabled', 'success');
              }}
              onDisablePin={async () => {
                await updateUserPreferences(firebaseUser.uid, { pinEnabled: false, pinHash: '' });
                await recordAuditLog({
                  actorUid: firebaseUser.uid,
                  actorEmail: firebaseUser.email || '',
                  targetUid: firebaseUser.uid,
                  targetEmail: firebaseUser.email || '',
                  action: 'PIN_DISABLED',
                  details: 'Disabled secondary PIN lock.',
                });
                notify(isAr ? 'تم إلغاء رمز الحماية' : 'PIN lock disabled', 'success');
              }}
              onAddCategory={() => setCatModal({ open: true, edit: null })}
              onEditCategory={(c) => setCatModal({ open: true, edit: c })}
              onDeleteCategory={(c) => {
                if (categories.length <= 1) {
                  notify(isAr ? 'لا يمكن حذف آخر فئة' : 'Cannot delete last category', 'error');
                  return;
                }
                const fb = categories.find((x) => x.id !== c.id && x.id === 'cat_other') || categories.find((x) => x.id !== c.id)!;
                setConfirmState({
                  open: true,
                  title: isAr ? 'حذف الفئة' : 'Delete Category',
                  message: isAr
                    ? `نقل المصروفات من "${c.name}" إلى "${fb.name}"؟`
                    : `Move expenses from "${c.name}" to "${fb.name}"?`,
                  confirmLabel: isAr ? 'حذف' : 'Delete',
                  onConfirm: async () => {
                    await deleteCategoryDoc(firebaseUser.uid, c.id, fb.id, transactions);
                    notify(isAr ? 'تم حذف الفئة' : 'Category deleted', 'success');
                  },
                });
              }}
              onImportBackup={async (file) => {
                try {
                  const parsed = JSON.parse(await file.text());
                  if (!parsed || !Array.isArray(parsed.transactions)) throw new Error('Invalid');
                  await importJsonBackupToFirestore(firebaseUser, parsed);
                  notify(isAr ? 'تم استيراد النسخة الاحتياطية بنجاح' : 'Backup imported to cloud', 'success');
                } catch {
                  notify(isAr ? 'ملف النسخة الاحتياطية غير صالح' : 'Invalid JSON backup file', 'error');
                }
              }}
              onSignOut={() => void signOut(auth)}
            />
          )}

          {activeView === 'admin' && isAdmin && (
            <AdminPanelView
              currentUserUid={firebaseUser.uid}
              currentUserEmail={firebaseUser.email || ''}
              language={language}
              privacyMode={privacyMode}
              onNotify={(msg, t) => notify(msg, t || 'info')}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (compact <= 15% height) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {(['dashboard', 'wallets', 'transactions', 'budgets', 'settings'] as AppView[]).map((vid) => {
          const item = navItems.find((n) => n.id === vid);
          if (!item) {
            return (
              <button
                key={vid}
                type="button"
                onClick={() => setActiveView('settings')}
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500"
              >
                <Settings className="w-4 h-4" />
                <span>{isAr ? 'الإعدادات' : 'Settings'}</span>
              </button>
            );
          }
          const active = activeView === vid;
          return (
            <button
              key={vid}
              type="button"
              onClick={() => setActiveView(vid)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[68px]">{isAr ? item.labelAr : item.labelEn}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <TransactionModal
        open={txModalState.open}
        initialKind={txModalState.kind}
        editTx={txModalState.editTx}
        forceSalary={txModalState.forceSalary}
        presetWalletId={txModalState.presetWallet}
        wallets={wallets}
        categories={categories}
        transactions={transactions}
        currency={currency}
        privacyMode={privacyMode}
        language={language}
        onClose={() => setTxModalState((prev) => ({ ...prev, open: false }))}
        onSave={async (txData, isEdit) => {
          await saveTransactionDoc(firebaseUser.uid, txData, isEdit, wallets, transactions);
          notify(isEdit ? (isAr ? 'تم التحديث' : 'Updated') : isAr ? 'تم الحفظ والمزامنة' : 'Saved & synced', 'success');
        }}
        onOpenNewWallet={() => setWalletModal({ open: true, edit: null })}
        onOpenNewCategory={() => setCatModal({ open: true, edit: null })}
      />

      <WalletModal
        open={walletModal.open}
        editWallet={walletModal.edit}
        language={language}
        nextColorIdx={wallets.length}
        onClose={() => setWalletModal({ open: false, edit: null })}
        onSave={async (data, isEdit) => {
          await saveWalletDoc(
            firebaseUser.uid,
            firebaseUser.email || '',
            data,
            isEdit,
            wallets,
            transactions
          );
          notify(isEdit ? (isAr ? 'تم تحديث المحفظة' : 'Wallet updated') : isAr ? 'تمت إضافة المحفظة' : 'Wallet added', 'success');
        }}
      />

      <CategoryModal
        open={catModal.open}
        editCat={catModal.edit}
        language={language}
        nextColorIdx={categories.length}
        onClose={() => setCatModal({ open: false, edit: null })}
        onSave={async (data, isEdit) => {
          await saveCategoryDoc(firebaseUser.uid, data, isEdit);
          notify(isAr ? 'تم حفظ الفئة' : 'Category saved', 'success');
        }}
      />

      <DebtModal
        open={debtModal.open}
        initialKind={debtModal.kind}
        editDebt={debtModal.edit}
        language={language}
        onClose={() => setDebtModal({ open: false, kind: 'receivable', edit: null })}
        onSave={async (data, isEdit) => {
          if (isEdit && debtModal.edit) {
            const paid = getDebtPaid(debtModal.edit);
            if (data.amount < paid) {
              notify(isAr ? 'المبلغ أقل من المدفوع بالفعل' : 'Amount below paid sum', 'error');
              return;
            }
          }
          await saveDebtDoc(firebaseUser.uid, data, isEdit);
          notify(isAr ? 'تم حفظ السجل' : 'Debt record saved', 'success');
        }}
      />

      <DebtPayModal
        debt={debtPayTarget}
        wallets={wallets}
        transactions={transactions}
        currency={currency}
        privacyMode={privacyMode}
        language={language}
        onClose={() => setDebtPayTarget(null)}
        onConfirm={async ({ debt, amount, date, notes, syncWallet, walletId }) => {
          let txId: string | null = null;
          let linkedWalletId: string | null = null;
          if (syncWallet && walletId) {
            linkedWalletId = walletId;
            txId = uid('tx');
            const isRec = debt.kind === 'receivable';
            await saveTransactionDoc(
              firebaseUser.uid,
              {
                id: txId,
                kind: isRec ? 'income' : 'expense',
                amount,
                date,
                walletId,
                fromWalletId: null,
                toWalletId: null,
                source: isRec
                  ? `Collected Receivable: ${debt.person}`
                  : `Debt Repayment: ${debt.person}`,
                notes: notes || 'Linked from Debts section',
                incomeType: isRec ? 'Other' : null,
                forMonth: isRec ? getYM(date) : null,
                categoryId: !isRec ? categories.find((c) => c.id === 'cat_other')?.id || categories[0]?.id || 'cat_other' : null,
              },
              false,
              wallets,
              transactions
            );
          }

          await saveDebtDoc(
            firebaseUser.uid,
            {
              ...debt,
              payments: [
                ...(debt.payments || []),
                { id: uid('dp'), amount, date, notes, walletId: linkedWalletId, txId },
              ],
            },
            true
          );
          notify(isAr ? 'تم تسجيل الدفعة' : 'Payment recorded', 'success');
        }}
      />

      <BudgetModal
        open={budgetModal.open}
        editBudget={budgetModal.edit}
        categories={categories}
        language={language}
        onClose={() => setBudgetModal({ open: false, edit: null })}
        onSave={async (data, isEdit) => {
          await saveBudgetDoc(firebaseUser.uid, data, isEdit);
          notify(isAr ? 'تم حفظ الميزانية' : 'Budget saved', 'success');
        }}
      />

      <GoalModal
        open={goalModal.open}
        editGoal={goalModal.edit}
        wallets={wallets}
        language={language}
        onClose={() => setGoalModal({ open: false, edit: null })}
        onSave={async (data, isEdit) => {
          await saveGoalDoc(firebaseUser.uid, data, isEdit);
          notify(isAr ? 'تم حفظ الهدف' : 'Goal saved', 'success');
        }}
      />

      <RecurringModal
        open={recurringModal.open}
        editItem={recurringModal.edit}
        wallets={wallets}
        categories={categories}
        language={language}
        onClose={() => setRecurringModal({ open: false, edit: null })}
        onSave={async (data, isEdit) => {
          await saveRecurringDoc(firebaseUser.uid, data, isEdit);
          notify(isAr ? 'تم حفظ الجدول المتكرر' : 'Schedule saved', 'success');
        }}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isAr={isAr}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={async () => {
          const fn = confirmState.onConfirm;
          setConfirmState((prev) => ({ ...prev, open: false }));
          await fn();
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
