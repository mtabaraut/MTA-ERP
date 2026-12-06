# Implementation Tasks: Firebase & Cloudinary Sync Repair

## Task 1: Add backend `staffLogin` Cloud Function (custom token for staff)

**Priority**: high
**Parent AC**: AC-1
**Status**: pending

The backend `functions/index.js` gains a `staffLogin` onCall function that:
- Accepts `{ identifier, password }`.
- Looks up the `users/{uid}` doc by `loginId` (or teacher email / clerk email).
- Verifies `verifier(password, salt)` matches the stored `verifier`.
- Ensures a Firebase Auth user exists for that `uid` (create if missing, with a
  random disabled password; we use custom tokens so the password is irrelevant).
- Sets custom claims: `role`, `userId`, `profileId`, `clerkPermissions` (if
  clerk), `studentId` (if student).
- Returns `{ token }` via `getAuth().createCustomToken(uid, claims)`.
- Throws `unauthenticated` / `permission-denied` on failure.

Test Requirements:
- TR-1.1 (rule): `staffLogin` with valid staff credentials returns a custom
  token whose decoded claims include the correct `role` and `profileId`.
- TR-1.2 (rule): `staffLogin` with wrong password throws `unauthenticated`.
- TR-1.3 (rule): `staffLogin` does not expose the stored `verifier` or `salt`
  in the response or logs.

---

## Task 2: Frontend staff login signs in with Firebase custom token

**Priority**: high
**Parent AC**: AC-1
**Status**: pending

Modify `authService.login`:
- For staff (admin/teacher/clerk): call the `staffLogin` Cloud Function; on
  success call `signInWithCustomToken(auth, token)` so `auth.currentUser.uid`
  matches the `users` doc.
- Keep the local `verifier` check as the credential gate (or let the backend do
  it — backend does it).
- For students: sign in via `signInWithEmailAndPassword(auth, authEmail,
  password)` as the authoritative check; local verifier is fallback only when
  Firebase is unconfigured.
- Ensure the Admin/Clerk stays signed in (their own Firebase Auth session)
  after registering a student.

Test Requirements:
- TR-2.1 (rule): After staff login, `getFirebaseAuth().currentUser` is non-null
  and `uid` equals the session user id.
- TR-2.2 (rule): Student login calls Firebase Auth email/password and succeeds
  for a provisioned student.

---

## Task 3: Wire student registration to `provisionStudentAccount`

**Priority**: high
**Parent AC**: AC-2
**Status**: pending

Modify `registerPerson` in `adminService.js`:
- After creating the in-memory student profile (name, class, mobile), call the
  backend `provisionStudentAccount` Cloud Function with the profile fields and
  an `idempotencyKey`.
- Use the returned `authUid`, `studentId`, `accountStatus`, and
  `temporaryPassword` to populate the profile and user record (instead of the
  fake `fb-stu-*` UID and locally-generated password).
- If the Cloud Function fails, throw so no success message is shown.
- Keep the local `account()` user record in sync with the backend-issued
  `authUid` and `studentId`.

Test Requirements:
- TR-3.1 (rule): A newly registered student's `authUid` equals a real Firebase
  Auth uid (not `fb-stu-*`).
- TR-3.2 (rule): Re-registering with the same `idempotencyKey` returns
  `alreadyProvisioned: true` and does not create a duplicate.
- TR-3.3 (rule): If `provisionStudentAccount` throws, `registerPerson` throws
  and no success UI is shown.

---

## Task 4: Hydrate all portals from Firestore on mount + real-time listener

**Priority**: high
**Parent AC**: AC-3, AC-4
**Status**: pending

- `useClerkWorkspace` and `useStudentWorkspace`: call
  `hydrateDatabaseFromFirestore()` on mount (like Admin and Teacher already
  do).
- Add a workspace-level real-time subscription: subscribe to the
  `workspaces/{SCHOOL_WORKSPACE_ID}` doc and key collections. On snapshot,
  update localStorage and dispatch `CHANGE_EVENT` so all portals re-render.
- Ensure unsubscription on unmount/logout.

Test Requirements:
- TR-4.1 (rule): Clerk portal loads data from Firestore on mount (not stale
  localStorage) when Firebase is configured.
- TR-4.2 (rule): A change made on another device appears in the Clerk/Student
  portal within the Firestore snapshot latency without manual refresh.
- TR-4.3 (rule): Listeners are cleaned up on unmount (no duplicate
  subscriptions).

---

## Task 5: `transaction()` re-hydrates from Firestore before mutating

**Priority**: high
**Parent AC**: AC-6
**Status**: pending

Modify `transaction()` in `database.js`:
- When Firebase is configured, re-hydrate from Firestore (`loadWorkspaceFromFirestore`)
  before running the operation, instead of trusting the cached localStorage
  copy.
- Continue to diff-sync the resulting `db` back to Firestore.
- Keep the `withStoreLock` to prevent concurrent local mutations.

Test Requirements:
- TR-5.1 (rule): A `transaction` reads data written by another device between
  transactions (no stale overwrite).
- TR-5.2 (rule): The diff-sync still only sends changed documents.

---

## Task 6: Student password change propagates via Firebase Auth

**Priority**: medium
**Parent AC**: AC-5
**Status**: pending

`authService.changePassword` already updates Firebase Auth for students.
Ensure:
- The Firebase Auth password update runs before the local `verifier` update.
- If Firebase Auth update fails, the local change is not committed (throw).
- `completeFirstLoginPasswordChange` Cloud Function is invoked for the
  first-login mandatory change so the `users` doc is updated server-side.

Test Requirements:
- TR-6.1 (rule): After a student changes password, the old password fails
  Firebase Auth login on another device.

---

## Task 7: Cloudinary asset metadata stored on Firestore records

**Priority**: medium
**Parent AC**: AC-7
**Status**: pending

Audit `uploadToCloudinary` call sites (student photo, documents, assignments).
Ensure the returned `{ publicId, secureUrl, format, size, resourceType, name }`
is persisted on the corresponding Firestore document (not just a URL string).
For student photos, store `photo` as an object with `publicId` and `secureUrl`,
and update `StudentAvatar` to render from `secureUrl` or `publicId`.

Test Requirements:
- TR-7.1 (rule): After uploading a student photo, the Firestore student doc
  contains `photo.publicId` and `photo.secureUrl`.
- TR-7.2 (rule): The photo renders from Cloudinary after a full reload and on
  another device.

---

## Task 8: Build verification

**Priority**: high
**Parent AC**: AC-8
**Status**: pending

Run `npm run build` and fix any compile errors introduced by the above.

Test Requirements:
- TR-8.1 (rule): `npm run build` exits 0.
