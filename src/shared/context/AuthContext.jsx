import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { STORAGE_KEYS } from "../constants/storageKeys.js";
import { authService } from "../services/authService.js";

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => authService.current());

  useEffect(() => {
    const sync = (e) => {
      if (e.key === STORAGE_KEYS.DEMO_SESSION) setAuth(authService.current());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setAuth(false);
  }, []);

  const session = auth ? authService.getSession() : null;

  return (
    <AuthContext.Provider value={{ auth, setAuth, session, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
