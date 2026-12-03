# CortexKit Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}` document and every sub-document under `/users/{userId}/vaultItems/{itemId}` and `/users/{userId}/settings/{settingId}` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Sync**: Subcollection reads and writes (`vaultItems`, `settings`) require the parent `/users/{userId}` document to exist and belong to `request.auth.uid` (or be created atomically in the same batch via `getAfter` / `existsAfter`).
3. **Zero Shadow Fields**: Every document must match the exact allowlist of keys defined in `firebase-blueprint.json` via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)` on updates.
4. **Immutable Ownership & Temporal Integrity**: `uid`, `ownerUid`, `id`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Payloads**: Strings (`title <= 140`, `content <= 20000`, `url <= 2048`) and arrays (`tags.size() <= 10`, `pinnedTools.size() <= 12`) have strict upper limits to prevent resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: Signed-in user with `email_verified: false` attempts to create `/users/{uid}`. -> Expected: `PERMISSION_DENIED`.
2. **Cross-Tenant Read**: User B attempts `get` on `/users/{userA}/vaultItems/{itemId}`. -> Expected: `PERMISSION_DENIED`.
3. **Cross-Tenant List**: User B attempts `list` on `/users/{userA}/vaultItems`. -> Expected: `PERMISSION_DENIED`.
4. **Root Users Collection Enumeration**: Any user attempts `list` on `/users`. -> Expected: `PERMISSION_DENIED`.
5. **Owner Spoofing on Create**: User A creates `/users/{userA}/vaultItems/{id}` with `ownerUid: "userB"`. -> Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection**: User A adds `isAdmin: true` or `quotaBypass: true` on create/update. -> Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: User A writes to `/users/{userA}/vaultItems/bad$id/with/invalid` or > 64 chars. -> Expected: `PERMISSION_DENIED`.
8. **Timestamp Forgery**: User A sets `createdAt` or `updatedAt` to a past/future client timestamp instead of `serverTimestamp()`. -> Expected: `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: User A updates `ownerUid` or `createdAt` on an existing `VaultItem`. -> Expected: `PERMISSION_DENIED`.
10. **Oversized Content Payload**: User A sends `content` > 20,000 chars or `tags` array with > 10 items. -> Expected: `PERMISSION_DENIED`.
11. **Invalid Kind Enum**: User A sets `kind: "executable"` outside `["note", "link", "snippet", "task", "tool"]`. -> Expected: `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: User A writes `/users/{userA}/vaultItems/{id}` when `/users/{userA}` parent does not exist. -> Expected: `PERMISSION_DENIED`.
