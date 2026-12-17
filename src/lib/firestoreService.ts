import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_FEATURES,
  DEFAULT_WALLETS,
  type AuditLog,
  type Budget,
  type Category,
  type Debt,
  type FeaturePermissions,
  type RecurringItem,
  type SavingsGoal,
  type Transaction,
  type UserProfile,
  type UserStatus,
  type Wallet,
} from '../types/finance';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeWalletBalance, round2, uid } from './financeUtils';

export async function recordAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  action: string;
  details: string;
}): Promise<void> {
  const logId = uid('log');
  const path = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      targetUid: params.targetUid,
      targetEmail: params.targetEmail,
      action: params.action.slice(0, 80),
      details: params.details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function ensureUserInitialized(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    const initialProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
      photoURL: user.photoURL || '',
      currency: 'EGP',
      status: 'active',
      features: { ...DEFAULT_FEATURES },
      pinEnabled: false,
      pinHash: '',
      privacyMode: false,
      language: 'ar',
      theme: 'light',
      totalBalance: 0,
      walletCount: DEFAULT_WALLETS.length,
    };

    try {
      await setDoc(userRef, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    // Seed starter wallets and categories sequentially after user profile exists
    try {
      const batch = writeBatch(db);
      for (const w of DEFAULT_WALLETS) {
        const wRef = doc(db, 'users', user.uid, 'wallets', w.id);
        batch.set(wRef, {
          ownerId: user.uid,
          ownerEmail: user.email || '',
          name: w.name,
          type: w.type,
          icon: w.icon,
          color: w.color,
          openingBalance: w.openingBalance,
          currentBalance: w.currentBalance,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const c of DEFAULT_CATEGORIES) {
        const cRef = doc(db, 'users', user.uid, 'categories', c.id);
        batch.set(cRef, {
          ownerId: user.uid,
          name: c.name,
          icon: c.icon,
          color: c.color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/wallets`);
    }

    await recordAuditLog({
      actorUid: user.uid,
      actorEmail: user.email || '',
      targetUid: user.uid,
      targetEmail: user.email || '',
      action: 'USER_REGISTERED',
      details: 'Initialized new account with default wallets and categories.',
    });
  } else {
    try {
      await updateDoc(userRef, {
        displayName: user.displayName || existingSnap.data().displayName || '',
        photoURL: user.photoURL || existingSnap.data().photoURL || '',
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }
}

export async function syncWalletBalancesToFirestore(
  userId: string,
  wallets: Wallet[],
  transactions: Transaction[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    let totalBalance = 0;
    let changed = false;

    for (const w of wallets) {
      const nextBal = computeWalletBalance(w, transactions);
      totalBalance = round2(totalBalance + nextBal);
      if (round2(w.currentBalance) !== nextBal) {
        changed = true;
        batch.update(doc(db, 'users', userId, 'wallets', w.id), {
          currentBalance: nextBal,
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'users', userId), {
      totalBalance,
      walletCount: wallets.length,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function updateUserPreferences(
  userId: string,
  patch: Partial<
    Pick<
      UserProfile,
      'currency' | 'pinEnabled' | 'pinHash' | 'privacyMode' | 'language' | 'theme'
    >
  >
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveWalletDoc(
  userId: string,
  userEmail: string,
  walletData: Omit<Wallet, 'ownerId' | 'ownerEmail' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean,
  allWallets: Wallet[],
  allTxs: Transaction[]
): Promise<void> {
  const path = `users/${userId}/wallets/${walletData.id}`;
  const walletRef = doc(db, 'users', userId, 'wallets', walletData.id);
  const nextWallet: Wallet = {
    ...walletData,
    ownerId: userId,
    ownerEmail: userEmail,
  };
  const updatedBal = computeWalletBalance(nextWallet, allTxs);

  try {
    if (isEdit) {
      await updateDoc(walletRef, {
        name: walletData.name,
        type: walletData.type,
        icon: walletData.icon,
        color: walletData.color,
        openingBalance: round2(walletData.openingBalance),
        currentBalance: updatedBal,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(walletRef, {
        ownerId: userId,
        ownerEmail: userEmail,
        name: walletData.name,
        type: walletData.type,
        icon: walletData.icon,
        color: walletData.color,
        openingBalance: round2(walletData.openingBalance),
        currentBalance: updatedBal,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const mergedWallets = isEdit
      ? allWallets.map((w) => (w.id === walletData.id ? { ...nextWallet, currentBalance: updatedBal } : w))
      : [...allWallets, { ...nextWallet, currentBalance: updatedBal }];
    await syncWalletBalancesToFirestore(userId, mergedWallets, allTxs);
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteWalletDoc(
  userId: string,
  walletId: string,
  fallbackWalletId: string,
  allWallets: Wallet[],
  allTxs: Transaction[]
): Promise<void> {
  const path = `users/${userId}/wallets/${walletId}`;
  try {
    const batch = writeBatch(db);
    const updatedTxs: Transaction[] = [];

    for (const tx of allTxs) {
      if (tx.kind === 'transfer') {
        if (tx.fromWalletId === walletId || tx.toWalletId === walletId) {
          const nextFrom = tx.fromWalletId === walletId ? fallbackWalletId : tx.fromWalletId;
          const nextTo = tx.toWalletId === walletId ? fallbackWalletId : tx.toWalletId;
          if (nextFrom === nextTo) {
            batch.delete(doc(db, 'users', userId, 'transactions', tx.id));
            continue;
          }
          batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
            fromWalletId: nextFrom,
            toWalletId: nextTo,
            updatedAt: serverTimestamp(),
          });
          updatedTxs.push({ ...tx, fromWalletId: nextFrom, toWalletId: nextTo });
          continue;
        }
      } else if (tx.walletId === walletId) {
        batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
          walletId: fallbackWalletId,
          updatedAt: serverTimestamp(),
        });
        updatedTxs.push({ ...tx, walletId: fallbackWalletId });
        continue;
      }
      updatedTxs.push(tx);
    }

    batch.delete(doc(db, 'users', userId, 'wallets', walletId));
    await batch.commit();

    const remainingWallets = allWallets.filter((w) => w.id !== walletId);
    await syncWalletBalancesToFirestore(userId, remainingWallets, updatedTxs);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCategoryDoc(
  userId: string,
  cat: Omit<Category, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean
): Promise<void> {
  const path = `users/${userId}/categories/${cat.id}`;
  const ref = doc(db, 'users', userId, 'categories', cat.id);
  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: cat.name,
        icon: cat.icon,
        color: cat.color,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        name: cat.name,
        icon: cat.icon,
        color: cat.color,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCategoryDoc(
  userId: string,
  categoryId: string,
  fallbackCategoryId: string,
  allTxs: Transaction[]
): Promise<void> {
  const path = `users/${userId}/categories/${categoryId}`;
  try {
    const batch = writeBatch(db);
    for (const tx of allTxs) {
      if (tx.kind === 'expense' && tx.categoryId === categoryId) {
        batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
          categoryId: fallbackCategoryId,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.delete(doc(db, 'users', userId, 'categories', categoryId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveTransactionDoc(
  userId: string,
  tx: Omit<Transaction, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean,
  allWallets: Wallet[],
  allTxs: Transaction[]
): Promise<void> {
  const path = `users/${userId}/transactions/${tx.id}`;
  const ref = doc(db, 'users', userId, 'transactions', tx.id);
  const payload = {
    ownerId: userId,
    kind: tx.kind,
    amount: round2(tx.amount),
    date: tx.date,
    walletId: tx.walletId ?? null,
    fromWalletId: tx.fromWalletId ?? null,
    toWalletId: tx.toWalletId ?? null,
    source: tx.source,
    notes: tx.notes,
    incomeType: tx.incomeType ?? null,
    forMonth: tx.forMonth ?? null,
    categoryId: tx.categoryId ?? null,
  };

  try {
    if (isEdit) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const nextTxs = isEdit
      ? allTxs.map((t) => (t.id === tx.id ? { ...payload, id: tx.id } : t))
      : [...allTxs, { ...payload, id: tx.id }];
    await syncWalletBalancesToFirestore(userId, allWallets, nextTxs);
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTransactionDoc(
  userId: string,
  txId: string,
  allWallets: Wallet[],
  allTxs: Transaction[]
): Promise<void> {
  const path = `users/${userId}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transactions', txId));
    const nextTxs = allTxs.filter((t) => t.id !== txId);
    await syncWalletBalancesToFirestore(userId, allWallets, nextTxs);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveDebtDoc(
  userId: string,
  debt: Omit<Debt, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean
): Promise<void> {
  const path = `users/${userId}/debts/${debt.id}`;
  const ref = doc(db, 'users', userId, 'debts', debt.id);
  const payload = {
    ownerId: userId,
    kind: debt.kind,
    person: debt.person,
    amount: round2(debt.amount),
    date: debt.date,
    dueDate: debt.dueDate || '',
    notes: debt.notes || '',
    payments: debt.payments || [],
  };

  try {
    if (isEdit) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteDebtDoc(userId: string, debtId: string): Promise<void> {
  const path = `users/${userId}/debts/${debtId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'debts', debtId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveBudgetDoc(
  userId: string,
  budget: Omit<Budget, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean
): Promise<void> {
  const path = `users/${userId}/budgets/${budget.id}`;
  const ref = doc(db, 'users', userId, 'budgets', budget.id);
  const payload = {
    ownerId: userId,
    categoryId: budget.categoryId,
    month: budget.month,
    limitAmount: round2(budget.limitAmount),
    alertThreshold: Math.min(100, Math.max(10, Math.round(budget.alertThreshold))),
  };
  try {
    if (isEdit) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBudgetDoc(userId: string, budgetId: string): Promise<void> {
  const path = `users/${userId}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'budgets', budgetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveGoalDoc(
  userId: string,
  goal: Omit<SavingsGoal, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean
): Promise<void> {
  const path = `users/${userId}/goals/${goal.id}`;
  const ref = doc(db, 'users', userId, 'goals', goal.id);
  const payload = {
    ownerId: userId,
    name: goal.name,
    icon: goal.icon,
    color: goal.color,
    targetAmount: round2(goal.targetAmount),
    savedAmount: round2(goal.savedAmount),
    targetDate: goal.targetDate || '',
    walletId: goal.walletId ?? null,
    status: goal.savedAmount >= goal.targetAmount ? 'completed' : goal.status,
  };
  try {
    if (isEdit) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteGoalDoc(userId: string, goalId: string): Promise<void> {
  const path = `users/${userId}/goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'goals', goalId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveRecurringDoc(
  userId: string,
  item: Omit<RecurringItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isEdit: boolean
): Promise<void> {
  const path = `users/${userId}/recurring/${item.id}`;
  const ref = doc(db, 'users', userId, 'recurring', item.id);
  const payload = {
    ownerId: userId,
    title: item.title,
    kind: item.kind,
    amount: round2(item.amount),
    frequency: item.frequency,
    dayOfMonth: Math.min(31, Math.max(1, Math.round(item.dayOfMonth))),
    nextDueDate: item.nextDueDate,
    walletId: item.walletId,
    categoryId: item.categoryId ?? null,
    incomeType: item.incomeType ?? null,
    active: item.active,
    lastProcessedDate: item.lastProcessedDate || '',
  };
  try {
    if (isEdit) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRecurringDoc(userId: string, recurringId: string): Promise<void> {
  const path = `users/${userId}/recurring/${recurringId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'recurring', recurringId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminUpdateUserAccess(params: {
  adminUid: string;
  adminEmail: string;
  targetUser: UserProfile;
  features: FeaturePermissions;
  status: UserStatus;
  summary: string;
}): Promise<void> {
  const path = `users/${params.targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      features: params.features,
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.adminUid,
      actorEmail: params.adminEmail,
      targetUid: params.targetUser.uid,
      targetEmail: params.targetUser.email,
      action: params.status !== params.targetUser.status ? 'USER_STATUS_CHANGED' : 'PERMISSIONS_UPDATED',
      details: params.summary,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserWalletsForAdmin(userId: string): Promise<Wallet[]> {
  const path = `users/${userId}/wallets`;
  try {
    const snap = await getDocs(query(collection(db, 'users', userId, 'wallets'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Wallet));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function sanitizeDocId(raw: unknown, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || uid(fallbackPrefix);
}

const VALID_WALLET_TYPES: Wallet['type'][] = [
  'Cash',
  'Mobile Wallet',
  'Bank Account',
  'Prepaid Card',
  'Other',
];

export async function importJsonBackupToFirestore(
  user: User,
  backup: {
    settings?: { currency?: string };
    wallets?: Array<Partial<Wallet>>;
    categories?: Array<Partial<Category>>;
    transactions?: Array<Partial<Transaction>>;
    debts?: Array<Partial<Debt>>;
  }
): Promise<void> {
  const userId = user.uid;
  const email = user.email || '';

  const walletsToWrite = (backup.wallets || []).filter((w) => w.id && w.name);
  const categoriesToWrite = (backup.categories || []).filter((c) => c.id && c.name);
  const txsToWrite = (backup.transactions || []).filter(
    (t) =>
      t.id &&
      (t.kind === 'income' || t.kind === 'expense' || t.kind === 'transfer') &&
      Number(t.amount) > 0 &&
      typeof t.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(t.date)
  );
  const debtsToWrite = (backup.debts || []).filter(
    (d) =>
      d.id &&
      d.person &&
      Number(d.amount) > 0 &&
      typeof d.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(d.date)
  );

  const normalizedTxs: Transaction[] = txsToWrite.map((t) => ({
    id: sanitizeDocId(t.id, 'tx'),
    ownerId: userId,
    kind: t.kind as Transaction['kind'],
    amount: round2(t.amount),
    date: String(t.date),
    walletId: t.walletId ? sanitizeDocId(t.walletId, 'w') : null,
    fromWalletId: t.fromWalletId ? sanitizeDocId(t.fromWalletId, 'w') : null,
    toWalletId: t.toWalletId ? sanitizeDocId(t.toWalletId, 'w') : null,
    source: String(t.source || '').slice(0, 160),
    notes: String(t.notes || '').slice(0, 500),
    incomeType: t.incomeType ? String(t.incomeType).slice(0, 40) : null,
    forMonth: t.forMonth ? String(t.forMonth).slice(0, 7) : null,
    categoryId: t.categoryId ? sanitizeDocId(t.categoryId, 'cat') : null,
  }));

  const normalizedWallets: Wallet[] = walletsToWrite.map((w) => {
    const safeType = VALID_WALLET_TYPES.includes(w.type as Wallet['type'])
      ? (w.type as Wallet['type'])
      : 'Other';
    const base: Wallet = {
      id: sanitizeDocId(w.id, 'w'),
      ownerId: userId,
      ownerEmail: email,
      name: String(w.name).slice(0, 80),
      type: safeType,
      icon: String(w.icon || '👛').slice(0, 12),
      color: String(w.color || '#0f766e').slice(0, 20),
      openingBalance: round2(w.openingBalance),
      currentBalance: 0,
    };
    base.currentBalance = computeWalletBalance(base, normalizedTxs);
    return base;
  });

  try {
    const [existingWSnap, existingCSnap, existingTSnap, existingDSnap] = await Promise.all([
      getDocs(collection(db, 'users', userId, 'wallets')),
      getDocs(collection(db, 'users', userId, 'categories')),
      getDocs(collection(db, 'users', userId, 'transactions')),
      getDocs(collection(db, 'users', userId, 'debts')),
    ]);

    const existingWIds = new Set(existingWSnap.docs.map((d) => d.id));
    const existingCIds = new Set(existingCSnap.docs.map((d) => d.id));
    const existingTIds = new Set(existingTSnap.docs.map((d) => d.id));
    const existingDIds = new Set(existingDSnap.docs.map((d) => d.id));

    type BatchOp = {
      mode: 'set' | 'update';
      ref: ReturnType<typeof doc>;
      data: Record<string, unknown>;
    };
    const ops: BatchOp[] = [];

    for (const w of normalizedWallets) {
      const ref = doc(db, 'users', userId, 'wallets', w.id);
      if (existingWIds.has(w.id)) {
        ops.push({
          mode: 'update',
          ref,
          data: {
            name: w.name,
            type: w.type,
            icon: w.icon,
            color: w.color,
            openingBalance: w.openingBalance,
            currentBalance: w.currentBalance,
            updatedAt: serverTimestamp(),
          },
        });
      } else {
        ops.push({
          mode: 'set',
          ref,
          data: {
            ownerId: userId,
            ownerEmail: email,
            name: w.name,
            type: w.type,
            icon: w.icon,
            color: w.color,
            openingBalance: w.openingBalance,
            currentBalance: w.currentBalance,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (const c of categoriesToWrite) {
      const cid = sanitizeDocId(c.id, 'cat');
      const ref = doc(db, 'users', userId, 'categories', cid);
      const cname = String(c.name).slice(0, 60);
      const cicon = String(c.icon || '🏷️').slice(0, 12);
      const ccolor = String(c.color || '#0f766e').slice(0, 20);
      if (existingCIds.has(cid)) {
        ops.push({
          mode: 'update',
          ref,
          data: { name: cname, icon: cicon, color: ccolor, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          mode: 'set',
          ref,
          data: {
            ownerId: userId,
            name: cname,
            icon: cicon,
            color: ccolor,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (const tx of normalizedTxs) {
      const ref = doc(db, 'users', userId, 'transactions', tx.id);
      const mutable = {
        kind: tx.kind,
        amount: tx.amount,
        date: tx.date,
        walletId: tx.walletId ?? null,
        fromWalletId: tx.fromWalletId ?? null,
        toWalletId: tx.toWalletId ?? null,
        source: tx.source,
        notes: tx.notes,
        incomeType: tx.incomeType ?? null,
        forMonth: tx.forMonth ?? null,
        categoryId: tx.categoryId ?? null,
        updatedAt: serverTimestamp(),
      };
      if (existingTIds.has(tx.id)) {
        ops.push({ mode: 'update', ref, data: mutable });
      } else {
        ops.push({
          mode: 'set',
          ref,
          data: { ownerId: userId, ...mutable, createdAt: serverTimestamp() },
        });
      }
    }

    for (const d of debtsToWrite) {
      const did = sanitizeDocId(d.id, 'debt');
      const ref = doc(db, 'users', userId, 'debts', did);
      const rawDue = typeof d.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : '';
      const rawPayments = Array.isArray(d.payments)
        ? d.payments
            .filter((p) => p && Number(p.amount) > 0)
            .slice(0, 100)
            .map((p) => ({
              id: sanitizeDocId(p.id, 'dp'),
              amount: round2(p.amount),
              date: typeof p.date === 'string' ? p.date : String(d.date),
              notes: String(p.notes || '').slice(0, 200),
              walletId: p.walletId ? sanitizeDocId(p.walletId, 'w') : null,
              txId: p.txId ? sanitizeDocId(p.txId, 'tx') : null,
            }))
        : [];
      const mutable = {
        kind: d.kind === 'payable' ? 'payable' : 'receivable',
        person: String(d.person).slice(0, 120),
        amount: round2(d.amount),
        date: String(d.date),
        dueDate: rawDue,
        notes: String(d.notes || '').slice(0, 500),
        payments: rawPayments,
        updatedAt: serverTimestamp(),
      };
      if (existingDIds.has(did)) {
        ops.push({ mode: 'update', ref, data: mutable });
      } else {
        ops.push({
          mode: 'set',
          ref,
          data: { ownerId: userId, ...mutable, createdAt: serverTimestamp() },
        });
      }
    }

    // Chunk writes in batches of 400 to respect Firestore 500-op batch limit
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        if (op.mode === 'update') {
          batch.update(op.ref, op.data);
        } else {
          batch.set(op.ref, op.data);
        }
      }
      await batch.commit();
    }

    if (backup.settings?.currency) {
      await updateUserPreferences(userId, {
        currency: String(backup.settings.currency).slice(0, 10),
      });
    }

    // Recompute totals across ALL wallets & transactions now in Firestore
    const [allWSnap, allTSnap] = await Promise.all([
      getDocs(collection(db, 'users', userId, 'wallets')),
      getDocs(collection(db, 'users', userId, 'transactions')),
    ]);
    const mergedWallets = allWSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wallet, 'id'>) }));
    const mergedTxs = allTSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }));
    await syncWalletBalancesToFirestore(userId, mergedWallets, mergedTxs);

    await recordAuditLog({
      actorUid: userId,
      actorEmail: email,
      targetUid: userId,
      targetEmail: email,
      action: 'BACKUP_IMPORTED',
      details: `Imported ${normalizedWallets.length} wallets, ${normalizedTxs.length} transactions, ${debtsToWrite.length} debts.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}`);
  }
}

export type AuditLogRecord = AuditLog;
