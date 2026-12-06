# Firebase & Cloudinary Integration Repair + Cross-Device Sync

## Problem

The Mother Teresa Academy ERP has Firebase and Cloudinary "integrated" but the
integration does not actually persist data across devices. A student registered
on one device is not visible or loggable-in on another device.

### Root causes identified in audit

1. **Staff never authenticate against Firebase Auth.** The frontend login
   verifies passwords against a locally-hashed `verifier` field stored in the
   `users` collection (synced to Firestore). Firebase Auth sign-in is only used
   as a fallback for students. As a result `request.auth` is `null` for every
   Firestore SDK write made by admin/teacher/clerk, so Firestore Security Rules
   deny the writes. `transaction()` -> `syncWorkspaceToFirestore` therefore
   fails or is skipped when Firebase is unconfigured.

2. **Student registration creates a fake `authUid`.**
   `registerPerson` in `adminService.js` sets
   `profile.authUid = "fb-stu-" + random()` and stores a locally-hashed
   password. It never calls the existing backend `provisionStudentAccount`
   Cloud Function, which is the only code that creates a real Firebase Auth
   account. The student therefore has no Firebase Auth identity and cannot sign
   in on another device.

3. **Clerk and Student portals read only from localStorage.**
   `useClerkWorkspace` (`readClerkWorkspace`) and `useStudentWorkspace`
   (`readStudentWorkspace`) call `readDatabase()`, which reads
   `localStorage`. They never call `hydrateDatabaseFromFirestore()`. Only the
   Admin portal and the Teacher portal hydrate once on mount.

4. **`transaction()` operates on stale localStorage data.** When Firebase is
   configured, `transaction()` reads the cached localStorage copy (not a fresh
   Firestore snapshot), applies the mutation, then diff-syncs to Firestore.
   Concurrent changes made on another device are never merged and can be
   overwritten.

5. **No real-time listeners keep portals in sync.** `subscribeCollection`
   exists in `firestoreService.js` but no portal subscribes to the workspace.

6. **No `.env.local` exists** (only `.env.example`), so locally the app runs in
   `demo-local-storage` mode and never touches Firestore or Cloudinary.

## Users & Goals

- **Admin / Clerk**: register a student once and have it appear and remain
  usable across every device and portal.
- **Student**: log in on any device using the mobile number + password.
- **Teacher**: see registered students in class lists on any device.

## Non-goals

- Renaming or restructuring existing Firestore collections.
- Replacing the local verifier-based password store wholesale; we keep it as a
  local credential mirror but make Firebase Auth the authoritative identity.
- Building an OTP / SMS / Firebase Phone Auth flow (explicitly not required).

## Functional Requirements

### FR-1: Staff must authenticate to Firebase Auth

- On login, admin/teacher/clerk credentials are verified against the Firestore
  `users` record (existing `verifier`/`salt`).
- A trusted backend Cloud Function issues a Firebase custom token carrying the
  `role`, `userId`, `profileId`, and (for clerks) permissions.
- The frontend signs in with that custom token so `request.auth.uid` matches
  the `users/{uid}` document and Firestore Security Rules authorise writes.
- Staff remain logged into their own account when registering students.

### FR-2: Student registration provisions a real Firebase Auth account

- `registerPerson("student", ...)` must call the backend
  `provisionStudentAccount` Cloud Function (which already exists) to create the
  Firebase Auth account, reserve the mobile-based Student ID, and link the
  `authUid` to the student profile.
- The fake `fb-stu-*` UID must no longer be used.
- Registration must fail visibly if provisioning fails; no success message is
  shown while the account is unprovisioned.
- Idempotency (`idempotencyKey`) prevents duplicate students on retry.

### FR-3: Firestore is the single source of truth for reads

- All four portals hydrate the workspace from Firestore on mount
  (`hydrateDatabaseFromFirestore`).
- A real-time `onSnapshot` listener on the workspace collections keeps the
  in-memory/localStorage cache current so changes from other devices appear
  without a manual refresh.
- Listeners unsubscribe on unmount/logout.

### FR-4: Writes operate on fresh Firestore data

- `transaction()` re-hydrates from Firestore (or fetches the latest snapshot)
  before applying the mutation, so concurrent changes from other devices are
  not silently overwritten.

### FR-5: Student login works across devices

- Students sign in via Firebase Auth email/password (internal email derived
  from mobile number) as the authoritative check; local verifier is a fallback
  only when Firebase is unconfigured.
- Password change on one device invalidates the old password on all devices
  (Firebase Auth is authoritative).

### FR-6: Cloudinary uploads persist asset references

- Profile photo and document uploads store the returned `publicId`, `secureUrl`,
  `resourceType`, `format`, `size`, and upload timestamp on the Firestore
  record (no base64 / blob URLs stored permanently).

## Non-functional Requirements

- No secrets (Admin SDK, Cloudinary API secret) in frontend code or public env.
- Firestore Security Rules must not be weakened to "allow all".
- Build (`npm run build`) must pass.

## Constraints & Assumptions

- The Firebase project, Firestore, and Cloud Functions already exist and are
  deployed with the rules in `firestore.rules`. The fix is in the application
  code and the Functions code, not in provisioning a new project.
- `.env.local` with `VITE_FIREBASE_*` and `VITE_CLOUDINARY_*` is provided by
  the operator (we add a `staffLogin` function but cannot fill real secrets).
- Existing `users` documents are keyed by their Firestore doc id; the custom
  token's `uid` will be set to that same id so `request.auth.uid` matches.

## Open Questions

- Are admin/teacher/clerk Firebase Auth accounts already provisioned, or must
  the backend create them on first staff login? (Assumption: backend creates a
  Firebase Auth user matching the `users/{uid}` doc on first successful staff
  login, then issues a custom token for that uid.)

## Acceptance Criteria

### AC-1 (rule)
Staff login results in a non-null Firebase Auth current user whose `uid` equals
the `users` document id, and a subsequent Firestore write from that session is
not rejected by Security Rules.

### AC-2 (rule)
Registering a student via Admin or Clerk creates a Firebase Auth user whose
custom claims include `role: "student"` and `profileId` matching the new
student document; the student's `authUid` field equals that Firebase Auth uid.

### AC-3 (rule)
A student registered on device A is visible in the Clerk student directory on
device B within a few seconds without a manual page refresh.

### AC-4 (rule)
A student can log in on device B (different from device A where they were
registered) using their mobile number and the issued temporary password.

### AC-5 (rule)
After a student changes their password on device A, the old password no longer
authenticates them on device B.

### AC-6 (rule)
`transaction()` reads the latest Firestore workspace before mutating; a
concurrent write from another device is not deleted by the diff-sync.

### AC-7 (rule)
Cloudinary-uploaded student photo metadata (publicId, secureUrl, format, size)
is stored on the student Firestore document and the image loads from
Cloudinary after a full page reload and on another device.

### AC-8 (rule)
`npm run build` completes with exit code 0.
