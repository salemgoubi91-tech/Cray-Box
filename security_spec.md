# Cray Box Stage 3 — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Unique immutable usernames:** A `usernames/{name}` document can only be created atomically alongside `users/{uid}` (`getAfter`/`existsAfter`), with `uid == request.auth.uid`, lowercase pattern `^[a-z0-9_]{3,20}$`, and can never be updated or deleted by clients.
2. **Server-protected fields:** On `users/{uid}` creation, `role` must be `'player'`, `balances.spendable == 0`, and `balances.earned == 0`. Clients can never modify `role`, `balances`, `username`, `uid`, or `createdAt`.
3. **PII isolation:** User `email` is never stored in `users/{uid}`. It lives in `users/{uid}/private/account`, readable and writable only by `request.auth.uid == uid`.
4. **Saved avatar ownership:** Only the owner (`request.auth.uid == uid`) may create or update `avatars/{uid}`, and every field (`rigType`, `bodyColors`, `scales`, `shirtId`, `pantsId`, `tshirtId`, `accessories`) is validated against strict bounds matching Stage 2 `AvatarConfigSchema`.
5. **Friendship integrity:** Document ID must strictly equal the sorted UID pair `${minUid}_${maxUid}`. Only `requesterId` can create a `pending` request to an existing user. Only `addresseeId` can accept (`pending -> accepted`). Only the blocker (`blockedBy`) can remove a `blocked` relationship.
6. **Zero scraping / scoped list:** `users`, `usernames`, `avatars`, and `presence` forbid blanket `list` queries. `friendships` enforces `request.auth.uid in resource.data.members`. `outfits` enforces `resource.data.userId == request.auth.uid`.
7. **Verified identity & timestamps:** All client writes require `request.auth.token.email_verified == true` and enforce `request.time` for `createdAt`, `updatedAt`, and `lastSeenAt`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Role Escalation on Create:** `POST /users/u1` with `{ role: "admin", ... }`
2. **Balance Forgery on Update:** `PATCH /users/u1` with `{ balances: { spendable: 999999, earned: 0 } }`
3. **Role Escalation on Update:** `PATCH /users/u1` with `{ role: "moderator" }`
4. **Shadow/Ghost Field Injection:** `PATCH /users/u1` with `{ displayName: "Ok", isVerified: true }`
5. **Orphaned Username Hijack:** `POST /usernames/alice` without matching atomic `users/{uid}` write (`getAfter` mismatch)
6. **Username Reassignment / Stealing:** `PATCH /usernames/alice` with `{ uid: "attacker" }`
7. **Cross-User Avatar Overwrite:** `u1` executes `SET /avatars/u2`
8. **Cross-User Private Email Read:** `u1` executes `GET /users/u2/private/account`
9. **Unsorted / Spoofed Friendship Pair:** `POST /friendships/u2_u1` where `u2 > u1`, or `requesterId != auth.uid`
10. **Self-Accepted Friend Request:** `requesterId` (`u1`) executes `PATCH /friendships/u1_u2` `{ status: "accepted" }`
11. **Value Poisoning on Avatar Scale:** `PATCH /avatars/u1` with `{ scales: { height: 999, ... } }`
12. **Unscoped Collection Scraping:** `LIST /users` or `LIST /friendships` without `where('members', 'array-contains', uid)`
