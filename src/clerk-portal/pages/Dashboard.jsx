import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpenCheck,
  CalendarClock,
  FileSpreadsheet,
  IndianRupee,
  Megaphone,
  UserPlus,
} from "lucide-react";
import { PageHeader, Panel, StatusBadge } from "../../shared/components/ui/index.jsx";
import {
  computeDailyFeeSummary,
  computeOutstandingSummary,
} from "../../shared/services/clerkFeeService.js";
import { formatINR } from "../../shared/utils/moneyUtils.js";
import { displayDate, today, weekday } from "../../shared/utils/dates.js";
import { classLabel } from "../hooks/useClerkWorkspace.js";

export default function ClerkDashboard({ workspace }) {
  const { db, sessionId, can, clerkProfile } = workspace;
  const refDate = today();

  const activeStudents = useMemo(
    () =>
      (db.students || []).filter(
        (s) => s.status === "Active" && (!sessionId || s.sessionId === sessionId),
      ),
    [db.students, sessionId],
  );

  const pendingEnquiries = useMemo(
    () =>
      (db.admissionEnquiries || []).filter((e) =>
        ["New", "Contacted", "Follow-up"].includes(e.status),
      ),
    [db.admissionEnquiries],
  );

  const feeSummary = useMemo(
    () => (can("fees.view") ? computeOutstandingSummary(db, { sessionId }) : null),
    [db, sessionId, can],
  );
  const dailyFee = useMemo(
    () => (can("fees.view") ? computeDailyFeeSummary(db, refDate) : null),
    [db, refDate, can],
  );

  const pendingRequestsCount = useMemo(() => {
    const sets = [
      db.feeConcessionRequests || [],
      db.feeReceiptCancellationRequests || [],
      db.feeRefundRequests || [],
      db.certificateRecords || [],
      db.admissionApplications || [],
    ];
    return sets
      .flat()
      .filter((r) => ["Pending", "Under Review"].includes(r.status)).length;
  }, [db]);

  const upcomingExams = useMemo(
    () =>
      (db.examinations || []).filter(
        (e) =>
          e.status !== "Archived" &&
          (!sessionId || (e.academicSessionId || e.sessionId) === sessionId),
      ),
    [db.examinations, sessionId],
  );

  const todayPeriods = useMemo(() => {
    const dow = weekday(refDate);
    return (db.timetables || []).filter(
      (p) =>
        p.status !== "Archived" &&
        Number(p.day) === dow &&
        (!sessionId || p.sessionId === sessionId),
    );
  }, [db.timetables, refDate, sessionId]);

  const recentPayments = useMemo(
    () =>
      can("fees.view")
        ? (db.feePayments || [])
            .filter((p) => p.status === "Completed")
            .slice(0, 5)
        : [],
    [db.feePayments, can],
  );

  return (
    <>
      <PageHeader
        title={`Welcome back, ${clerkProfile?.name?.split(" ")[0] || "Office Clerk"}`}
        subtitle={`Mother Teresa Academy · Daily Office Operations (${displayDate(refDate)})`}
      />

      {/* Permission-scoped live operational metrics */}
      <section className="clerk-stats-grid" aria-label="Office metrics">
        {can("students.view") && (
          <Link to="/clerk/students" className="clerk-stat-card">
            <span className="muted" style={{ fontSize: 12 }}>Active Students</span>
            <strong>{activeStudents.length}</strong>
            <small>Enrolled in selected academic session</small>
          </Link>
        )}
        {can("students.create") && (
          <Link to="/clerk/admissions" className="clerk-stat-card">
            <span className="muted" style={{ fontSize: 12 }}>Pending Enquiries</span>
            <strong>{pendingEnquiries.length}</strong>
            <small>Admissions follow-ups & open applications</small>
          </Link>
        )}
        {can("fees.view") && dailyFee && (
          <Link to="/clerk/fees/daily-collection" className="clerk-stat-card">
            <span className="muted" style={{ fontSize: 12 }}>Today&apos;s Collection</span>
            <strong>{formatINR(dailyFee.totalPaise)}</strong>
            <small>{dailyFee.transactionCount} receipt(s) recorded today</small>
          </Link>
        )}
        {can("fees.view") && feeSummary && (
          <Link to="/clerk/fees/outstanding" className="clerk-stat-card">
            <span className="muted" style={{ fontSize: 12 }}>Outstanding Balance</span>
            <strong>{formatINR(feeSummary.totalOutstandingPaise)}</strong>
            <small>{feeSummary.defaulterCount} account(s) with overdue dues</small>
          </Link>
        )}
        <Link to="/clerk/my-requests" className="clerk-stat-card">
          <span className="muted" style={{ fontSize: 12 }}>Pending Admin Approvals</span>
          <strong>{pendingRequestsCount}</strong>
          <small>Concessions, cancellations, admissions & certificates</small>
        </Link>
      </section>

      {/* Quick Actions */}
      <Panel title="Quick Actions">
        <div className="padded clerk-quick-grid">
          {can("students.create") && (
            <Link to="/clerk/students/register" className="clerk-quick-btn">
              <UserPlus size={18} /> Register Student
            </Link>
          )}
          {can("fees.collect") && (
            <Link to="/clerk/fees/collect" className="clerk-quick-btn">
              <IndianRupee size={18} /> Collect Fee & Receipt
            </Link>
          )}
          {can("students.create") && (
            <Link to="/clerk/admissions" className="clerk-quick-btn">
              <BookOpenCheck size={18} /> New Admission Enquiry
            </Link>
          )}
          {can("timetable.view") && (
            <Link to="/clerk/timetable" className="clerk-quick-btn">
              <CalendarClock size={18} /> Timetable Manager
            </Link>
          )}
          {can(["examinations.create", "examinations.monitor", "examinations.schedule"]) && (
            <Link to="/clerk/examinations" className="clerk-quick-btn">
              <FileSpreadsheet size={18} /> Examinations Desk
            </Link>
          )}
          {can("certificates.generate") && (
            <Link to="/clerk/certificates" className="clerk-quick-btn">
              <Award size={18} /> Issue Certificate
            </Link>
          )}
          {can("notices.publish") && (
            <Link to="/clerk/notices" className="clerk-quick-btn">
              <Megaphone size={18} /> Publish Notice
            </Link>
          )}
        </div>
      </Panel>

      <div className="clerk-two-col">
        {can("fees.view") && (
          <Panel
            title="Recent Fee Transactions"
            action={<Link className="text-btn" to="/clerk/fees/payments">View all</Link>}
          >
            <div className="padded" style={{ display: "grid", gap: 10 }}>
              {recentPayments.map((p) => {
                const stu = db.students.find((s) => s.id === p.studentId);
                return (
                  <div
                    key={p.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      borderBottom: "1px solid var(--border)",
                      paddingBottom: 8,
                    }}
                  >
                    <div>
                      <strong>{stu?.name || "Student"}</strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {p.receiptNumber} · {p.mode} · {displayDate(p.paymentDate)}
                      </div>
                    </div>
                    <strong>{formatINR(p.amountPaise)}</strong>
                  </div>
                );
              })}
              {!recentPayments.length && (
                <p className="muted">No recent fee payments recorded.</p>
              )}
            </div>
          </Panel>
        )}

        {can("students.view") && (
          <Panel
            title="Recent Student Enrolments"
            action={<Link className="text-btn" to="/clerk/students">Directory</Link>}
          >
            <div className="padded" style={{ display: "grid", gap: 10 }}>
              {activeStudents.slice(0, 5).map((s) => (
                <Link
                  key={s.id}
                  to={`/clerk/students/${s.id}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    borderBottom: "1px solid var(--border)",
                    paddingBottom: 8,
                  }}
                >
                  <div>
                    <strong>{s.name}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {s.admission} · {classLabel(db, s.classId)}
                    </div>
                  </div>
                  <StatusBadge status={s.status} />
                </Link>
              ))}
              {!activeStudents.length && (
                <p className="muted">No active students in this session.</p>
              )}
            </div>
          </Panel>
        )}

        <Panel
          title="Examinations & Today's Schedule"
          action={
            can(["examinations.monitor", "examinations.create"]) && (
              <Link className="text-btn" to="/clerk/examinations">Manage</Link>
            )
          }
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Active / Scheduled Examinations</span>
              <strong>{upcomingExams.length}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Timetable Periods Scheduled Today</span>
              <strong>{todayPeriods.length}</strong>
            </div>
            {upcomingExams.slice(0, 3).map((ex) => (
              <div
                key={ex.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <strong>{ex.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {ex.examType} · Deadline {displayDate(ex.marksEntryDeadline)}
                  </div>
                </div>
                <StatusBadge status={ex.status} />
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Recent School Notices"
          action={<Link className="text-btn" to="/clerk/notices">View all</Link>}
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {(db.notices || []).slice(0, 4).map((n) => (
              <div
                key={n.id}
                style={{
                  borderBottom: "1px solid var(--border)",
                  paddingBottom: 8,
                }}
              >
                <strong>{n.title}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {n.category || "Notice"} · {displayDate(n.date || n.publishedAt || n.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
