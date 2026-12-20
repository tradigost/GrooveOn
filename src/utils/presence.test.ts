import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMemberPresence, ONLINE_THRESHOLD_MS, summarizeBandPresence } from './presence';
import type { BandMember } from '../types';

test('computeMemberPresence marks active recent heartbeat as online', () => {
  const now = 1_700_000_000_000;
  const info = computeMemberPresence({ isOnline: true, lastSeenAtMs: now - 30_000 }, now);
  assert.equal(info.online, true);
  assert.equal(info.statusLabel, 'Çevrimiçi');
});

test('computeMemberPresence marks stale heartbeat as offline with Turkish relative time', () => {
  const now = 1_700_000_000_000;
  const stale = computeMemberPresence(
    { isOnline: true, lastSeenAtMs: now - ONLINE_THRESHOLD_MS - 180_000 },
    now,
  );
  assert.equal(stale.online, false);
  assert.equal(stale.statusLabel, '5 dk önce');
});

test('computeMemberPresence handles explicit offline and missing timestamps', () => {
  const now = 1_700_000_000_000;
  assert.deepEqual(computeMemberPresence({ isOnline: false, lastSeenAtMs: now - 25_000 }, now), {
    online: false,
    statusLabel: 'Az önce ayrıldı',
  });
  assert.deepEqual(computeMemberPresence({ isOnline: false }, now), {
    online: false,
    statusLabel: 'Çevrimdışı',
  });
});

test('summarizeBandPresence counts online members and sorts leader then online first', () => {
  const now = 1_700_000_000_000;
  const members: BandMember[] = [
    {
      uid: 'm1',
      displayName: 'Zeynep',
      role: 'member',
      instrument: 'Klavye',
      inviteCode: 'SHN-1111',
      isOnline: false,
      lastSeenAtMs: now - 600_000,
    },
    {
      uid: 'm2',
      displayName: 'Bora',
      role: 'member',
      instrument: 'Davul',
      inviteCode: 'SHN-1111',
      isOnline: true,
      lastSeenAtMs: now - 10_000,
    },
    {
      uid: 'l1',
      displayName: 'Kaan',
      role: 'leader',
      instrument: 'Gitar',
      inviteCode: 'SHN-1111',
      isOnline: true,
      lastSeenAtMs: now - 5_000,
    },
  ];

  const summary = summarizeBandPresence(members, now);
  assert.equal(summary.onlineCount, 2);
  assert.equal(summary.totalCount, 3);
  assert.deepEqual(
    summary.members.map((m) => m.uid),
    ['l1', 'm2', 'm1'],
  );
});

test('computeMemberPresence respects exact ONLINE_THRESHOLD_MS boundary and hour labels', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    computeMemberPresence({ isOnline: true, lastSeenAtMs: now - ONLINE_THRESHOLD_MS }, now).online,
    true,
  );
  assert.equal(
    computeMemberPresence({ isOnline: true, lastSeenAtMs: now - ONLINE_THRESHOLD_MS - 1 }, now).online,
    false,
  );
  assert.equal(
    computeMemberPresence({ isOnline: false, lastSeenAtMs: now - 3 * 3_600_000 }, now).statusLabel,
    '3 sa önce',
  );
});

test('computeMemberPresence and summarizeBandPresence support English locale labels', () => {
  const now = 1_700_000_000_000;
  assert.deepEqual(computeMemberPresence({ isOnline: true, lastSeenAtMs: now - 15_000 }, now, 'en'), {
    online: true,
    statusLabel: 'Online',
  });
  assert.deepEqual(computeMemberPresence({ isOnline: false, lastSeenAtMs: now - 20_000 }, now, 'en'), {
    online: false,
    statusLabel: 'Left just now',
  });
  assert.deepEqual(
    computeMemberPresence({ isOnline: true, lastSeenAtMs: now - ONLINE_THRESHOLD_MS - 180_000 }, now, 'en'),
    {
      online: false,
      statusLabel: '5m ago',
    },
  );
  assert.deepEqual(
    computeMemberPresence({ isOnline: false, lastSeenAtMs: now - 3 * 3_600_000 }, now, 'en'),
    {
      online: false,
      statusLabel: '3h ago',
    },
  );
  assert.deepEqual(computeMemberPresence({ isOnline: false }, now, 'en'), {
    online: false,
    statusLabel: 'Offline',
  });

  const members: BandMember[] = [
    {
      uid: 'm1',
      displayName: 'Sam',
      role: 'member',
      instrument: 'Davul',
      inviteCode: 'SHN-1111',
      isOnline: true,
      lastSeenAtMs: now - 5_000,
    },
    {
      uid: 'm2',
      displayName: 'Alex',
      role: 'member',
      instrument: 'Bas Gitar',
      inviteCode: 'SHN-1111',
      isOnline: true,
      lastSeenAtMs: now - 5_000,
    },
  ];
  const summary = summarizeBandPresence(members, now, 'en');
  assert.equal(summary.onlineCount, 2);
  assert.equal(summary.members[0].displayName, 'Alex');
  assert.equal(summary.members[0].statusLabel, 'Online');
});

