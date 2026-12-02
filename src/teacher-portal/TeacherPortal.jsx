import { TeacherPortalProvider } from "./context/TeacherPortalContext.jsx";
import TeacherRoutes from "./routes/TeacherRoutes.jsx";

export default function TeacherPortal() {
  return (
    <TeacherPortalProvider>
      <TeacherRoutes />
    </TeacherPortalProvider>
  );
}
