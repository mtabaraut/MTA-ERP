import {
  attendanceStats,
  classInfo,
  homeworkStatus,
  lessons,
  schedule,
} from "../utils/records.js";
import { computeOverallSyllabusStats } from "../utils/syllabusUtils.js";
import { examinationService } from "./examinationService.js";
import { isTaskOverdue } from "./taskService.js";
import { computeStaffAttendanceSummary } from "./staffAttendanceService.js";

export const reportService = {
  buildReports(db, filters = {}) {
    const {
      sessionId = "",
      classId = "",
      section = "",
      subjectId = "",
      fromDate = "",
      toDate = "",
      status = "",
    } = filters;

    const assignedClasses = db.classes
      .map((c) => classInfo(db, c.id))
      .filter(
        (c) =>
          (!sessionId || c.sessionId === sessionId) &&
          (!classId || c.id === classId) &&
          (!section || c.section === section) &&
          (!subjectId || c.subject.id === subjectId),
      );
    const classIds = new Set(assignedClasses.map((c) => c.id));

    // Academic datasets
    const classAttendanceRows = assignedClasses.map((c) => {
      const regs = db.attendance.filter(
        (r) =>
          r.classId === c.id &&
          r.status === "Submitted" &&
          (!fromDate || r.date >= fromDate) &&
          (!toDate || r.date <= toDate),
      );
      return {
        classLabel: c.label,
        subject: c.subject.name,
        registersSubmitted: regs.length,
        attendancePct: attendanceStats(db, c.id),
      };
    });

    const syllabusOverall = computeOverallSyllabusStats(db);
    const syllabusRows = syllabusOverall.items
      .filter(
        ({ syllabus }) =>
          classIds.has(syllabus.classId) &&
          (!sessionId || syllabus.sessionId === sessionId),
      )
      .map(({ syllabus, stats }) => {
        const cls = classInfo(db, syllabus.classId);
        return {
          classLabel: cls.label,
          subject: cls.subject.name,
          completedChapters: stats.completedChapters,
          totalChapters: stats.totalChapters,
          completedTopics: stats.completedTopics,
          totalTopics: stats.totalTopics,
          progress: stats.progress,
          delayedTopics: stats.delayedTopics,
        };
      });

    const homeworkRows = db.homework.filter(
      (h) =>
        classIds.has(h.classId) &&
        (!sessionId || h.sessionId === sessionId) &&
        (!fromDate || h.assigned >= fromDate) &&
        (!toDate || h.assigned <= toDate),
    );

    const examRows = examinationService
      .listAssigned(db)
      .filter(
        (item) =>
          classIds.has(item.responsibility?.classId || item.exam.classId) &&
          (!sessionId || item.exam.sessionId === sessionId) &&
          (!fromDate || item.exam.examDate >= fromDate) &&
          (!toDate || item.exam.examDate <= toDate),
      );

    // Administrative datasets
    const taskRows = (db.tasks || []).filter(
      (t) =>
        (!t.classId || classIds.has(t.classId)) &&
        (!sessionId || t.sessionId === sessionId) &&
        (!fromDate || t.assignedDate >= fromDate) &&
        (!toDate || t.assignedDate <= toDate) &&
        (!status || t.status === status),
    );

    const staffAttendanceSummary = computeStaffAttendanceSummary(db);
    const staffAttendanceRows = (db.staffAttendance || []).filter(
      (r) =>
        (!sessionId || r.sessionId === sessionId) &&
        (!fromDate || r.date >= fromDate) &&
        (!toDate || r.date <= toDate),
    );

    const leaveRows = (db.leaveApplications || []).filter(
      (a) =>
        (!sessionId || a.sessionId === sessionId) &&
        (!fromDate || a.startDate >= fromDate) &&
        (!toDate || a.endDate <= toDate),
    );

    // Workload by day from timetable
    const workloadChart = [1, 2, 3, 4, 5, 6].map((dow) => ({
      day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow],
      periods: lessons(schedule(db, dow)).filter((p) => classIds.has(p.classId))
        .length,
    }));

    const homeworkDistChart = ["Draft", "Active", "Completed", "Overdue", "Archived"].map(
      (st) => ({
        status: st,
        count: homeworkRows.filter((h) => homeworkStatus(db, h) === st).length,
      }),
    );

    const taskTrendChart = [
      "Pending",
      "In Progress",
      "Submitted",
      "Under Review",
      "Completed",
      "Rejected",
    ].map((st) => ({
      status: st,
      count: taskRows.filter((t) => t.status === st).length,
    }));

    const personalAttendanceTrend = staffAttendanceRows
      .slice(0, 10)
      .reverse()
      .map((r) => ({
        date: r.date.slice(5),
        hours: r.workingMinutes ? Math.round((r.workingMinutes / 60) * 10) / 10 : 0,
      }));

    const completedTasks = taskRows.filter((t) => t.status === "Completed").length;
    const overdueTasks = taskRows.filter((t) => isTaskOverdue(t)).length;
    const submittedExams = examRows.filter((e) =>
      ["Submitted", "Under Review", "Approved"].includes(e.submission?.status),
    ).length;

    return {
      overview: {
        assignedClasses: assignedClasses.length,
        assignedSubjects: new Set(assignedClasses.map((c) => c.subject.id)).size,
        weeklyPeriods: workloadChart.reduce((n, d) => n + d.periods, 0),
        attendanceRegisters: classAttendanceRows.reduce(
          (n, c) => n + c.registersSubmitted,
          0,
        ),
        syllabusProgress: syllabusRows.length
          ? Math.round(
              syllabusRows.reduce((n, s) => n + s.progress, 0) /
                syllabusRows.length,
            )
          : 0,
        homeworkAssigned: homeworkRows.length,
        submittedExams,
        totalExams: examRows.length,
        completedTasks,
        totalTasks: taskRows.length,
        overdueTasks,
        personalAttendancePct: staffAttendanceSummary.attendancePct,
      },
      academic: {
        classAttendanceRows,
        syllabusRows,
        homeworkRows,
        examRows,
      },
      administrative: {
        taskRows,
        staffAttendanceSummary,
        staffAttendanceRows,
        leaveRows,
      },
      professional: {
        reviews: (db.teacherReviews || []).filter(
          (r) => !sessionId || r.sessionId === sessionId,
        ),
        meetings: (db.parentTeacherMeetings || []).filter(
          (m) => !sessionId || m.sessionId === sessionId,
        ),
      },
      charts: {
        workloadChart,
        homeworkDistChart,
        taskTrendChart,
        personalAttendanceTrend,
      },
    };
  },
};
