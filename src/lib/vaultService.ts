import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  HistoryAction,
  ThemeMode,
  TokenEntry,
  TokenFormInput,
  TokenHistory,
  UserProfile,
} from '../types/token';
import { clampStr, generateSafeId, LIMITS, sanitizeTags } from './validation';
import { decodeJwt, ParsedNoteCandidate } from './jwt';

function parseDateTimeLocalToTimestamp(isoLocal: string): Timestamp | null {
  if (!isoLocal.trim()) return null;
  const date = new Date(isoLocal);
  if (Number.isNaN(date.getTime())) return null;
  return Timestamp.fromDate(date);
}

export async function ensureUserProfile(user: User, preferredTheme: ThemeMode): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        displayName: clampStr(user.displayName || 'Developer', LIMITS.displayNameMax),
        email: clampStr(user.email || '', LIMITS.emailMax),
        photoURL: clampStr(user.photoURL || '', LIMITS.photoURLMax),
        theme: preferredTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return {
        uid: payload.uid,
        displayName: payload.displayName,
        email: payload.email,
        photoURL: payload.photoURL,
        theme: payload.theme,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
    }

    const existing = snap.data() as UserProfile;
    const nextDisplayName = clampStr(user.displayName || existing.displayName || 'Developer', LIMITS.displayNameMax);
    const nextEmail = clampStr(user.email || existing.email || '', LIMITS.emailMax);
    const nextPhoto = clampStr(user.photoURL || existing.photoURL || '', LIMITS.photoURLMax);

    if (
      nextDisplayName !== existing.displayName ||
      nextEmail !== existing.email ||
      nextPhoto !== existing.photoURL
    ) {
      await updateDoc(ref, {
        displayName: nextDisplayName,
        email: nextEmail,
        photoURL: nextPhoto,
        updatedAt: serverTimestamp(),
      });
    }
    return existing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserTheme(uid: string, theme: ThemeMode): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function buildTokenPayload(
  uid: string,
  tokenId: string,
  input: TokenFormInput,
  version: number,
  isNew: boolean,
  existing?: TokenEntry
) {
  const safeTags = sanitizeTags(input.tags);
  const safeName = clampStr(input.name.trim(), LIMITS.nameMax);
  const safeProject = clampStr(input.project.trim(), LIMITS.projectMax);
  const safeHeaderName = clampStr(input.headerName.trim(), LIMITS.headerNameMax);
  // Save token value verbatim (never silently strip characters the dev entered)
  const exactValue = clampStr(input.value, LIMITS.valueMax);
  const safeEndpoint = clampStr(input.endpoint.trim(), LIMITS.endpointMax);
  const safeAccount = clampStr(input.accountLabel.trim(), LIMITS.accountLabelMax);
  const safeRoles = clampStr(input.roles.trim(), LIMITS.rolesMax);
  const safeNotes = clampStr(input.notes, LIMITS.notesMax);
  const safeSub = clampStr(input.jwtSubject.trim(), LIMITS.jwtSubjectMax);
  const safeIss = clampStr(input.jwtIssuer.trim(), LIMITS.jwtIssuerMax);

  const safeLoginUrl = clampStr(input.loginUrl.trim(), LIMITS.loginUrlMax);
  const safeLoginMethod = input.loginMethod || 'POST';
  const safeLoginBody = clampStr(input.loginBodyTemplate, LIMITS.loginBodyMax);
  const safeLoginHeaders = clampStr(input.loginHeadersTemplate, LIMITS.loginHeadersMax);
  const safeLoginTokenPath = clampStr(input.loginTokenPath.trim(), LIMITS.loginPathMax);
  const safeLoginRefreshPath = clampStr(input.loginRefreshPath.trim(), LIMITS.loginPathMax);

  const expiresAt = parseDateTimeLocalToTimestamp(input.expiresAtISO);
  const issuedAt = parseDateTimeLocalToTimestamp(input.issuedAtISO);

  if (isNew) {
    return {
      id: tokenId,
      ownerId: uid,
      name: safeName,
      project: safeProject,
      environment: input.environment,
      authType: input.authType,
      headerName: safeHeaderName,
      value: exactValue,
      endpoint: safeEndpoint,
      accountLabel: safeAccount,
      roles: safeRoles,
      notes: safeNotes,
      tags: safeTags,
      isFavorite: input.isFavorite,
      isPinned: input.isPinned,
      isDeleted: false,
      deletedAt: null,
      expiresAt,
      issuedAt,
      jwtSubject: safeSub,
      jwtIssuer: safeIss,
      loginUrl: safeLoginUrl,
      loginMethod: safeLoginMethod,
      loginBodyTemplate: safeLoginBody,
      loginHeadersTemplate: safeLoginHeaders,
      loginTokenPath: safeLoginTokenPath,
      loginRefreshPath: safeLoginRefreshPath,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  return {
    id: existing!.id,
    ownerId: uid,
    name: safeName,
    project: safeProject,
    environment: input.environment,
    authType: input.authType,
    headerName: safeHeaderName,
    value: exactValue,
    endpoint: safeEndpoint,
    accountLabel: safeAccount,
    roles: safeRoles,
    notes: safeNotes,
    tags: safeTags,
    isFavorite: input.isFavorite,
    isPinned: input.isPinned,
    isDeleted: false,
    deletedAt: null,
    expiresAt,
    issuedAt,
    jwtSubject: safeSub,
    jwtIssuer: safeIss,
    loginUrl: safeLoginUrl,
    loginMethod: safeLoginMethod,
    loginBodyTemplate: safeLoginBody,
    loginHeadersTemplate: safeLoginHeaders,
    loginTokenPath: safeLoginTokenPath,
    loginRefreshPath: safeLoginRefreshPath,
    version,
    createdAt: existing!.createdAt,
    updatedAt: serverTimestamp(),
  };
}

function buildHistoryDoc(
  uid: string,
  historyId: string,
  params: {
    tokenId: string;
    tokenName: string;
    project: string;
    environment: TokenEntry['environment'];
    action: HistoryAction;
    summary: string;
    previousValue: string;
    newValue: string;
    version: number;
  }
) {
  return {
    id: historyId,
    ownerId: uid,
    tokenId: params.tokenId,
    tokenName: clampStr(params.tokenName.trim() || 'Untitled token', LIMITS.nameMax),
    project: clampStr(params.project.trim(), LIMITS.projectMax),
    environment: params.environment,
    action: params.action,
    summary: clampStr(params.summary, LIMITS.summaryMax),
    previousValue: clampStr(params.previousValue, LIMITS.valueMax),
    newValue: clampStr(params.newValue, LIMITS.valueMax),
    version: Math.min(LIMITS.versionMax, Math.max(1, params.version)),
    createdAt: serverTimestamp(),
  };
}

export async function createTokenEntry(
  uid: string,
  input: TokenFormInput,
  action: 'created' | 'imported' = 'created'
): Promise<string> {
  const tokenId = generateSafeId('tok');
  const historyId = generateSafeId('hist');
  const tokenRef = doc(db, 'users', uid, 'tokens', tokenId);
  const historyRef = doc(db, 'users', uid, 'history', historyId);
  const batch = writeBatch(db);

  batch.set(tokenRef, buildTokenPayload(uid, tokenId, input, 1, true));
  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId,
      tokenName: input.name,
      project: input.project,
      environment: input.environment,
      action,
      summary:
        action === 'imported'
          ? `Imported "${input.name.trim()}" from notepad.`
          : `Saved "${input.name.trim()}" (${input.environment}).`,
      previousValue: '',
      newValue: input.value,
      version: 1,
    })
  );

  try {
    await batch.commit();
    return tokenId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/tokens/${tokenId}`);
  }
}

export async function updateTokenEntry(
  uid: string,
  existing: TokenEntry,
  input: TokenFormInput
): Promise<void> {
  const valueChanged = input.value !== existing.value;
  const nextVersion = valueChanged ? Math.min(LIMITS.versionMax, existing.version + 1) : existing.version;
  const tokenRef = doc(db, 'users', uid, 'tokens', existing.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'users', uid, 'history', historyId);

  const changedFields: string[] = [];
  if (input.name.trim() !== existing.name) changedFields.push('name');
  if (input.project.trim() !== existing.project) changedFields.push('project');
  if (input.environment !== existing.environment) changedFields.push('environment');
  if (input.authType !== existing.authType) changedFields.push('type');
  if (input.endpoint.trim() !== existing.endpoint) changedFields.push('endpoint');
  if (input.accountLabel.trim() !== existing.accountLabel) changedFields.push('account');
  if (input.notes !== existing.notes) changedFields.push('notes');
  if (input.roles.trim() !== existing.roles) changedFields.push('roles');

  const summary = valueChanged
    ? `Replaced token value (v${existing.version} → v${nextVersion}).${changedFields.length ? ` Also updated ${changedFields.join(', ')}.` : ''}`
    : changedFields.length
      ? `Updated ${changedFields.join(', ')}.`
      : 'Saved token metadata.';

  const batch = writeBatch(db);
  batch.update(tokenRef, buildTokenPayload(uid, existing.id, input, nextVersion, false, existing));
  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId: existing.id,
      tokenName: input.name,
      project: input.project,
      environment: input.environment,
      action: valueChanged ? 'token_replaced' : 'updated',
      summary,
      previousValue: valueChanged ? existing.value : '',
      newValue: valueChanged ? input.value : '',
      version: nextVersion,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/tokens/${existing.id}`);
  }
}

