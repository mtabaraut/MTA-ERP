import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { authService, subscribeSession } from "../services/authService.js";
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => authService.getSession());
  const refresh = useCallback(() => {
    const next = authService.getSession();
    setSession((old) =>
      JSON.stringify(next) === JSON.stringify(old) ? old : next,
    );
  }, []);
  useEffect(() => subscribeSession(refresh), [refresh]);
  return (
    <AuthContext.Provider
      value={{
        auth: Boolean(session),
        session,
        setAuth: refresh,
        logout: () => authService.logout(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
