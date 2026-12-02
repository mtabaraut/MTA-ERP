import { ShieldCheck } from "lucide-react";
import { PortalComingSoon } from "../../shared/components/PortalComingSoon.jsx";

export default function ComingSoon() {
  return (
    <PortalComingSoon
      portalName="Admin Portal"
      description="Management oversight, approvals, staff records, CBSE compliance and school-wide analytics will be introduced in an upcoming phase."
      icon={ShieldCheck}
    />
  );
}
