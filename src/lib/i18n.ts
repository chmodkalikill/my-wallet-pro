import type { AppLanguage, FeatureKey } from '../types/finance';

export const FEATURE_LABELS: Record<FeatureKey, { ar: string; en: string }> = {
  wallets: { ar: 'المحافظ والحسابات', en: 'Wallets & Accounts' },
  transactions: { ar: 'المعاملات المالية', en: 'Transactions' },
  debts: { ar: 'الديون والمستحقات', en: 'Debts & Receivables' },
  salaries: { ar: 'متابعة الرواتب', en: 'Salary Tracker' },
  budgets: { ar: 'الميزانيات الشهرية', en: 'Monthly Budgets' },
  goals: { ar: 'أهداف الادخار', en: 'Savings Goals' },
  recurring: { ar: 'الفواتير المتكررة', en: 'Recurring Bills' },
  reports: { ar: 'التقارير السنوية', en: 'Annual Reports' },
  aiInsights: { ar: 'التحليل المالي الذكي', en: 'AI Financial Insights' },
  exportData: { ar: 'تصدير البيانات', en: 'Data Export' },
};

export function useT(lang: AppLanguage) {
  const isAr = lang === 'ar';
  return {
    isAr,
    t: (en: string, ar: string) => (isAr ? ar : en),
  };
}
