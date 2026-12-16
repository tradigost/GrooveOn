import test from 'node:test';
import assert from 'node:assert/strict';
import { extractInviteCodeFromUrl, resolvePublicAppOrigin } from './mobileLinks';

test('extractInviteCodeFromUrl parses web query, web path, and native deep links', () => {
  assert.equal(
    extractInviteCodeFromUrl('https://grooveon.app/?join=shn-7k4m'),
    'SHN-7K4M',
  );
  assert.equal(
    extractInviteCodeFromUrl('https://grooveon.app/join/shn-99ab'),
    'SHN-99AB',
  );
  assert.equal(
    extractInviteCodeFromUrl('grooveon://join/shn-4x8p'),
    'SHN-4X8P',
  );
  assert.equal(
    extractInviteCodeFromUrl('grooveon://join?code=shn-2m9q'),
    'SHN-2M9Q',
  );
  assert.equal(
    extractInviteCodeFromUrl('/?join=SHN-5R2T'),
    'SHN-5R2T',
  );
});

test('extractInviteCodeFromUrl rejects empty or invalid invite codes', () => {
  assert.equal(extractInviteCodeFromUrl(''), null);
  assert.equal(extractInviteCodeFromUrl('https://grooveon.app/?join=bad'), null);
  assert.equal(extractInviteCodeFromUrl('grooveon://stage'), null);
  assert.equal(extractInviteCodeFromUrl('not a valid url'), null);
});

test('resolvePublicAppOrigin avoids leaking native localhost origins and respects configured URL', () => {
  assert.equal(
    resolvePublicAppOrigin({
      configuredOrigin: 'https://sahne.muzisyen.com/',
      windowOrigin: 'capacitor://localhost',
      isNative: true,
    }),
    'https://sahne.muzisyen.com',
  );

  assert.equal(
    resolvePublicAppOrigin({
      windowOrigin: 'https://localhost',
      isNative: true,
    }),
    'https://grooveon.app',
  );

  assert.equal(
    resolvePublicAppOrigin({
      windowOrigin: 'capacitor://localhost',
      isNative: false,
    }),
    'https://grooveon.app',
  );

  assert.equal(
    resolvePublicAppOrigin({
      windowOrigin: 'https://sahneakisi.web.app',
      isNative: false,
    }),
    'https://sahneakisi.web.app',
  );
});
