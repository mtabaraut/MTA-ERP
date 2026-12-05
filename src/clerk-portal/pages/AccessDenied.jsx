import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button, Panel } from "../../shared/components/ui/index.jsx";

export function AccessDenied({ permission = "" }) {
  return (
    <Panel title="Access Restricted" icon={ShieldAlert}>
      <div className="padded" style={{ display: "grid", gap: 10 }}>
        <p>
          Your clerk account does not currently have permission to access this
          module
          {permission ? ` (${permission})` : ""}.
        </p>
        <p className="muted">
          Ask the Super Admin to enable the required module permission in{" "}
          <strong>Admin Portal → Clerks</strong> if your office role requires it.
        </p>
        <div className="actions">
          <Link to="/clerk/dashboard">
            <Button kind="primary">Return to Dashboard</Button>
          </Link>
          <Link to="/clerk/profile">
            <Button>View My Permissions</Button>
          </Link>
        </div>
      </div>
    </Panel>
  );
}
