import {
  CLERK_PERMISSION_GROUPS,
  CLERK_PERMISSION_LABELS,
  LEGACY_CLERK_PERMISSION_MAP,
  clerkPermissions,
} from "../constants/permissions.js";

/**
 * Expands both granular permission keys ("students.create") and legacy
 * human-readable labels ("Student registration") into a normalized Set.
 */
export function resolveClerkPermissionSet(permissions = []) {
  const expanded = new Set();
  for (const raw of permissions || []) {
    if (!raw) continue;
    if (Object.hasOwn(LEGACY_CLERK_PERMISSION_MAP, raw)) {
      for (const mapped of LEGACY_CLERK_PERMISSION_MAP[raw]) {
        expanded.add(mapped);
      }
    } else {
      expanded.add(raw);
    }
  }
  return expanded;
}

export function getClerkUserForSession(db, session) {
  if (!db || !session) return null;
  const profileId =
    session.role === "admin" && session.actingRole === "clerk"
      ? session.actingProfileId
      : session.role === "clerk"
        ? session.profileId
        : null;
  if (!profileId) return null;
  return (
    (db.users || []).find(
      (u) => u.profileId === profileId && u.role === "clerk",
    ) || null
  );
}

export function getEffectiveClerkPermissions(db, session) {
  const user = getClerkUserForSession(db, session);
  return resolveClerkPermissionSet(user?.permissions || []);
}

export function hasClerkPermission(db, session, required) {
  if (!required) return true;
  const set = getEffectiveClerkPermissions(db, session);
  if (Array.isArray(required)) {
    return required.some((perm) => set.has(perm));
  }
  return set.has(required);
}

export function permissionLabel(key) {
  return CLERK_PERMISSION_LABELS[key] || key;
}

export function listGroupedClerkPermissions() {
  return CLERK_PERMISSION_GROUPS;
}

export { clerkPermissions };
