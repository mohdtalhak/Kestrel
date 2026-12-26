import { TokenEntry } from '../types/token';
import { stripBearerPrefix } from './jwt';

/**
 * Normalizes a token value strictly for duplicate comparison.
 * Never mutates the actual value saved in Firestore.
 */
export function normalizeTokenForCompare(raw: string): string {
  return stripBearerPrefix(raw).trim();
}

export function findDuplicateToken(
  rawValue: string,
  allTokens: TokenEntry[],
  excludeTokenId?: string | null
): TokenEntry | null {
  const target = normalizeTokenForCompare(rawValue);
  if (!target || target.length < 4) return null;

  // Prefer active matches over trashed matches
  let trashedMatch: TokenEntry | null = null;
  for (const token of allTokens) {
    if (excludeTokenId && token.id === excludeTokenId) continue;
    const candidate = normalizeTokenForCompare(token.value);
    if (candidate === target) {
      if (!token.isDeleted) return token;
      if (!trashedMatch) trashedMatch = token;
    }
  }
  return trashedMatch;
}

/**
 * Finds all {{placeholder}} variable names in request body/headers templates.
 */
export function extractTemplatePlaceholders(...templates: Array<string | undefined>): string[] {
  const found = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_.-]{1,40})\s*\}\}/g;
  for (const tpl of templates) {
    if (!tpl) continue;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(tpl)) !== null) {
      found.add(match[1]);
    }
  }
  return Array.from(found);
}

export function isSecretPlaceholder(name: string): boolean {
  return /pass|secret|otp|pin|code|key|token|cred/i.test(name);
}

export function substituteTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]{1,40})\s*\}\}/g, (_full, key: string) => {
    return values[key] ?? '';
  });
}

export function hasPlaintextPasswordWarning(bodyTemplate: string): boolean {
  if (!bodyTemplate.trim()) return false;
  // Detect "password": "actualValue" where actualValue isn't a {{placeholder}}
  const match = bodyTemplate.match(/"(?:password|passwd|pwd|client_secret)"\s*:\s*"([^"]+)"/i);
  if (!match) return false;
  const val = match[1].trim();
  return val.length > 0 && !/^\{\{.*\}\}$/.test(val);
}

export function getValueByDotPath(obj: unknown, dotPath: string): unknown {
  const trimmed = dotPath.trim();
  if (!trimmed) return undefined;
  const segments = trimmed.split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const seg of segments) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

const COMMON_ACCESS_PATHS = [
  'accessToken',
  'access_token',
  'token',
  'jwt',
  'idToken',
  'id_token',
  'data.accessToken',
  'data.access_token',
  'data.token',
  'data.jwt',
  'result.accessToken',
  'result.token',
  'payload.accessToken',
  'payload.token',
];

const COMMON_REFRESH_PATHS = [
  'refreshToken',
  'refresh_token',
  'data.refreshToken',
  'data.refresh_token',
  'result.refreshToken',
  'result.refresh_token',
];

export interface ExtractedTokens {
  accessToken: string | null;
  accessPathUsed: string | null;
  refreshToken: string | null;
  refreshPathUsed: string | null;
  stringCandidates: Array<{ path: string; preview: string; value: string }>;
}

function collectStringPaths(obj: unknown, prefix = '', depth = 0, out: Array<{ path: string; value: string }> = []) {
  if (depth > 4 || obj === null || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string' && v.trim().length >= 8) {
      out.push({ path, value: v.trim() });
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      collectStringPaths(v, path, depth + 1, out);
    }
  }
  return out;
}

export function extractTokensFromResponse(
  json: unknown,
  explicitAccessPath?: string,
  explicitRefreshPath?: string
): ExtractedTokens {
  let accessToken: string | null = null;
  let accessPathUsed: string | null = null;
  let refreshToken: string | null = null;
  let refreshPathUsed: string | null = null;

  if (explicitAccessPath?.trim()) {
    const v = getValueByDotPath(json, explicitAccessPath);
    if (typeof v === 'string' && v.trim().length > 0) {
      accessToken = v.trim();
      accessPathUsed = explicitAccessPath.trim();
    }
  }

  if (!accessToken) {
    for (const p of COMMON_ACCESS_PATHS) {
      const v = getValueByDotPath(json, p);
      if (typeof v === 'string' && v.trim().length > 0) {
        accessToken = v.trim();
        accessPathUsed = p;
        break;
      }
    }
  }

  if (explicitRefreshPath?.trim()) {
    const v = getValueByDotPath(json, explicitRefreshPath);
    if (typeof v === 'string' && v.trim().length > 0) {
      refreshToken = v.trim();
      refreshPathUsed = explicitRefreshPath.trim();
    }
  }

  if (!refreshToken) {
    for (const p of COMMON_REFRESH_PATHS) {
      const v = getValueByDotPath(json, p);
      if (typeof v === 'string' && v.trim().length > 0) {
        refreshToken = v.trim();
        refreshPathUsed = p;
        break;
      }
    }
  }

  const stringCandidates = collectStringPaths(json)
    .slice(0, 12)
    .map((item) => ({
      path: item.path,
      value: item.value,
      preview: item.value.length > 34 ? `${item.value.slice(0, 18)}…${item.value.slice(-10)}` : item.value,
    }));

  return {
    accessToken,
    accessPathUsed,
    refreshToken,
    refreshPathUsed,
    stringCandidates,
  };
}
