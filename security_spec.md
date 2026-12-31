# Security Specification & Payload-First TDD (`المخزن الشامل` - Cloud Firestore)

## 1. Core Data Invariants
1. **Master Staff Gate**: No unauthenticated or unverified (`email_verified == false`) user can read or write any document. Only bootstrap admins (`ahmed.hamdan@dakahlia.net`, `ahmed.hamdan.eg@gmail.com`) or users with an active `/users/{uid}` document (`active == true` and `role in ['admin', 'accountant', 'cashier', 'warehouse']`) can access `/stores/{storeId}` and its subcollections.
2. **Prevent Self-Assigned Roles**: A newly signed-in user creating `/users/{uid}` may ONLY create with `role == 'pending'` and `active == false` (unless matching the bootstrap admin email). Regular users cannot escalate `role` or `active`.
3. **PII Isolation**: `/users/{uid}` contains `email` and is readable solely by the document owner (`uid == request.auth.uid`) or an `admin`. Listing `/users` is restricted to `admin`.
4. **Parent-Scoped Subcollections & Path Hardening**: All document IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars). Every subcollection document under `/stores/{storeId}/...` must carry `storeId == storeId` and match the schema allowlist (`hasAll` + `hasOnly`).
5. **Temporal Integrity**: `createdAt`/`updatedAt` on `/users/{uid}` and `syncedCreatedAt`/`syncedUpdatedAt` on `/stores/{storeId}` and subcollections must equal `request.time` on creation, preserve creation timestamp immutably on update, and set updated timestamp to `request.time`.
6. **Tiered Identity Logic**: Non-admin staff can update operational counters and `warehouseStocks` inside `/stores/{storeId}`, but cannot alter `rolePermissions`, `ownerShares`, `ownerUid`, `storeId`, or delete closed store workspaces.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: Request with `email == "ahmed.hamdan.eg@gmail.com"` (or `"ahmed.hamdan@dakahlia.net"`) and `email_verified == false` -> `PERMISSION_DENIED`.
2. **Self-Assigned Admin Escalation**: Regular user creates `/users/{uid}` with `{ role: "admin", active: true }` -> `PERMISSION_DENIED`.
3. **User Role Escalation on Update**: Non-admin user updates `/users/{uid}` changing `role` or `active` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Product**: Create `/stores/main_store/products/p99` with extra field `isAdminBypass: true` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. **Path ID Poisoning**: Document ID with 200+ characters or invalid characters (`p$bad!`) -> `PERMISSION_DENIED` (`isValidId` rejection).
6. **Cross-Store Injection**: Document created at `/stores/main_store/invoices/inv1` with `storeId: "other_store"` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: Creating an invoice with backdated `syncedUpdatedAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
8. **Immutable Creation Timestamp Mutation**: Updating a product while altering `syncedCreatedAt` -> `PERMISSION_DENIED`.
9. **Non-Admin Permission Matrix Tampering**: Cashier attempts `update` on `/stores/main_store` modifying `rolePermissions` -> `PERMISSION_DENIED`.
10. **PII Cross-User Read**: Non-admin user attempts `get` on `/users/other_uid` -> `PERMISSION_DENIED`.
11. **Unscoped List Query**: Pending/unauthorized user runs `list` on `/stores/main_store/customers` -> `PERMISSION_DENIED`.
12. **Array Resource Exhaustion**: Invoice payload with `items` exceeding max bound (`> 300`) or invalid item element type -> `PERMISSION_DENIED`.
13. **Public Catalog Cost Leak**: Staff or attacker writes `purchasePrice` or `lastPurchaseCost` into `/publicCatalog/main_store/items/{productId}` -> `PERMISSION_DENIED` (explicitly blocked via `!('purchasePrice' in data)` + strict `hasOnly`).
14. **Public Order PII Scraping / Spoofing**: Unauthenticated visitor attempts `get`/`list`/`update` on `/onlineOrders/{orderId}` or creates an order with `status != 'new'` -> `PERMISSION_DENIED` (public access is strictly write-once `create` with `status == 'new'`).
15. **Super Admin Vault Isolation**: Regular `admin` or staff attempts `get` or `list` on `/ownerVault/{docId}` or `/ownerAuditLogs/{logId}` -> `PERMISSION_DENIED` (exclusively restricted to `isBootstrapAdmin()`).
16. **Subscription Tampering by Regular Admin**: Regular `admin` updates `/platformControl/{storeId}` trying to extend `license.endDate` or clear `license.suspended` without a valid unused single-use `/activationCodes/{codeHash}` atomic transition (`used: false -> true`) -> `PERMISSION_DENIED`.
17. **Activation Code Enumeration / Replay**: Regular `admin` runs `list` on `/activationCodes` or attempts to reuse an already redeemed (`used == true`) code -> `PERMISSION_DENIED`.
18. **Pre-Login Branding Tampering**: Non-owner attempts to create/modify `/publicBranding/{storeId}` -> `PERMISSION_DENIED`.
19. **Server Clock Forgery**: User attempts to write a client timestamp into `/serverTimePings/{uid}` (`pingAt != request.time`) or write into another user's `/serverTimePings/{otherUid}` -> `PERMISSION_DENIED`.
