import type { BandMember } from '../types';

export const ONLINE_THRESHOLD_MS = 120_000; // 2 minutes without heartbeat -> offline

export interface MemberPresenceInfo {
  online: boolean;
  statusLabel: string;
}

export type BandMemberWithPresence = BandMember & MemberPresenceInfo;

/**
 * Evaluates whether a band member is currently online based on their presence flag
 * and last heartbeat timestamp, returning an explicit Turkish accessibility label.
 */
export function computeMemberPresence(
  member: Pick<BandMember, 'isOnline' | 'lastSeenAtMs'>,
  nowMs: number,
): MemberPresenceInfo {
  const lastSeen = member.lastSeenAtMs;

  if (member.isOnline) {
    if (lastSeen === undefined || nowMs - lastSeen <= ONLINE_THRESHOLD_MS) {
      return { online: true, statusLabel: 'Çevrimiçi' };
    }
  }

  if (!lastSeen || lastSeen <= 0) {
    return { online: false, statusLabel: 'Çevrimdışı' };
  }

  const diffSec = Math.max(0, Math.floor((nowMs - lastSeen) / 1000));
  if (diffSec < 60) {
    return { online: false, statusLabel: 'Az önce ayrıldı' };
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return { online: false, statusLabel: `${diffMin} dk önce` };
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return { online: false, statusLabel: `${diffHour} sa önce` };
  }
  return { online: false, statusLabel: 'Çevrimdışı' };
}

/**
 * Summarizes band-wide presence counts and sorts members so online performers
 * and the band leader appear first for quick stage scanning.
 */
export function summarizeBandPresence(
  members: BandMember[],
  nowMs: number,
): {
  onlineCount: number;
  totalCount: number;
  members: BandMemberWithPresence[];
} {
  let onlineCount = 0;

  const enriched: BandMemberWithPresence[] = members.map((member) => {
    const info = computeMemberPresence(member, nowMs);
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
    return a.displayName.localeCompare(b.displayName, 'tr');
  });

  return {
    onlineCount,
    totalCount: members.length,
    members: enriched,
  };
}
