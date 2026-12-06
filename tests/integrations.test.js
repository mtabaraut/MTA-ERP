import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  getFirebaseStatus,
  isFirebaseConfigured,
} from "../src/config/firebase/index.js";
import {
  buildCloudinaryImageUrl,
  getCloudinaryStatus,
  isCloudinaryConfigured,
  uploadToCloudinary,
} from "../src/config/cloudinary/index.js";
import { sanitizeForFirestore } from "../src/shared/services/firestoreService.js";
import {
  getPreview,
  uploadFile,
  uploadImage,
} from "../src/shared/services/fileService.js";
import {
  DEFAULT_WORKSPACE_ID,
  buildWorkspaceDiffOperations,
} from "../src/teacher-portal/services/firestoreSync.js";
import { authService } from "../src/shared/services/authService.js";
import { installDemoWorkspace } from "./fixtures/seedDemoWorkspace.js";
import { teacherService } from "../src/teacher-portal/services/teacherService.js";
import { readStore } from "../src/teacher-portal/services/store.js";

const ENV_KEYS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_APP_ID",
  "VITE_CLOUDINARY_CLOUD_NAME",
  "VITE_CLOUDINARY_UPLOAD_PRESET",
  "VITE_CLOUDINARY_FOLDER",
];

class Storage {
  values = new Map();
  getItem(k) {
    return this.values.get(k) ?? null;
  }
  setItem(k, v) {
    this.values.set(k, String(v));
  }
  removeItem(k) {
    this.values.delete(k);
  }
}

