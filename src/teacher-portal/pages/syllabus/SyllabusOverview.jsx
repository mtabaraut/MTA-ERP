import { useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  Layers3,
  Target,
  SlidersHorizontal,
} from "lucide-react";
import {
  PageHeader,
  Panel,
  StatCard,
  FilterDropdown,
  SearchBar,
  ProgressBar,
  StatusBadge,
  EmptyState,
  Tabs,
  Button,
  BottomSheet,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import { computeOverallSyllabusStats } from "../../utils/syllabusUtils.js";
import { SyllabusAnalytics } from "../../components/syllabus/SyllabusAnalytics.jsx";

export default function SyllabusOverview() {
  const { db } = useTeacherPortal();
  const [tab, setTab] = useState("overview");
  const [sessionId, setSessionId] = useState(db.sessionId);
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [mobileFilters, setMobileFilters] = useState(false);

  const overall = computeOverallSyllabusStats(db);

  const filteredItems = overall.items.filter(({ syllabus, stats }) => {
    const cls = classInfo(db, syllabus.classId);
    const matchesSession = !sessionId || syllabus.sessionId === sessionId;
    const matchesClass = !classId || syllabus.classId === classId;
    const matchesSection = !section || cls.section === section;
    const matchesSubject = !subjectId || syllabus.subjectId === subjectId;
    const derivedLabel =
      stats.progress === 100
        ? "Completed"
        : stats.isDelayed
          ? "Delayed"
          : "On Track";
    const matchesStatus = !statusFilter || derivedLabel === statusFilter;
    const matchesQuery =
      !q ||
      [cls.label, cls.subject.name, syllabus.title]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase());
    return (
      matchesSession &&
      matchesClass &&
      matchesSection &&
      matchesSubject &&
      matchesStatus &&
      matchesQuery
    );
  });

  const filterControls = (
    <>
      <FilterDropdown
        label="Academic session"
        value={sessionId}
        onChange={setSessionId}
        options={db.academicSessions.map((s) => [s.id, "Session " + s.name])}
      />
      <FilterDropdown
        label="Filter class"
        value={classId}
        onChange={setClassId}
        options={[
          ["", "All classes"],
          ...db.classes.map((c) => [c.id, classInfo(db, c.id).label]),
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
      <FilterDropdown
        label="Filter subject"
        value={subjectId}
        onChange={setSubjectId}
        options={[
          ["", "All subjects"],
          ...db.subjects.map((s) => [s.id, s.name]),
        ]}
      />
      <FilterDropdown
        label="Completion status"
        value={statusFilter}
        onChange={setStatusFilter}
        options={[["", "All statuses"], "On Track", "Delayed", "Completed"]}
      />
    </>
  );

  const summaryCards = [
    [BookOpen, "Assigned subjects", overall.assignedSubjects, "blue"],
    [Layers3, "Total chapters", overall.totalChapters, "violet"],
    [CheckCircle2, "Completed chapters", overall.completedChapters, "teal"],
    [Clock3, "Pending chapters", overall.pendingChapters, "amber"],
    [Target, "Overall completion", overall.overallProgress + "%", "green"],
    [AlertTriangle, "Delayed topics", overall.delayedTopics, "rose"],
  ];

  return (
    <>
      <PageHeader
        title="Syllabus tracking"
        subtitle="Monitor chapter completion, topic pacing and upcoming deadlines across your classes."
      >
        <StatusBadge tone="blue">
          {overall.upcomingDeadlines} upcoming deadlines
        </StatusBadge>
      </PageHeader>

      <div className="stats-grid">
        {summaryCards.map(([Icon, label, value, tone]) => (
          <StatCard key={label} icon={Icon} label={label} value={value} tone={tone} />
        ))}
      </div>

      <Tabs
        items={[
          ["overview", "Assigned syllabi"],
          ["analytics", "Progress analytics"],
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "analytics" ? (
        <SyllabusAnalytics db={db} items={filteredItems} />
      ) : (
        <>
          <div className="filters">
            <SearchBar
              placeholder="Search class or subject syllabus"
              value={q}
              onChange={setQ}
            />
            <div className="desktop-filters">{filterControls}</div>
            <div className="mobile-filter-trigger">
              <Button
                icon={SlidersHorizontal}
                onClick={() => setMobileFilters(true)}
              >
                Filters
              </Button>
            </div>
          </div>

          {filteredItems.length ? (
            <div className="cards">
              {filteredItems.map(({ syllabus, stats }) => {
                const cls = classInfo(db, syllabus.classId);
                const statusBadge =
                  stats.progress === 100
                    ? "Completed"
                    : stats.isDelayed
                      ? "Delayed"
                      : "On Track";
                return (
                  <article className="class-card" key={syllabus.id}>
                    <div className="actions between">
                      <span className={"glyph " + cls.subject.tone}>
                        <BookOpen size={20} />
                      </span>
                      <StatusBadge>{statusBadge}</StatusBadge>
                    </div>
                    <h2>
                      {cls.name} <span>· Section {cls.section}</span>
                    </h2>
                    <p>{cls.subject.name}</p>
                    <div className="assignment-dates">
                      <small>
                        Chapters{" "}
                        <b>
                          {stats.completedChapters} / {stats.totalChapters}
                        </b>
                      </small>
                      <small>
                        Topics{" "}
                        <b>
                          {stats.completedTopics} / {stats.totalTopics}
                        </b>
                      </small>
                      <small>
                        Target <b>{displayDate(syllabus.plannedCompletionDate)}</b>
                      </small>
                    </div>
                    <div className="actions between">
                      <small>
                        {stats.pendingTopics} pending
                        {stats.delayedTopics > 0
                          ? ` · ${stats.delayedTopics} delayed`
                          : ""}
                      </small>
                      <b>{stats.progress}%</b>
                    </div>
                    <ProgressBar
                      value={stats.progress}
                      label={`${cls.label} completion`}
                    />
                    <Link
                      className="btn full"
                      to={`/teacher/syllabus/${syllabus.id}`}
                    >
                      View details
                    </Link>
                  </article>
                );
              })}
            </div>
          ) : (
            <Panel>
              <EmptyState
                title="No matching syllabi"
                detail="Try clearing one of the active filters."
              />
            </Panel>
          )}

          {mobileFilters && (
            <BottomSheet
              title="Filter syllabi"
              onClose={() => setMobileFilters(false)}
            >
              <div className="mobile-filter-stack">
                {filterControls}
                <div className="actions end">
                  <Button
                    onClick={() => {
                      setClassId("");
                      setSection("");
                      setSubjectId("");
                      setStatusFilter("");
                      setMobileFilters(false);
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    kind="primary"
                    onClick={() => setMobileFilters(false)}
                  >
                    Apply
                  </Button>
                </div>
              </div>
            </BottomSheet>
          )}
        </>
      )}
    </>
  );
}
