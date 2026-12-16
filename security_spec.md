# Security Specification — SahneAkışı Firestore Rules

## 1. Data Invariants
1. **Master Gate (Band Membership)**: Every song (`/bands/{bandId}/songs`), setlist (`/bands/{bandId}/setlists`), and member record (`/bands/{bandId}/members`) belongs strictly to its parent `/bands/{bandId}`. Only the band leader or an active member document at `/bands/{bandId}/members/{request.auth.uid}` can read them. Removing a member immediately revokes access.
2. **Single-Leader Control**: Only the band's `leaderId` can update `liveState`, `activeSetlistId`, `inviteCode`, `name`, or create/update/delete repertoire songs and concert setlists.
3. **Invite-Verified Join**: A signed-in, email-verified user can create their own `/bands/{bandId}/members/{uid}` document ONLY with `role == 'member'` and ONLY when `incoming().inviteCode` matches the parent band's active `inviteCode`. Self-escalation to `role == 'leader'` is impossible.
4. **No Blanket Reads or Invite Scraping**: `/invites/{inviteCode}` permits exact `get` by verified signed-in users and strictly denies `list`. `/bands` only allows `list` where `resource.data.leaderId == request.auth.uid`.
5. **PII Isolation**: `/users/{userId}` is strictly readable and writable only by `request.auth.uid == userId`; `list` is denied.
6. **Strict Schema & Immutability**: Every write validates field allowlists (`hasAll`/`hasOnly`), string length bounds, ID regex (`^[a-zA-Z0-9_-]+$`), server timestamps (`request.time`), and immutable ownership fields (`leaderId`, `createdBy`, `createdAt`).

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing (Band Create)**: Creating `/bands/b1` with `leaderId: "victim-uid"` != `request.auth.uid`.
2. **Self-Assigned Leader Role (Member Create)**: Joining `/bands/b1/members/{uid}` with `role: "leader"`.
3. **Invalid Invite Code (Member Create)**: Joining `/bands/b1/members/{uid}` with wrong `inviteCode: "WRONG-00"`.
4. **Role Escalation (Member Update)**: Member updating own member doc with `{ role: "leader", updatedAt: serverTimestamp() }`.
5. **Shadow Field Injection (Song Create)**: Creating song with extra ghost field `isOfficial: true`.
6. **Value Poisoning (LiveState Update)**: Updating `liveState.scrollSpeed` to `"fast"` (string instead of number) or `liveState.activeCue` to 500 chars.
7. **Member Hijacking Live Stage**: Non-leader band member attempting to update `/bands/b1` `liveState.currentSongId`.
8. **Member Editing Repertoire**: Non-leader attempting to create or delete `/bands/b1/songs/s1`.
9. **Invite Scraping (`list`)**: Authenticated user calling `getDocs(collection(db, 'invites'))`.
10. **PII Cross-Read**: User B attempting `getDoc(doc(db, 'users', 'userA'))`.
11. **ID Poisoning**: Creating `/bands/../../etc/passwd` or 200-char song ID.
12. **Timestamp Forgery**: Creating a song with client-provided `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
