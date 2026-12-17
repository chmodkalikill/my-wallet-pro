export const ADMIN_EMAIL = 'yoyoshenouda8@gmail.com';

export type AppLanguage = 'ar' | 'en';
export type AppTheme = 'light' | 'dark';
export type UserStatus = 'active' | 'suspended';
export type WalletType = 'Cash' | 'Mobile Wallet' | 'Bank Account' | 'Prepaid Card' | 'Other';
export type TransactionKind = 'income' | 'expense' | 'transfer';
export type DebtKind = 'receivable' | 'payable';
export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export type FeatureKey =
  | 'wallets'
  | 'transactions'
  | 'debts'
  | 'salaries'
  | 'reports'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'aiInsights'
  | 'exportData';

export type FeaturePermissions = Record<FeatureKey, boolean>;

export const DEFAULT_FEATURES: FeaturePermissions = {
  wallets: true,
  transactions: true,
  debts: true,
  salaries: true,
  reports: true,
  budgets: true,
  goals: true,
  recurring: true,
  aiInsights: true,
  exportData: true,
};

export const FEATURE_LIST: FeatureKey[] = [
  'wallets',
  'transactions',
  'debts',
  'salaries',
  'budgets',
  'goals',
  'recurring',
  'reports',
  'aiInsights',
  'exportData',
];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  currency: string;
  status: UserStatus;
  features: FeaturePermissions;
  pinEnabled: boolean;
  pinHash: string;
  privacyMode: boolean;
  language: AppLanguage;
  theme: AppTheme;
  totalBalance: number;
  walletCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastActiveAt?: unknown;
}

export interface Wallet {
  id: string;
  ownerId: string;
  ownerEmail: string;
  name: string;
  type: WalletType;
  icon: string;
  color: string;
  openingBalance: number;
  currentBalance: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  icon: string;
  color: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  ownerId: string;
  kind: TransactionKind;
  amount: number;
  date: string;
  walletId?: string | null;
  fromWalletId?: string | null;
  toWalletId?: string | null;
  source: string;
  notes: string;
  incomeType?: string | null;
  forMonth?: string | null;
  categoryId?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DebtPayment {
  id: string;
  amount: number;
  date: string;
  notes: string;
  walletId: string | null;
  txId: string | null;
}

export interface Debt {
  id: string;
  ownerId: string;
  kind: DebtKind;
  person: string;
  amount: number;
  date: string;
  dueDate: string;
  notes: string;
  payments: DebtPayment[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Budget {
  id: string;
  ownerId: string;
  categoryId: string;
  month: string;
  limitAmount: number;
  alertThreshold: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavingsGoal {
  id: string;
  ownerId: string;
  name: string;
  icon: string;
  color: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string;
  walletId?: string | null;
  status: 'active' | 'completed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecurringItem {
  id: string;
  ownerId: string;
  title: string;
  kind: 'income' | 'expense';
  amount: number;
  frequency: RecurringFrequency;
  dayOfMonth: number;
  nextDueDate: string;
  walletId: string;
  categoryId?: string | null;
  incomeType?: string | null;
  active: boolean;
  lastProcessedDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  action: string;
  details: string;
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
}

export type AppView =
  | 'dashboard'
  | 'wallets'
  | 'transactions'
  | 'debts'
  | 'salaries'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'reports'
  | 'ai'
  | 'settings'
  | 'admin';

export const WALLET_TYPES: WalletType[] = [
  'Cash',
  'Mobile Wallet',
  'Bank Account',
  'Prepaid Card',
  'Other',
];

export const INCOME_TYPES = ['Salary', 'Freelance', 'Bonus', 'Investment', 'Other'] as const;

export const CHART_COLORS = [
  '#0f766e',
  '#2563eb',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#059669',
  '#ea580c',
  '#64748b',
];

export const DEFAULT_WALLETS: Array<Omit<Wallet, 'ownerId' | 'ownerEmail' | 'createdAt' | 'updatedAt'>> = [
  { id: 'w_cash', name: 'Cash', type: 'Cash', icon: '💵', color: '#059669', openingBalance: 0, currentBalance: 0 },
  { id: 'w_orange', name: 'Orange Cash', type: 'Mobile Wallet', icon: '🟠', color: '#ea580c', openingBalance: 0, currentBalance: 0 },
  { id: 'w_ahly', name: 'Al-Ahly Phone Cash', type: 'Mobile Wallet', icon: '🟢', color: '#15803d', openingBalance: 0, currentBalance: 0 },
  { id: 'w_telda', name: 'Telda', type: 'Prepaid Card', icon: '💳', color: '#1e293b', openingBalance: 0, currentBalance: 0 },
  { id: 'w_bank', name: 'Bank / InstaPay', type: 'Bank Account', icon: '🏦', color: '#2563eb', openingBalance: 0, currentBalance: 0 },
];

export const DEFAULT_CATEGORIES: Array<Omit<Category, 'ownerId' | 'createdAt' | 'updatedAt'>> = [
  { id: 'cat_food', name: 'Food & Dining', icon: '🍽️', color: '#d97706' },
  { id: 'cat_transport', name: 'Transport', icon: '🚗', color: '#2563eb' },
  { id: 'cat_rent', name: 'Rent & Housing', icon: '🏠', color: '#7c3aed' },
  { id: 'cat_bills', name: 'Bills & Utilities', icon: '💡', color: '#dc2626' },
  { id: 'cat_subs', name: 'Subscriptions', icon: '📱', color: '#0891b2' },
  { id: 'cat_shopping', name: 'Shopping', icon: '🛍️', color: '#db2777' },
  { id: 'cat_other', name: 'Other', icon: '📦', color: '#64748b' },
];
