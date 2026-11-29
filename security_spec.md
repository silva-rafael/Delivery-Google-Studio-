# Security Specification — Brasa & Pão

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths are denied by default (`match /{document=**} { allow read, write: if false; }`).
2. **PII Isolation**: Customer PII (`customerName`, `customerPhone`, `customerAddress`) inside `/orders/{orderId}` can ONLY be read (`get` or `list`) by verified store administrators (`isAdmin()`). Unauthenticated customers can `create` an order with initial status `'novo'`, never read others' orders.
3. **Catalog, Category & Options Integrity**: Unauthenticated visitors can only read active `menuCategories` (`active == true`), active `menuItems` (`available == true`), and `storeConfig/main`. Every `menuItem` must reference an existing document in `menuCategories` (`exists(...)`) and its `options` array is strictly bounded (`<= 20`) and typed (`id`, `label`, `priceDelta >= 0`). Only verified admins can mutate `menuCategories`, `menuItems`, `storeConfig`, or `orders` status.
4. **Strict Schema & Bounds**: Every document write checks `keys().hasAll(...)`, `keys().hasOnly(...)`, data types, numeric bounds, and string `.size()` limits matching `firebase-blueprint.json`.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` on orders is immutable after creation.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated `list` on `/orders` -> `PERMISSION_DENIED`
2. Unauthenticated `get` on `/orders/{orderId}` -> `PERMISSION_DENIED`
3. Customer `create` on `/orders` with forged `status: 'concluido'` -> `PERMISSION_DENIED`
4. Customer `create` on `/orders` with extra shadow field `isPaid: true` -> `PERMISSION_DENIED`
5. Customer `create` on `/orders` with forged client `createdAt` timestamp -> `PERMISSION_DENIED`
6. Customer `create` on `/orders` with negative `total: -50` -> `PERMISSION_DENIED`
7. Customer `create` on `/orders` with empty `items: []` -> `PERMISSION_DENIED`
8. Customer `create` on `/orders` with oversized 2KB `customerName` -> `PERMISSION_DENIED`
9. Non-admin authenticated user `create` on `/admins/{uid}` (self-privilege escalation) -> `PERMISSION_DENIED`
10. Unverified email claim spoofing admin email (`email_verified: false`) -> `PERMISSION_DENIED`
11. Admin `create` on `/menuItems/{itemId}` with negative `priceDelta: -10` in `options` -> `PERMISSION_DENIED`
12. Customer `create` on `/orders` with negative `priceDelta` in `items[0].selectedOptions` -> `PERMISSION_DENIED`
