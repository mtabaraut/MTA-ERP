import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "../../config/firebase/index.js";
import { closeCloudWorkspace, startCloudWorkspace } from "../database/cloudWorkspace.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  authService,
  isBootstrappingAdmin,
  subscribeSession,
} from "../services/authService.js";
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => authService.getSession());
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [error,setError] = useState("");
  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    let run=0;
    const auth=getFirebaseAuth();
    async function restore(user) {
      if (isBootstrappingAdmin()) return;
      const id=++run;
      setLoading(true); setError(""); setSession(null);
      try {
        if(user) await startCloudWorkspace(user);
        else closeCloudWorkspace();
        if(id===run) setSession(authService.getSession());
      } catch(e) { if(id===run) setError(e.message); }
      finally {if(id===run) setLoading(false);}
    }
    const reload=()=>restore(auth.currentUser);
    const failed=e=>{setError(e.detail);setSession(null);setLoading(false);};
    window.addEventListener("mta-cloud-reload",reload);
    window.addEventListener("mta-cloud-error",failed);
    const off=onAuthStateChanged(auth,restore);
    return ()=>{run++;off();closeCloudWorkspace();window.removeEventListener("mta-cloud-reload",reload);window.removeEventListener("mta-cloud-error",failed);};
  },[]);
  const refresh = useCallback(() => {
    const next = authService.getSession();
    setSession((old) =>
      JSON.stringify(next) === JSON.stringify(old) ? old : next,
    );
  }, []);
  useEffect(() => subscribeSession(refresh), [refresh]);
  if (!isFirebaseConfigured()) return <main className="padded"><h1>School connection unavailable</h1><p>Configure the school Firebase project to sign in and save records across devices.</p></main>;
  if (loading) return <main className="padded" role="status">Connecting to the school workspace…</main>;
  if (error) return <main className="padded" role="alert"><h1>School workspace unavailable</h1><p>{error}</p><button onClick={()=>window.location.reload()}>Retry</button> <button onClick={()=>authService.logout()}>Sign out</button></main>;
  return (
    <AuthContext.Provider
      value={{
        auth: Boolean(session),
        session,
        refresh,
        setAuth: refresh,
        logout: () => authService.logout(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
