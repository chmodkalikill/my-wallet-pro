import type {
  Category,
  Debt,
  RecurringFrequency,
  Transaction,
  Wallet,
} from '../types/finance';

export const MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYM(): string {
  return getTodayISO().slice(0, 7);
}

export function getYM(dateStr?: string | null): string {
  return (dateStr || '').slice(0, 7);
}

export function round2(n: number | string | null | undefined): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function isValidDateISO(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function fmtYM(ym: string | null | undefined, lang: 'ar' | 'en' = 'en'): string {
  if (!ym || ym.length < 7) return '—';
  const [y, m] = ym.split('-');
  const idx = parseInt(m, 10) - 1;
  const names = lang === 'ar' ? MONTHS_AR : MONTHS_EN;
  return `${names[idx] || m} ${y}`;
}

export function fmtMoney(
  amount: number,
  currency = 'EGP',
  options?: { showSign?: boolean; privacyMode?: boolean }
): string {
  if (options?.privacyMode) {
    return `•••• ${currency}`;
  }
  const val = round2(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(val));
  if (val < 0) return `-${formatted} ${currency}`;
  if (options?.showSign && val > 0) return `+${formatted} ${currency}`;
  return `${formatted} ${currency}`;
}

export function uid(prefix = 'id'): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rnd}`;
}

export function isSalaryType(t?: string | null): boolean {
  return t === 'Salary' || t === 'مرتب';
}

export async function hashPin(pin: string): Promise<string> {
  const encoded = new TextEncoder().encode(`mywallet_pin_v2_${pin}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(`mywallet_pin_v2_${pin}`);
}

export function advanceDateISO(currentDate: string, freq: RecurringFrequency, dayOfMonth: number): string {
  const [y, m, d] = currentDate.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  if (freq === 'weekly') {
    base.setDate(base.getDate() + 7);
  } else if (freq === 'monthly') {
    const targetMonth = base.getMonth() + 1;
    const targetYear = base.getFullYear() + Math.floor(targetMonth / 12);
    const normMonth = targetMonth % 12;
    const maxDays = new Date(targetYear, normMonth + 1, 0).getDate();
    base.setFullYear(targetYear, normMonth, Math.min(dayOfMonth || d, maxDays));
  } else {
    base.setFullYear(base.getFullYear() + 1);
  }
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
}

export function computeWalletBalance(
  wallet: Wallet,
  transactions: Transaction[],
  upToYM?: string | null
): number {
  let bal = round2(wallet.openingBalance);
  for (const tx of transactions) {
    if (upToYM && getYM(tx.date) > upToYM) continue;
    const amt = round2(tx.amount);
    if (tx.kind === 'income' && tx.walletId === wallet.id) {
      bal += amt;
    } else if (tx.kind === 'expense' && tx.walletId === wallet.id) {
      bal -= amt;
    } else if (tx.kind === 'transfer') {
      if (tx.toWalletId === wallet.id) bal += amt;
      if (tx.fromWalletId === wallet.id) bal -= amt;
    }
  }
  return round2(bal);
}

export interface MonthSummary {
  ym: string;
  startBalance: number;
  income: number;
  expense: number;
  netMonth: number;
  endBalance: number;
  incomeCount: number;
  expenseCount: number;
  incomeBySource: Record<string, number>;
  expenseByCategory: Record<string, number>;
  monthTxs: Transaction[];
  hasPriorTxs: boolean;
}

export function computeMonthSummary(
  ym: string,
  wallets: Wallet[],
  transactions: Transaction[]
): MonthSummary {
  const opening = round2(wallets.reduce((sum, w) => sum + round2(w.openingBalance), 0));
  let priorNet = 0;
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  const incomeBySource: Record<string, number> = {};
  const expenseByCategory: Record<string, number> = {};
  const monthTxs: Transaction[] = [];

  for (const tx of transactions) {
    const tYM = getYM(tx.date);
    const amt = round2(tx.amount);
    if (tYM === ym) monthTxs.push(tx);
    if (tx.kind === 'transfer') continue;

    if (tYM < ym) {
      priorNet += tx.kind === 'income' ? amt : -amt;
    } else if (tYM === ym) {
      if (tx.kind === 'income') {
        income += amt;
        incomeCount++;
        const src = (tx.source || 'Unspecified').trim();
        incomeBySource[src] = round2((incomeBySource[src] || 0) + amt);
      } else {
        expense += amt;
        expenseCount++;
        const cid = tx.categoryId || 'cat_other';
        expenseByCategory[cid] = round2((expenseByCategory[cid] || 0) + amt);
      }
    }
  }

  const startBalance = round2(opening + priorNet);
  income = round2(income);
  expense = round2(expense);
  const netMonth = round2(income - expense);
  const endBalance = round2(startBalance + income - expense);
  monthTxs.sort((a, b) => b.date.localeCompare(a.date));

  return {
    ym,
    startBalance,
    income,
    expense,
    netMonth,
    endBalance,
    incomeCount,
    expenseCount,
    incomeBySource,
    expenseByCategory,
    monthTxs,
    hasPriorTxs: transactions.some((t) => t.kind !== 'transfer' && getYM(t.date) < ym),
  };
}

