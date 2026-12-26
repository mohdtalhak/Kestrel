import { Timestamp } from 'firebase/firestore';

export type TokenEnvironment = 'local' | 'dev' | 'staging' | 'prod' | 'other';

export type TokenAuthType =
  | 'bearer_jwt'
  | 'api_key'
  | 'refresh_token'
  | 'oauth'
  | 'db_credential'
  | 'basic_auth'
  | 'custom';

export type HistoryAction =
  | 'created'
  | 'updated'
  | 'token_replaced'
  | 'restored_version'
  | 'trashed'
  | 'restored'
  | 'deleted_forever'
  | 'imported';

export type TokenStatus = 'active' | 'expiring' | 'expired' | 'no_expiry';

export type ThemeMode = 'light' | 'dark';

export type LoginMethod = 'POST' | 'PUT' | 'GET';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  theme: ThemeMode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TokenEntry {
  id: string;
  ownerId: string;
  name: string;
  project: string;
  environment: TokenEnvironment;
  authType: TokenAuthType;
  headerName: string;
  value: string;
  endpoint: string;
  accountLabel: string;
  roles: string;
  notes: string;
  tags: string[];
  isFavorite: boolean;
  isPinned?: boolean;
  isDeleted: boolean;
  deletedAt: Timestamp | null;
  expiresAt: Timestamp | null;
  issuedAt: Timestamp | null;
  jwtSubject: string;
  jwtIssuer: string;
  loginUrl?: string;
  loginMethod?: LoginMethod;
  loginBodyTemplate?: string;
  loginHeadersTemplate?: string;
  loginTokenPath?: string;
  loginRefreshPath?: string;
  version: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TokenHistory {
  id: string;
  ownerId: string;
  tokenId: string;
  tokenName: string;
  project: string;
  environment: TokenEnvironment;
  action: HistoryAction;
  summary: string;
  previousValue: string;
  newValue: string;
  version: number;
  createdAt: Timestamp;
}

export interface TokenFormInput {
  name: string;
  project: string;
  environment: TokenEnvironment;
  authType: TokenAuthType;
  headerName: string;
  value: string;
  endpoint: string;
  accountLabel: string;
  roles: string;
  notes: string;
  tags: string[];
  isFavorite: boolean;
  isPinned: boolean;
  expiresAtISO: string; // datetime-local string or empty
  issuedAtISO: string;
  jwtSubject: string;
  jwtIssuer: string;
  loginUrl: string;
  loginMethod: LoginMethod;
  loginBodyTemplate: string;
  loginHeadersTemplate: string;
  loginTokenPath: string;
  loginRefreshPath: string;
}

export type WorkspaceView = 'all' | 'favorites' | 'history' | 'trash';

export const ENVIRONMENT_LABELS: Record<TokenEnvironment, string> = {
  local: 'Local',
  dev: 'Dev',
  staging: 'Staging',
  prod: 'Prod',
  other: 'Other',
};

export const AUTH_TYPE_LABELS: Record<TokenAuthType, string> = {
  bearer_jwt: 'Bearer JWT',
  api_key: 'API Key',
  refresh_token: 'Refresh Token',
  oauth: 'OAuth Token',
  db_credential: 'DB Credential',
  basic_auth: 'Basic Auth',
  custom: 'Custom',
};

export const PROJECT_SUGGESTIONS = [
  'Spring Boot',
  'Postman',
  'DBeaver',
  'Keycloak',
  'Auth Service',
  'Payment API',
  'Gateway',
];

export const HISTORY_ACTION_LABELS: Record<HistoryAction, string> = {
  created: 'Created',
  updated: 'Updated details',
  token_replaced: 'Token replaced',
  restored_version: 'Version restored',
  trashed: 'Moved to Trash',
  restored: 'Restored from Trash',
  deleted_forever: 'Deleted forever',
  imported: 'Imported from notes',
};
