import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  School,
  Grid2X2,
  List,
  Users,
  BookOpen,
  ClipboardCheck,
  NotebookPen,
  MapPin,
} from "lucide-react";
import {
  PageHeader,
  Panel,
  SearchBar,
  FilterDropdown,
  StatusBadge,
  StudentAvatar,
  DataTable,
  Drawer,
  EmptyState,
  ProgressBar,
} from "../../shared/components/ui/index.jsx";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import {
  classInfo,
  roster,
  homeworkStatus,
  attendanceStats,
  pct,
} from "../utils/records.js";

function StudentDirectory({ db, students, showClass = false }) {
  const [q, setQ] = useState(""),
    [params, setParams] = useSearchParams();
  const selected = students.find((s) => s.id === params.get("student"));
  const results = students.filter((s) =>
    [s.name, s.roll, s.admission]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  function select(id) {
    const p = new URLSearchParams(params);
    if (id) p.set("student", id);
    else p.delete("student");
    setParams(p);
  }
  return (
    <Panel title="Student directory" icon={Users}>
      <div className="padded">
        <SearchBar
          value={q}
          onChange={setQ}
          placeholder="Search name, roll or admission number"
        />
      </div>
      {results.length ? (
        <DataTable
          headings={[
            "Student",
            showClass ? "Class" : "Roll no.",
            "Admission no.",
            "Attendance",
            "Status",
            "Profile",
          ]}
        >
          {results.map((s, i) => {
            const rate = attendanceStats(db, s.classId, s.id);
            return (
              <tr key={s.id}>
                <td>
                  <div className="student-name">
                    <StudentAvatar name={s.name} index={i} photo={s.photo} photoId={s.photoId} />
                    <b>{s.name}</b>
                  </div>
                </td>
                <td data-label={showClass ? "Class" : "Roll no."}>
                  {showClass ? classInfo(db, s.classId).label : s.roll}
                </td>
                <td data-label="Admission no.">{s.admission}</td>
                <td
                  data-label="Attendance"
                  className={rate !== null && rate < 75 ? "low" : ""}
                >
                  {pct(rate)}
                </td>
                <td data-label="Status">
                  <StatusBadge>{s.status}</StatusBadge>
                </td>
                <td>
                  <button className="text-btn" onClick={() => select(s.id)}>
                    View profile
                  </button>
                </td>
              </tr>
            );
          })}
        </DataTable>
      ) : (
        <EmptyState />
      )}
      {selected && (
        <Drawer title="Student profile" onClose={() => select(null)}>
          <StudentAvatar name={selected.name} index={selected.roll || 0} photo={selected.photo} photoId={selected.photoId} />
          <h2>{selected.name}</h2>
          <StatusBadge>{selected.status}</StatusBadge>
          <dl className="details">
            {[
              ["Class", classInfo(db, selected.classId).label],
              ["Roll number", selected.roll],
              ["Admission number", selected.admission],
              [
                "Attendance",
                pct(attendanceStats(db, selected.classId, selected.id)),
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </Drawer>
      )}
    </Panel>
  );
}

export function ClassCard({ db, c }) {
  const count = roster(db, c.id).length,
    rate = attendanceStats(db, c.id);
  return (
    <article className="class-card">
      <div className="actions between">
        <span className={"glyph " + c.subject.tone}>
          <School size={21} />
        </span>
        {c.assignment.classTeacher && (
          <StatusBadge tone="amber">Class teacher</StatusBadge>
        )}
      </div>
      <h2>
        {c.name} <span>· Section {c.section}</span>
      </h2>
      <p>{c.subjectNames}</p>
      <div className="class-meta">
        <span>
          <Users size={15} />
          {count} students
        </span>
        <span>
          <NotebookPen size={15} />
          {
            db.homework.filter(
              (h) => h.classId === c.id && homeworkStatus(db, h) === "Active",
            ).length
          }{" "}
          active assignments
        </span>
      </div>
      <div className="actions between">
        <small>Attendance</small>
        <b>{pct(rate)}</b>
      </div>
      <ProgressBar value={rate ?? 0} />
      <Link to={"/teacher/classes/" + c.id} className="btn full">
        View class
      </Link>
    </article>
  );
}

export default function Classes() {
  const { db } = useTeacherPortal(),
    [params, setParams] = useSearchParams(),
    [q, setQ] = useState(""),
    [subject, setSubject] = useState(""),
    [section, setSection] = useState(""),
    [list, setList] = useState(false);
  const directory = params.get("view") === "students";
  const filtered = db.classes
    .map((c) => classInfo(db, c.id))
    .filter(
      (c) =>
        (!section || c.section === section) &&
        (!subject || c.subject.id === subject) &&
        [c.label, c.subjectNames]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
  return (
    <>
      <PageHeader
        title="My classes"
        subtitle="Your teaching assignments and student directories."
      />
      <div className="tabs">
        <button aria-pressed={!directory} onClick={() => setParams({})}>
          Assigned classes
        </button>
        <button
          aria-pressed={directory}
          onClick={() => setParams({ view: "students" })}
        >
          All students
        </button>
      </div>
      {directory ? (
        <StudentDirectory db={db} students={db.students} showClass />
      ) : (
        <>
          <div className="filters">
            <SearchBar placeholder="Search classes" value={q} onChange={setQ} />
            <FilterDropdown
              label="Filter subject"
              value={subject}
              onChange={setSubject}
              options={[
                ["", "All subjects"],
                ...db.subjects.map((s) => [s.id, s.name]),
              ]}
            />
            <FilterDropdown
              label="Filter section"
              value={section}
              onChange={setSection}
              options={["", "A", "B"].map((v) => [
                v,
                v ? "Section " + v : "All sections",
              ])}
            />
            <div className="segmented">
              <button
                aria-label="Grid view"
                aria-pressed={!list}
                onClick={() => setList(false)}
              >
                <Grid2X2 size={17} />
              </button>
              <button
                aria-label="List view"
                aria-pressed={list}
                onClick={() => setList(true)}
              >
                <List size={17} />
              </button>
            </div>
          </div>
          {filtered.length ? (
            <div className={"cards " + (list ? "list" : "")}>
              {filtered.map((c) => (
                <ClassCard key={c.id} c={c} db={db} />
              ))}
            </div>
          ) : (
            <EmptyState />
          )}
        </>
      )}
    </>
  );
}

export function ClassDetails() {
  const { db } = useTeacherPortal(),
    { classId } = useParams(),
    c = classInfo(db, classId);
  if (!c)
    return (
      <EmptyState
        title="Class unavailable"
        detail="Choose a class from My classes."
      />
    );
  const people = roster(db, classId),
    hw = db.homework.filter((h) => h.classId === classId);
  return (
    <>
      <Link className="text-btn" to="/teacher/classes">
        All classes
      </Link>
      <PageHeader
        title={c.name + " · Section " + c.section}
        subtitle={
          c.subjectNames +
          " · " +
          (c.assignment.classTeacher ? "Class teacher" : "Subject teacher")
        }
      >
        <Link className="btn primary" to={"/teacher/attendance?class=" + classId}>
          <ClipboardCheck size={16} />
          Mark attendance
        </Link>
      </PageHeader>
      <div className="info-strip">
        {[
          [Users, people.length + " students"],
          [MapPin, c.room || "Room unassigned"],
          [BookOpen, c.subjectNames],
          [ClipboardCheck, pct(attendanceStats(db, classId)) + " attendance"],
        ].map(([Icon, v]) => (
          <div key={v}>
            <Icon size={19} />
            {v}
          </div>
        ))}
      </div>
      <StudentDirectory db={db} students={people} />
      <Panel title="Recent homework" icon={NotebookPen}>
        {hw.length ? (
          hw.slice(0, 4).map((h) => (
            <Link
              className="mini-row"
              key={h.id}
              to={"/teacher/homework/" + h.id}
            >
              <strong>{h.title}</strong>
              <StatusBadge>{homeworkStatus(db, h)}</StatusBadge>
            </Link>
          ))
        ) : (
          <EmptyState
            title="No homework yet"
            detail="New assignments for this class will appear here."
          />
        )}
      </Panel>
    </>
  );
}
