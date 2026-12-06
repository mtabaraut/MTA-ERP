import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { getFirestore } from "firebase-admin/firestore";
export const syncTeacherAccess = onDocumentWritten(
  "teacherAssignments/{assignment}",
  async (event) => {
    const db = getFirestore();
    const ids = new Set(
      [
        event.data.before.data()?.teacherId,
        event.data.after.data()?.teacherId,
      ].filter(Boolean),
    );
    for (const id of ids)
      await db.runTransaction(async (tx) => {
        const ref = db.collection("teacherAccess").doc(id);
        await tx.get(ref);
        const allocations = await tx.get(
          db.collection("teacherAssignments").where("teacherId", "==", id),
        );
        const date = new Date().toISOString().slice(0, 10);
        const classIds = [
          ...new Set(
            allocations.docs
              .map((d) => d.data())
              .filter(
                (a) =>
                  !["Archived", "Inactive", "Cancelled"].includes(a.status) &&
                  (!a.startDate || a.startDate <= date) &&
                  (!a.endDate || date <= a.endDate),
              )
              .map((a) => a.classId)
              .filter(Boolean),
          ),
        ];
        tx.set(ref, { classIds });
      });
  },
);
export const syncStudentAttendance = onDocumentWritten(
  "attendance/{register}",
  async (event) => {
    const db = getFirestore(),
      registerId = event.params.register;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(db.collection("attendance").doc(registerId));
      const previous = await tx.get(
        db
          .collection("studentAttendance")
          .where("registerId", "==", registerId),
      );
      const r = snap.data(),
        remaining = new Set(previous.docs.map((d) => d.id));
      for (const [studentId, mark] of Object.entries(
        r?.status === "Submitted" ? r.marks : {},
      )) {
        const ref = db
          .collection("studentAttendance")
          .doc(registerId + "__" + studentId);
        remaining.delete(ref.id);
        tx.set(ref, {
          id: ref.id,
          studentId,
          registerId,
          classId: r.classId,
          date: r.date,
          sessionId: r.sessionId,
          status: r.status,
          marks: { [studentId]: mark },
        });
      }
      for (const id of remaining)
        tx.delete(db.collection("studentAttendance").doc(id));
    });
  },
);
