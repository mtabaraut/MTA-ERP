import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  where,
  runTransaction,
  setDoc,
} from "firebase/firestore";
import { readEnv } from "../utils/env.js";
import {
  getFirebaseAuth,
  getFirestoreDb,
} from "../../config/firebase/index.js";
import {
  WORKSPACE_COLLECTION_KEYS,
  SCHOOL_WORKSPACE_ID,
  buildWorkspaceDiffOperations,
} from "../../teacher-portal/services/firestoreSync.js";

let active,
  generation = 0,
  stops = [],
  ready,
  owner;
const changed = () => window.dispatchEvent(new Event("mta-workspace-change"));
export function closeCloudWorkspace() {
  generation++;
  for (const stop of stops) stop();
  stops = [];
  active = null;
  owner = null;
  ready = null;
}
export function cloudData() {
  if (!active || owner !== getFirebaseAuth()?.currentUser?.uid)
    throw Error("Waiting for the authorised school workspace.");
  return active;
}
export function startCloudWorkspace(user) {
  if (owner === user.uid && ready) return ready;
  closeCloudWorkspace();
  owner = user.uid;
  const version = generation;
  ready = open(user.uid, version).catch((err) => {
    if (version === generation) closeCloudWorkspace();
    throw err;
  });
  return ready;
}
const academic = [
  "academicSessions",
  "classes",
  "sections",
  "subjects",
  "gradingSchemes",
];
const studentOwned = [
  "studentEnrollments",
  "guardianRelationships",
  "studentFeeAssessments",
  "feeInstalments",
  "feePayments",
  "feeReceipts",
  "paymentAllocations",
  "assignmentSubmissions",
  "assignmentEvaluations",
  "resourceBookmarks",
  "certificateRecords",
  "studentDocumentRequests",
  "studentProfileCorrectionRequests",
];
const teacherOwned = [
  "teacherAssignments",
  "timetables",
  "homework",
  "syllabi",
  "tasks",
  "lessonPlans",
  "leaveApplications",
  "leaveBalances",
  "payrollRecords",
  "staffAttendance",
  "teacherReviews",
  "assignmentEvaluations",
  "attendance",
  "activity",
  "notifications",
];
const clerkModules = {
  "students.view": ["students", "studentEnrollments"],
  "students.create": [
    "students",
    "studentEnrollments",
    "admissionApplications",
    "admissionEnquiries",
  ],
  "guardians.view": ["guardianRelationships"],
  "teachers.view": ["teachers", "teacherAssignments"],
  "fees.view": [
    "students",
    "studentFeeAssessments",
    "feeInstalments",
    "feePayments",
    "feeReceipts",
    "paymentAllocations",
    "feeStructures",
    "feeCategories",
  ],
  "fees.collect": [
    "students",
    "studentFeeAssessments",
    "feeInstalments",
    "feePayments",
    "feeReceipts",
    "paymentAllocations",
    "feeStructures",
    "feeCategories",
  ],
  "timetable.view": ["timetables"],
  "attendance.view": ["attendance", "staffAttendance"],
  "examinations.monitor": [
    "examinations",
    "examinationResponsibilities",
    "examinationClasses",
    "examinationSubjects",
  ],
  "marks.view": ["studentMarks"],
  "results.view": ["examinationResults"],
  "documents.manage": ["studentDocuments"],
  "certificates.generate": ["certificateRecords", "certificateTemplates"],
};
async function open(uid, version) {
  const db = getFirestoreDb(),
    own = doc(db, "users", uid);
  const account = (await getDocFromServer(own)).data();
  if (account?.status !== "Active" || account.accountStatus === "Disabled")
    throw Error("School account is unavailable.");
  const data = {
    schema: 2,
    settings: {},
    teacherPreferences: {},
    studentPreferences: {},
    ...Object.fromEntries(WORKSPACE_COLLECTION_KEYS.map((k) => [k, []])),
  };
  const jobs = [];
  function watch(ref, apply) {
    jobs.push(
      new Promise((resolve, reject) => {
        if (version !== generation) {
          reject(Error("Session changed."));
          return;
        }
        let settled = false;
        const finishResolve = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve();
          }
        };
        const finishReject = (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        };
        const timer = setTimeout(() => {
          finishResolve();
        }, 8000);
        const stop = onSnapshot(
          ref,
          { includeMetadataChanges: true },
          (snap) => {
            if (version !== generation) {
              finishReject(Error("Session changed."));
              return;
            }
            if (snap.metadata.hasPendingWrites) return;
            apply(snap);
            if (!snap.metadata.fromCache) {
              finishResolve();
            }
            if (active === data) changed();
          },
          (err) => {
            finishReject(err);
            if (version === generation && active === data) {
              closeCloudWorkspace();
              window.dispatchEvent(
                new CustomEvent("mta-cloud-error", { detail: err.message }),
              );
            }
          },
        );
        stops.push(() => {
          stop();
          finishReject(Error("Session changed."));
        });
      }),
    );
  }
  function rows(key, ...constraints) {
    watch(query(collection(db, key), ...constraints), (snap) => {
      data[key] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    });
  }
  function single(key, id) {
    watch(doc(db, key, id), (s) => {
      data[key] = s.exists() ? [{ ...s.data(), id: s.id }] : [];
    });
  }
  function restart() {
    closeCloudWorkspace();
    window.dispatchEvent(new Event("mta-cloud-reload"));
  }
  if (account.role === "admin") {
    for (const k of WORKSPACE_COLLECTION_KEYS.filter(
      (k) => k !== "studentCounters",
    ))
      rows(k);
    watch(doc(db, "workspaces", SCHOOL_WORKSPACE_ID), (s) =>
      Object.assign(data, s.exists() ? s.data() : {}),
    );
    watch(own, (s) => {
      if (s.data()?.role !== "admin" || s.data()?.status !== "Active")
        restart();
    });
  } else {
    watch(own, (s) => {
      const u = s.data();
      if (
        !u ||
        u.status !== "Active" ||
        u.role !== account.role ||
        u.accountStatus === "Disabled" ||
        u.profileId !== account.profileId ||
        !!u.mustChangePassword !== !!account.mustChangePassword ||
        JSON.stringify(u.permissions) !== JSON.stringify(account.permissions)
      ) {
        restart();
        return;
      }
      data.users = [{ ...u, id: uid }];
    });
    const id = account.profileId;
    if (!id) throw Error("School account has no linked profile.");
    if (account.role === "student") {
      if (!account.mustChangePassword) {
        const profile = (
          await getDocFromServer(doc(db, "students", id))
        ).data();
        if (!profile) throw Error("Student profile is unavailable.");
        watch(doc(db, "students", id), (s) => {
          if (s.data()?.classId !== profile.classId) {
            restart();
            return;
          }
          data.students = [{ ...s.data(), id }];
        });
        for (const key of academic) rows(key);
        for (const key of studentOwned) rows(key, where("studentId", "==", id));
        rows(
          "examinationResults",
          where("studentId", "==", id),
          where("published", "==", true),
        );
        rows("examinations", where("resultStatus", "==", "Published"));
        watch(
          query(
            collection(db, "studentAttendance"),
            where("studentId", "==", id),
          ),
          (s) => {
            data.attendance = s.docs.map((d) => d.data());
          },
        );
        if (profile.classId) {
          rows(
            "homework",
            where("classId", "==", profile.classId),
            where("state", "==", "Published"),
          );
          rows(
            "timetables",
            where("classId", "==", profile.classId),
            where("status", "==", "Published"),
          );
        }
      }
    } else if (account.role === "clerk") {
      single("clerks", id);
      for (const key of new Set([
        ...academic,
        ...(account.permissions || []).flatMap((p) => clerkModules[p] || []),
      ]))
        rows(key);
    } else if (account.role === "teacher") {
      single("teachers", id);
      for (const key of academic) rows(key);
      for (const key of teacherOwned) rows(key, where("teacherId", "==", id));
      rows(
        "examinationResponsibilities",
        where("responsibleTeacherId", "==", id),
      );
      const classSnap = await getDocFromServer(doc(db, "teacherAccess", id));
      const ids = classSnap.data()?.classIds || [];
      watch(doc(db, "teacherAccess", id), (s) => {
        if (JSON.stringify(s.data()?.classIds || []) !== JSON.stringify(ids))
          restart();
      });
      if (ids.length) {
        const groups = new Map();
        for (let n = 0; n < ids.length; n += 30) {
          watch(
            query(
              collection(db, "students"),
              where("classId", "in", ids.slice(n, n + 30)),
            ),
            (s) => {
              groups.set(
                n,
                s.docs.map((d) => ({ ...d.data(), id: d.id })),
              );
              data.students = [...groups.values()].flat();
            },
          );
        }
      }
    } else throw Error("Unsupported school role.");
  }
  await Promise.all(jobs);
  if (generation !== version) throw Error("Session changed.");
  data.sessionId ||=
    data.academicSessions.find((s) => s.status === "Active")?.id || "";
  active = data;
  changed();
  return data;
}
function comparable(value) {
  if (Array.isArray(value)) return value.map(comparable);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, comparable(value[k])]),
    );
  return value;
}
export async function commitCloudChange(operation) {
  const source = cloudData(),
    before = structuredClone(source),
    after = structuredClone(before);
  const result = await operation(after);
  if (source !== active) throw Error("Session changed. Please retry.");
  const ops = buildWorkspaceDiffOperations(before, after, {
    workspaceId: SCHOOL_WORKSPACE_ID,
  });
  if (ops.length > 450)
    throw Error(
      "This operation exceeds the atomic write limit. Split it into smaller batches.",
    );
  if (ops.length)
    await runTransaction(getFirestoreDb(), async (tx) => {
      const refs = ops.map((op) => doc(getFirestoreDb(), op.collection, op.id));
      const snapshots = await Promise.all(
        refs.map((ref, i) =>
          before[ops[i].collection]?.some?.((r) => r.id === ops[i].id) ||
          ops[i].collection === "workspaces"
            ? tx.get(ref)
            : null,
        ),
      );
      for (const [i, op] of ops.entries()) {
        const old = before[op.collection]?.find?.((r) => r.id === op.id);
        if (op.collection !== "workspaces") {
          const remote = snapshots[i]?.exists()
            ? { ...snapshots[i].data(), id: op.id }
            : undefined;
          if (
            JSON.stringify(comparable(old)) !==
            JSON.stringify(comparable(remote))
          )
            throw Error(
              "A record changed on another device. Refresh and retry.",
            );
        } else {
          const remote = snapshots[i].data() || {};
          for (const k of Object.keys(op.data))
            if (
              JSON.stringify(comparable(remote[k])) !==
                JSON.stringify(comparable(before[k])) &&
              JSON.stringify(comparable(before[k])) !==
                JSON.stringify(comparable(op.data[k]))
            )
              throw Error("Workspace settings changed. Refresh and retry.");
          op.data = Object.fromEntries(
            Object.entries(op.data).filter(
              ([k, v]) =>
                JSON.stringify(comparable(before[k])) !==
                JSON.stringify(comparable(v)),
            ),
          );
        }
        if (op.type === "delete") tx.delete(refs[i]);
        else tx.set(refs[i], op.data, { merge: op.merge ?? false });
      }
    });
  if (
    readEnv("VITE_FIREBASE_USE_FUNCTIONS") !== "true" &&
    ops.some((op) => op.collection === "teacherAssignments")
  ) {
    const teacherIds = new Set();
    for (const op of ops) {
      if (op.collection !== "teacherAssignments") continue;
      const prevRow = before.teacherAssignments?.find((r) => r.id === op.id);
      if (prevRow?.teacherId) teacherIds.add(prevRow.teacherId);
      if (op.data?.teacherId) teacherIds.add(op.data.teacherId);
    }
    await Promise.all(
      [...teacherIds].map((tId) => {
        const classIds = [
          ...new Set(
            (after.teacherAssignments || [])
              .filter((a) => a.teacherId === tId && a.status !== "Archived")
              .map((a) => a.classId)
              .filter(Boolean),
          ),
        ];
        return setDoc(doc(getFirestoreDb(), "teacherAccess", tId), { classIds });
      }),
    );
  }
  return result;
}
