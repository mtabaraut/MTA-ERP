import { Link } from "react-router-dom";
import { ArrowLeft, Clock3 } from "lucide-react";
import { Brand, Panel, StatusBadge, ThemeToggle } from "./ui/index.jsx";
import { PortalSwitcher } from "./PortalSwitcher.jsx";

export function PortalComingSoon({ portalName, description, icon: Icon }) {
  return (
    <main className="portal-placeholder">
      <header className="portal-placeholder-bar">
        <Brand />
        <div className="actions">
          <PortalSwitcher />
          <ThemeToggle />
        </div>
      </header>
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
              <Link className="btn primary" to="/teacher/dashboard">
                <ArrowLeft size={16} />
                Open Teacher Portal
              </Link>
            </div>
          </div>
        </Panel>
      </section>
    </main>
  );
}