export async function restoreTokenVersion(
  uid: string,
  existing: TokenEntry,
  restoredValue: string,
  fromVersion: number
): Promise<void> {
  const nextVersion = Math.min(LIMITS.versionMax, existing.version + 1);
  const decoded = decodeJwt(restoredValue);
  const tokenRef = doc(db, 'users', uid, 'tokens', existing.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'users', uid, 'history', historyId);

  const batch = writeBatch(db);
  batch.update(tokenRef, {
    value: clampStr(restoredValue, LIMITS.valueMax),
    expiresAt: decoded?.expiresAt ? Timestamp.fromDate(decoded.expiresAt) : existing.expiresAt,
    issuedAt: decoded?.issuedAt ? Timestamp.fromDate(decoded.issuedAt) : existing.issuedAt,
    jwtSubject: decoded ? clampStr(decoded.subject, LIMITS.jwtSubjectMax) : existing.jwtSubject,
    jwtIssuer: decoded ? clampStr(decoded.issuer, LIMITS.jwtIssuerMax) : existing.jwtIssuer,
    version: nextVersion,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId: existing.id,
      tokenName: existing.name,
      project: existing.project,
      environment: existing.environment,
      action: 'restored_version',
      summary: `Restored token value from version v${fromVersion} as v${nextVersion}.`,
      previousValue: existing.value,
      newValue: restoredValue,
      version: nextVersion,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/tokens/${existing.id}`);
  }
}

export async function toggleTokenFavorite(uid: string, token: TokenEntry): Promise<void> {
  const path = `users/${uid}/tokens/${token.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tokens', token.id), {
      isFavorite: !token.isFavorite,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTokenPin(uid: string, token: TokenEntry): Promise<boolean> {
  const nextPinned = !token.isPinned;
  const path = `users/${uid}/tokens/${token.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tokens', token.id), {
      isPinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
    return nextPinned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function replaceTokenFromRefresh(
  uid: string,
  existing: TokenEntry,
  newValue: string,
  sourceNote?: string
): Promise<number> {
  const exactValue = clampStr(newValue, LIMITS.valueMax);
  const nextVersion = Math.min(LIMITS.versionMax, existing.version + 1);
  const decoded = decodeJwt(exactValue);
  const tokenRef = doc(db, 'users', uid, 'tokens', existing.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'users', uid, 'history', historyId);

  const batch = writeBatch(db);
  batch.update(tokenRef, {
    value: exactValue,
    expiresAt: decoded?.expiresAt ? Timestamp.fromDate(decoded.expiresAt) : existing.expiresAt,
    issuedAt: decoded?.issuedAt ? Timestamp.fromDate(decoded.issuedAt) : existing.issuedAt,
    jwtSubject: decoded ? clampStr(decoded.subject, LIMITS.jwtSubjectMax) : existing.jwtSubject,
    jwtIssuer: decoded ? clampStr(decoded.issuer, LIMITS.jwtIssuerMax) : existing.jwtIssuer,
    roles: decoded?.roles ? clampStr(decoded.roles, LIMITS.rolesMax) : existing.roles,
    accountLabel: decoded?.accountLabel
      ? clampStr(decoded.accountLabel, LIMITS.accountLabelMax)
      : existing.accountLabel,
    version: nextVersion,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId: existing.id,
      tokenName: existing.name,
      project: existing.project,
      environment: existing.environment,
      action: 'token_replaced',
      summary: sourceNote
        ? `Refreshed via login template (v${existing.version} → v${nextVersion}). ${sourceNote}`
        : `Refreshed via login template (v${existing.version} → v${nextVersion}).`,
      previousValue: existing.value,
      newValue: exactValue,
      version: nextVersion,
    })
  );

  try {
    await batch.commit();
    return nextVersion;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/tokens/${existing.id}`);
  }
}

export async function moveTokenToTrash(uid: string, token: TokenEntry): Promise<void> {
  const tokenRef = doc(db, 'users', uid, 'tokens', token.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'users', uid, 'history', historyId);

  const batch = writeBatch(db);
  batch.update(tokenRef, {
    isDeleted: true,
    deletedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId: token.id,
      tokenName: token.name,
      project: token.project,
      environment: token.environment,
      action: 'trashed',
      summary: `Moved "${token.name}" to Trash. You can restore it anytime.`,
      previousValue: token.value,
      newValue: '',
      version: token.version,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/tokens/${token.id}`);
  }
}

export async function restoreTokenFromTrash(uid: string, token: TokenEntry): Promise<void> {
  const tokenRef = doc(db, 'users', uid, 'tokens', token.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'users', uid, 'history', historyId);

  const batch = writeBatch(db);
  batch.update(tokenRef, {
    isDeleted: false,
    deletedAt: null,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId: token.id,
      tokenName: token.name,
      project: token.project,
      environment: token.environment,
      action: 'restored',
      summary: `Restored "${token.name}" from Trash back to the vault.`,
      previousValue: '',
      newValue: token.value,
      version: token.version,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/tokens/${token.id}`);
  }
}

export async function permanentlyDeleteToken(uid: string, token: TokenEntry): Promise<void> {
  const tokenRef = doc(db, 'users', uid, 'tokens', token.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'users', uid, 'history', historyId);

  const batch = writeBatch(db);
  batch.delete(tokenRef);
  batch.set(
    historyRef,
    buildHistoryDoc(uid, historyId, {
      tokenId: token.id,
      tokenName: token.name,
      project: token.project,
      environment: token.environment,
      action: 'deleted_forever',
      summary: `Permanently deleted "${token.name}" from Trash.`,
      previousValue: '',
      newValue: '',
      version: token.version,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/tokens/${token.id}`);
  }
}

export async function emptyTrashTokens(uid: string, trashedTokens: TokenEntry[]): Promise<void> {
  if (trashedTokens.length === 0) return;
  const chunkSize = 200; // 2 ops per token -> <= 400 ops per batch (< 500 Firestore limit)
  for (let i = 0; i < trashedTokens.length; i += chunkSize) {
    const slice = trashedTokens.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const token of slice) {
      const tokenRef = doc(db, 'users', uid, 'tokens', token.id);
      const historyId = generateSafeId('hist');
      const historyRef = doc(db, 'users', uid, 'history', historyId);
      batch.delete(tokenRef);
      batch.set(
        historyRef,
        buildHistoryDoc(uid, historyId, {
          tokenId: token.id,
          tokenName: token.name,
          project: token.project,
          environment: token.environment,
          action: 'deleted_forever',
          summary: `Permanently deleted "${token.name}" while emptying Trash.`,
          previousValue: '',
          newValue: '',
          version: token.version,
        })
      );
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/tokens`);
    }
  }
}

export async function deleteHistoryRecord(uid: string, item: TokenHistory): Promise<void> {
  const path = `users/${uid}/history/${item.id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'history', item.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importParsedNotes(uid: string, candidates: ParsedNoteCandidate[]): Promise<number> {
  if (candidates.length === 0) return 0;
  const batch = writeBatch(db);
  const limited = candidates.slice(0, 100);

  for (const item of limited) {
    const tokenId = generateSafeId('tok');
    const historyId = generateSafeId('hist');
    const tokenRef = doc(db, 'users', uid, 'tokens', tokenId);
    const historyRef = doc(db, 'users', uid, 'history', historyId);

    const headerName =
      item.authType === 'api_key' ? 'X-API-Key' : item.authType === 'db_credential' ? '' : 'Authorization';

    batch.set(tokenRef, {
      id: tokenId,
      ownerId: uid,
      name: clampStr(item.name.trim() || 'Imported token', LIMITS.nameMax),
      project: clampStr(item.project.trim(), LIMITS.projectMax),
      environment: item.environment,
      authType: item.authType,
      headerName,
      value: clampStr(item.value, LIMITS.valueMax),
      endpoint: '',
      accountLabel: clampStr(item.accountLabel, LIMITS.accountLabelMax),
      roles: clampStr(item.roles, LIMITS.rolesMax),
      notes: '',
      tags: ['imported'],
      isFavorite: false,
      isDeleted: false,
      deletedAt: null,
      expiresAt: item.expiresAt ? Timestamp.fromDate(item.expiresAt) : null,
      issuedAt: item.issuedAt ? Timestamp.fromDate(item.issuedAt) : null,
      jwtSubject: clampStr(item.jwtSubject, LIMITS.jwtSubjectMax),
      jwtIssuer: clampStr(item.jwtIssuer, LIMITS.jwtIssuerMax),
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(
      historyRef,
      buildHistoryDoc(uid, historyId, {
        tokenId,
        tokenName: item.name,
        project: item.project,
        environment: item.environment,
        action: 'imported',
        summary: `Imported "${item.name.trim()}" from notepad paste.`,
        previousValue: '',
        newValue: item.value,
        version: 1,
      })
    );
  }

  try {
    await batch.commit();
    return limited.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/tokens`);
  }
}

export { collection };
