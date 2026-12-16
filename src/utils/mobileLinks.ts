import { DEFAULT_PUBLIC_APP_URL } from '../theme/tokens';
import { isValidInviteCode, normalizeInviteCode } from './musicTheory';

/**
 * Extracts a normalized band invite code from either a web URL
 * (`https://grooveon.app/?join=SHN-7K4M`, `/join/SHN-7K4M`) or a native
 * deep link (`grooveon://join/SHN-7K4M`, `grooveon://join?code=SHN-7K4M`).
 */
export function extractInviteCodeFromUrl(rawUrl: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();

  try {
    const parsed = new URL(trimmed, DEFAULT_PUBLIC_APP_URL);

    // Query parameter forms: ?join=CODE or ?code=CODE
    const queryCandidate =
      parsed.searchParams.get('join') || parsed.searchParams.get('code');
    if (queryCandidate) {
      const normalized = normalizeInviteCode(queryCandidate);
      return isValidInviteCode(normalized) ? normalized : null;
    }

    // Path forms:
    // - grooveon://join/SHN-7K4M -> hostname === 'join', pathname === '/SHN-7K4M'
    // - grooveon:///join/SHN-7K4M or https://grooveon.app/join/SHN-7K4M -> pathname === '/join/SHN-7K4M'
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (parsed.hostname.toLowerCase() === 'join' && segments.length >= 1) {
      const normalized = normalizeInviteCode(segments[0]);
      return isValidInviteCode(normalized) ? normalized : null;
    }

    const joinIdx = segments.findIndex((s) => s.toLowerCase() === 'join');
    if (joinIdx >= 0 && segments[joinIdx + 1]) {
      const normalized = normalizeInviteCode(segments[joinIdx + 1]);
      return isValidInviteCode(normalized) ? normalized : null;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Resolves the public shareable web origin for WhatsApp invites so native
 * Capacitor WebViews (`capacitor://localhost`, `https://localhost`) never leak
 * unreachable localhost links to bandmates.
 */
export function resolvePublicAppOrigin(params: {
  configuredOrigin?: string;
  windowOrigin?: string;
  isNative?: boolean;
}): string {
  const configured = params.configuredOrigin?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[^/\s]+/i.test(configured)) {
    return configured;
  }

  const winOrigin = params.windowOrigin?.trim().replace(/\/+$/, '');
  const isSchemeNative = Boolean(
    winOrigin && /^(capacitor|ionic|file):\/\//i.test(winOrigin),
  );
  const isLocalhostOrigin = Boolean(
    winOrigin && /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(winOrigin),
  );

  if (params.isNative || isSchemeNative || (!winOrigin && !params.isNative)) {
    if (params.isNative || isSchemeNative || isLocalhostOrigin || !winOrigin) {
      return DEFAULT_PUBLIC_APP_URL;
    }
  }

  if (winOrigin && /^https?:\/\//i.test(winOrigin)) {
    return winOrigin;
  }

  return DEFAULT_PUBLIC_APP_URL;
}
