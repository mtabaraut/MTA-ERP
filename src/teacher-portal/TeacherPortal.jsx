import {useAuth} from "../shared/context/AuthContext.jsx";
import { TeacherPortalProvider } from "./context/TeacherPortalContext.jsx";
import TeacherRoutes from "./routes/TeacherRoutes.jsx";

export default function TeacherPortal() {
  const {session}=useAuth();
  return (
    <TeacherPortalProvider key={[session?.userId,session?.actingTeacherId,session?.mode].join("|")}>
      <TeacherRoutes />
    </TeacherPortalProvider>
  );
}
