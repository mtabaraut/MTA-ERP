import { seed, seedPhase2, seedPhase3 } from "../data/seed.js";
import { buildDerivedNotifications } from "./noticeService.js";
import { today } from "../../shared/utils/dates.js";
import { STORAGE_KEYS } from "../../shared/constants/storageKeys.js";
import { isFirebaseConfigured } from "../../config/firebase/index.js";
import {
  loadWorkspaceFromFirestore,
  syncWorkspaceToFirestore,
} from "./firestoreSync.js";
import {
  readJsonStore,
  writeJsonStore,
  withStoreLock,
} from "../../shared/utils/storage.js";

export const STORE_KEY = STORAGE_KEYS.TEACHER_WORKSPACE;
const delay = () => new Promise((resolve) => setTimeout(resolve, 65));

function hydrateStore(data) {
  if ("lessonPlans" in data) delete data.lessonPlans;
  if (data.preferences && "lessonPlans" in data.preferences) {
    delete data.preferences.lessonPlans;
  }
  if (
    data.syllabi &&
    data.examinations &&
    data.notices &&
    data.tasks &&
    data.staffAttendance &&
    data.leaveApplications &&
    data.conversations
  ) {
    return data;
  }
  const date = today();
  const patch2 = seedPhase2({
    sessionId: data.sessionId,
    classes: data.classes,
    teacherAssignments: data.teacherAssignments,
    students: data.students,
    date,
  });
  const patch3 = seedPhase3({
    sessionId: data.sessionId,
    classes: data.classes,
    students: data.students,
    date,
  });
  for (const [k, v] of Object.entries({ ...patch2, ...patch3 })) {
    if (!data[k]) data[k] = v;
  }
  data.preferences = {
    syllabus: true,
    examinations: true,
    calendar: true,
    tasks: true,
    leave: true,
    communication: true,
    staffAttendance: true,
    language: "en-IN",
    ...data.preferences,
  };
  data.notifications = buildDerivedNotifications(data);
  return data;
}

export function readStore() {
  const existing = readJsonStore(STORE_KEY);
  if (existing) {
    if (existing.schema !== 1)
      throw Error("This workspace uses an unsupported data version.");
    return hydrateStore(existing);
  }
  const data = seed();
  writeJsonStore(STORE_KEY, data);
  return data;
}

export async function loadWorkspace() {
  if (isFirebaseConfigured()) {
    const remote = await loadWorkspaceFromFirestore({ seedFactory: seed });
    if (remote.schema !== 1) {
      throw Error("This workspace uses an unsupported data version.");
    }
    const hydrated = hydrateStore(remote);
    writeJsonStore(STORE_KEY, hydrated);
    return hydrated;
  }
  await delay();
  return readStore();
}

export async function change(mutator) {
  if (isFirebaseConfigured()) {
    return withStoreLock(STORE_KEY, async () => {
      const existing = readJsonStore(STORE_KEY);
      const base = existing
        ? hydrateStore(existing)
        : hydrateStore(await loadWorkspaceFromFirestore({ seedFactory: seed }));
      const prevDb = structuredClone(base);
      const nextDb = structuredClone(base);
      mutator(nextDb);
      nextDb.notifications = buildDerivedNotifications(nextDb);
      await syncWorkspaceToFirestore(prevDb, nextDb);
      writeJsonStore(STORE_KEY, nextDb);
      return nextDb;
    });
  }

  await delay();
  function save() {
    const data = readStore();
    mutator(data);
    data.notifications = buildDerivedNotifications(data);
    writeJsonStore(STORE_KEY, data);
    return data;
  }
  return withStoreLock(STORE_KEY, save);
}

export function logActivity(db, text) {
  db.activity.unshift({
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    text,
  });
  db.activity = db.activity.slice(0, 40);
}
