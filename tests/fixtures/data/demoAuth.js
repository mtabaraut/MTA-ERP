import { ROLES } from "../../../src/shared/constants/roles.js";

export const DEMO_TEACHER_ID = "teacher-meera";

export const DEMO_TEACHER_IDENTITY = Object.freeze({
  id: DEMO_TEACHER_ID,
  role: ROLES.TEACHER,
  email: "meera@academy.example",
  employeeId: "MTA-014",
  password: "TeacherDemo1",
});

export const DEMO_CLERK_ID = "clerk-demo";

export const DEMO_CLERK_IDENTITY = Object.freeze({
  id: DEMO_CLERK_ID,
  role: ROLES.CLERK,
  loginId: "clerk",
  email: "clerk@motherteresaacademy.edu.in",
  employeeId: "CLK-001",
  password: "ClerkDemo1",
});

export const DEMO_STUDENT_ID = "s-0-0";

export const DEMO_STUDENT_IDENTITY = Object.freeze({
  id: DEMO_STUDENT_ID,
  role: ROLES.STUDENT,
  loginId: "student",
  admission: "MTA-24000",
  password: "StudentDemo1",
});
