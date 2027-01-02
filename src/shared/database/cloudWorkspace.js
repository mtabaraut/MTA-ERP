import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  query,
  where,
  runTransaction,
  setDoc,
} from "firebase/firestore";
import { readEnv } from "../utils/env.js";
import { DEFAULT_LEAVE_TYPES, buildDefaultAcademicSessions } from "./defaults.js";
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
  "notices",
  "academicEvents",
];
const studentOwned = [
  "studentEnrollments",
  "guardianRelationships",
  "studentFeeAssessments",
  "studentFeePlans",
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
  "notifications",
];
const teacherOwned = [
  "teacherAssignments",
  "timetables",
  "homework",
  "learningResources",
  "syllabi",
  "tasks",
  "lessonPlans",
  "leaveApplications",
  "leaveBalances",
  "teacherSalarySettings",
  "teacherLeaveExceptions",
  "payrollEstimates",
  "staffAttendance",
  "teacherReviews",
  "assignmentEvaluations",
  "attendance",
  "activity",
  "notifications",
];
const clerkModules = {
  "payroll.manage": ["teachers", "teacherSalarySettings", "teacherLeaveExceptions"],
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
  let accountSnap = await getDoc(own).catch(() => null);
  if (!accountSnap?.exists()) {
    accountSnap = await getDocFromServer(own);
  }
  const account = accountSnap.data();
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
  function watch(ref, apply, onDenied) {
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
        }, 1500);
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
            // Render immediately on first snapshot (cache or server);
            // live listener continues streaming fresh server updates below.
            finishResolve();
            if (active === data) changed();
          },
          (err) => {
            if (onDenied && err.code === "permission-denied" && version === generation) {
              onDenied();
              finishResolve();
              if (active === data) changed();
              return;
            }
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
      if (
        key === "academicSessions" ||
        key === "students" ||
        key === "classes" ||
        key === "teacherAssignments" ||
        key === "notices"
      ) {
        data.sessionId = resolveActiveSessionId(data);
      }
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
      (k) => k !== "studentCounters" && k !== "portalLinks",
    ))
      rows(k);
    watch(
      collection(db, "portalLinks"),
      (snap) => {
        data.portalLinks = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      },
      () => { data.portalLinks = []; },
    );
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
        watch(
          collection(db, "portalLinks"),
          (snap) => {
            data.portalLinks = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          },
          () => { data.portalLinks = []; },
        );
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
            "learningResources",
            where("classId", "==", profile.classId),
            where("status", "==", "Published"),
          );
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
      watch(
        collection(db, "portalLinks"),
        (snap) => {
          data.portalLinks = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        },
        () => { data.portalLinks = []; },
      );
      watch(
        collection(db, "lessonPlans"),
        (snap) => {
          data.lessonPlans = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        },
        () => { data.lessonPlans = []; },
      );
      watch(
        collection(db, "studentFeePlans"),
        (snap) => {
          data.studentFeePlans = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        },
        () => { data.studentFeePlans = []; },
      );
      watch(
        collection(db, "timetables"),
        (snap) => {
          data.timetables = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        },
        () => { data.timetables = []; },
      );
      for (const key of [
        "syllabi",
        "syllabusChapters",
        "syllabusTopics",
        "approvalRequests",
        "leaveApplications",
        "leaveTypes",
        "attendance",
        "teachers",
        "notifications",
      ]) {
        watch(
          collection(db, key),
          (snap) => {
            const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
            data[key] =
              key === "leaveTypes" && !rows.length
                ? DEFAULT_LEAVE_TYPES.map((t) => ({ ...t }))
                : rows;
          },
          () => {
            data[key] =
              key === "leaveTypes"
                ? DEFAULT_LEAVE_TYPES.map((t) => ({ ...t }))
                : [];
          },
        );
      }
      for (const key of new Set([
        ...academic,
        ...(account.permissions || []).flatMap((p) => clerkModules[p] || []),
      ]))
        rows(key);
    } else if (account.role === "teacher") {
      single("teachers", id);
      watch(
        collection(db, "portalLinks"),
        (snap) => {
          data.portalLinks = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        },
        () => { data.portalLinks = []; },
      );
      // Older rules deny this optional catalogue. Keep the rest of the
      // workspace usable and discard any cached categories on denial.
      watch(
        collection(db, "leaveTypes"),
        (snap) => {
          const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          data.leaveTypes = rows.length
            ? rows
            : DEFAULT_LEAVE_TYPES.map((t) => ({ ...t }));
        },
        () => {
          data.leaveTypes = DEFAULT_LEAVE_TYPES.map((t) => ({ ...t }));
        },
      );
      rows("payrollRecords", where("teacherId","==",id), where("status","==","Published"));
      for (const key of academic) rows(key);
      for (const key of teacherOwned) rows(key, where("teacherId", "==", id));
      for (const key of [
        "examinations",
        "examinationClasses",
        "examinationSubjects",
        "assessmentComponents",
        "messageTemplates",
      ]) {
        watch(
          collection(db, key),
          (snap) => {
            data[key] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          },
          () => { data[key] = []; },
        );
      }
      for (const key of [
        "syllabusProgress",
        "noticeAcknowledgements",
        "studentMarks",
        "marksSubmissions",
        "marksCorrectionRequests",
        "teacherRemarks",
      ]) {
        watch(
          query(collection(db, key), where("teacherId", "==", id)),
          (snap) => {
            data[key] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          },
          () => { data[key] = []; },
        );
      }
      // Subscribe to student homework submissions for assignments owned by this teacher
      const hwSubStops = new Map();
      const hwSubGroups = {
        assignmentSubmissions: new Map(),
        assignmentSubmissionVersions: new Map(),
        submissionAttachments: new Map(),
        homeworkSubmissions: new Map(),
      };
      const syncHomeworkSubmissions = (hwDocs) => {
        const hwIds = [...new Set(hwDocs.map((h) => h.id).filter(Boolean))];
        const keySig = hwIds.slice().sort().join(",");
        if (hwSubStops.get("__sig") === keySig) return;
        for (const [k, stop] of hwSubStops.entries()) {
          if (k !== "__sig" && typeof stop === "function") stop();
        }
        hwSubStops.clear();
        hwSubStops.set("__sig", keySig);
        for (const col of Object.keys(hwSubGroups)) {
          hwSubGroups[col].clear();
          data[col] = [];
        }
        if (!hwIds.length) return;
        for (let n = 0; n < hwIds.length; n += 30) {
          const chunk = hwIds.slice(n, n + 30);
          for (const [col, field] of [
            ["assignmentSubmissions", "assignmentId"],
            ["assignmentSubmissionVersions", "assignmentId"],
            ["submissionAttachments", "assignmentId"],
            ["homeworkSubmissions", "homeworkId"],
          ]) {
            const stop = onSnapshot(
              query(collection(db, col), where(field, "in", chunk)),
              (snap) => {
                if (version !== generation) return;
                hwSubGroups[col].set(
                  n,
                  snap.docs.map((d) => ({ ...d.data(), id: d.id })),
                );
                data[col] = [...hwSubGroups[col].values()].flat();
                if (active === data) changed();
              },
              () => {
                hwSubGroups[col].set(n, []);
                data[col] = [...hwSubGroups[col].values()].flat();
                if (active === data) changed();
              },
            );
            hwSubStops.set(`${col}:${n}`, stop);
            stops.push(stop);
          }
        }
      };
      watch(
        query(collection(db, "homework"), where("teacherId", "==", id)),
        (snap) => {
          const hwDocs = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          data.homework = hwDocs;
          syncHomeworkSubmissions(hwDocs);
        },
        () => { data.homework = []; },
      );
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
        const feePlanGroups = new Map();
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
          watch(
            query(
              collection(db, "studentFeePlans"),
              where("classId", "in", ids.slice(n, n + 30)),
            ),
            (s) => {
              feePlanGroups.set(
                n,
                s.docs.map((d) => ({ ...d.data(), id: d.id })),
              );
              data.studentFeePlans = [...feePlanGroups.values()].flat();
            },
            () => { data.studentFeePlans = []; },
          );
        }
      }
    } else throw Error("Unsupported school role.");
  }
  await Promise.all(jobs);
  if (generation !== version) throw Error("Session changed.");
  data.sessionId = resolveActiveSessionId(data);
  active = data;
  changed();
  return data;
}
function resolveActiveSessionId(data) {
  const sessions = Array.isArray(data?.academicSessions)
    ? [...data.academicSessions]
    : [];
  const referencedCounts = new Map();
  for (const key of ["students", "teacherAssignments", "classes", "notices"]) {
    for (const row of data?.[key] || []) {
      const sid = row?.sessionId;
      if (sid && typeof sid === "string") {
        referencedCounts.set(sid, (referencedCounts.get(sid) || 0) + 1);
      }
    }
  }
  const hasActiveSession = sessions.some((s) => s.status === "Active");
  const defaults = buildDefaultAcademicSessions();
  const missingDefaultActive =
    !hasActiveSession ||
    (referencedCounts.has(defaults.sessionId) &&
      !sessions.some((s) => s.id === defaults.sessionId));
  if (missingDefaultActive) {
    for (const def of defaults.academicSessions) {
      if (!sessions.some((s) => s.id === def.id)) {
        sessions.push(def);
      }
    }
    if (data && Array.isArray(data.academicSessions)) {
      data.academicSessions = sessions;
    }
  }
  if (!sessions.length) return data?.sessionId || defaults.sessionId;
  // Prefer an Active session that actually owns records, else latest year-named Active session
  const activeSessions = sessions.filter((s) => s.status === "Active");
  if (activeSessions.length) {
    const sorted = [...activeSessions].sort((a, b) => {
      const ac = referencedCounts.get(a.id) || 0;
      const bc = referencedCounts.get(b.id) || 0;
      if (ac !== bc) return bc - ac;
      const ay = /^session-(\d{4})/.exec(a.id || "")?.[1] || "";
      const by = /^session-(\d{4})/.exec(b.id || "")?.[1] || "";
      if (ay !== by) return by.localeCompare(ay);
      return String(b.name || "").localeCompare(String(a.name || ""));
    });
    return sorted[0].id;
  }
  // If somehow still no Active session, prefer the session most referenced by records
  if (referencedCounts.size > 0) {
    const [topId] = [...referencedCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    return topId;
  }
  return sessions[0].id || "";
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
