import { DEMO_TEACHER_ID, DEMO_TEACHER_IDENTITY } from "../constants/demoAuth.js";
import { ROLES } from "../constants/roles.js";
import { STORAGE_KEYS } from "../constants/storageKeys.js";

const SESSION_KEY = STORAGE_KEYS.DEMO_SESSION;

export const authService = {
  current: () =>
    [localStorage, sessionStorage].some(
      (storage) => storage.getItem(SESSION_KEY) === DEMO_TEACHER_ID,
    ),

  getSession() {
    if (!this.current()) return null;
    return {
      userId: DEMO_TEACHER_ID,
      role: ROLES.TEACHER,
    };
  },

  async login(identifier, password, remember, demo = false) {
    await new Promise((resolve) => setTimeout(resolve, 270));
    if (
      !demo &&
      (![
        DEMO_TEACHER_IDENTITY.email,
        DEMO_TEACHER_IDENTITY.employeeId.toLowerCase(),
      ].includes(identifier.trim().toLowerCase()) ||
        password !== DEMO_TEACHER_IDENTITY.password)
    ) {
      throw Error("The demo email or employee ID and password do not match.");
    }
    this.logout();
    (remember ? localStorage : sessionStorage).setItem(
      SESSION_KEY,
      DEMO_TEACHER_ID,
    );
    return true;
  },

  logout() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  },
};
