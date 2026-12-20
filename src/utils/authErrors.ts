import type { Locale } from '../i18n/types';
import { tr } from '../i18n/tr';
import { en } from '../i18n/en';

/**
 * Pure utilities for translating Firebase Auth / Firestore errors into actionable
 * localized messages and detecting embedded social WebViews that block Google OAuth.
 */

export type BandServiceErrorCode =
  | 'not_signed_in'
  | 'sign_in_to_join'
  | 'invalid_invite'
  | 'band_not_found'
  | 'permission_denied'
  | 'network_error'
  | 'unknown';

function tAuth(
  locale: Locale,
  key: keyof typeof tr,
  params?: Record<string, string | number>,
): string {
  const dict = locale === 'en' ? en : tr;
  const template = dict[key] ?? tr[key];
  if (!params) return template;
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, token: string) =>
    Object.prototype.hasOwnProperty.call(params, token) ? String(params[token]) : match,
  );
}

export function getBandServiceErrorMessage(
  code: BandServiceErrorCode,
  locale: Locale = 'tr',
): string {
  switch (code) {
    case 'not_signed_in':
      return tAuth(locale, 'errors.notSignedIn');
    case 'sign_in_to_join':
      return tAuth(locale, 'errors.signInToJoin');
    case 'invalid_invite':
      return tAuth(locale, 'errors.invalidInvite');
    case 'band_not_found':
      return tAuth(locale, 'errors.bandNotFound');
    case 'permission_denied':
      return tAuth(locale, 'errors.joinPermissionDenied');
    case 'network_error':
      return tAuth(locale, 'errors.joinNetworkError');
    default:
      return tAuth(locale, 'errors.joinGeneric');
  }
}

export class BandServiceError extends Error {
  readonly code: BandServiceErrorCode;

  constructor(code: BandServiceErrorCode, message?: string) {
    super(message ?? getBandServiceErrorMessage(code, 'tr'));
    this.name = 'BandServiceError';
    this.code = code;
  }
}

export function extractFirebaseErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const rawCode = (error as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return rawCode.trim().toLowerCase();
    }
  }

  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const parenMatch = msg.match(/\(((?:auth|firestore)\/[a-z0-9-]+|permission-denied)\)/i);
  if (parenMatch?.[1]) {
    return parenMatch[1].toLowerCase();
  }

  const bareAuthMatch = msg.match(/\b((?:auth|firestore)\/[a-z0-9-]+)\b/i);
  if (bareAuthMatch?.[1]) {
    return bareAuthMatch[1].toLowerCase();
  }

  if (/permission[-_\s]?denied|missing or insufficient permissions/i.test(msg)) {
    return 'permission-denied';
  }

  if (/unavailable|client is offline|network-request-failed/i.test(msg)) {
    return msg.toLowerCase().includes('network-request-failed') ? 'auth/network-request-failed' : 'unavailable';
  }

  return '';
}

export function classifyFirestoreJoinErrorCode(error: unknown): BandServiceErrorCode {
  if (error instanceof BandServiceError) {
    return error.code;
  }

  const rawMessage = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const code = extractFirebaseErrorCode(error);

  if (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    /permission[-_\s]?denied|missing or insufficient permissions/i.test(rawMessage)
  ) {
    return 'permission_denied';
  }

  if (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    code === 'auth/network-request-failed' ||
    /client is offline|network/i.test(rawMessage)
  ) {
    return 'network_error';
  }

  return 'unknown';
}

export function isGenericJoinError(error: unknown): boolean {
  return classifyFirestoreJoinErrorCode(error) === 'unknown';
}

export function formatFirebaseAuthError(
  error: unknown,
  hostname?: string,
  locale: Locale = 'tr',
): string {
  const code = extractFirebaseErrorCode(error);
  const host = (hostname || '').trim() || tAuth(locale, 'auth.thisDomain');

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return '';
  }

  if (code === 'auth/unauthorized-domain') {
    return tAuth(locale, 'auth.unauthorizedDomain', { host });
  }

  if (code === 'auth/popup-blocked') {
    return tAuth(locale, 'auth.popupBlocked');
  }

  if (code === 'auth/operation-not-allowed') {
    return tAuth(locale, 'auth.operationNotAllowed');
  }

  if (code === 'auth/network-request-failed') {
    return tAuth(locale, 'auth.networkError');
  }

  if (code === 'auth/web-storage-unsupported') {
    return tAuth(locale, 'auth.webStorageUnsupported');
  }

  if (code) {
    return tAuth(locale, 'auth.genericWithCode', { code });
  }

  return tAuth(locale, 'auth.generic');
}

export function formatFirestoreJoinError(error: unknown, locale: Locale = 'tr'): string {
  if (error instanceof BandServiceError) {
    return getBandServiceErrorMessage(error.code, locale);
  }

  const rawMessage = error instanceof Error ? error.message : typeof error === 'string' ? error : '';

  const classified = classifyFirestoreJoinErrorCode(error);
  if (classified !== 'unknown') {
    return getBandServiceErrorMessage(classified, locale);
  }

  // Backward-compatible passthrough for legacy plain Error messages in Turkish
  if (
    locale === 'tr' &&
    (rawMessage.includes('Davet kodu') ||
      rawMessage.includes('Gruba katılmak') ||
      rawMessage.includes('Grup bulunamadı'))
  ) {
    return rawMessage;
  }

  return getBandServiceErrorMessage('unknown', locale);
}

export function isEmbeddedInAppBrowser(userAgent?: string, isNativeCapacitor = false): boolean {
  if (isNativeCapacitor) return false;
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string'
      ? navigator.userAgent
      : '');
  if (!ua) return false;

  if (/Instagram|FBAN|FBAV|Line\/|MicroMessenger|Twitter/i.test(ua)) {
    return true;
  }

  // Android embedded WebView includes "; wv)"
  if (/\bAndroid\b/i.test(ua) && /;\s*wv\)/i.test(ua)) {
    return true;
  }

  return false;
}
