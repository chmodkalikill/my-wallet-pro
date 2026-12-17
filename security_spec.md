# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Multi-Tenant Isolation**: All financial records (`wallets`, `categories`, `transactions`, `debts`, `budgets`, `goals`, `recurring`) live under `/users/{userId}/...` and can only be accessed by `request.auth.uid == userId` (when email-verified and active) or by the verified Admin (`yoyoshenouda8@gmail.com` with `email_verified == true`).
2. **Exclusive Admin Gate**: Only `request.auth.token.email == 'yoyoshenouda8@gmail.com'` with `request.auth.token.email_verified == true` satisfies `isAdmin()`. Regular users can never escalate their own `status` or `features` map.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `actorUid`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on create, `updatedAt == request.time` on update.
4. **Suspended Account Lockout**: If a user's `status` is `'suspended'` (set by Admin), they cannot create/update/delete financial records.
5. **Immutable Audit Trail**: `/auditLogs/{logId}` entries can only be created with `actorUid == request.auth.uid` and `createdAt == request.time`, and can never be updated or deleted by any client.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Read**: Read `/users/userA` with `request.auth == null`.
2. **Unverified Email Spoof**: Read `/users/userA` with `email: 'yoyoshenouda8@gmail.com'` and `email_verified: false`.
3. **Cross-Tenant Transaction Read**: `userB` reads `/users/userA/transactions/tx1`.
4. **Cross-Tenant Wallet Write**: `userB` writes `/users/userA/wallets/w1` with `ownerId: 'userB'`.
5. **Privilege Escalation (Feature Unlock)**: `userA` updates `/users/userA` changing `features.reports = true` or `status = 'active'` when suspended.
6. **Shadow Field Injection on User**: `userA` creates `/users/userA` with extra ghost field `isAdmin: true`.
7. **Shadow Field Injection on Transaction**: `userA` creates transaction with extra ghost field `approvedByAdmin: true`.
8. **Invalid Amount (Negative/Zero)**: `userA` creates transaction with `amount: -500`.
9. **ID Poisoning (Oversized/Invalid ID)**: `userA` creates `/users/userA/wallets/invalid$id!with*badchars`.
10. **Timestamp Spoofing**: `userA` creates transaction with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **Audit Log Tampering**: `userA` updates or deletes `/auditLogs/log1`.
12. **Client Scraping Audit Logs**: `userA` lists `/auditLogs` without scoping to `targetUid == userA`.
