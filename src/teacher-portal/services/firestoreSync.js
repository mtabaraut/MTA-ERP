import { FIRESTORE_COLLECTIONS } from "../../config/firebase/index.js";
import {
  batchCommit,
  getDocument,
  listCollection,
} from "../../shared/services/firestoreService.js";

export const DEFAULT_WORKSPACE_ID = "teacher-portal-default";
export const SCHOOL_WORKSPACE_ID = "school-erp-v2";

export const WORKSPACE_META_KEYS = Object.freeze([
  "schema",
  "examinationSchema",
  "clerkSchema",
  "studentSchema",
  "sessionId",
  "staffAttendancePolicy",
  "teacherPreferences",
  "studentPreferences",
  "preferences",
  "settings",
  "examinationSettings",
]);

export const WORKSPACE_COLLECTION_KEYS = Object.freeze([
  "academicSessions",
  "users",
  "clerks",
  "teachers",
  "subjects",
  "classes",
  "sections",
  "teacherAssignments",
  "students",
  "studentEnrollments",
  "attendance",
  "attendanceCorrectionRequests",
  "timetables",
  "homework",
  "homeworkSubmissions",
  "syllabi",
  "syllabusChapters",
  "syllabusTopics",
  "syllabusProgress",
  "gradingSchemes",
  "assessmentComponents",
  "examinations",
  "examinationClasses",
  "examinationSubjects",
  "examinationResponsibilities",
  "examinationStudentRoster",
  "studentMarks",
  "marksSubmissions",
  "marksCorrectionRequests",
  "marksRevisionHistory",
  "examinationResults",
  "resultVersions",
  "teacherRemarks",
  "academicEvents",
  "notices",
  "noticeAcknowledgements",
  "tasks",
  "taskSubmissions",
  "taskReviews",
  "taskActivity",
  "staffAttendance",
  "staffAttendanceCorrectionRequests",
  "leaveTypes",
  "leaveBalances",
  "leaveApplications",
  "leaveApprovals",
  "guardianRelationships",
  "messageTemplates",
  "conversations",
  "messages",
  "parentTeacherMeetings",
  "teacherReviews",
  "payrollRecords",
  "lessonPlans",
  "auditLogs",
  "notifications",
  "activity",
  "admissionEnquiries",
  "admissionApplications",
  "feeCategories",
  "feeStructures",
  "feeStructureVersions",
  "studentFeeAssessments",
  "feeInstalments",
  "feePayments",
  "paymentAllocations",
  "feeReceipts",
  "feeReceiptCancellationRequests",
  "feeConcessionRequests",
  "feeConcessions",
  "feeRefundRequests",
  "feeAdjustments",
  "certificateTemplates",
  "certificateRecords",
  "studentDocuments",
  "examSchedules",
  "idCardHistory",
  "approvalRequests",
  "assignmentSubmissions",
  "assignmentSubmissionVersions",
  "submissionAttachments",
  "assignmentEvaluations",
  "learningResources",
  "resourceBookmarks",
  "studentProfileCorrectionRequests",
  "studentDocumentRequests",
]);

function extractWorkspaceMeta(db) {
  const meta = {};
  for (const key of WORKSPACE_META_KEYS) {
    if (key in db && db[key] !== undefined) {
      meta[key] = db[key];
    }
  }
  return meta;
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return (
    "{" +
    keys
      .filter((k) => value[k] !== undefined)
      .map((k) => JSON.stringify(k) + ":" + stableStringify(value[k]))
      .join(",") +
    "}"
  );
}

/**
 * Builds minimal Firestore batch operations by diffing `prevDb` against `nextDb`.
 */
export function buildWorkspaceDiffOperations(
  prevDb,
  nextDb,
  { workspaceId = DEFAULT_WORKSPACE_ID, forceAll = false } = {},
) {
  const operations = [];
  const nextMeta = extractWorkspaceMeta(nextDb);
  const prevMeta = prevDb ? extractWorkspaceMeta(prevDb) : null;

  if (
    forceAll ||
    !prevMeta ||
    stableStringify(prevMeta) !== stableStringify(nextMeta)
  ) {
    operations.push({
      type: "set",
      collection: FIRESTORE_COLLECTIONS.WORKSPACES,
      id: workspaceId,
      data: nextMeta,
      merge: true,
    });
  }

  for (const collectionKey of WORKSPACE_COLLECTION_KEYS) {
    const nextItems = Array.isArray(nextDb?.[collectionKey])
      ? nextDb[collectionKey]
      : [];
    const prevItems =
      !forceAll && Array.isArray(prevDb?.[collectionKey])
        ? prevDb[collectionKey]
        : [];

    const prevMap = new Map(
      prevItems
        .filter((item) => item && item.id != null)
        .map((item) => [String(item.id), item]),
    );
    const nextIds = new Set();

    for (const item of nextItems) {
      if (!item || item.id == null) continue;
      const id = String(item.id);
      nextIds.add(id);
      const prevItem = prevMap.get(id);
      if (
        forceAll ||
        !prevItem ||
        stableStringify(prevItem) !== stableStringify(item)
      ) {
        operations.push({
          type: "set",
          collection: collectionKey,
          id,
          data: item,
          merge: false,
        });
      }
    }

    if (!forceAll && prevDb) {
      for (const prevId of prevMap.keys()) {
        if (!nextIds.has(prevId)) {
          operations.push({
            type: "delete",
            collection: collectionKey,
            id: prevId,
          });
        }
      }
    }
  }

  return operations;
}

export async function syncWorkspaceToFirestore(
  prevDb,
  nextDb,
  { workspaceId = DEFAULT_WORKSPACE_ID, forceAll = false } = {},
) {
  const operations = buildWorkspaceDiffOperations(prevDb, nextDb, {
    workspaceId,
    forceAll,
  });
  if (operations.length === 0) return 0;
  return batchCommit(operations);
}

export async function loadWorkspaceFromFirestore({
  workspaceId = DEFAULT_WORKSPACE_ID,
  seedFactory,
} = {}) {
  const metaDoc = await getDocument(
    FIRESTORE_COLLECTIONS.WORKSPACES,
    workspaceId,
  );

  if (!metaDoc) {
    if (typeof seedFactory !== "function") {
      throw new Error("Workspace does not exist in Firestore yet.");
    }
    const seeded = seedFactory();
    await syncWorkspaceToFirestore(null, seeded, {
      workspaceId,
      forceAll: true,
    });
    return seeded;
  }

  const entries = await Promise.all(
    WORKSPACE_COLLECTION_KEYS.map(async (key) => [
      key,
      await listCollection(key),
    ]),
  );

  const data = {
    schema: metaDoc.schema ?? 2,
    sessionId: metaDoc.sessionId,
    staffAttendancePolicy: metaDoc.staffAttendancePolicy,
    ...(metaDoc.teacherPreferences
      ? { teacherPreferences: metaDoc.teacherPreferences }
      : {}),
    ...(metaDoc.preferences ? { preferences: metaDoc.preferences } : {}),
    ...(metaDoc.settings ? { settings: metaDoc.settings } : {}),
    ...Object.fromEntries(entries),
  };

  return data;
}
