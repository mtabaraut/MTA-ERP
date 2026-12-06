// Explicit local fixture for the demo project. No production configuration is accepted.
import { createRequire } from "node:module";
const require = createRequire(new URL("../../functions/package.json", import.meta.url));
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
const app = require("firebase-admin/app").initializeApp({ projectId: "demo-mta-audit" });
const auth = require("firebase-admin/auth").getAuth(app);
const db = require("firebase-admin/firestore").getFirestore(app);
const uid = "local-demo-admin";
const email = "local-demo-admin@example.test";
const users = db.collection("users");
const matches = await users.where("loginId", "==", "admin").get();
if (matches.docs.some(doc => doc.id !== uid)) throw Error("The admin login ID is already assigned.");
const existing = await auth.getUser(uid).catch(error => {
  if (error.code !== "auth/user-not-found") throw error;
  return null;
});
if (existing && existing.email !== email) throw Error("Unexpected local fixture identity.");
if (!existing) await auth.createUser({uid, email, password: "AdminDemo1", displayName: "Local Demo Admin"});
if (!(await users.doc(uid).get()).exists) {
  await users.doc(uid).create({id:uid, uid, email, loginId:"admin", name:"Local Demo Admin", role:"admin", status:"Active", accountStatus:"Active", permissions:[]});
}
console.log("Local emulator admin fixture ready.");
