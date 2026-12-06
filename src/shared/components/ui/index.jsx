import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  X,
  Inbox,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  LoaderCircle,
  Moon,
  Sun,
  Paperclip,
} from "lucide-react";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import {
  getPreview,
  resolveFilePreviewUrl,
} from "../../services/fileService.js";
import { ASSETS } from "../../../assets/index.js";

export function Brand() {
  return (
    <div className="brand">
      <img src={ASSETS.crest} alt="" />
      <div>
        <strong>Mother Teresa</strong>
        <span>ACADEMY</span>
      </div>
    </div>
  );
}

export function Button({
  children,
  icon: Icon,
  kind = "",
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button type={type} className={"btn " + kind + " " + className} {...props}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

export function IconButton({ label, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="iconbtn"
      {...props}
    >
      {children}
    </button>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <IconButton
      label={
        "Switch to " + (resolvedTheme === "light" ? "dark" : "light") + " mode"
      }
      onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}
    >
      {resolvedTheme === "light" ? <Moon size={18} /> : <Sun size={18} />}
    </IconButton>
  );
}

export function PageHeader({ title, subtitle, action, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="actions">
        {action}
        {children}
      </div>
    </div>
  );
}

export function Panel({ title, icon: Icon, action, children, className = "" }) {
  return (
    <section className={"panel " + className}>
      {title && (
        <header className="panel-head">
          <h2>
            {Icon && <Icon size={19} />}
            {title}
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = "Search",
  ...props
}) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </label>
  );
}

export function Field({ label, children, wide = false }) {
  return (
    <label className={"field " + (wide ? "span2" : "")}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function SelectInput({ label, value, onChange, options, ...props }) {
  return (
    <span className="select-wrap">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      >
        {options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o];
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
      <ChevronDown size={15} />
    </span>
  );
}

export const FilterDropdown = SelectInput;

export function FormInput({ label, wide, ...props }) {
  return (
    <Field label={label} wide={wide}>
      <input {...props} />
    </Field>
  );
}

export function DatePicker({ label, ...props }) {
  return <FormInput label={label} type="date" {...props} />;
}

export function FileUpload({ label, ...props }) {
  return <FormInput label={label} type="file" {...props} />;
}

export function StatusBadge({ children, status, tone }) {
  const label = children ?? status;
  return (
    <span
      className={
        "badge " +
        (tone ||
          {
            Active: "green",
            Submitted: "green",
            Present: "green",
            Approved: "green",
            Pass: "green",
            Paid: "green",
            Verified: "green",
            Issued: "green",
            Clear: "green",
            Ready: "green",
            Conducted: "teal",
            Acknowledged: "teal",
            Locked: "teal",
            Converted: "teal",
            Advance: "teal",
            "On Track": "green",
            Published: "blue",
            "In Progress": "blue",
            "Under Review": "blue",
            Upcoming: "blue",
            Scheduled: "blue",
            "On Leave": "violet",
            Ongoing: "violet",
            Finalised: "violet",
            Draft: "amber",
            Pending: "amber",
            Late: "amber",
            Partial: "amber",
            "Partially Paid": "amber",
            "Half Day": "amber",
            "Early Departure": "amber",
            "Revision Required": "amber",
            "Correction Requested": "amber",
            "Returned for Correction": "amber",
            "Cancellation Requested": "amber",
            Incomplete: "amber",
            High: "amber",
            Medium: "blue",
            Low: "neutral",
            Overdue: "red",
            Unpaid: "red",
            Cancelled: "red",
            Absent: "red",
            Fail: "red",
            Delayed: "red",
            Rejected: "red",
            Urgent: "red",
            Completed: "teal",
            Holiday: "teal",
            "Not Started": "neutral",
            "Not Generated": "neutral",
            Exempt: "neutral",
            Normal: "neutral",
            Inactive: "neutral",
            Withdrawn: "neutral",
            Archived: "neutral",
          }[label] ||
          "neutral")
      }
    >
      {label}
    </span>
  );
}

export function ProgressBar({ value, label = "Progress" }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <span style={{ width: value + "%" }} />
    </div>
  );
}

export function Avatar({ name = "", index = 0, photo, photoId }) {
  const [resolvedUrl, setResolvedUrl] = useState(() =>
    photo && !/^((idb|asset):)/.test(String(photo)) ? photo : "",
  );

  useEffect(() => {
    let active = true;
    const raw = photo || (photoId ? `idb://${photoId}` : "");
    if (!raw) {
      setResolvedUrl("");
      return () => {
        active = false;
      };
    }
    if (!/^((idb|asset):)/.test(String(raw))) {
      setResolvedUrl(raw);
      return () => {
        active = false;
      };
    }
    resolveFilePreviewUrl(raw)
      .then((url) => {
        if (active) setResolvedUrl(url || "");
      })
      .catch(() => {
        if (active) setResolvedUrl("");
      });
    return () => {
      active = false;
    };
  }, [photo, photoId]);

  if (resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt=""
        className="initials avatar-photo"
        style={{ objectFit: "cover" }}
      />
    );
  }
  return (
    <span aria-hidden="true" className={"initials tone-" + (index % 4)}>
      {name
        .split(" ")
        .filter(Boolean)
        .map((w) => w[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}

export const StudentAvatar = Avatar;

export function EmptyState({
  title = "No results",
  detail = "Try adjusting your search or filters.",
}) {
  return (
    <div className="empty">
      <Inbox size={27} />
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="empty">
      <AlertCircle />
      <strong>Workspace unavailable</strong>
      <p>{message}</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function Skeleton() {
  return (
    <div aria-label="Loading workspace" role="status" className="skeleton">
      <LoaderCircle className="spin" size={21} />
      <span>Loading workspace…</span>
      <i />
      <i />
      <i />
    </div>
  );
}

export function Toast() {
  const { toast, setToast } = useToast();
  return (
    toast && (
      <div
        role={toast.bad ? "alert" : "status"}
        className={"toast " + (toast.bad ? "bad" : "")}
      >
        {toast.bad ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
        {toast.msg}
        <IconButton label="Dismiss message" onClick={() => setToast(null)}>
          <X size={15} />
        </IconButton>
      </div>
    )
  );
}

// Shared open-modal counter so nested modals keep the scroll lock active until
// the last one closes, instead of each modal capturing/restoring body overflow.
let openModalCount = 0;

export function Modal({ title, children, onClose, variant = "" }) {
  const ref = useRef(null),
    id = useId(),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current,
      previous = document.activeElement;
    dialog.showModal();
    openModalCount += 1;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = "";
      }
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      className={"dialog " + variant}
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close.current();
        }
      }}
    >
      <div className="dialog-head">
        <h2 id={id}>{title}</h2>
        <IconButton label="Close dialog" onClick={onClose}>
          <X size={19} />
        </IconButton>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

export const Drawer = (props) => <Modal {...props} variant="drawer" />;
export const BottomSheet = (props) => <Modal {...props} variant="sheet" />;

export function ConfirmDialog({
  title,
  children,
  onConfirm,
  onClose,
  label = "Confirm",
  busy = false,
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="confirm-body">{children}</div>
      <div className="actions end">
        <Button onClick={onClose}>Cancel</Button>
        <Button kind="primary" disabled={busy} onClick={onConfirm}>
          {label}
        </Button>
      </div>
    </Modal>
  );
}

export function DataTable({ headings, children }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          {headings.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function StatCard({ icon: Icon, label, value, to, onClick, tone = "blue", hint }) {
  const inner = (
    <>
      <span className={"glyph " + tone}>
        <Icon size={19} />
      </span>
      <strong>{value}</strong>
      <span>{label}</span>
      {hint && <small className="stat-hint">{hint}</small>}
    </>
  );
  if (to) {
    return (
      <Link className="stat" to={to}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" className="stat stat-btn" onClick={onClick}>
        {inner}
      </button>
    );
  }
  return <div className="stat">{inner}</div>;
}

export function Tabs({ items, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => {
        const [k, label] = Array.isArray(item) ? item : [item, item];
        return (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={value === k}
            aria-pressed={value === k}
            onClick={() => onChange(k)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function AccordionItem({
  title,
  subtitle,
  meta,
  badge,
  open,
  onToggle,
  children,
}) {
  return (
    <section className={"panel accordion-item " + (open ? "is-open" : "")}>
      <button
        type="button"
        className="accordion-head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <div className="accordion-title">
          <strong>{title}</strong>
          {subtitle && <small>{subtitle}</small>}
        </div>
        <div className="accordion-right">
          {meta}
          {badge}
          <ChevronDown size={18} className="accordion-chevron" />
        </div>
      </button>
      {open && <div className="accordion-body">{children}</div>}
    </section>
  );
}

export function StepIndicator({ steps, current, onStep }) {
  return (
    <ol className="step-indicator" aria-label="Form steps">
      {steps.map((label, i) => (
        <li
          key={label}
          className={
            i === current ? "active" : i < current ? "done" : ""
          }
        >
          <button
            type="button"
            onClick={() => onStep?.(i)}
            disabled={!onStep}
            aria-current={i === current ? "step" : undefined}
          >
            <span>{i + 1}</span>
            <small>{label}</small>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function FilesList({ files = [], onRemove }) {
  return (
    <div className="files">
      {files.map((f) => (
        <div key={f.id}>
          <Paperclip size={15} />
          <span>
            {f.name}{" "}
            <small>({Math.max(1, Math.round(f.size / 1024))} KB)</small>
          </span>
          {f.url?.startsWith("asset://") ? <button type="button" onClick={async()=>window.open(await resolveFilePreviewUrl(f),"_blank","noopener")}>Open file</button> : getPreview(f) && (
            <a
              className="text-btn"
              href={getPreview(f)}
              target="_blank"
              rel="noreferrer"
            >
              Preview
            </a>
          )}
          {onRemove && (
            <IconButton
              label={"Remove " + f.name}
              onClick={() => onRemove(f.id)}
            >
              <X size={15} />
            </IconButton>
          )}
        </div>
      ))}
    </div>
  );
}
