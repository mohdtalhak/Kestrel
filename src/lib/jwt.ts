import { Timestamp } from 'firebase/firestore';
import { TokenAuthType, TokenEnvironment, TokenStatus } from '../types/token';

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  expiresAt: Date | null;
  issuedAt: Date | null;
  notBefore: Date | null;
  subject: string;
  issuer: string;
  roles: string;
  accountLabel: string;
}

function decodeBase64Url(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Strips an optional leading "Bearer " ONLY for inspection purposes.
 * The stored token value is never silently mutated.
 */
export function stripBearerPrefix(raw: string): string {
  const trimmed = raw.trim();
  if (/^bearer\s+/i.test(trimmed)) {
    return trimmed.replace(/^bearer\s+/i, '').trim();
  }
  return trimmed;
}

export function looksLikeJwt(raw: string): boolean {
  const candidate = stripBearerPrefix(raw);
  const parts = candidate.split('.');
  return parts.length === 3 && parts[0].length > 5 && parts[1].length > 5 && parts[2].length > 0;
}

export function decodeJwt(raw: string): DecodedJwt | null {
  try {
    const candidate = stripBearerPrefix(raw);
    const parts = candidate.split('.');
    if (parts.length !== 3) return null;

    const header = JSON.parse(decodeBase64Url(parts[0])) as Record<string, unknown>;
    const payload = JSON.parse(decodeBase64Url(parts[1])) as Record<string, unknown>;

    if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') {
      return null;
    }

    const expNum = typeof payload.exp === 'number' ? payload.exp : null;
    const iatNum = typeof payload.iat === 'number' ? payload.iat : null;
    const nbfNum = typeof payload.nbf === 'number' ? payload.nbf : null;

    const toDate = (epoch: number | null): Date | null => {
      if (epoch === null || !Number.isFinite(epoch)) return null;
      // Handle ms timestamps vs seconds timestamps gracefully
      const ms = epoch > 1e12 ? epoch : epoch * 1000;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const subject =
      typeof payload.sub === 'string'
        ? payload.sub
        : typeof payload.sub === 'number'
          ? String(payload.sub)
          : '';

    const issuer = typeof payload.iss === 'string' ? payload.iss : '';

    // Extract common Spring Boot / Keycloak / OAuth role & scope claims
    let roles = '';
    if (Array.isArray(payload.roles)) {
      roles = payload.roles.map(String).join(', ');
    } else if (Array.isArray(payload.authorities)) {
      roles = payload.authorities.map(String).join(', ');
    } else if (typeof payload.scope === 'string') {
      roles = payload.scope;
    } else if (typeof payload.role === 'string') {
      roles = payload.role;
    } else if (
      payload.realm_access &&
      typeof payload.realm_access === 'object' &&
      Array.isArray((payload.realm_access as { roles?: unknown[] }).roles)
    ) {
      roles = (payload.realm_access as { roles: unknown[] }).roles.map(String).join(', ');
    }

    const accountLabel =
      (typeof payload.email === 'string' && payload.email) ||
      (typeof payload.preferred_username === 'string' && payload.preferred_username) ||
      (typeof payload.username === 'string' && payload.username) ||
      (typeof payload.upn === 'string' && payload.upn) ||
      subject;

    return {
      header,
      payload,
      expiresAt: toDate(expNum),
      issuedAt: toDate(iatNum),
      notBefore: toDate(nbfNum),
      subject,
      issuer,
      roles,
      accountLabel,
    };
  } catch {
    return null;
  }
}

export function maskToken(value: string): string {
  const clean = value.trim();
  if (!clean) return '—';
  if (clean.length <= 16) {
    return `${clean.slice(0, 4)}${'•'.repeat(Math.max(4, clean.length - 6))}${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 12)}••••${clean.slice(-6)}`;
}

export function toDateTimeLocalValue(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function timestampToDate(ts: Timestamp | Date | null | undefined): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (typeof (ts as Timestamp).toDate === 'function') {
    const d = (ts as Timestamp).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

const EXPIRING_SOON_MS = 24 * 60 * 60 * 1000; // 24 hours

export function getTokenStatus(expiresAt: Timestamp | Date | null | undefined, nowMs = Date.now()): TokenStatus {
  const expDate = timestampToDate(expiresAt);
  if (!expDate) return 'no_expiry';
  const diff = expDate.getTime() - nowMs;
  if (diff <= 0) return 'expired';
  if (diff <= EXPIRING_SOON_MS) return 'expiring';
  return 'active';
}

export function formatRelativeExpiry(expiresAt: Timestamp | Date | null | undefined, nowMs = Date.now()): string {
  const expDate = timestampToDate(expiresAt);
  if (!expDate) return 'No expiry';

  const diffMs = expDate.getTime() - nowMs;
  const absMs = Math.abs(diffMs);

  const minutes = Math.floor(absMs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  let span = '';
  if (days >= 1) {
    const remHours = hours % 24;
    span = remHours > 0 && days < 7 ? `${days}d ${remHours}h` : `${days}d`;
  } else if (hours >= 1) {
    const remMinutes = minutes % 60;
    span = remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
  } else if (minutes >= 1) {
    span = `${minutes}m`;
  } else {
    span = `${Math.max(1, Math.floor(absMs / 1000))}s`;
  }

  return diffMs <= 0 ? `${span} ago` : `${span} left`;
}

export function formatExactDate(ts: Timestamp | Date | null | undefined): string {
  const d = timestampToDate(ts);
  if (!d) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatBearerValue(value: string): string {
  const trimmed = value.trim();
  if (/^bearer\s+/i.test(trimmed)) return trimmed;
  return `Bearer ${trimmed}`;
}

export interface ParsedNoteCandidate {
  id: string;
  name: string;
  project: string;
  environment: TokenEnvironment;
  authType: TokenAuthType;
  value: string;
  expiresAt: Date | null;
  accountLabel: string;
  roles: string;
  jwtSubject: string;
  jwtIssuer: string;
  issuedAt: Date | null;
}

/**
 * Parses messy notepad text into structured candidate entries for review before saving.
 * Supports lines like "Admin Token: eyJ...", "key=value", or standalone JWTs with a heading line above.
 */
export function parseNotepadText(rawText: string): ParsedNoteCandidate[] {
  const lines = rawText.split(/\r?\n/);
  const results: ParsedNoteCandidate[] = [];
  let pendingLabel = '';
  let idx = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      pendingLabel = '';
      continue;
    }

    // Inline "Label: value" or "Label = value"
    const kvMatch = line.match(/^([^:=]{1,80})[:=]\s*(.+)$/);
    let label = '';
    let value = '';

    if (kvMatch && !line.startsWith('eyJ') && !line.toLowerCase().startsWith('http')) {
      label = kvMatch[1].trim();
      value = kvMatch[2].trim();
    } else if (looksLikeJwt(line) || line.length >= 24) {
      // Standalone token line — reuse previous short line as label if present
      if (pendingLabel) {
        label = pendingLabel;
        value = line;
        pendingLabel = '';
      } else if (looksLikeJwt(line)) {
        label = `Imported JWT ${idx + 1}`;
        value = line;
      } else {
        // Likely a heading or note for the next line
        pendingLabel = line.replace(/[:\-]+$/, '').trim().slice(0, 80);
        continue;
      }
    } else {
      pendingLabel = line.replace(/[:\-]+$/, '').trim().slice(0, 80);
      continue;
    }

    if (!value || value.length < 4) continue;

    const decoded = decodeJwt(value);
    const lowerLabel = `${label} ${value}`.toLowerCase();

    let project = 'Spring Boot';
    if (lowerLabel.includes('postman')) project = 'Postman';
    else if (lowerLabel.includes('dbeaver') || lowerLabel.includes('postgres') || lowerLabel.includes('mysql') || lowerLabel.includes('jdbc')) project = 'DBeaver';
    else if (lowerLabel.includes('keycloak')) project = 'Keycloak';

    let environment: TokenEnvironment = 'local';
    if (lowerLabel.includes('prod')) environment = 'prod';
    else if (lowerLabel.includes('stag') || lowerLabel.includes('uat')) environment = 'staging';
    else if (lowerLabel.includes('dev')) environment = 'dev';

    let authType: TokenAuthType = decoded ? 'bearer_jwt' : 'custom';
    if (!decoded) {
      if (lowerLabel.includes('refresh')) authType = 'refresh_token';
      else if (lowerLabel.includes('api key') || lowerLabel.includes('api_key') || lowerLabel.includes('apikey')) authType = 'api_key';
      else if (lowerLabel.includes('db') || lowerLabel.includes('password') || lowerLabel.includes('pass')) authType = 'db_credential';
      else if (lowerLabel.includes('oauth')) authType = 'oauth';
    }

    idx += 1;
    results.push({
      id: `note_${idx}`,
      name: (label || `Token ${idx}`).slice(0, 120),
      project,
      environment,
      authType,
      value,
      expiresAt: decoded?.expiresAt ?? null,
      issuedAt: decoded?.issuedAt ?? null,
      accountLabel: decoded?.accountLabel ?? '',
      roles: decoded?.roles ?? '',
      jwtSubject: decoded?.subject ?? '',
      jwtIssuer: decoded?.issuer ?? '',
    });
  }

  return results;
}
