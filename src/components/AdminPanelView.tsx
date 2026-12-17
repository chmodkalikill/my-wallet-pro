import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  collectionGroup,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Shield,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { fmtMoney, round2 } from '../lib/financeUtils';
import { adminUpdateUserAccess, fetchUserWalletsForAdmin } from '../lib/firestoreService';
import { FEATURE_LABELS } from '../lib/i18n';
import {
  ADMIN_EMAIL,
  DEFAULT_FEATURES,
  FEATURE_LIST,
  WALLET_TYPES,
  type AppLanguage,
  type AuditLog,
  type FeatureKey,
  type FeaturePermissions,
  type UserProfile,
  type UserStatus,
  type Wallet,
} from '../types/finance';

interface AdminPanelViewProps {
  currentUserUid: string;
  currentUserEmail: string;
  language: AppLanguage;
  privacyMode: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  currentUserUid,
  currentUserEmail,
  language,
  privacyMode,
  onNotify,
}) => {
  const isAr = language === 'ar';
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [allWallets, setAllWallets] = useState<Wallet[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'clients' | 'wallets' | 'audit'>('clients');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [manualUserWallets, setManualUserWallets] = useState<Record<string, Wallet[]>>({});

  useEffect(() => {
    const usersQ = query(collection(db, 'users'), limit(200));
    const unsubUsers = onSnapshot(
      usersQ,
      (snap) => {
        setUsers(snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const walletsQ = query(collectionGroup(db, 'wallets'), limit(500));
    const unsubWallets = onSnapshot(
      walletsQ,
      (snap) => {
        setAllWallets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wallet, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wallets_group')
    );

    const logsQ = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100));
    const unsubLogs = onSnapshot(
      logsQ,
      (snap) => {
        setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
    );

    return () => {
      unsubUsers();
      unsubWallets();
      unsubLogs();
    };
  }, []);

  const walletsByUser = useMemo(() => {
    const map: Record<string, Wallet[]> = {};
    for (const w of allWallets) {
      if (!map[w.ownerId]) map[w.ownerId] = [];
      map[w.ownerId].push(w);
    }
    return map;
  }, [allWallets]);

  const userComputedTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of users) {
      const ws = walletsByUser[u.uid] || manualUserWallets[u.uid];
      if (ws && ws.length > 0) {
        map[u.uid] = round2(ws.reduce((s, w) => s + round2(w.currentBalance), 0));
      } else {
        map[u.uid] = round2(u.totalBalance);
      }
    }
    return map;
  }, [users, walletsByUser, manualUserWallets]);

  const totalsByCurrency = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of users) {
      const cur = u.currency || 'EGP';
      map[cur] = round2((map[cur] || 0) + (userComputedTotals[u.uid] || 0));
    }
    return map;
  }, [users, userComputedTotals]);

  const walletTypeBreakdown = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    for (const wt of WALLET_TYPES) {
      map[wt] = { count: 0, total: 0 };
    }
    for (const w of allWallets) {
      const t = WALLET_TYPES.includes(w.type) ? w.type : 'Other';
      map[t].count += 1;
      map[t].total = round2(map[t].total + round2(w.currentBalance));
    }
    return map;
  }, [allWallets]);

  const grandTotalAllWallets = useMemo(
    () => round2(allWallets.reduce((s, w) => s + round2(w.currentBalance), 0)),
    [allWallets]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (statusFilter !== 'all' && u.status !== statusFilter) return false;
        if (q && !`${u.email} ${u.displayName}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (userComputedTotals[b.uid] || 0) - (userComputedTotals[a.uid] || 0));
  }, [users, search, statusFilter, userComputedTotals]);

  const handleExpandUser = async (uid: string) => {
    if (expandedUid === uid) {
      setExpandedUid(null);
      return;
    }
    setExpandedUid(uid);
    if (!walletsByUser[uid] && !manualUserWallets[uid]) {
      const fetched = await fetchUserWalletsForAdmin(uid);
      setManualUserWallets((prev) => ({ ...prev, [uid]: fetched }));
    }
  };

  const handleToggleFeature = async (target: UserProfile, key: FeatureKey) => {
    setBusyUid(target.uid);
    try {
      const currentFeatures: FeaturePermissions = { ...DEFAULT_FEATURES, ...(target.features || {}) };
      const nextVal = !currentFeatures[key];
      const nextFeatures: FeaturePermissions = { ...currentFeatures, [key]: nextVal };
      await adminUpdateUserAccess({
        adminUid: currentUserUid,
        adminEmail: currentUserEmail,
        targetUser: target,
        features: nextFeatures,
        status: target.status,
        summary: `${nextVal ? 'Enabled' : 'Disabled'} ${key} for ${target.email}`,
      });
      onNotify(
        isAr
          ? `تم ${nextVal ? 'تفعيل' : 'إيقاف'} ميزة ${FEATURE_LABELS[key].ar}`
          : `${nextVal ? 'Enabled' : 'Disabled'} ${FEATURE_LABELS[key].en}`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSetAllFeatures = async (target: UserProfile, enabled: boolean) => {
    setBusyUid(target.uid);
    try {
      const nextFeatures = { ...DEFAULT_FEATURES };
      for (const k of FEATURE_LIST) nextFeatures[k] = enabled;
      await adminUpdateUserAccess({
        adminUid: currentUserUid,
        adminEmail: currentUserEmail,
        targetUser: target,
        features: nextFeatures,
        status: target.status,
        summary: `${enabled ? 'Enabled all features' : 'Restricted all features'} for ${target.email}`,
      });
      onNotify(isAr ? 'تم تحديث جميع الصلاحيات' : 'Updated all permissions', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleStatus = async (target: UserProfile) => {
    if (target.email.toLowerCase() === ADMIN_EMAIL) {
      onNotify(isAr ? 'لا يمكن تعليق حساب الأدمن الرئيسي' : 'Cannot suspend primary admin', 'error');
      return;
    }
    setBusyUid(target.uid);
    try {
      const nextStatus: UserStatus = target.status === 'active' ? 'suspended' : 'active';
      await adminUpdateUserAccess({
        adminUid: currentUserUid,
        adminEmail: currentUserEmail,
        targetUser: target,
        features: { ...DEFAULT_FEATURES, ...(target.features || {}) },
        status: nextStatus,
        summary: `${nextStatus === 'suspended' ? 'Suspended' : 'Activated'} account ${target.email}`,
      });
      onNotify(
        isAr
          ? nextStatus === 'suspended'
            ? 'تم تعليق الحساب'
            : 'تم تفعيل الحساب'
          : `Account ${nextStatus}`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const formatTimestamp = (ts: unknown) => {
    if (!ts || typeof ts !== 'object') return '—';
    const maybe = ts as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') return maybe.toDate().toLocaleString();
    if (typeof maybe.seconds === 'number') return new Date(maybe.seconds * 1000).toLocaleString();
    return '—';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            <span>{isAr ? 'لوحة تحكم الأدمن التنفيذية' : 'Executive Admin Control Panel'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? `مراقبة لحظية لأرصدة جميع المستخدمين وأنواع المحافظ والتحكم بصلاحيات المميزات (${currentUserEmail})`
              : `Real-time platform liquidity, wallet types, and client feature permissions (${currentUserEmail})`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('clients')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'clients'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {isAr ? `العملاء والصلاحيات (${users.length})` : `Clients & Access (${users.length})`}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wallets')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'wallets'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {isAr ? `المحافظ والأنواع (${allWallets.length})` : `All Wallets (${allWallets.length})`}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'audit'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {isAr ? `سجل التدقيق (${auditLogs.length})` : `Audit Log (${auditLogs.length})`}
          </button>
        </div>
      </div>

      {/* Platform KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي الأموال لدى جميع المستخدمين' : 'Total Funds Across All Users'}
          </p>
          <p className="text-2xl font-extrabold font-num text-teal-700 dark:text-teal-400">
            {fmtMoney(grandTotalAllWallets, 'EGP', { privacyMode })}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {Object.entries(totalsByCurrency)
              .map(([cur, val]) => fmtMoney(val, cur, { privacyMode }))
              .join(' · ') || '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي الحسابات المسجلة' : 'Total User Accounts'}
          </p>
          <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">
            {users.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {users.filter((u) => u.status === 'active').length}{' '}
            {isAr ? 'نشط' : 'active'} ·{' '}
            {users.filter((u) => u.status === 'suspended').length}{' '}
            {isAr ? 'معلق' : 'suspended'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'إجمالي المحافظ المتصلة' : 'Total Connected Wallets'}
          </p>
          <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">
            {allWallets.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr ? 'محدثة لحظياً عبر جميع العملاء' : 'Synced live across clients'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'أكبر نوع محافظ سيولة' : 'Top Liquidity Wallet Type'}
          </p>
          {(() => {
            const top = Object.entries(walletTypeBreakdown).sort((a, b) => b[1].total - a[1].total)[0];
            return (
              <>
                <p className="text-xl font-bold text-slate-900 dark:text-white truncate">
                  {top ? top[0] : '—'}
                </p>
                <p className="text-xs font-num text-emerald-600 dark:text-emerald-400 mt-1">
                  {top ? `${fmtMoney(top[1].total, 'EGP', { privacyMode })} (${top[1].count})` : '—'}
                </p>
              </>
            );
          })()}
        </div>
      </div>

      {/* Wallet Type Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          {isAr ? 'توزيع السيولة حسب نوع المحفظة' : 'Platform Liquidity by Wallet Type'}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {WALLET_TYPES.map((wt) => {
            const info = walletTypeBreakdown[wt];
            return (
              <div
                key={wt}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40"
              >
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {wt}
                </p>
                <p className="text-base font-bold font-num text-slate-900 dark:text-white mt-1">
                  {fmtMoney(info.total, 'EGP', { privacyMode })}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {info.count} {isAr ? 'محفظة' : 'wallets'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Clients & Feature Permissions */}
      {activeTab === 'clients' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'بحث بالاسم أو البريد الإلكتروني...' : 'Search by name or email...'}
                className="w-full ps-9 pe-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
              <option value="active">{isAr ? 'النشطون فقط' : 'Active Only'}</option>
              <option value="suspended">{isAr ? 'المعلقون فقط' : 'Suspended Only'}</option>
            </select>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              {isAr ? 'لا يوجد عملاء مطابقون للبحث.' : 'No matching users found.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredUsers.map((client) => {
                const isExpanded = expandedUid === client.uid;
                const clientWallets = walletsByUser[client.uid] || manualUserWallets[client.uid] || [];
                const clientBalance = userComputedTotals[client.uid] ?? client.totalBalance ?? 0;
                const features: FeaturePermissions = {
                  ...DEFAULT_FEATURES,
                  ...(client.features || {}),
                };
                const enabledCount = FEATURE_LIST.filter((k) => features[k]).length;
                const isSelfAdmin = client.email.toLowerCase() === ADMIN_EMAIL;

                return (
                  <div
                    key={client.uid}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <div className="p-4 flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-sm font-bold text-slate-700 dark:text-slate-200 overflow-hidden shrink-0">
                          {client.photoURL ? (
                            <img
                              src={client.photoURL}
                              alt={client.displayName || client.email}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Users className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {client.displayName || client.email}
                            </p>
                            {isSelfAdmin && (
                              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                                · Admin
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {client.email} · {client.currency || 'EGP'} ·{' '}
                            <span
                              className={
                                client.status === 'active'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : 'text-red-600 dark:text-red-400 font-semibold'
                              }
                            >
                              {client.status === 'active'
                                ? isAr
                                  ? 'نشط'
                                  : 'Active'
                                : isAr
                                  ? 'معلق'
                                  : 'Suspended'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <div className="text-end">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isAr ? 'إجمالي رصيد الحساب' : 'Account Balance'}
                          </p>
                          <p className="text-base font-extrabold font-num text-slate-900 dark:text-white">
                            {fmtMoney(clientBalance, client.currency || 'EGP', { privacyMode })}
                          </p>
                        </div>

                        <div className="text-end">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isAr ? 'المحافظ / الصلاحيات' : 'Wallets / Access'}
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-num">
                            {clientWallets.length || client.walletCount || 0}{' '}
                            {isAr ? 'محافظ' : 'wallets'} · {enabledCount}/{FEATURE_LIST.length}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleExpandUser(client.uid)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <span>{isAr ? 'التفاصيل والصلاحيات' : 'Inspect & Access'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-5">
                        {/* Client Wallets & Types */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2.5 flex items-center gap-1.5">
                            <WalletIcon className="w-3.5 h-3.5" />
                            <span>
                              {isAr
                                ? `محافظ العميل وأنواعها (${clientWallets.length})`
                                : `Client Wallets & Types (${clientWallets.length})`}
                            </span>
                          </h4>
                          {clientWallets.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              {isAr ? 'لا توجد محافظ مسجلة لهذا الحساب.' : 'No wallets found for this user.'}
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              {clientWallets.map((w) => (
                                <div
                                  key={w.id}
                                  className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {w.icon} {w.name}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {w.type} · {isAr ? 'افتتاحي:' : 'Open:'}{' '}
                                      {fmtMoney(w.openingBalance, client.currency || 'EGP', { privacyMode })}
                                    </p>
                                  </div>
                                  <p className="text-sm font-bold font-num text-teal-700 dark:text-teal-400 whitespace-nowrap">
                                    {fmtMoney(w.currentBalance, client.currency || 'EGP', { privacyMode })}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Feature Access Control */}
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              {isAr
                                ? 'التحكم في صلاحيات المميزات (Feature Access Control)'
                                : 'Feature Access Control'}
                            </h4>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busyUid === client.uid}
                                onClick={() => void handleSetAllFeatures(client, true)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {isAr ? 'تفعيل الكل' : 'Enable All'}
                              </button>
                              <button
                                type="button"
                                disabled={busyUid === client.uid}
                                onClick={() => void handleSetAllFeatures(client, false)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {isAr ? 'إيقاف الكل' : 'Disable All'}
                              </button>
                              {!isSelfAdmin && (
                                <button
                                  type="button"
                                  disabled={busyUid === client.uid}
                                  onClick={() => void handleToggleStatus(client)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                    client.status === 'active'
                                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                                  }`}
                                >
                                  {client.status === 'active' ? (
                                    <>
                                      <Ban className="w-3 h-3" />
                                      <span>{isAr ? 'تعليق الحساب' : 'Suspend'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>{isAr ? 'تفعيل الحساب' : 'Activate'}</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                            {FEATURE_LIST.map((fk) => {
                              const active = features[fk];
                              return (
                                <button
                                  key={fk}
                                  type="button"
                                  disabled={busyUid === client.uid}
                                  onClick={() => void handleToggleFeature(client, fk)}
                                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  <span className="truncate">
                                    {isAr ? FEATURE_LABELS[fk].ar : FEATURE_LABELS[fk].en}
                                  </span>
                                  <span
                                    className={`text-[11px] font-bold shrink-0 ${
                                      active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                                    }`}
                                  >
                                    {active ? 'ON' : 'OFF'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: All Wallets Table */}
      {activeTab === 'wallets' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            {isAr ? 'سجل كافة المحافظ عبر جميع المستخدمين' : 'All Wallets Across All Users'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'المستخدم' : 'User'}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'المحفظة' : 'Wallet'}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'النوع' : 'Type'}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{isAr ? 'الافتتاحي' : 'Opening'}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{isAr ? 'الرصيد الحالي' : 'Current Balance'}</th>
                </tr>
              </thead>
              <tbody>
                {allWallets.map((w) => {
                  const owner = users.find((u) => u.uid === w.ownerId);
                  const cur = owner?.currency || 'EGP';
                  return (
                    <tr
                      key={`${w.ownerId}_${w.id}`}
                      className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                    >
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {w.ownerEmail || owner?.email || w.ownerId}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                        {w.icon} {w.name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{w.type}</td>
                      <td className="py-2.5 px-3 text-end font-num text-slate-600 dark:text-slate-400">
                        {fmtMoney(w.openingBalance, cur, { privacyMode })}
                      </td>
                      <td className="py-2.5 px-3 text-end font-num font-bold text-teal-700 dark:text-teal-400">
                        {fmtMoney(w.currentBalance, cur, { privacyMode })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Audit Logs */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            {isAr ? 'سجل التدقيق الأمني وتغييرات الصلاحيات' : 'Security & Permission Audit Log'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'الوقت' : 'Timestamp'}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'العملية' : 'Action'}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'المنفذ' : 'Actor'}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'الحساب المستهدف' : 'Target'}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{isAr ? 'التفاصيل' : 'Details'}</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-slate-100 dark:border-slate-800/60"
                  >
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-num">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{log.actorEmail}</td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{log.targetEmail}</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
