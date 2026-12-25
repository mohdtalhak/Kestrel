# TokenShelf Security Specification

## Data Invariants
1. **Strict Owner Isolation**: Every user profile (`/users/{userId}`), token entry (`/users/{userId}/tokens/{tokenId}`), and history record (`/users/{userId}/history/{historyId}`) is strictly readable and writable only by the authenticated, email-verified user whose `request.auth.uid` matches `{userId}` and the document's `ownerId`/`uid`.
2. **PII Isolation**: User email addresses stored in `/users/{userId}` cannot be listed or read by any other authenticated or unauthenticated user.
3. **Immutable Audit History**: History entries cannot be updated after creation (`allow update: if false`). Users may delete their own history entries only if they explicitly purge sensitive values.
4. **Master Gate**: Tokens and history entries require an existing parent `/users/{userId}` profile document on creation.
5. **Temporal Integrity**: `createdAt`, `updatedAt`, and soft-delete `deletedAt` timestamps must strictly equal `request.time` (or `null` for cleared `deletedAt`).
6. **Immutability**: `id`, `ownerId`, `uid`, and `createdAt` can never be mutated during updates.
7. **Size & Type Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (max 128 chars). Every string and array enforces explicit upper bounds matching `firebase-blueprint.json`.

## The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get /users/userA/tokens/tok_1`.
2. **Cross-User List**: User B attempts `list /users/userA/tokens`.
3. **Identity Spoofing on Create**: User A creates `/users/userA/tokens/tok_2` with `ownerId: "userB"`.
4. **Shadow Field Injection**: User A creates `/users/userA/tokens/tok_3` containing extra key `isAdmin: true`.
5. **Unverified Email Write**: User A (`email_verified: false`) attempts to create a token.
6. **ID Poisoning**: User A attempts `create /users/userA/tokens/bad$id..with/spaces`.
7. **Immutable Field Hijack**: User A updates `/users/userA/tokens/tok_1` modifying `ownerId` or `createdAt`.
8. **Value Poisoning (Oversized Token)**: User A sets `value` to a 20,000-character string (> 16,000 limit).
9. **Client Timestamp Forgery**: User A creates a token with backdated `createdAt` instead of `request.time`.
10. **Array Exhaustion**: User A sets `tags` to an array of 15 strings (> 10 limit).
11. **History Tampering**: User A attempts `update /users/userA/history/hist_1` to alter audit logs.
12. **Blanket User List Scraping**: User A attempts `list /users` to scrape emails.
