import { GraduationCap } from "lucide-react";
import { PortalComingSoon } from "../../shared/components/PortalComingSoon.jsx";

export default function ComingSoon() {
  return (
    <PortalComingSoon
      portalName="Student Portal"
      description="Timetable, homework, attendance, examination schedules and study materials for students will be introduced in an upcoming phase."
      icon={GraduationCap}
    />
  );
}
