export { STORE_KEY } from "../../shared/database/database.js";
export {
  readTeacherWorkspace as readStore,
  changeTeacherWorkspace as change,
} from "../../shared/database/teacherWorkspace.js";
import { hydrateDatabaseFromFirestore } from "../../shared/database/database.js";
import { readTeacherWorkspace } from "../../shared/database/teacherWorkspace.js";

export async function loadWorkspace() {
  await hydrateDatabaseFromFirestore();
  return readTeacherWorkspace();
}

export function logActivity(db, text) {
  db.activity.unshift({
    id: crypto.randomUUID(),
    teacherId: db.teacherId,
    date: new Date().toISOString(),
    text,
  });
}
