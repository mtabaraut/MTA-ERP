import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Eye,
  Kanban,
  List,
  LockKeyhole,
  Plus,
  Send,
} from "lucide-react";
import {
  Button,
  EmptyState,
  FilterDropdown,
  PageHeader,
  Panel,
  ProgressBar,
  SearchBar,
  StatCard,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import { dayOffset, displayDate, today } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import { isTaskOverdue } from "../../services/taskService.js";

const TASK_STATUSES = [
  "Pending",
  "In Progress",
  "Submitted",
  "Under Review",
  "Completed",
  "Rejected",
];

const KANBAN_COLUMNS = [
  "Pending",
  "In Progress",
  "Submitted",
  "Under Review",
  "Completed",
  "Rejected",
];

export default function TasksOverview() {
  const { db } = useTeacherPortal();
  const dToday = today();
  const [tab, setTab] = useState("list");
  const [q, setQ] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 767 : false,
  );

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);

  const tasks = db.tasks || [];
  const totalCount = tasks.length;
  const pendingCount = tasks.filter((t) => t.status === "Pending").length;
  const inProgressCount = tasks.filter((t) => t.status === "In Progress").length;
  const submittedCount = tasks.filter((t) => t.status === "Submitted").length;
  const underReviewCount = tasks.filter((t) => t.status === "Under Review").length;
  const completedCount = tasks.filter((t) => t.status === "Completed").length;
  const overdueCount = tasks.filter((t) => isTaskOverdue(t, dToday)).length;
  const upcomingCount = tasks.filter(
    (t) =>
      t.status !== "Completed" &&
      t.deadline >= dToday &&
      t.deadline <= dayOffset(7, dToday),
  ).length;

  const filtered = tasks
    .filter((t) => {
      if (tab === "deadlines" && (t.status === "Completed" || t.deadline < dToday))
        return false;
      if (tab === "history" && t.status !== "Completed") return false;
      if (priority && t.priority !== priority) return false;
      if (status && t.status !== status) return false;
      if (source === "custom" && !t.isCustom) return false;
      if (source === "assigned" && t.isCustom) return false;
      if (overdueOnly && !isTaskOverdue(t, dToday)) return false;
      if (
        q &&
        ![t.title, t.description, t.assignedBy, t.department, t.id]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const stats = [
    [ClipboardList, "Total tasks", totalCount, "blue"],
    [Clock3, "Pending", pendingCount, "amber"],
    [Send, "In progress", inProgressCount, "violet"],
    [Send, "Submitted", submittedCount, "blue"],
    [Eye, "Under review", underReviewCount, "teal"],
    [CheckCircle2, "Completed", completedCount, "green"],
    [AlertTriangle, "Overdue", overdueCount, "rose"],
    [CalendarClock, "Due in 7 days", upcomingCount, "amber"],
  ];

  const effectiveTab = isMobile && tab === "kanban" ? "list" : tab;

  return (
    <>
      <PageHeader
        title="My tasks & responsibilities"
        subtitle="Manage leadership-assigned duties and create your own custom classroom tasks."
      >
        <StatusBadge tone="neutral">
          <LockKeyhole size={12} /> Assigned &amp; Custom
        </StatusBadge>
        <Link className="btn primary" to="/teacher/tasks/create">
          <Plus size={16} /> Create custom task
        </Link>
      </PageHeader>

      <div className="stats-grid phase2-stats-4">
        {stats.map(([Icon, label, value, tone]) => (
          <StatCard key={label} icon={Icon} label={label} value={value} tone={tone} />
        ))}
      </div>

      <Tabs
        items={[
          ["list", "List view"],
          ...(!isMobile ? [["kanban", "Kanban board"]] : []),
          ["deadlines", "Upcoming deadlines"],
          ["history", "Completed history"],
        ]}
        value={effectiveTab}
        onChange={setTab}
      />

      <div className="filters">
        <SearchBar
          placeholder="Search tasks, department or assigner"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Priority"
          value={priority}
          onChange={setPriority}
          options={[["", "All priorities"], "Urgent", "High", "Medium", "Low"]}
        />
        <FilterDropdown
          label="Status"
          value={status}
          onChange={setStatus}
          options={[["", "All statuses"], ...TASK_STATUSES]}
        />
        <FilterDropdown
          label="Source"
          value={source}
          onChange={setSource}
          options={[
            ["", "All sources"],
            ["assigned", "Management-assigned"],
            ["custom", "Custom tasks"],
          ]}
        />
        <Button
          aria-pressed={overdueOnly}
          icon={AlertTriangle}
          onClick={() => setOverdueOnly((v) => !v)}
        >
          {overdueOnly ? "Overdue only" : "Show overdue"}
        </Button>
      </div>

      {effectiveTab === "kanban" ? (
        <div className="kanban-board">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colTasks = filtered.filter((t) => t.status === colStatus);
            return (
              <section className="kanban-col" key={colStatus}>
                <header className="kanban-col-head">
                  <strong>{colStatus}</strong>
                  <StatusBadge>{colTasks.length}</StatusBadge>
                </header>
                <div className="kanban-cards">
                  {colTasks.length ? (
                    colTasks.map((task) => {
                      const overdue = isTaskOverdue(task, dToday);
                      return (
                        <Link
                          key={task.id}
                          to={`/teacher/tasks/${task.id}`}
                          className="kanban-card"
                        >
                          <div className="actions between">
                            <div className="actions">
                              <StatusBadge>{task.priority}</StatusBadge>
                              {task.isCustom && (
                                <StatusBadge tone="violet">Custom</StatusBadge>
                              )}
                            </div>
                            {overdue && <StatusBadge>Overdue</StatusBadge>}
                          </div>
                          <strong>{task.title}</strong>
                          <small className="muted">{task.department}</small>
                          <div className="actions between">
                            <small>Due {displayDate(task.deadline)}</small>
                            <b>{task.progressPercent}%</b>
                          </div>
                          <ProgressBar value={task.progressPercent} />
                        </Link>
                      );
                    })
                  ) : (
                    <small className="muted" style={{ padding: "8px" }}>
                      No tasks
                    </small>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : filtered.length ? (
        <div className="cards">
          {filtered.map((task) => {
            const cls = task.classId ? classInfo(db, task.classId) : null;
            const overdue = isTaskOverdue(task, dToday);
            return (
              <article className="class-card" key={task.id}>
                <div className="actions between">
                  <div className="actions">
                    <StatusBadge>{task.priority}</StatusBadge>
                    {task.isCustom && (
                      <StatusBadge tone="violet">Custom</StatusBadge>
                    )}
                  </div>
                  <div className="actions">
                    {overdue && <StatusBadge>Overdue</StatusBadge>}
                    <StatusBadge>{task.status}</StatusBadge>
                  </div>
                </div>
                <h2>
                  <Link to={`/teacher/tasks/${task.id}`}>{task.title}</Link>
                </h2>
                <p>{task.description}</p>
                <div className="assignment-dates">
                  <small>
                    Assigned by <b>{task.assignedBy.split(" (")[0]}</b>
                  </small>
                  <small>
                    Deadline <b>{displayDate(task.deadline)}</b>
                  </small>
                </div>
                <div className="class-meta">
                  <span>{task.department}</span>
                  {cls && <span>{cls.label}</span>}
                </div>
                <div className="actions between">
                  <small>Progress</small>
                  <b>{task.progressPercent}%</b>
                </div>
                <ProgressBar value={task.progressPercent} />
                <Link className="btn full" to={`/teacher/tasks/${task.id}`}>
                  View task details
                </Link>
              </article>
            );
          })}
        </div>
      ) : (
        <Panel>
          <EmptyState
            title="No matching tasks"
            detail="Adjust your status, priority or search filters."
          />
        </Panel>
      )}
    </>
  );
}

export { Kanban, List };
