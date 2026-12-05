import { useState } from "react";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  StatusBadge,
  StudentAvatar,
} from "../../shared/components/ui/index.jsx";
import { generateFeeReportPdf } from "../../shared/utils/clerkPdfExport.js";
import { days, today, weekday } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";

export function StudentTimetablePage({ workspace }) {
  const { student, studentClass, activeSession, timetable, settings } =
    workspace;
  const { notify } = useToast();
  const todayNum = Math.min(6, Math.max(1, weekday(today()) || 1));
  const [selectedDay, setSelectedDay] = useState(todayNum);
  const nowTime = new Date().toTimeString().slice(0, 5);

  const dayPeriods = timetable.filter((p) => Number(p.day) === selectedDay);

  return (
    <>
      <PageHeader
        title="My Class Timetable"
        subtitle={`${studentClass?.name || "Class"} · Published school timetable`}
        action={
          <Button
            icon={Download}
            onClick={async () => {
              await generateFeeReportPdf({
                db: { settings, classes: [studentClass].filter(Boolean), sections: [] },
                title: `CLASS TIMETABLE · ${studentClass?.name || ""}`,
                subtitle: `${student.name} · Session ${activeSession?.name || ""}`,
                headers: ["Day", "Period", "Time", "Subject", "Teacher", "Room"],
                rows: timetable.map((p) => [
                  days[p.day] || "—",
                  p.period ? `P${p.period}` : p.kind,
                  `${p.start}–${p.end}`,
                  p.subjectName,
                  p.substituteName || p.teacherName,
                  p.room || studentClass?.room || "—",
                ]),
              });
              notify("Timetable PDF downloaded");
            }}
          >
            Download PDF
          </Button>
        }
      />

      {/* Mobile & Focused Daily View */}
      <Panel title={`Daily Schedule · ${days[selectedDay]}`}>
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions between" style={{ flexWrap: "wrap" }}>
            <div className="actions">
              <Button
                onClick={() => setSelectedDay((d) => (d <= 1 ? 6 : d - 1))}
              >
                Prev Day
              </Button>
              <Button kind="primary" onClick={() => setSelectedDay(todayNum)}>
                Today
              </Button>
              <Button
                onClick={() => setSelectedDay((d) => (d >= 6 ? 1 : d + 1))}
              >
                Next Day
              </Button>
            </div>
            <div className="actions">
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <Button
                  key={d}
                  kind={selectedDay === d ? "primary" : undefined}
                  onClick={() => setSelectedDay(d)}
                >
                  {days[d].slice(0, 3)}
                </Button>
              ))}
            </div>
          </div>

          {dayPeriods.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {dayPeriods.map((p) => {
                const isCurrent =
                  selectedDay === todayNum && p.start <= nowTime && p.end >= nowTime;
                return (
                  <div
                    key={p.id}
                    style={{
                      border: isCurrent
                        ? "2px solid var(--student-primary)"
                        : "1px solid var(--border)",
                      borderRadius: 12,
                      padding: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong>
                        {p.period ? `Period ${p.period} · ` : ""}
                        {p.subjectName}
                      </strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {p.start} – {p.end} ·{" "}
                        {p.kind === "Break"
                          ? "Break"
                          : `Teacher: ${p.substituteName || p.teacherName}${p.substituteName ? " (Substitute)" : ""} · Room ${p.room || studentClass?.room || "—"}`}
                      </div>
                    </div>
                    <StatusBadge status={isCurrent ? "Ongoing" : p.kind || "Lesson"} />
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState title="No periods scheduled" detail="Enjoy your break or check another day." />
          )}
        </div>
      </Panel>

      {/* Desktop Weekly Grid */}
      <Panel title="Weekly Overview" className="student-desktop-only">
        <div className="padded student-cards-grid">
          {[1, 2, 3, 4, 5, 6].map((d) => {
            const list = timetable.filter((p) => Number(p.day) === d);
            return (
              <div
                key={d}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: 12,
                  display: "grid",
                  gap: 6,
                  alignContent: "start",
                }}
              >
                <strong>{days[d]}</strong>
                {list.map((p) => (
                  <div key={p.id} style={{ fontSize: 12 }}>
                    <b>{p.start}</b> · {p.subjectName}
                  </div>
                ))}
                {!list.length && <small className="muted">No periods</small>}
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}

export function MyTeachersPage({ workspace }) {
  const { teachers, teacherAssignments, subjects, studentClass } = workspace;

  return (
    <>
      <PageHeader
        title="My Teachers"
        subtitle={`Faculty assigned to ${studentClass?.name || "your class"}`}
      />
      <div className="student-cards-grid">
        {teachers.map((t) => {
          const myAllocations = teacherAssignments.filter(
            (a) => a.teacherId === t.id,
          );
          const isClassTeacher = myAllocations.some((a) => a.classTeacher);
          const subNames = [
            ...new Set(
              myAllocations
                .map((a) => subjects.find((s) => s.id === a.subjectId)?.name)
                .filter(Boolean),
            ),
          ];
          return (
            <Panel key={t.id}>
              <div className="padded" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <StudentAvatar name={t.name} photo={t.photo} />
                  <div>
                    <strong>{t.name}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {t.designation}
                    </div>
                    {isClassTeacher && <StatusBadge status="Class Teacher" />}
                  </div>
                </div>
                <div style={{ fontSize: 13 }}>
                  <strong>Subjects:</strong> {subNames.join(", ") || "Class Coordinator"}
                </div>
                <small className="muted">Contact channel: {t.channelLabel}</small>
              </div>
            </Panel>
          );
        })}
        {!teachers.length && (
          <EmptyState title="No teachers assigned yet" detail="Teacher allocations will appear once configured." />
        )}
      </div>
    </>
  );
}

export function MySyllabusPage({ workspace }) {
  const { syllabi } = workspace;
  const [expanded, setExpanded] = useState({});

  return (
    <>
      <PageHeader
        title="My Subject-wise Syllabus"
        subtitle="Track chapter and topic completion updated by your subject teachers."
      />
      <div style={{ display: "grid", gap: 14 }}>
        {syllabi.map((syl) => {
          const open = Boolean(expanded[syl.id]);
          return (
            <Panel
              key={syl.id}
              title={`${syl.subjectName} — ${syl.title}`}
              action={<StatusBadge status={`${syl.completionPct}% Complete`} />}
            >
              <div className="padded" style={{ display: "grid", gap: 10 }}>
                <div className="actions between">
                  <small className="muted">
                    Teacher: {syl.teacherName} · {syl.completedChapters}/{syl.totalChapters} chapters · {syl.completedTopics}/{syl.totalTopics} topics
                  </small>
                  <Button
                    icon={open ? ChevronDown : ChevronRight}
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [syl.id]: !open }))
                    }
                  >
                    {open ? "Hide Chapters" : "Explore Chapters"}
                  </Button>
                </div>
                <ProgressBar value={syl.completionPct} />

                {open && (
                  <div style={{ display: "grid", gap: 10, marginTop: 6 }}>
                    {syl.chapters.map((ch) => (
                      <div
                        key={ch.id}
                        style={{
                          border: "1px solid var(--border)",
                          borderRadius: 10,
                          padding: 12,
                          display: "grid",
                          gap: 6,
                        }}
                      >
                        <div className="actions between">
                          <strong>
                            Chapter {ch.chapterNumber}: {ch.title}
                          </strong>
                          <small className="muted">
                            {ch.completedTopics}/{ch.totalTopics} completed
                          </small>
                        </div>
                        {ch.topics.map((t) => (
                          <div
                            key={t.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: 13,
                              paddingLeft: 8,
                            }}
                          >
                            <span>{t.title}</span>
                            <StatusBadge status={t.status} />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Panel>
          );
        })}
        {!syllabi.length && (
          <EmptyState title="No syllabus records published yet" detail="Check back after subject allocations." />
        )}
      </div>
    </>
  );
}
