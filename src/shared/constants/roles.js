export const ROLES = Object.freeze({
  TEACHER: "teacher",
  STUDENT: "student",
  ADMIN: "admin",
  CLERK: "clerk",
});

export const PORTAL_BASE_PATHS = Object.freeze({
  [ROLES.TEACHER]: "/teacher",
  [ROLES.STUDENT]: "/student",
  [ROLES.ADMIN]: "/admin",
  [ROLES.CLERK]: "/clerk",
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.TEACHER]: "Teacher",
  [ROLES.STUDENT]: "Student",
  [ROLES.ADMIN]: "Admin",
  [ROLES.CLERK]: "Clerk",
});
