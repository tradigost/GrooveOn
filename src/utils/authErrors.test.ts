import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BandServiceError,
  extractFirebaseErrorCode,
  formatFirebaseAuthError,
  formatFirestoreJoinError,
  isEmbeddedInAppBrowser,
  isGenericJoinError,
} from './authErrors';

test('extractFirebaseErrorCode reads structured error codes and message codes', () => {
  assert.equal(
    extractFirebaseErrorCode({ code: 'auth/unauthorized-domain', message: 'Firebase: Error' }),
    'auth/unauthorized-domain',
  );
  assert.equal(
    extractFirebaseErrorCode(new Error('Firebase: Error (auth/popup-blocked).')),
    'auth/popup-blocked',
  );
  assert.equal(
    extractFirebaseErrorCode(new Error('Missing or insufficient permissions.')),
    'permission-denied',
  );
  assert.equal(
    extractFirebaseErrorCode({ code: '  PERMISSION-DENIED  ' }),
    'permission-denied',
  );
});

test('formatFirebaseAuthError maps common Firebase Auth codes to actionable Turkish guidance', () => {
  assert.equal(
    formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'grooveon.vercel.app'),
    '',
  );
  assert.equal(
    formatFirebaseAuthError({ code: 'auth/cancelled-popup-request' }, 'grooveon.vercel.app'),
    '',
  );

  const domainMsg = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'grooveon.vercel.app',
  );
  assert.ok(domainMsg.includes('grooveon.vercel.app'));
  assert.ok(domainMsg.includes('Authorized domains'));

  assert.ok(formatFirebaseAuthError({ code: 'auth/popup-blocked' }).includes('açılır pencere'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }).includes('sağlayıcısı'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/network-request-failed' }).includes('Ağ hatası'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/web-storage-unsupported' }).includes('depolama'));

  const fallbackWithCode = formatFirebaseAuthError({ code: 'auth/internal-error' });
  assert.ok(fallbackWithCode.includes('auth/internal-error'));
  assert.equal(formatFirebaseAuthError(new Error('Unknown')), 'Google ile giriş yapılamadı. Lütfen tekrar deneyin.');
});

test('formatFirestoreJoinError avoids leaking raw JSON and clarifies permission/network failures', () => {
  assert.equal(
    formatFirestoreJoinError(new Error('Davet kodu geçersiz veya süresi dolmuş.')),
    'Davet kodu geçersiz veya süresi dolmuş.',
  );

  const rawJsonErr = new Error(
    JSON.stringify({ error: 'Missing or insufficient permissions.', operationType: 'get' }),
  );
  const permMsg = formatFirestoreJoinError(rawJsonErr);
  assert.ok(permMsg.includes('Gruba katılma izni reddedildi'));
  assert.ok(!permMsg.includes('operationType'));

  assert.ok(
    formatFirestoreJoinError({ code: 'unavailable', message: 'offline' }).includes('Sunucuya ulaşılamadı'),
  );
});

test('isEmbeddedInAppBrowser detects WhatsApp/Instagram/Android WebViews while allowing Safari/Chrome', () => {
  assert.equal(
    isEmbeddedInAppBrowser(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 Instagram 302.0.0.0',
    ),
    true,
  );
  assert.equal(
    isEmbeddedInAppBrowser(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36',
    ),
    true,
  );
  assert.equal(
    isEmbeddedInAppBrowser(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    ),
    false,
  );
  // Native Capacitor runs intentionally allow in-app WebView
  assert.equal(
    isEmbeddedInAppBrowser(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36',
      true,
    ),
    false,
  );
});

test('formatFirebaseAuthError and formatFirestoreJoinError support English locale and BandServiceError codes', () => {
  const enDomain = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'grooveon.vercel.app',
    'en',
  );
  assert.ok(enDomain.includes('grooveon.vercel.app'));
  assert.ok(enDomain.includes('not in Firebase authorized domains'));

  assert.ok(formatFirebaseAuthError({ code: 'auth/popup-blocked' }, undefined, 'en').includes('popup'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }, undefined, 'en').includes('Google Sign-In'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/network-request-failed' }, undefined, 'en').includes('Network error'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/web-storage-unsupported' }, undefined, 'en').includes('storage/cookies'));
  assert.equal(
    formatFirebaseAuthError(new Error('Unknown'), undefined, 'en'),
    'Could not sign in with Google. Please try again.',
  );

  // BandServiceError codes translate cleanly in both TR and EN
  const invalidInviteErr = new BandServiceError('invalid_invite');
  assert.equal(invalidInviteErr.code, 'invalid_invite');
  assert.equal(formatFirestoreJoinError(invalidInviteErr, 'tr'), 'Davet kodu geçersiz veya süresi dolmuş.');
  assert.equal(formatFirestoreJoinError(invalidInviteErr, 'en'), 'Invite code is invalid or expired.');
  assert.equal(isGenericJoinError(invalidInviteErr), false);

  const notFoundErr = new BandServiceError('band_not_found');
  assert.equal(formatFirestoreJoinError(notFoundErr, 'tr'), 'Grup bulunamadı.');
  assert.equal(formatFirestoreJoinError(notFoundErr, 'en'), 'Band not found.');
  assert.equal(isGenericJoinError(notFoundErr), false);

  const signInErr = new BandServiceError('sign_in_to_join');
  assert.equal(formatFirestoreJoinError(signInErr, 'en'), 'Sign in with Google first to join a band.');

  assert.ok(
    formatFirestoreJoinError({ code: 'permission-denied' }, 'en').includes('Permission to join band was denied'),
  );
  assert.ok(
    formatFirestoreJoinError({ code: 'unavailable' }, 'en').includes('Could not reach the server'),
  );
  assert.equal(isGenericJoinError(new Error('random failure')), true);
  assert.equal(isGenericJoinError(new BandServiceError('unknown')), true);
});