export function getDebtPaid(d: Debt): number {
  return round2((d.payments || []).reduce((sum, p) => sum + round2(p.amount), 0));
}

export function getDebtRemaining(d: Debt): number {
  return round2(Math.max(0, round2(d.amount) - getDebtPaid(d)));
}

export function computeDebtsSummary(debts: Debt[]) {
  let recTotal = 0;
  let payTotal = 0;
  let recOpenCount = 0;
  let payOpenCount = 0;
  let totalPaid = 0;

  for (const d of debts) {
    const paid = getDebtPaid(d);
    const rem = getDebtRemaining(d);
    totalPaid = round2(totalPaid + paid);
    if (d.kind === 'receivable') {
      recTotal = round2(recTotal + rem);
      if (rem > 0) recOpenCount++;
    } else {
      payTotal = round2(payTotal + rem);
      if (rem > 0) payOpenCount++;
    }
  }

  return {
    recTotal,
    payTotal,
    netDebts: round2(recTotal - payTotal),
    recOpenCount,
    payOpenCount,
    totalPaid,
  };
}

export function getAvailableYears(transactions: Transaction[]): number[] {
  const cur = new Date().getFullYear();
  const years = new Set<number>([cur - 1, cur, cur + 1]);
  for (const tx of transactions) {
    const y = parseInt((tx.date || '').slice(0, 4), 10);
    if (y >= 2000 && y <= 2100) years.add(y);
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function exportTransactionsCSV(
  transactions: Transaction[],
  wallets: Wallet[],
  categories: Category[],
  currency: string
) {
  const getW = (id?: string | null) => wallets.find((w) => w.id === id)?.name || 'Wallet';
  const getC = (id?: string | null) => categories.find((c) => c.id === id)?.name || 'Other';
  const quote = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Date', 'Type', 'Wallet', 'Category / Income Type', 'Source / Description',
    'Payroll Month', 'Amount', 'Currency', 'Notes',
  ];

  const rows = transactions.map((t) => {
    if (t.kind === 'transfer') {
      return [
        t.date,
        'Transfer',
        `${getW(t.fromWalletId)} -> ${getW(t.toWalletId)}`,
        'Transfer',
        'Wallet Transfer',
        '',
        t.amount,
        currency,
        t.notes || '',
      ]
        .map(quote)
        .join(',');
    }
    return [
      t.date,
      t.kind === 'income' ? 'Income' : 'Expense',
      getW(t.walletId),
      t.kind === 'income' ? t.incomeType || '' : getC(t.categoryId),
      t.source || '',
      t.kind === 'income' ? t.forMonth || '' : '',
      t.kind === 'income' ? t.amount : -t.amount,
      currency,
      t.notes || '',
    ]
      .map(quote)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(quote).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mywallet-${getTodayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function exportWorkbookExcel(
  year: string,
  wallets: Wallet[],
  categories: Category[],
  transactions: Transaction[],
  debts: Debt[],
  currency: string
) {
  const escXml = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const cell = (v: unknown, type: 'String' | 'Number' = 'String', style = '') =>
    `<Cell${style ? ` ss:StyleID="${style}"` : ''}><Data ss:Type="${type}">${escXml(v)}</Data></Cell>`;
  const row = (cells: string[]) => `<Row>${cells.join('')}</Row>`;
  const getW = (id?: string | null) => wallets.find((w) => w.id === id)?.name || 'Wallet';
  const getC = (id?: string | null) => categories.find((c) => c.id === id)?.name || 'Other';

  const walletRows = [
    row(['Wallet', 'Type', 'Opening Balance', 'Current Balance', 'Currency'].map((h) => cell(h, 'String', 'Header'))),
    ...wallets.map((w) =>
      row([
        cell(w.name),
        cell(w.type),
        cell(w.openingBalance, 'Number'),
        cell(computeWalletBalance(w, transactions), 'Number'),
        cell(currency),
      ])
    ),
  ];

  const debtRows = [
    row(['Type', 'Person', 'Date', 'Due Date', 'Original', 'Paid', 'Remaining', 'Currency', 'Notes'].map((h) => cell(h, 'String', 'Header'))),
    ...debts.map((d) =>
      row([
        cell(d.kind === 'receivable' ? 'Owed to Me' : 'I Owe'),
        cell(d.person),
        cell(d.date),
        cell(d.dueDate || ''),
        cell(d.amount, 'Number'),
        cell(getDebtPaid(d), 'Number'),
        cell(getDebtRemaining(d), 'Number'),
        cell(currency),
        cell(d.notes || ''),
      ])
    ),
  ];

  const summaryRows = [
    row(['Month', 'Start Balance', 'Income', 'Expenses', 'Monthly Net', 'End Balance'].map((h) => cell(h, 'String', 'Header'))),
  ];
  for (let m = 1; m <= 12; m++) {
    const s = computeMonthSummary(`${year}-${String(m).padStart(2, '0')}`, wallets, transactions);
    summaryRows.push(
      row([
        cell(`${MONTHS_EN[m - 1]} ${year}`),
        cell(s.startBalance, 'Number'),
        cell(s.income, 'Number'),
        cell(s.expense, 'Number'),
        cell(s.netMonth, 'Number'),
        cell(s.endBalance, 'Number'),
      ])
    );
  }

  const sortedTxs = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const txRows = [
    row(['Date', 'Type', 'Wallet', 'Category', 'Source', 'Payroll Month', 'Amount', 'Currency', 'Notes'].map((h) => cell(h, 'String', 'Header'))),
    ...sortedTxs.map((t) =>
      row(
        t.kind === 'transfer'
          ? [
              cell(t.date),
              cell('Transfer'),
              cell(`${getW(t.fromWalletId)} -> ${getW(t.toWalletId)}`),
              cell('Transfer'),
              cell('Wallet Transfer'),
              cell(''),
              cell(t.amount, 'Number'),
              cell(currency),
              cell(t.notes || ''),
            ]
          : [
              cell(t.date),
              cell(t.kind === 'income' ? 'Income' : 'Expense'),
              cell(getW(t.walletId)),
              cell(t.kind === 'income' ? t.incomeType || '' : getC(t.categoryId)),
              cell(t.source || ''),
              cell(t.kind === 'income' ? t.forMonth || '' : ''),
              cell(t.kind === 'income' ? t.amount : -t.amount, 'Number'),
              cell(currency),
              cell(t.notes || ''),
            ]
      )
    ),
  ];

  const salaryRows = [
    row(['Employer / Source', 'Wallet', 'Payroll Month', 'Received Date', 'Amount', 'Currency', 'Notes'].map((h) => cell(h, 'String', 'Header'))),
    ...sortedTxs
      .filter((t) => t.kind === 'income' && isSalaryType(t.incomeType))
      .map((s) =>
        row([
          cell(s.source || ''),
          cell(getW(s.walletId)),
          cell(fmtYM(s.forMonth || getYM(s.date))),
          cell(s.date),
          cell(s.amount, 'Number'),
          cell(currency),
          cell(s.notes || ''),
        ])
      ),
  ];

  const workbook = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F766E" ss:Pattern="Solid"/></Style></Styles><Worksheet ss:Name="Wallets"><Table>${walletRows.join('')}</Table></Worksheet><Worksheet ss:Name="Debts"><Table>${debtRows.join('')}</Table></Worksheet><Worksheet ss:Name="Summary ${escXml(year)}"><Table>${summaryRows.join('')}</Table></Worksheet><Worksheet ss:Name="Transactions"><Table>${txRows.join('')}</Table></Worksheet><Worksheet ss:Name="Salaries"><Table>${salaryRows.join('')}</Table></Worksheet></Workbook>`;

  const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mywallet-${year}-${getTodayISO()}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
