import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { AlertTriangle, BarChart3, CalendarClock, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState, Panel, StatusBadge } from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { classInfo } from "../../utils/records.js";
import { topicIsDelayed } from "../../utils/syllabusUtils.js";

export function SyllabusAnalytics({ db, items }) {
  const refDate = today();

  const subjectChartData = items.map(({ syllabus, stats }) => {
    const cls = classInfo(db, syllabus.classId);
    const totalTopics = stats.totalTopics || 1;
    const plannedByToday = db.syllabusTopics.filter(
      (t) =>
        t.syllabusId === syllabus.id && t.plannedCompletionDate <= refDate,
    ).length;
    const plannedPct = Math.round((plannedByToday * 100) / totalTopics);
    return {
      name: `${cls.name.replace("Class ", "")} ${cls.section} · ${cls.subject.name.slice(0, 4)}`,
      Actual: stats.progress,
      Planned: plannedPct,
    };
  });

  // Monthly completion trends from syllabusProgress / completed topics
  const monthBuckets = new Map();
  (db.syllabusTopics || [])
    .filter((t) => t.status === "Completed" && t.taughtDate)
    .forEach((t) => {
      const ym = t.taughtDate.slice(0, 7);
      monthBuckets.set(ym, (monthBuckets.get(ym) || 0) + 1);
    });
  const monthlyData = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, count]) => ({
      month: displayDate(ym + "-01", { month: "short", year: "2-digit" }),
      Completed: count,
    }));

  const delayedChapters = items.flatMap(({ syllabus, stats }) => {
    const cls = classInfo(db, syllabus.classId);
    return stats.chapters
      .filter((ch) => ch.isDelayed)
      .map((ch) => ({
        syllabusId: syllabus.id,
        classLabel: cls.label,
        subject: cls.subject.name,
        chapter: ch.chapter,
        delayedTopics: ch.delayedTopics,
        progress: ch.progress,
      }));
  });

  const upcomingDeadlines = (db.syllabusTopics || [])
    .filter(
      (t) =>
        t.status !== "Completed" &&
        t.plannedCompletionDate >= refDate,
    )
    .sort((a, b) => a.plannedCompletionDate.localeCompare(b.plannedCompletionDate))
    .slice(0, 5)
    .map((t) => ({
      topic: t,
      cls: classInfo(db, t.classId),
      delayed: topicIsDelayed(t, refDate),
    }));

  return (
    <div className="dashboard-grid phase2-analytics-grid">
      <Panel title="Planned vs actual syllabus progress" icon={BarChart3}>
        <div className="chart-note">
          Comparison of actual completed topics vs planned schedule as of today
        </div>
        {subjectChartData.length ? (
          <div className="chart">
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <BarChart
                data={subjectChartData}
                margin={{ top: 10, right: 12, bottom: 8, left: -12 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted)" }}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => v + "%"}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted)" }}
                />
                <Tooltip
                  formatter={(v, k) => [v + "%", k]}
                  contentStyle={{
                    background: "var(--card)",
                    borderColor: "var(--border)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="Planned" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Actual" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            title="No syllabus data"
            detail="Adjust filters to view progress."
          />
        )}
      </Panel>

      <Panel title="Monthly topic completions" icon={TrendingUp}>
        <div className="chart-note">
          Topics marked completed per month across assigned classes
        </div>
        {monthlyData.length ? (
          <div className="chart">
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <BarChart
                data={monthlyData}
                margin={{ top: 10, right: 12, bottom: 8, left: -16 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    borderColor: "var(--border)",
                  }}
                />
                <Bar
                  dataKey="Completed"
                  fill="#16a34a"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            title="No completed topics yet"
            detail="Completed topics will appear in monthly trends."
          />
        )}
      </Panel>

      <Panel title="Delayed chapters" icon={AlertTriangle}>
        {delayedChapters.length ? (
          delayedChapters.slice(0, 5).map((item) => (
            <Link
              key={item.chapter.id}
              to={`/teacher/syllabus/${item.syllabusId}`}
              className="mini-row"
            >
              <span>
                <strong>
                  Ch. {item.chapter.chapterNumber}: {item.chapter.title}
                </strong>
                <small>
                  {item.classLabel} · {item.subject} · {item.delayedTopics}{" "}
                  delayed topic(s)
                </small>
              </span>
              <StatusBadge>Delayed</StatusBadge>
            </Link>
          ))
        ) : (
          <EmptyState
            title="All chapters on schedule"
            detail="No chapters are currently behind planned dates."
          />
        )}
      </Panel>

      <Panel title="Upcoming syllabus deadlines" icon={CalendarClock}>
        {upcomingDeadlines.length ? (
          upcomingDeadlines.map(({ topic, cls }) => (
            <Link
              key={topic.id}
              to={`/teacher/syllabus/${topic.syllabusId}`}
              className="mini-row"
            >
              <span className="date-tile">
                {displayDate(topic.plannedCompletionDate, { month: "short" })}
                <b>{Number(topic.plannedCompletionDate.slice(-2))}</b>
              </span>
              <span>
                <strong>{topic.title}</strong>
                <small>
                  {cls?.label} · {cls?.subject?.name}
                </small>
              </span>
              <StatusBadge>{topic.status}</StatusBadge>
            </Link>
          ))
        ) : (
          <EmptyState
            title="No upcoming deadlines"
            detail="Pending syllabus targets will appear here."
          />
        )}
      </Panel>
    </div>
  );
}
