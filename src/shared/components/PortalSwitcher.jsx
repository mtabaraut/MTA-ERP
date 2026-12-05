import {useAuth} from "../context/AuthContext.jsx";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useMatch } from "react-router-dom";
import { BookOpen, Check, ChevronDown, FileSpreadsheet, GraduationCap, ShieldCheck } from "lucide-react";
import { PORTAL_BASE_PATHS, ROLE_LABELS, ROLES } from "../constants/roles.js";

const portalIcons = {
  [ROLES.TEACHER]: GraduationCap,
  [ROLES.STUDENT]: BookOpen,
  [ROLES.ADMIN]: ShieldCheck,
  [ROLES.CLERK]: FileSpreadsheet,
};

export function PortalSwitcher() {
  const {session}=useAuth();
  const current = useMatch("/:portal/*").params.portal;
  const Icon = portalIcons[current];
  const [open, setOpen] = useState(false);
  const wrapper = useRef(null);
  const trigger = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!wrapper.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div className="portal-switcher" ref={wrapper}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current.focus();
        }
      }}>
      <button type="button" ref={trigger} className="portal-switch-trigger"
        aria-label={`Switch portals, current portal: ${ROLE_LABELS[current]}`}
        aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon size={17} /><span>{ROLE_LABELS[current]} portal</span><ChevronDown size={14} />
      </button>
      <nav id={id} aria-label="Switch portals" hidden={!open} className="portal-options">
        {Object.entries(PORTAL_BASE_PATHS).map(([role, path]) => {
          const RoleIcon = portalIcons[role];
          const content = <><RoleIcon size={17} /><span>{ROLE_LABELS[role]} portal</span></>;
          return role === current ? (
            <div key={role} aria-current="page">{content}<Check size={15} /></div>
          ) : (
            <Link
              key={role}
              to={
                current === "admin" &&
                ["teacher", "clerk", "student"].includes(role) &&
                session?.role === "admin"
                  ? "/admin/portal-access"
                  : path
              }
              onClick={() => setOpen(false)}
            >
              {content}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
