# CARL GPT Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}/...` belongs strictly to `userId`. Only the matching authenticated user (`request.auth.uid == userId`) or a verified administrator may read it.
2. **No Self-Assigned Privileges**: A user registering at `/users/{userId}` can ONLY set `role: "user"` and can NEVER update `role`, `userId`, or `createdAt`.
3. **Server-Authoritative Subscriptions**: Subscription plans, Stripe customer IDs, and active entitlements are verified on the backend via Stripe API / signed webhook records and are NOT writable from the client SDK.
4. **Master Gate Sync**: Every message in `/users/{userId}/conversations/{conversationId}/messages/{messageId}` requires the parent conversation document to exist and belong to `userId`.
5. **Verified Admin Email Check**: Admin rules require BOTH `request.auth.token.email == 'stevenevel003@gmail.com'` AND `request.auth.token.email_verified == true` (or membership in `/admins/{uid}`).
6. **Temporal Integrity**: All `createdAt` fields must equal `request.time` on creation and remain immutable on update; `updatedAt` must equal `request.time` on every write.
7. **ID Poisoning & Payload Bounds**: Every document path ID must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters. All strings and arrays have explicit upper bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-user profile read**: User B attempts `get /users/userA`.
2. **Role escalation on create**: User A creates `/users/userA` with `{ role: "admin" }`.
3. **Role escalation on update**: User A updates `/users/userA` with `{ role: "admin" }`.
4. **Shadow field injection**: User A creates `/users/userA` with extra field `{ isSubscribed: true }`.
5. **Cross-user conversation listing**: User B runs `list /users/userA/conversations`.
6. **Orphaned message create**: User A creates a message inside a non-existent `conversationId`.
7. **Identity spoofing on message**: User A creates a message with `userId: "userB"`.
8. **Immutable field tampering**: User A updates a conversation attempting to change `createdAt` or `userId`.
9. **Path ID poisoning**: User A creates a conversation with a 200-char ID or invalid characters (`../bad`).
10. **Unbounded content DoS**: User A creates a message with `content` exceeding 100,000 characters or `attachments` array with 25 elements.
11. **Timestamp spoofing**: User A creates a conversation with a backdated `createdAt` timestamp instead of `serverTimestamp()`.
12. **Unverified email admin spoof**: Attacker with `email: "stevenevel003@gmail.com"` and `email_verified: false` attempts to list `/users`.
