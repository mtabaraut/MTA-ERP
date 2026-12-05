import { useEffect, useState } from "react";
import { CHANGE_EVENT, STORE_KEY } from "../../shared/database/database.js";
import { AUTH_EVENT } from "../../shared/services/authService.js";
import { readClerkWorkspace } from "../../shared/services/clerkOperationsService.js";
import { hasClerkPermission } from "../../shared/utils/clerkPermissions.js";
import { useAuth } from "../../shared/context/AuthContext.jsx";

export function useClerkWorkspace() {
  const { session } = useAuth();
  const [tick, setTick] = useState(0);
  const [selectedSessionId, setSelectedSessionId] = useState("");

  useEffect(() => {
    const refresh = () => setTick((n) => n + 1);
    const onStorage = (e) => {
      if (!e.key || e.key === STORE_KEY) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener(AUTH_EVENT, refresh);
    window.addEventListener("mta-workspace-change", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener(AUTH_EVENT, refresh);
      window.removeEventListener("mta-workspace-change", refresh);
    };
  }, []);

  void tick;
  const db = readClerkWorkspace();
  const sessionId =
    selectedSessionId ||
    db.academicSessions?.find((s) => s.status === "Active")?.id ||
    db.sessionId ||
    db.academicSessions?.[0]?.id ||
    "";

  const isPreview = session?.mode === "Preview";
  const can = (perm) => hasClerkPermission(db, session, perm);

  return {
    db,
    session,
    sessionId,
    setSessionId: setSelectedSessionId,
    isPreview,
    can,
    clerkProfile: db.clerkProfile,
    permissions: db.clerkPermissions || [],
  };
}

export function classLabel(db, classId) {
  const cls = (db?.classes || []).find((c) => c.id === classId);
  if (!cls) return "—";
  const sec = (db?.sections || []).find((s) => s.id === cls.sectionId)?.name;
  return sec ? `${cls.name} · ${sec}` : cls.name;
}

export function sessionLabel(db, sessionId) {
  return (
    (db?.academicSessions || []).find((s) => s.id === sessionId)?.name || "—"
  );
}
