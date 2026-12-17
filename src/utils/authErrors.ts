/**
 * Pure utilities for translating Firebase Auth / Firestore errors into actionable
 * Turkish messages and detecting embedded social WebViews that block Google OAuth.
 */

export function extractFirebaseErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const rawCode = (error as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return rawCode.trim();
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

export function formatFirebaseAuthError(error: unknown, hostname?: string): string {
  const code = extractFirebaseErrorCode(error);
  const host = (hostname || '').trim() || 'bu alan adı';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return '';
  }

  if (code === 'auth/unauthorized-domain') {
    return `Bu alan adı (${host}) Firebase yetkili domain listesinde değil. Firebase Console → Authentication → Settings → Authorized domains bölümüne '${host}' adresini ekleyin.`;
  }

  if (code === 'auth/popup-blocked') {
    return 'Tarayıcı açılır pencereyi engelledi. Lütfen açılır pencereye izin verip tekrar deneyin.';
  }

  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Authentication ayarlarında Google ile giriş sağlayıcısı etkin değil.';
  }

  if (code === 'auth/network-request-failed') {
    return 'Ağ hatası oluştu. İnternet bağlantınızı kontrol edip tekrar deneyin.';
  }

  if (code === 'auth/web-storage-unsupported') {
    return 'Tarayıcı depolama/çerez izni kapalı. Gizli sekme dışında Chrome veya Safari ile tekrar deneyin.';
  }

  if (code) {
    return `Google ile giriş yapılamadı (${code}). Lütfen tekrar deneyin.`;
  }

  return 'Google ile giriş yapılamadı. Lütfen tekrar deneyin.';
}

export function formatFirestoreJoinError(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : typeof error === 'string' ? error : '';

  if (
    rawMessage.includes('Davet kodu') ||
    rawMessage.includes('Gruba katılmak') ||
    rawMessage.includes('Grup bulunamadı')
  ) {
    return rawMessage;
  }

  const code = extractFirebaseErrorCode(error);
  if (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    /permission[-_\s]?denied|missing or insufficient permissions/i.test(rawMessage)
  ) {
    return 'Gruba katılma izni reddedildi. Google hesabınızın doğrulandığından ve davet kodunun güncel olduğundan emin olun.';
  }

  if (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    code === 'auth/network-request-failed' ||
    /client is offline|network/i.test(rawMessage)
  ) {
    return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.';
  }

  return 'Gruba katılırken bir hata oluştu. Lütfen davet kodunu kontrol edip tekrar deneyin.';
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
