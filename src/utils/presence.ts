import type { BandMember } from '../types';
import type { Locale } from '../i18n/types';

export const ONLINE_THRESHOLD_MS = 120_000; // 2 minutes without heartbeat -> offline

export interface MemberPresenceInfo {
  online: boolean;
  statusLabel: string;
}

export type BandMemberWithPresence = BandMember & MemberPresenceInfo;

/**
 * Evaluates whether a band member is currently online based on their presence flag
 * and last heartbeat timestamp, returning a localized accessibility label.
 */
export function computeMemberPresence(
  member: Pick<BandMember, 'isOnline' | 'lastSeenAtMs'>,
  nowMs: number,
  locale: Locale = 'tr',
): MemberPresenceInfo {
  const isEn = locale === 'en';
  const lastSeen = member.lastSeenAtMs;

  if (member.isOnline) {
    if (lastSeen === undefined || nowMs - lastSeen <= ONLINE_THRESHOLD_MS) {
      return { online: true, statusLabel: isEn ? 'Online' : 'Çevrimiçi' };
    }
  }

  if (!lastSeen || lastSeen <= 0) {
    return { online: false, statusLabel: isEn ? 'Offline' : 'Çevrimdışı' };
  }

  const diffSec = Math.max(0, Math.floor((nowMs - lastSeen) / 1000));
  if (diffSec < 60) {
    return { online: false, statusLabel: isEn ? 'Left just now' : 'Az önce ayrıldı' };
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return {
      online: false,
      statusLabel: isEn ? `${diffMin}m ago` : `${diffMin} dk önce`,
    };
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return {
      online: false,
      statusLabel: isEn ? `${diffHour}h ago` : `${diffHour} sa önce`,
    };
  }
  return { online: false, statusLabel: isEn ? 'Offline' : 'Çevrimdışı' };
}

/**
 * Summarizes band-wide presence counts and sorts members so online performers
 * and the band leader appear first for quick stage scanning.
 */
export function summarizeBandPresence(
  members: BandMember[],
  nowMs: number,
  locale: Locale = 'tr',
): {
  onlineCount: number;
  totalCount: number;
  members: BandMemberWithPresence[];
} {
  let onlineCount = 0;

  const enriched: BandMemberWithPresence[] = members.map((member) => {
    const info = computeMemberPresence(member, nowMs, locale);
    if (info.online) onlineCount += 1;
    return {
      ...member,
      online: info.online,
      statusLabel: info.statusLabel,
    };
  });

  enriched.sort((a, b) => {
    if (a.role === 'leader' && b.role !== 'leader') return -1;
    if (b.role === 'leader' && a.role !== 'leader') return 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.displayName.localeCompare(b.displayName, locale);
  });

  return {
    onlineCount,
    totalCount: members.length,
    members: enriched,
  };
}
