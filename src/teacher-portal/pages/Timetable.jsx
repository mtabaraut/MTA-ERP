import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Printer,
  CalendarDays,
  Clock3,
  MapPin,
  Coffee,
  BookOpen,
} from "lucide-react";
import {
  PageHeader,
  Button,
  Panel,
  StatusBadge,
  EmptyState,
} from "../../shared/components/ui/index.jsx";
import { weekday, today, days } from "../../shared/utils/dates.js";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import { classInfo, schedule, nextPeriod } from "../utils/records.js";

export default function Timetable() {
  const { db } = useTeacherPortal(),
    [params] = useSearchParams(),
    [view, setView] = useState(() =>
      params.get("view") === "daily" || window.innerWidth < 800
        ? "daily"
        : "weekly",
    ),
    [day, setDay] = useState(() =>
      /^[0-6]$/.test(params.get("day") || "")
        ? Number(params.get("day"))
        : weekday(),
    );
  const next = nextPeriod(db),
    daily = schedule(db, day),
    schoolDays = [1, 2, 3, 4, 5, 6];
  const tag = (p) =>
    next?.id === p.id
      ? next.current
        ? "In progress"
        : "Up next"
      : p.kind === "Substitute"
        ? "Substitute"
        : null;
  function entry(p) {
    const c = classInfo(db, p.classId, p.subjectId);
    return (
      <>
        <strong>{c?.subject.name || p.label}</strong>
        {c && (
          <small>
            {c.label} · {p.room||c.room}
          </small>
        )}
        {tag(p) && <StatusBadge tone="blue">{tag(p)}</StatusBadge>}
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="My timetable"
        subtitle={
          "Official teaching schedule · Academic session " +
          (db.academicSessions[0]?.name || "")
        }
      >
        <Button icon={Printer} onClick={() => window.print()}>
          Print timetable
        </Button>
      </PageHeader>
      <div className="tabs">
        <button
          aria-pressed={view === "daily"}
          onClick={() => setView("daily")}
        >
          Daily view
        </button>
        <button
          aria-pressed={view === "weekly"}
          onClick={() => setView("weekly")}
        >
          Weekly view
        </button>
      </div>
      {view === "daily" ? (
        <>
          <div className="day-selector">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                onClick={() => setDay(d)}
                aria-pressed={d === day}
              >
                {days[d].slice(0, 3)}
                {d === weekday() && <i />}
              </button>
            ))}
          </div>
          <Panel
            title={days[day] + " schedule"}
            icon={CalendarDays}
            action={
              day === weekday() && <StatusBadge tone="blue">Today</StatusBadge>
            }
          >
            {daily.length ? (
              daily.map((p) => {
                const c = classInfo(db, p.classId, p.subjectId),
                  Icon = c ? BookOpen : p.kind === "Break" ? Coffee : Clock3;
                return (
                  <div
                    className={"time-row " + (tag(p) ? "upcoming" : "")}
                    key={p.id}
                  >
                    <time>
                      {p.start}
                      <small>{p.end}</small>
                    </time>
                    <span className={"glyph " + (c?.subject.tone || "neutral")}>
                      <Icon size={18} />
                    </span>
                    <div>
                      <small>{p.period ? "Period " + p.period : p.kind}</small>
                      <h3>{c?.subject.name || p.label}</h3>
                      {c && (
                        <small>
                          <MapPin size={12} />
                          {c.label} · {p.room||c.room}
                        </small>
                      )}
                    </div>
                    {tag(p) && <StatusBadge tone="blue">{tag(p)}</StatusBadge>}
                  </div>
                );
              })
            ) : (
              <EmptyState
                title="No scheduled periods"
                detail="Choose another day to view your timetable."
              />
            )}
          </Panel>
        </>
      ) : (
        <Panel title="Weekly timetable" icon={CalendarDays}>
          <div
            className="week-wrap"
            tabIndex={0}
            aria-label="Weekly timetable, scroll horizontally on small screens"
          >
            <table className="week-grid">
              <thead>
                <tr>
                  <th>Time</th>
                  {schoolDays.map((d) => (
                    <th className={d === weekday() ? "today" : ""} key={d}>
                      {days[d].slice(0, 3)}
                      {d === weekday() && <small>Today</small>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...new Map(db.timetables.map(p=>[p.start,p])).values()].sort((a,b)=>a.start.localeCompare(b.start)).map((slot) => (
                  <tr key={slot.id}>
                    <th>
                      {slot.start}
                      <small>{slot.end}</small>
                    </th>
                    {schoolDays.map((d) => {
                      const p = schedule(db, d).find(period=>period.start===slot.start),
                        c = classInfo(db, p?.classId, p?.subjectId);
                      return (
                        <td key={d} className={d === weekday() ? "today" : ""}>
                          {p ? (
                            <div
                              className={
                                "period-cell " + (c?.subject.tone || "neutral")
                              }
                            >
                              {entry(p)}
                            </div>
                          ) : (
                            <span aria-label="No period">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {next && (
        <p className="schedule-foot">
          <Clock3 size={15} /> {next.current ? "Current period" : "Next lesson"}{" "}
          · {next.date === today() ? "Today" : days[next.day]} at {next.start} ·{" "}
          {classInfo(db, next.classId).label}
        </p>
      )}
    </>
  );
}
