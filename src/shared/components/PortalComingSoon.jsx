import {authService} from "../services/authService.js";
import {useAuth} from "../context/AuthContext.jsx";
import { Link } from "react-router-dom";
import { ArrowLeft, Clock3 } from "lucide-react";
import { Brand, Panel, StatusBadge, ThemeToggle } from "./ui/index.jsx";
import { PortalSwitcher } from "./PortalSwitcher.jsx";

export function PortalComingSoon({ portalName, description, icon: Icon }) {
  const {session,logout}=useAuth();
  return (
    <main className="portal-placeholder">
      <header className="portal-placeholder-bar">
        <Brand />
        <div className="actions">
          <PortalSwitcher />
          <ThemeToggle />
        </div>
      </header>
      {session?.actingRole&&<section className="acting-banner"><b>Preview Mode · {session.displayName}</b><button className="btn" onClick={()=>{authService.exitContext();window.location.replace("/admin/portal-access");}}>Exit portal view</button></section>}
      <section className="portal-placeholder-body">
        <Panel className="portal-placeholder-card">
          <div className="padded portal-placeholder-content">
            <div className="actions between">
              <span className="glyph blue">
                {Icon ? <Icon size={20} /> : <Clock3 size={20} />}
              </span>
              <StatusBadge tone="blue">Coming Soon</StatusBadge>
            </div>
            <h1>{portalName}</h1>
            <p className="muted">{description}</p>
            <div className="actions">
              {session && <button className="btn" onClick={logout}>Log out</button>}
              <Link className="btn primary" onClick={()=>{if(session?.actingRole)authService.exitContext();}} to={session?.role==="admin"?"/admin/dashboard":"/teacher/login"}>
                <ArrowLeft size={16} />
                {session?.role==="admin"?"Return to Admin Portal":"School sign-in"}
              </Link>
            </div>
          </div>
        </Panel>
      </section>
    </main>
  );
}
