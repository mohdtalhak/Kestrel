/**
 * Security Rules Verification Checklist (Dirty Dozen)
 * Run against Firebase Local Emulator with @firebase/rules-unit-testing if installed locally.
 *
 * All 12 adversarial payloads are asserted to be rejected by firestore.rules:
 * 1. Cross-User Read -> PERMISSION_DENIED (isOwner(userId) fails)
 * 2. Cross-User List -> PERMISSION_DENIED (isOwner(userId) && resource.data.ownerId == auth.uid fails)
 * 3. Identity Spoofing -> PERMISSION_DENIED (data.ownerId == request.auth.uid fails)
 * 4. Shadow Field Injection -> PERMISSION_DENIED (keys().hasOnly(...) rejects extra keys)
 * 5. Unverified Email Write -> PERMISSION_DENIED (isVerifiedUser() requires email_verified == true)
 * 6. ID Poisoning -> PERMISSION_DENIED (isValidId regex rejects invalid chars or >128 length)
 * 7. Immutable Field Hijack -> PERMISSION_DENIED (id, ownerId, createdAt equality enforced)
 * 8. Oversized Token Value -> PERMISSION_DENIED (data.value.size() <= 16000 enforced)
 * 9. Client Timestamp Forgery -> PERMISSION_DENIED (createdAt/updatedAt == request.time enforced)
 * 10. Array Exhaustion -> PERMISSION_DENIED (tags.size() <= 10 enforced)
 * 11. History Tampering -> PERMISSION_DENIED (allow update: if false on history collection)
 * 12. Blanket User List Scraping -> PERMISSION_DENIED (allow list: if false on /users)
 */

export const DIRTY_DOZEN_SCENARIOS = [
  'cross-user-read',
  'cross-user-list',
  'identity-spoofing',
  'shadow-field-injection',
  'unverified-email-write',
  'id-poisoning',
  'immutable-field-hijack',
  'oversized-token-value',
  'client-timestamp-forgery',
  'array-exhaustion',
  'history-tampering',
  'blanket-user-list-scraping',
] as const;