beforeEach(async () => {
  for (const k of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(globalThis, k, {
      value: new Storage(),
      configurable: true,
    });
  }
  installDemoWorkspace();
  await authService.login("MTA-014", "TeacherDemo1", false);
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

test("Firebase and Cloudinary report unconfigured by default and configured when env vars exist", () => {
  assert.equal(isFirebaseConfigured(), false);
  assert.equal(getFirebaseStatus().mode, "demo-local-storage");
  assert.equal(isCloudinaryConfigured(), false);
  assert.equal(getCloudinaryStatus().mode, "local-preview");

  process.env.VITE_FIREBASE_API_KEY = "test-api-key";
  process.env.VITE_FIREBASE_AUTH_DOMAIN = "test.firebaseapp.com";
  process.env.VITE_FIREBASE_PROJECT_ID = "test-project";
  process.env.VITE_FIREBASE_APP_ID = "1:123:web:abc";

  assert.equal(isFirebaseConfigured(), true);
  assert.equal(getFirebaseStatus().mode, "firestore-live");

  process.env.VITE_CLOUDINARY_CLOUD_NAME = "demo-cloud";
  process.env.VITE_CLOUDINARY_UPLOAD_PRESET = "unsigned-preset";
  assert.equal(isCloudinaryConfigured(), true);
  assert.equal(getCloudinaryStatus().mode, "cloudinary-live");
});

test("sanitizeForFirestore strips undefined, converts Dates, and preserves sentinel objects", () => {
  class FakeSentinel {
    _methodName = "serverTimestamp";
  }
  const sentinel = new FakeSentinel();
  const date = new Date("2026-01-15T10:00:00.000Z");

  const sanitized = sanitizeForFirestore({
    keep: "ok",
    drop: undefined,
    when: date,
    nested: { a: 1, b: undefined },
    list: [1, undefined, { x: undefined, y: 2 }],
    updatedAt: sentinel,
  });

  assert.equal("drop" in sanitized, false);
  assert.equal(sanitized.keep, "ok");
  assert.equal(sanitized.when, "2026-01-15T10:00:00.000Z");
  assert.deepEqual(sanitized.nested, { a: 1 });
  assert.deepEqual(sanitized.list, [1, null, { y: 2 }]);
  assert.equal(sanitized.updatedAt, sentinel);
});

test("buildWorkspaceDiffOperations emits full seed on initial sync and minimal diffs on updates", () => {
  const prev = {
    schema: 1,
    sessionId: "s-1",
    preferences: { attendance: true },
    activity: [],
    homework: [
      { id: "hw-1", title: "Algebra" },
      { id: "hw-2", title: "Geometry" },
    ],
    students: [{ id: "st-1", name: "Aanya" }],
  };

  const fullOps = buildWorkspaceDiffOperations(null, prev, { forceAll: true });
  assert.equal(fullOps.length, 4);
  assert.equal(fullOps[0].id, DEFAULT_WORKSPACE_ID);

  const next = {
    ...prev,
    homework: [
      { id: "hw-1", title: "Algebra Updated" },
      { id: "hw-3", title: "Trigonometry" },
    ],
  };

  const diffOps = buildWorkspaceDiffOperations(prev, next);
  assert.deepEqual(
    diffOps.map((o) => [o.type, o.collection, o.id]),
    [
      ["set", "homework", "hw-1"],
      ["set", "homework", "hw-3"],
      ["delete", "homework", "hw-2"],
    ],
  );
});

test("uploadToCloudinary and fileService upload images and files with Cloudinary and local fallback", async () => {
  const sampleImage = new File(["imgdata"], "avatar.png", {
    type: "image/png",
  });
  const localResult = await uploadImage(sampleImage);
  assert.equal(localResult.provider, "local");
  assert.equal(localResult.name, "avatar.png");

  process.env.VITE_CLOUDINARY_CLOUD_NAME = "school-cloud";
  process.env.VITE_CLOUDINARY_UPLOAD_PRESET = "school-preset";
  process.env.VITE_CLOUDINARY_FOLDER = "mta-erp";

  let calledUrl = "";
  let sentPreset = "";
  let sentFolder = "";
  const mockFetch = async (url, init) => {
    calledUrl = url;
    sentPreset = init.body.get("upload_preset");
    sentFolder = init.body.get("folder");
    return {
      ok: true,
      async json() {
        return {
          asset_id: "asset-123",
          public_id: "mta-erp/profiles/avatar",
          secure_url:
            "https://res.cloudinary.com/school-cloud/image/upload/v1/mta-erp/profiles/avatar.png",
          format: "png",
          resource_type: "image",
          width: 400,
          height: 400,
        };
      },
    };
  };

  const uploadedImg = await uploadImage(sampleImage, {
    folder: "mta-erp/profiles",
    fetchImpl: mockFetch,
  });
  assert.equal(
    calledUrl,
    "https://api.cloudinary.com/v1_1/school-cloud/image/upload",
  );
  assert.equal(sentPreset, "school-preset");
  assert.equal(sentFolder, "mta-erp/profiles");
  assert.equal(uploadedImg.provider, "cloudinary");
  assert.equal(getPreview(uploadedImg), uploadedImg.secureUrl);

  const sampleDoc = new File(["pdfdata"], "worksheet.pdf", {
    type: "application/pdf",
  });
  const uploadedDoc = await uploadFile(sampleDoc, { fetchImpl: mockFetch });
  assert.equal(
    calledUrl,
    "https://api.cloudinary.com/v1_1/school-cloud/auto/upload",
  );
  assert.equal(uploadedDoc.provider, "cloudinary");

  assert.match(
    buildCloudinaryImageUrl(uploadedImg.secureUrl, { width: 200, height: 200 }),
    /\/image\/upload\/f_auto,q_auto,w_200,h_200,c_fill\//,
  );
  await assert.rejects(
    uploadToCloudinary(sampleImage, {
      fetchImpl: async () => ({
        ok: false,
        status: 400,
        async json() {
          return { error: { message: "Invalid upload preset" } };
        },
      }),
    }),
    /Invalid upload preset/,
  );
});

test("teacherService.updatePhoto persists profile photo URL in workspace", async () => {
  const url =
    "https://res.cloudinary.com/school-cloud/image/upload/v1/mta-erp/profiles/meera.png";
  await teacherService.updatePhoto(url);
  assert.equal(readStore().teachers[0].photo, url);
});
