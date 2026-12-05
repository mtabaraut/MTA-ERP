import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, Link } from "react-router-dom";
import { Skeleton, PageHeader } from "../../shared/components/ui/index.jsx";
import { ProtectedRoute } from "../layouts/TeacherLayout.jsx";

const Login = lazy(() => import("../pages/Login.jsx"));
const LessonPlans=lazy(()=>import("../pages/LessonPlans.jsx"));
const Dashboard = lazy(() => import("../pages/Dashboard.jsx"));
const Classes = lazy(() => import("../pages/Classes.jsx"));
const Attendance = lazy(() => import("../pages/Attendance.jsx"));
const Timetable = lazy(() => import("../pages/Timetable.jsx"));
const Homework = lazy(() => import("../pages/Homework.jsx"));
const Profile = lazy(() => import("../pages/Profile.jsx"));

const SyllabusOverview = lazy(
  () => import("../pages/syllabus/SyllabusOverview.jsx"),
);
const SyllabusDetails = lazy(
  () => import("../pages/syllabus/SyllabusDetails.jsx"),
);
const Examinations = lazy(
  () => import("../pages/examinations/Examinations.jsx"),
);
const ExaminationDetails = lazy(
  () => import("../pages/examinations/ExaminationDetails.jsx"),
);
const MarksEntry = lazy(
  () => import("../pages/examinations/MarksEntry.jsx"),
);
const PerformanceOverview = lazy(
  () => import("../pages/performance/PerformanceOverview.jsx"),
);
const StudentPerformance = lazy(
  () => import("../pages/performance/StudentPerformance.jsx"),
);
const AcademicCalendar = lazy(
  () => import("../pages/calendar/AcademicCalendar.jsx"),
);
const Notices = lazy(() => import("../pages/notices/Notices.jsx"));
const NoticeDetails = lazy(() => import("../pages/notices/NoticeDetails.jsx"));

// Phase 3 Modules
const TasksOverview = lazy(() => import("../pages/tasks/TasksOverview.jsx"));
const CustomTaskForm = lazy(
  () => import("../pages/tasks/CustomTaskForm.jsx"),
);
const TaskDetails = lazy(() => import("../pages/tasks/TaskDetails.jsx"));
const StaffAttendance = lazy(
  () => import("../pages/staff-attendance/StaffAttendance.jsx"),
);
const LeaveOverview = lazy(() => import("../pages/leave/LeaveOverview.jsx"));
const ApplyLeave = lazy(() => import("../pages/leave/ApplyLeave.jsx"));
const LeaveDetails = lazy(() => import("../pages/leave/LeaveDetails.jsx"));
const ParentCommunication = lazy(
  () => import("../pages/communication/ParentCommunication.jsx"),
);
const Meetings = lazy(() => import("../pages/communication/Meetings.jsx"));
const SalaryOverview = lazy(() => import("../pages/payroll/SalaryOverview.jsx"));
const PayslipDetails = lazy(() => import("../pages/payroll/PayslipDetails.jsx"));
const ReportsOverview = lazy(
  () => import("../pages/reports/ReportsOverview.jsx"),
);

const named = (load, name) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const ClassDetails = named(() => import("../pages/Classes.jsx"), "ClassDetails");
const HomeworkForm = named(
  () => import("../pages/Homework.jsx"),
  "HomeworkForm",
);
const HomeworkDetails = named(
  () => import("../pages/Homework.jsx"),
  "HomeworkDetails",
);
const Settings = named(() => import("../pages/Profile.jsx"), "Settings");

export default function TeacherRoutes() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route index element={<Navigate to="/teacher/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="classes" element={<Classes />} />
          <Route path="classes/:classId" element={<ClassDetails />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="attendance/history" element={<Attendance />} />
          <Route path="timetable" element={<Timetable />} />
          <Route path="homework" element={<Homework />} />
          <Route path="homework/create" element={<HomeworkForm key="new" />} />
          <Route
            path="homework/new"
            element={<Navigate to="/teacher/homework/create" replace />}
          />
          <Route
            path="homework/:id/edit"
            element={<HomeworkForm key="edit" />}
          />
          <Route path="homework/:id" element={<HomeworkDetails />} />

          {/* Phase 2 Modules */}
          <Route path="syllabus" element={<SyllabusOverview />} />
          <Route path="syllabus/:syllabusId" element={<SyllabusDetails />} />

          <Route path="examinations" element={<Examinations />} />
          <Route path="examinations/:examId" element={<ExaminationDetails />} />
          <Route path="examinations/:examId/marks" element={<MarksEntry />} />

          <Route path="performance" element={<PerformanceOverview />} />
          <Route
            path="performance/student/:studentId"
            element={<StudentPerformance />}
          />

          <Route path="calendar" element={<AcademicCalendar />} />

          <Route path="notices" element={<Notices />} />
          <Route path="notices/:noticeId" element={<NoticeDetails />} />
          <Route path="notifications" element={<Notices />} />

          {/* Phase 3 Modules */}
          <Route path="lesson-plans" element={<LessonPlans/>}/>
          <Route path="tasks" element={<TasksOverview />} />
          <Route path="tasks/create" element={<CustomTaskForm key="new" />} />
          <Route
            path="tasks/:taskId/edit"
            element={<CustomTaskForm key="edit" />}
          />
          <Route path="tasks/:taskId" element={<TaskDetails />} />

          <Route path="my-attendance" element={<StaffAttendance />} />
          <Route path="my-attendance/history" element={<StaffAttendance />} />
          <Route
            path="my-attendance/corrections"
            element={<StaffAttendance />}
          />

          <Route path="leave" element={<LeaveOverview />} />
          <Route path="leave/apply" element={<ApplyLeave />} />
          <Route path="leave/:applicationId" element={<LeaveDetails />} />

          <Route path="communication" element={<ParentCommunication />} />
          <Route path="communication/meetings" element={<Meetings />} />
          <Route
            path="communication/:conversationId"
            element={<ParentCommunication />}
          />

          <Route path="salary" element={<SalaryOverview />} />
          <Route path="salary/:payslipId" element={<PayslipDetails />} />

          <Route path="reports" element={<ReportsOverview />} />
          <Route path="reports/:reportType" element={<ReportsOverview />} />

          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route
            path="*"
            element={
              <>
                <PageHeader
                  title="Page not found"
                  subtitle="This page is unavailable in the teacher portal."
                />
                <Link className="btn" to="/teacher/dashboard">
                  Return to dashboard
                </Link>
              </>
            }
          />
        </Route>
      </Routes>
    </Suspense>
  );
}
