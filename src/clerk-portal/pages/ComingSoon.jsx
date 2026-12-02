import { FileSpreadsheet } from "lucide-react";
import { PortalComingSoon } from "../../shared/components/PortalComingSoon.jsx";

export default function ComingSoon() {
  return (
    <PortalComingSoon
      portalName="Clerk Portal"
      description="Admissions, fee collection, student records, receipts and office operations will be introduced in an upcoming phase."
      icon={FileSpreadsheet}
    />
  );
}
