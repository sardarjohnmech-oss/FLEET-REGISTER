# Security Specification — Fleet Register Live Firestore

## 1. Data Invariants
- Every user signs in with a verified Google/Gmail account (`request.auth != null && request.auth.token.email_verified == true`).
- `/users/{userId}` stores PII (`email`, `displayName`, `photoURL`) strictly isolated to `request.auth.uid == userId`; collection `list` is forbidden.
- Each user's fleet workspace is rooted at `/workspaces/{ownerId}`; cross-account reads, lists, creates, updates, and deletes are strictly denied.
- Subcollection documents (`masterUnits`, `documentRecords`, `pmServices`, `breakdowns`) MUST carry `ownerId == request.auth.uid == ownerId` matching the parent path wildcard and require an existing parent workspace (`exists(/databases/$(database)/documents/workspaces/$(ownerId))`).
- All document IDs (`userId`, `ownerId`, `unitId`, `docId`, `pmId`, `bdId`) must match `^[a-zA-Z0-9_\-]+$` and be 1..128 characters.
- `createdAt` and `updatedAt` are strictly verified against `request.time` (server timestamps only), and `createdAt` + `ownerId` + `id` are immutable on update.
- `suppressedPmUnits` is a strictly bounded array (`size() <= 500`) with string element type checking (`size() == 0 || data.suppressedPmUnits[0] is string`).
- Once a breakdown ticket reaches terminal status `'WC'`, non-admin clients cannot reopen it back to `'UP'`.
- All `allow list` rules explicitly enforce `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read on `/workspaces/userA/documentRecords/doc-1`** -> `PERMISSION_DENIED`.
2. **Unverified email token creating `/workspaces/userA`** (`email_verified: false`) -> `PERMISSION_DENIED`.
3. **Cross-tenant read on `/users/userB` by `userA`** -> `PERMISSION_DENIED`.
4. **Cross-tenant list on `/workspaces/userB/breakdowns` by `userA`** -> `PERMISSION_DENIED`.
5. **Identity spoofing**: `userA` creates `/workspaces/userA/masterUnits/ml-1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
6. **Shadow/ghost field**: `userA` creates `/users/userA` with extra field `role: "admin"` -> `PERMISSION_DENIED`.
7. **Orphaned subcollection write**: `userA` creates `/workspaces/userA/pmServices/pm-1` before `/workspaces/userA` exists -> `PERMISSION_DENIED`.
8. **ID poisoning**: `userA` writes `/workspaces/userA/breakdowns/bad$id/../../../x` or >128-char ID -> `PERMISSION_DENIED`.
9. **Client timestamp forgery**: `userA` creates `/workspaces/userA` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Value poisoning on `docs` map**: `userA` writes `documentRecords/doc-1` with unknown key `docs.evilKey: "x"` or >240-char description -> `PERMISSION_DENIED`.
11. **Terminal state reopen**: `userA` updates a breakdown ticket from `status: "WC"` back to `status: "UP"` -> `PERMISSION_DENIED`.
12. **Unbounded array abuse**: `userA` updates `/workspaces/userA` with `suppressedPmUnits` containing 501 items or `[123]` -> `PERMISSION_DENIED`.

## 3. Red Team Audit Notes
- All 6 collections have explicit `match` blocks under the global default-deny safety net (`match /{document=**} { allow read, write: if false; }`).
- `allow list` on `/users` and `/workspaces` is completely disabled (`if false;`) to prevent enumeration.
- Subcollection `allow list` checks `isVerifiedOwner(ownerId) && existing().ownerId == request.auth.uid` without costly per-row `get()`/`exists()` calls.
- Every `allow update` begins with `isVerifiedOwner(ownerId) && isValid[Entity](incoming())` and uses explicit `affectedKeys().hasOnly(...)` allowlists.
