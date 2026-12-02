import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useAuth } from "../../shared/context/AuthContext.jsx";
import { useTheme } from "../../shared/context/ThemeContext.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { loadWorkspace, STORE_KEY } from "../services/store.js";

const TeacherPortalContext = createContext(null);

export const useTeacherPortal = () => useContext(TeacherPortalContext);
export const usePortal = useTeacherPortal;

export function TeacherPortalProvider({ children }) {
  const { auth, setAuth, logout: authLogout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast, setToast, notify } = useToast();

  const [db, setDb] = useState(null),
    [error, setError] = useState(""),
    [photo, setPhoto] = useState(null);

  const reload = useCallback(async () => {
    try {
      setDb(await loadWorkspace());
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (auth) reload();
  }, [auth, reload]);

  useEffect(() => {
    const sync = (e) => {
      if (e.key === STORE_KEY && auth) reload();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [auth, reload]);

  async function run(operation, message) {
    try {
      const data = await operation;
      setDb(data);
      if (message) notify(message);
      return true;
    } catch (e) {
      notify(e.message, true);
      return false;
    }
  }

  const logout = useCallback(() => {
    authLogout();
    setDb(null);
    setPhoto(null);
  }, [authLogout]);

  return (
    <TeacherPortalContext.Provider
      value={{
        auth,
        setAuth,
        db,
        run,
        theme,
        setTheme,
        toast,
        notify,
        setToast,
        logout,
        error,
        reload,
        photo,
        setPhoto,
      }}
    >
      {children}
    </TeacherPortalContext.Provider>
  );
}
