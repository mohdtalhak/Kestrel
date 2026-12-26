// Validation constants synchronized verbatim with firebase-blueprint.json and firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const LIMITS = {
  idMax: 128,
  displayNameMax: 120,
  emailMax: 254,
  photoURLMax: 1000,
  nameMin: 1,
  nameMax: 160,
  projectMax: 100,
  headerNameMax: 100,
  valueMin: 1,
  valueMax: 16000,
  endpointMax: 500,
  accountLabelMax: 200,
  rolesMax: 300,
  notesMax: 4000,
  tagsMaxCount: 10,
  tagItemMax: 40,
  jwtSubjectMax: 256,
  jwtIssuerMax: 500,
  loginUrlMax: 500,
  loginBodyMax: 2000,
  loginHeadersMax: 1000,
  loginPathMax: 160,
  summaryMax: 400,
  versionMax: 100000,
} as const;

export function generateSafeId(prefix = 'tok'): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  const raw = `${prefix}_${Date.now().toString(36)}_${randomPart}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.idMax);
}

export function clampStr(value: string | null | undefined, max: number): string {
  return (value ?? '').slice(0, max);
}

export function sanitizeTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const tag of rawTags) {
    const trimmed = tag.trim().slice(0, LIMITS.tagItemMax);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= LIMITS.tagsMaxCount) break;
  }
  return clean;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateTokenInput(name: string, value: string, tags: string[]): ValidationResult {
  const trimmedName = name.trim();
  if (trimmedName.length < LIMITS.nameMin) {
    return { valid: false, error: 'Please enter a token name so you can identify it later.' };
  }
  if (trimmedName.length > LIMITS.nameMax) {
    return { valid: false, error: `Token name must be ${LIMITS.nameMax} characters or fewer.` };
  }
  if (value.length < LIMITS.valueMin) {
    return { valid: false, error: 'Token value cannot be empty.' };
  }
  if (value.length > LIMITS.valueMax) {
    return { valid: false, error: `Token value exceeds the ${LIMITS.valueMax.toLocaleString()} character limit.` };
  }
  if (tags.length > LIMITS.tagsMaxCount) {
    return { valid: false, error: `You can add at most ${LIMITS.tagsMaxCount} tags.` };
  }
  return { valid: true };
}
