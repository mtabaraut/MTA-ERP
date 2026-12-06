import { dayOffset, weekday } from "../../../src/shared/utils/dates.js";

export const DEFAULT_STAFF_ATTENDANCE_POLICY = Object.freeze({
  scheduledStart: "08:00",
  scheduledEnd: "14:30",
  lateGraceMinutes: 15,
  earlyGraceMinutes: 15,
  timezone: "Asia/Kolkata",
});

export function createMockStaffAttendance({ sessionId, teacherId, date }) {
  const records = [];

  for (let offset = -28; offset <= -1; offset++) {
    const d = dayOffset(offset, date);
    const dow = weekday(d);
    if (dow === 0) continue; // Sunday weekly off

    if (offset === -14) {
      records.push({
        id: `sa_${teacherId}_${d}`,
        teacherId,
        academicSessionId: sessionId,
        sessionId,
        date: d,
        status: "Holiday",
        checkInTime: null,
        checkOutTime: null,
        workingMinutes: 0,
        isLate: false,
        isEarlyDeparture: false,
        remarks: "Declared school holiday",
        isDemo: true,
        submitted: true,
      });
      continue;
    }

    if (offset === -9) {
      records.push({
        id: `sa_${teacherId}_${d}`,
        teacherId,
        academicSessionId: sessionId,
        sessionId,
        date: d,
        status: "On Leave",
        checkInTime: null,
        checkOutTime: null,
        workingMinutes: 0,
        isLate: false,
        isEarlyDeparture: false,
        remarks: "Approved Casual Leave",
        isDemo: true,
        submitted: true,
      });
      continue;
    }

    const isLate = offset === -18 || offset === -6;
    const isEarly = offset === -11;
    const checkIn = isLate ? "08:22" : "07:54";
    const checkOut = dow === 6 ? "12:45" : isEarly ? "13:55" : "14:35";
    const [inH, inM] = checkIn.split(":").map(Number);
    const [outH, outM] = checkOut.split(":").map(Number);
    const workingMinutes = outH * 60 + outM - (inH * 60 + inM);

    records.push({
      id: `sa_${teacherId}_${d}`,
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      date: d,
      status: isLate ? "Late" : "Present",
      checkInTime: checkIn,
      checkOutTime: checkOut,
      workingMinutes,
      isLate,
      isEarlyDeparture: isEarly,
      remarks: isLate
        ? "Traffic delay near Baraut crossing"
        : isEarly
          ? "Prior permission for medical appointment"
          : "",
      isDemo: true,
      submitted: true,
    });
  }

  const staffAttendanceCorrectionRequests = [
    {
      id: "sac-1",
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      date: dayOffset(-6, date),
      existingRecord: "Late · Check-in 08:22, Check-out 14:35",
      correctionType: "Incorrect recorded time",
      requestedCorrection: "Check-in 07:58 (morning gate biometric delay)",
      reason: "Reached school gate before 08:00; biometric sync queue delayed entry.",
      attachments: [],
      status: "Pending",
      reviewRemarks: "",
      createdAt: dayOffset(-5, date) + "T09:10:00.000Z",
    },
    {
      id: "sac-2",
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      date: dayOffset(-18, date),
      existingRecord: "Late · Check-in 08:22",
      correctionType: "Incorrect attendance status",
      requestedCorrection: "Mark Present (morning assembly duty)",
      reason: "Assigned gate welcome duty by coordinator.",
      attachments: [],
      status: "Approved",
      reviewRemarks: "Verified by Principal's Office (Simulated).",
      createdAt: dayOffset(-17, date) + "T10:00:00.000Z",
    },
  ];

  return {
    staffAttendancePolicy: { ...DEFAULT_STAFF_ATTENDANCE_POLICY },
    staffAttendance: records,
    staffAttendanceCorrectionRequests,
  };
}
