import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LockKeyhole,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  DatePicker,
  EmptyState,
  Field,
  FilesList,
  FilterDropdown,
  Modal,
  PageHeader,
  Panel,
  SearchBar,
  SelectInput,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import {
  addMonths,
  dayOffset,
  displayDate,
  formatMonthYear,
  monthDaysGrid,
  monthKey,
  today,
  weekDates,
} from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import {
  CALENDAR_CATEGORIES,
  CATEGORY_TONES,
  calendarService,
  getCalendarEvents,
} from "../../services/calendarService.js";

export default function AcademicCalendar() {
  const { db, run } = useTeacherPortal();
  const dToday = today();

  const [view, setView] = useState("monthly");
  const [currentMonth, setCurrentMonth] = useState(monthKey(dToday));
  const [selectedDate, setSelectedDate] = useState(dToday);
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [activeEvent, setActiveEvent] = useState(null);
  const [reminderForm, setReminderForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const allEvents = useMemo(() => getCalendarEvents(db), [db]);

  const filteredEvents = useMemo(
    () =>
      allEvents.filter(
        (e) =>
          (!category || e.category === category) &&
          (!q ||
            [e.title, e.category, e.description, e.relevantClassOrDept]
              .join(" ")
              .toLowerCase()
              .includes(q.toLowerCase())),
      ),
    [allEvents, category, q],
  );

  const eventsByDate = useMemo(() => {
    const map = new Map();
    filteredEvents.forEach((evt) => {
      const list = map.get(evt.date) || [];
      list.push(evt);
      map.set(evt.date, list);
    });
    return map;
  }, [filteredEvents]);

  const monthGrid = useMemo(() => monthDaysGrid(currentMonth), [currentMonth]);
  const activeWeek = useMemo(() => weekDates(selectedDate), [selectedDate]);
  const dayAgenda = eventsByDate.get(selectedDate) || [];
  const upcomingEvents = filteredEvents
    .filter((e) => e.date >= dToday)
    .slice(0, 20);

  function jumpToToday() {
    setCurrentMonth(monthKey(dToday));
    setSelectedDate(dToday);
  }

  function openNewReminder(date = selectedDate) {
    setReminderForm({
      title: "",
      category: "Academic activities",
      date,
      startTime: "",
      endTime: "",
      location: "",
      description: "",
      relevantClassOrDept: "Personal",
      important: false,
    });
  }

  return (
    <>
      <PageHeader
        title="Academic calendar"
        subtitle="School events, examination schedules, deadlines and personal reminders."
      >
        <Button onClick={jumpToToday}>Today</Button>
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => openNewReminder(selectedDate)}
        >
          Add reminder
        </Button>
      </PageHeader>

      <Tabs
        items={[
          ["monthly", "Monthly"],
          ["weekly", "Weekly"],
          ["daily", "Daily agenda"],
          ["upcoming", "Upcoming list"],
        ]}
        value={view}
        onChange={setView}
      />

      <div className="filters">
        <SearchBar
          placeholder="Search events or deadlines"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Filter category"
          value={category}
          onChange={setCategory}
          options={[["", "All categories"], ...CALENDAR_CATEGORIES]}
        />
      </div>

      <div className="calendar-legend" aria-label="Event category legend">
        {CALENDAR_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={
              "legend-chip " +
              (category === cat ? "selected" : "")
            }
            onClick={() => setCategory((c) => (c === cat ? "" : cat))}
          >
            <i className={"dot-" + (CATEGORY_TONES[cat] || "blue")} />
            {cat}
          </button>
        ))}
      </div>

      {view === "monthly" && (
        <div className="calendar-layout">
          <Panel
            title={formatMonthYear(currentMonth)}
            icon={CalendarDays}
            action={
              <div className="actions">
                <Button
                  aria-label="Previous month"
                  icon={ChevronLeft}
                  onClick={() => setCurrentMonth((m) => addMonths(m, -1))}
                />
                <Button
                  aria-label="Next month"
                  icon={ChevronRight}
                  onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                />
              </div>
            }
          >
            <div className="calendar-weekdays">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="calendar-month-grid">
              {monthGrid.map(({ date, inMonth }) => {
                const dayEvents = eventsByDate.get(date) || [];
                const isToday = date === dToday;
                const isSelected = date === selectedDate;
                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    className={
                      "cal-cell " +
                      (!inMonth ? "outside " : "") +
                      (isToday ? "is-today " : "") +
                      (isSelected ? "is-selected" : "")
                    }
                    aria-label={`${displayDate(date, { day: "numeric", month: "long" })}, ${dayEvents.length} events`}
                  >
                    <span className="cal-day-num">{Number(date.slice(-2))}</span>
                    <div className="cal-dots">
                      {dayEvents.slice(0, 3).map((evt) => (
                        <span
                          key={evt.id}
                          className={
                            "cal-pill " +
                            (CATEGORY_TONES[evt.category] || "blue")
                          }
                        >
                          {evt.title}
                        </span>
                      ))}
                      {dayEvents.length > 3 && (
                        <small className="cal-more">
                          +{dayEvents.length - 3} more
                        </small>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </Panel>

          <Panel
            title={displayDate(selectedDate, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
            icon={Clock3}
            action={
              <button
                className="text-btn"
                onClick={() => openNewReminder(selectedDate)}
              >
                + Reminder
              </button>
            }
          >
            {dayAgenda.length ? (
              dayAgenda.map((evt) => (
                <button
                  type="button"
                  key={evt.id}
                  className="mini-row"
                  onClick={() => setActiveEvent(evt)}
                >
                  <span>
                    <strong>{evt.title}</strong>
                    <small>
                      {evt.startTime ? `${evt.startTime} · ` : ""}
                      {evt.category}
                      {evt.location ? ` · ${evt.location}` : ""}
                    </small>
                  </span>
                  <StatusBadge tone={CATEGORY_TONES[evt.category] || "blue"}>
                    {evt.editable ? "Personal" : "School"}
                  </StatusBadge>
                </button>
              ))
            ) : (
              <EmptyState
                title="No events on this date"
                detail="Select another date or add a personal academic reminder."
              />
            )}
          </Panel>
        </div>
      )}

      {view === "weekly" && (
        <Panel
          title={`Week of ${displayDate(activeWeek[0])} – ${displayDate(activeWeek[6])}`}
          icon={CalendarDays}
          action={
            <div className="actions">
              <Button
                aria-label="Previous week"
                icon={ChevronLeft}
                onClick={() => setSelectedDate((d) => dayOffset(-7, d))}
              />
              <Button
                aria-label="Next week"
                icon={ChevronRight}
                onClick={() => setSelectedDate((d) => dayOffset(7, d))}
              />
            </div>
          }
        >
          <div className="calendar-week-list">
            {activeWeek.map((dayDate) => {
              const items = eventsByDate.get(dayDate) || [];
              return (
                <div
                  key={dayDate}
                  className={
                    "cal-week-row " + (dayDate === dToday ? "is-today" : "")
                  }
                >
                  <div className="cal-week-date">
                    <strong>
                      {displayDate(dayDate, { weekday: "short" })}
                    </strong>
                    <span>{displayDate(dayDate)}</span>
                  </div>
                  <div className="cal-week-events">
                    {items.length ? (
                      items.map((evt) => (
                        <button
                          key={evt.id}
                          type="button"
                          className="mini-row"
                          onClick={() => setActiveEvent(evt)}
                        >
                          <span>
                            <strong>{evt.title}</strong>
                            <small>
                              {evt.category}
                              {evt.startTime ? ` · ${evt.startTime}` : ""}
                            </small>
                          </span>
                          <StatusBadge
                            tone={CATEGORY_TONES[evt.category] || "blue"}
                          >
                            {evt.category}
                          </StatusBadge>
                        </button>
                      ))
                    ) : (
                      <small className="muted">No scheduled events</small>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {view === "daily" && (
        <Panel
          title={displayDate(selectedDate, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
          icon={Clock3}
          action={
            <div className="actions">
              <Button
                aria-label="Previous day"
                icon={ChevronLeft}
                onClick={() => setSelectedDate((d) => dayOffset(-1, d))}
              />
              <Button
                aria-label="Next day"
                icon={ChevronRight}
                onClick={() => setSelectedDate((d) => dayOffset(1, d))}
              />
            </div>
          }
        >
          {dayAgenda.length ? (
            dayAgenda.map((evt) => (
              <button
                type="button"
                key={evt.id}
                className="mini-row"
                onClick={() => setActiveEvent(evt)}
              >
                <span>
                  <strong>{evt.title}</strong>
                  <small>
                    {evt.startTime
                      ? `${evt.startTime}${evt.endTime ? "–" + evt.endTime : ""} · `
                      : "All day · "}
                    {evt.category}
                    {evt.location ? ` · ${evt.location}` : ""}
                  </small>
                </span>
                <StatusBadge tone={CATEGORY_TONES[evt.category] || "blue"}>
                  {evt.category}
                </StatusBadge>
              </button>
            ))
          ) : (
            <EmptyState
              title="No agenda items today"
              detail="Use Previous/Next day or add a personal reminder."
            />
          )}
        </Panel>
      )}

      {view === "upcoming" && (
        <Panel title="Upcoming events & deadlines" icon={CalendarDays}>
          {upcomingEvents.length ? (
            upcomingEvents.map((evt) => (
              <button
                type="button"
                key={evt.id}
                className="mini-row"
                onClick={() => setActiveEvent(evt)}
              >
                <span className="date-tile">
                  {displayDate(evt.date, { month: "short" })}
                  <b>{Number(evt.date.slice(-2))}</b>
                </span>
                <span>
                  <strong>{evt.title}</strong>
                  <small>
                    {evt.category}
                    {evt.relevantClassOrDept
                      ? ` · ${evt.relevantClassOrDept}`
                      : ""}
                  </small>
                </span>
                <StatusBadge tone={CATEGORY_TONES[evt.category] || "blue"}>
                  {evt.important ? "Important" : evt.category}
                </StatusBadge>
              </button>
            ))
          ) : (
            <EmptyState
              title="No upcoming events"
              detail="Matching future events will appear here."
            />
          )}
        </Panel>
      )}

      {activeEvent && (
        <Modal title={activeEvent.title} onClose={() => setActiveEvent(null)}>
          <div className="actions between" style={{ marginBottom: "12px" }}>
            <StatusBadge tone={CATEGORY_TONES[activeEvent.category] || "blue"}>
              {activeEvent.category}
            </StatusBadge>
            {!activeEvent.editable && (
              <span className="muted" style={{ fontSize: "0.78rem" }}>
                <LockKeyhole size={12} style={{ display: "inline" }} /> Read-only
                school event
              </span>
            )}
          </div>
          <dl className="details">
            <div>
              <dt>Date</dt>
              <dd>
                {displayDate(activeEvent.date, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>
                {activeEvent.startTime
                  ? `${activeEvent.startTime}${activeEvent.endTime ? " – " + activeEvent.endTime : ""}`
                  : "All day"}
              </dd>
            </div>
            {activeEvent.location && (
              <div>
                <dt>Location</dt>
                <dd>
                  <MapPin size={13} style={{ display: "inline" }} />{" "}
                  {activeEvent.location}
                </dd>
              </div>
            )}
            <div>
              <dt>Relevant group</dt>
              <dd>{activeEvent.relevantClassOrDept || "All"}</dd>
            </div>
            <div>
              <dt>Organiser</dt>
              <dd>{activeEvent.organiser || "School Administration"}</dd>
            </div>
          </dl>
          {activeEvent.description && (
            <p style={{ marginTop: "12px" }}>{activeEvent.description}</p>
          )}
          {activeEvent.attachments?.length > 0 && (
            <div style={{ marginTop: "12px" }}>
              <FilesList files={activeEvent.attachments} />
            </div>
          )}
          <div className="actions end" style={{ marginTop: "16px" }}>
            {activeEvent.link && (
              <Link
                className="btn primary"
                to={activeEvent.link}
                onClick={() => setActiveEvent(null)}
              >
                Open related record
              </Link>
            )}
            {activeEvent.editable && (
              <>
                <Button
                  icon={Pencil}
                  onClick={() => {
                    setReminderForm({ ...activeEvent });
                    setActiveEvent(null);
                  }}
                >
                  Edit
                </Button>
                <Button
                  icon={Trash2}
                  onClick={() => {
                    setDeleteTarget(activeEvent);
                    setActiveEvent(null);
                  }}
                >
                  Delete
                </Button>
              </>
            )}
            <Button onClick={() => setActiveEvent(null)}>Close</Button>
          </div>
        </Modal>
      )}

      {reminderForm && (
        <Modal
          title={
            reminderForm.id
              ? "Edit personal reminder"
              : "Add personal academic reminder"
          }
          onClose={() => setReminderForm(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  calendarService.saveReminder(reminderForm),
                  "Reminder saved",
                )
              ) {
                setSelectedDate(reminderForm.date);
                setCurrentMonth(monthKey(reminderForm.date));
                setReminderForm(null);
              }
              setBusy(false);
            }}
          >
            <Field label="Title">
              <input
                required
                value={reminderForm.title}
                onChange={(e) =>
                  setReminderForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="e.g. Prepare practical apparatus checklist"
              />
            </Field>
            <Field label="Category">
              <SelectInput
                label="Category"
                value={reminderForm.category}
                onChange={(v) =>
                  setReminderForm((f) => ({ ...f, category: v }))
                }
                options={CALENDAR_CATEGORIES}
              />
            </Field>
            <DatePicker
              label="Date"
              required
              value={reminderForm.date}
              onChange={(e) =>
                setReminderForm((f) => ({ ...f, date: e.target.value }))
              }
            />
            <div className="form-grid">
              <Field label="Start time (optional)">
                <input
                  type="time"
                  value={reminderForm.startTime}
                  onChange={(e) =>
                    setReminderForm((f) => ({
                      ...f,
                      startTime: e.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="End time (optional)">
                <input
                  type="time"
                  value={reminderForm.endTime}
                  onChange={(e) =>
                    setReminderForm((f) => ({ ...f, endTime: e.target.value }))
                  }
                />
              </Field>
            </div>
            <Field label="Location (optional)">
              <input
                value={reminderForm.location}
                onChange={(e) =>
                  setReminderForm((f) => ({ ...f, location: e.target.value }))
                }
                placeholder="e.g. Room 201 or Physics Lab"
              />
            </Field>
            <Field label="Description">
              <textarea
                rows="3"
                value={reminderForm.description}
                onChange={(e) =>
                  setReminderForm((f) => ({
                    ...f,
                    description: e.target.value,
                  }))
                }
              />
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                checked={reminderForm.important}
                onChange={(e) =>
                  setReminderForm((f) => ({
                    ...f,
                    important: e.target.checked,
                  }))
                }
              />
              Mark as important reminder
            </label>
            <div className="actions end">
              <Button onClick={() => setReminderForm(null)}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Save reminder
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete personal reminder?"
          label="Delete reminder"
          busy={busy}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            setBusy(true);
            if (
              await run(
                calendarService.deleteReminder(deleteTarget.id),
                "Personal reminder removed",
              )
            ) {
              setDeleteTarget(null);
            }
            setBusy(false);
          }}
        >
          <p>Remove "{deleteTarget.title}" from your academic calendar?</p>
        </ConfirmDialog>
      )}
    </>
  );
}
