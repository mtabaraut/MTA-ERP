import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  Phone,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useAuth } from "../../../shared/context/AuthContext.jsx";
import {
  Button,
  EmptyState,
  FilterDropdown,
  PageHeader,
  Panel,
  SearchBar,
  StatusBadge,
  StudentAvatar,
} from "../../../shared/components/ui/index.jsx";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import {
  canInitiateExternalContact,
  getParentDirectory,
} from "../../services/communicationService.js";

const formatClassTitle = (value) =>
  /^Class\s+/i.test(value || "") ? value : `Class ${value}`;

function WhatsAppIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-5A8.5 8.5 0 1 1 21 11.5Z" />
      <path d="M9.5 8.8c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.3 0 .5-.2.7l-.5.6c-.1.2-.1.4 0 .6.6 1 1.4 1.8 2.4 2.4.2.1.4.1.6 0l.6-.5c.2-.2.4-.3.7-.2l1.6.7c.3.1.4.3.4.5v.5c0 .3 0 .5-.4.7-.6.4-1.4.5-2.2.3-2.5-.7-4.8-3-5.5-5.5-.2-.8-.1-1.6.3-2.2Z" />
    </svg>
  );
}

function ContactActionButtons({ contact, session, mobile = false }) {
  const isPreview = session?.mode === "Preview";
  const allowed = canInitiateExternalContact({ contact, session });
  const phone = contact.phone;
  const guardianLabel = contact.guardianName;
  const disabledReason = isPreview
    ? "External contact actions are disabled in Preview Mode"
    : phone.warning || "Contact number not available";

  return (
    <div className={mobile ? "contact-mobile-actions" : "contact-actions"}>
      {allowed ? (
        <a
          href={phone.telHref}
          className="btn contact-call-btn"
          aria-label={`Call ${guardianLabel} at ${phone.display}`}
        >
          <Phone size={15} />
          Call
        </a>
      ) : (
        <button
          type="button"
          className="btn contact-call-btn"
          disabled
          title={disabledReason}
          aria-label={`Call ${guardianLabel} unavailable`}
        >
          <Phone size={15} />
          Call
        </button>
      )}

      {allowed ? (
        <a
          href={phone.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn contact-wa-btn"
          aria-label={`WhatsApp ${guardianLabel} at ${phone.display}`}
        >
          <WhatsAppIcon />
          WhatsApp
        </a>
      ) : (
        <button
          type="button"
          className="btn contact-wa-btn"
          disabled
          title={disabledReason}
          aria-label={`WhatsApp ${guardianLabel} unavailable`}
        >
          <WhatsAppIcon />
          WhatsApp
        </button>
      )}
    </div>
  );
}

function GuardianSelector({ entry, selectedContact, onSelect }) {
  if (entry.contacts.length <= 1) return null;
  return (
    <select
      className="contact-guardian-select"
      aria-label={`Select guardian contact for ${entry.student.name}`}
      value={selectedContact.id}
      onChange={(e) => onSelect(entry.student.id, e.target.value)}
    >
      {entry.contacts.map((c) => (
        <option key={c.id} value={c.id}>
          {c.guardianName} ({c.relationship}
          {c.isPrimary ? " · Primary" : ""})
        </option>
      ))}
    </select>
  );
}

export default function ParentCommunication() {
  const { db } = useTeacherPortal();
  const { session } = useAuth();
  const [q, setQ] = useState("");
  const [classGrade, setClassGrade] = useState("");
  const [section, setSection] = useState("");
  const [selectedGuardianMap, setSelectedGuardianMap] = useState({});

  const isPreview = session?.mode === "Preview";
  const ptms = db.parentTeacherMeetings || [];

  const directory = useMemo(() => getParentDirectory(db), [db]);

  const classOptions = useMemo(() => {
    const names = [...new Set(directory.entries.map((e) => e.classInfo.name))];
    return [["", "All classes"], ...names.map((n) => [n, formatClassTitle(n)])];
  }, [directory.entries]);

  const sectionOptions = useMemo(() => {
    const relevant = classGrade
      ? directory.entries.filter((e) => e.classInfo.name === classGrade)
      : directory.entries;
    const secs = [
      ...new Set(relevant.map((e) => e.classInfo.section).filter(Boolean)),
    ].sort();
    return [["", "All sections"], ...secs.map((s) => [s, `Section ${s}`])];
  }, [directory.entries, classGrade]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const digitQuery = q.replace(/\D/g, "");
    return directory.entries.filter((entry) => {
      if (classGrade && entry.classInfo.name !== classGrade) return false;
      if (section && entry.classInfo.section !== section) return false;
      if (!query) return true;

      const textMatch = [
        entry.student.name,
        String(entry.student.roll || ""),
        entry.classInfo.label,
        ...entry.contacts.flatMap((c) => [
          c.guardianName,
          c.relationship,
          c.phone.raw,
          c.phone.display,
        ]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);

      if (textMatch) return true;
      if (digitQuery.length >= 3) {
        return entry.contacts.some((c) => {
          const rawDigits = String(c.phone.raw || "").replace(/\D/g, "");
          return (
            rawDigits.includes(digitQuery) ||
            String(c.phone.whatsappNumber || "").includes(digitQuery)
          );
        });
      }
      return false;
    });
  }, [directory.entries, classGrade, section, q]);

  function pickContact(entry) {
    const chosenId = selectedGuardianMap[entry.student.id];
    return (
      entry.contacts.find((c) => c.id === chosenId) || entry.primaryContact
    );
  }

  function handleSelectGuardian(studentId, contactId) {
    setSelectedGuardianMap((prev) => ({ ...prev, [studentId]: contactId }));
  }

  const hasFilters = Boolean(q || classGrade || section);

  return (
    <>
      <PageHeader
        title="Parent Communication"
        subtitle="Connect with parents and guardians of your assigned students."
      >
        <Link className="btn" to="/teacher/communication/meetings">
          <CalendarDays size={16} />
          PTM records ({ptms.length})
        </Link>
      </PageHeader>

      <div className="contact-summary-bar" aria-label="Contact directory summary">
        <div className="contact-summary-item">
          <small>Total students</small>
          <strong>{directory.summary.totalStudents}</strong>
        </div>
        <div className="contact-summary-item">
          <small>Available parent contacts</small>
          <strong>{directory.summary.availableContacts}</strong>
        </div>
        <div className="contact-summary-item">
          <small>Missing contact info</small>
          <strong>{directory.summary.missingContacts}</strong>
        </div>
      </div>

      {isPreview && (
        <div className="callout actions between">
          <span>
            <ShieldAlert size={16} /> <strong>Preview Mode:</strong> External
            Call and WhatsApp actions are disabled during read-only preview.
          </span>
          <StatusBadge tone="amber">Read-only preview</StatusBadge>
        </div>
      )}

      <div className="filters">
        <SearchBar
          placeholder="Search student, parent name, roll no. or mobile"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Assigned class"
          value={classGrade}
          onChange={(val) => {
            setClassGrade(val);
            setSection("");
          }}
          options={classOptions}
        />
        <FilterDropdown
          label="Section"
          value={section}
          onChange={setSection}
          options={sectionOptions}
        />
        {hasFilters && (
          <Button
            onClick={() => {
              setQ("");
              setClassGrade("");
              setSection("");
            }}
          >
            Reset
          </Button>
        )}
      </div>

      {filtered.length ? (
        <>
          {/* Desktop & Tablet Table View */}
          <Panel
            title={`Parent contact directory (${filtered.length})`}
            icon={Users}
            className="contact-desktop-only"
          >
            <table className="data-table contact-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Class &amp; Roll No.</th>
                  <th>Parent / Guardian</th>
                  <th>Mobile Number</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry, idx) => {
                  const activeContact = pickContact(entry);
                  const { phone } = activeContact;
                  return (
                    <tr key={entry.student.id}>
                      <td>
                        <div className="student-name">
                          <StudentAvatar
                            name={entry.student.name}
                            index={idx}
                            photo={entry.student.photo}
                          />
                          <b>{entry.student.name}</b>
                        </div>
                      </td>
                      <td>
                        <div className="contact-cell-stack">
                          <strong>
                            {formatClassTitle(entry.classInfo.label)}
                          </strong>
                          <small className="muted">
                            Roll {String(entry.student.roll).padStart(2, "0")}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="contact-cell-stack">
                          <div className="actions">
                            <strong>{activeContact.guardianName}</strong>
                            <StatusBadge tone="neutral">
                              {activeContact.relationship}
                            </StatusBadge>
                          </div>
                          <GuardianSelector
                            entry={entry}
                            selectedContact={activeContact}
                            onSelect={handleSelectGuardian}
                          />
                        </div>
                      </td>
                      <td>
                        {phone.status === "valid" ? (
                          <span className="contact-phone-num">
                            {phone.display}
                          </span>
                        ) : (
                          <div className="contact-missing-note">
                            <span className="contact-warning-line">
                              <AlertTriangle size={14} />
                              {phone.status === "missing"
                                ? "Contact number not available"
                                : `Invalid number (${phone.display})`}
                            </span>
                            <small>
                              Contact school administration for an update.
                            </small>
                          </div>
                        )}
                      </td>
                      <td>
                        <ContactActionButtons
                          contact={activeContact}
                          session={session}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>

          {/* Mobile Native Contact Cards View */}
          <div className="contact-mobile-only">
            {filtered.map((entry, idx) => {
              const activeContact = pickContact(entry);
              const { phone } = activeContact;
              return (
                <article className="contact-mobile-card" key={entry.student.id}>
                  <div className="contact-mobile-head">
                    <StudentAvatar
                      name={entry.student.name}
                      index={idx}
                      photo={entry.student.photo}
                    />
                    <div className="contact-mobile-title">
                      <strong>{entry.student.name}</strong>
                      <small className="muted">
                        {formatClassTitle(entry.classInfo.label)} · Roll{" "}
                        {String(entry.student.roll).padStart(2, "0")}
                      </small>
                    </div>
                  </div>

                  <div className="contact-mobile-meta">
                    <div className="contact-mobile-guardian-row">
                      <span>{activeContact.guardianName}</span>
                      <StatusBadge tone="neutral">
                        {activeContact.relationship}
                      </StatusBadge>
                    </div>

                    <GuardianSelector
                      entry={entry}
                      selectedContact={activeContact}
                      onSelect={handleSelectGuardian}
                    />

                    {phone.status === "valid" ? (
                      <div className="contact-phone-num">{phone.display}</div>
                    ) : (
                      <div className="contact-missing-note">
                        <span className="contact-warning-line">
                          <AlertTriangle size={14} />
                          {phone.status === "missing"
                            ? "Contact number not available"
                            : `Invalid number (${phone.display})`}
                        </span>
                        <small>
                          Contact school administration for an update.
                        </small>
                      </div>
                    )}
                  </div>

                  <ContactActionButtons
                    contact={activeContact}
                    session={session}
                    mobile
                  />
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <Panel>
          <EmptyState
            title="No matching parent contacts"
            detail={
              hasFilters
                ? "Adjust your search or class/section filters."
                : "No active students are currently assigned to your classes."
            }
          />
        </Panel>
      )}
    </>
  );
}
