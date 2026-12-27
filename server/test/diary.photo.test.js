import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { env } from "../src/config/env.js";
import { User } from "../src/modules/users/user.model.js";
import { DiaryEntry, MealPhoto, MealPhotoEstimate } from "../src/modules/diary/diary.model.js";
import { buildQuotaSummary, detectImageFormat } from "../src/modules/diary/diary.rules.js";

let app;
let diaryStore = [];
let estimateStore = [];
let photoStore = [];
let idCounter = 1;

const nextId = () => `665f2a1b9a1e4b00123456${String(idCounter++).padStart(2, "0")}`;
const tokenFor = (userId) => `Bearer ${jwt.sign({ sub: userId }, env.jwtSecret)}`;

const FREE_USER = "665f2a1b9a1e4b0000000001";
const PREMIUM_USER = "665f2a1b9a1e4b0000000002";

const VALID_JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const VALID_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64, 2),
]);
const VALID_WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.alloc(4, 0),
  Buffer.from("WEBP"),
  Buffer.alloc(64, 3),
]);

function wrapDoc(store, raw) {
  return {
    ...raw,
    id: raw._id,
    toJSON() {
      const copy = { ...this };
      delete copy._id;
      delete copy.toJSON;
      delete copy.save;
      delete copy.deleteOne;
      return copy;
    },
    async save() {
      const idx = store.findIndex((i) => i._id === this._id);
      if (idx !== -1) store[idx] = this;
      return this;
    },
    async deleteOne() {
      const idx = store.findIndex((i) => i._id === this._id);
      if (idx !== -1) store.splice(idx, 1);
    },
  };
}

const origUserFindById = User.findById;
const origDiaryFind = DiaryEntry.find;
const origDiaryCreate = DiaryEntry.create;
const origDiaryFindOne = DiaryEntry.findOne;
const origEstCount = MealPhotoEstimate.countDocuments;
const origEstCreate = MealPhotoEstimate.create;
const origEstFindOne = MealPhotoEstimate.findOne;
const origEstDeleteMany = MealPhotoEstimate.deleteMany;
const origPhotoCreate = MealPhoto.create;
const origPhotoFindOne = MealPhoto.findOne;
const origPhotoDeleteOne = MealPhoto.deleteOne;

before(async () => {
  process.env.NODE_ENV = "test";
  env.geminiApiKey = "test-gemini-key";

  ({ default: app } = await import("../src/app.js"));

  User.findById = async (id) => {
    if (id === FREE_USER) return { id, _id: id, name: "Free User" };
    if (id === PREMIUM_USER) {
      return {
        id,
        _id: id,
        name: "Premium User",
        premiumExpiresAt: new Date(Date.now() + 86400000).toISOString(),
      };
    }
    return null;
  };

  DiaryEntry.find = (filter) => ({
    sort: async () => diaryStore.filter((d) => d.user === filter.user && d.date === filter.date),
  });
  DiaryEntry.create = async (data) => {
    const doc = wrapDoc(diaryStore, { _id: nextId(), ...data });
    diaryStore.push(doc);
    return doc;
  };
  DiaryEntry.findOne = (filter) => {
    const found = diaryStore.find((d) => d._id === filter._id && d.user === filter.user) || null;
    const result = Promise.resolve(found);
    result.select = () => result;
    return result;
  };

  MealPhotoEstimate.countDocuments = async (filter) =>
    estimateStore.filter((e) => e.user === filter.user && e.date === filter.date).length;
  MealPhotoEstimate.create = async (data) => {
    const doc = wrapDoc(estimateStore, { _id: nextId(), ...data });
    estimateStore.push(doc);
    return doc;
  };
  MealPhotoEstimate.findOne = (filter) => {
    const found = estimateStore.find((e) => e._id === filter._id && e.user === filter.user) || null;
    const result = Promise.resolve(found);
    result.select = () => result;
    return result;
  };
  MealPhotoEstimate.deleteMany = async (filter) => {
    estimateStore = estimateStore.filter(
      (e) => !(e.user === filter.user && e.photoId === filter.photoId),
    );
  };

  const ownPhoto = (filter) => (p) => p._id === filter._id && p.user === filter.user;
  MealPhoto.create = async (data) => {
    const doc = { _id: nextId(), ...data };
    photoStore.push(doc);
    return doc;
  };
  MealPhoto.findOne = async (filter) => photoStore.find(ownPhoto(filter)) || null;
  MealPhoto.deleteOne = async (filter) => {
    photoStore = photoStore.filter((p) => !ownPhoto(filter)(p));
  };
});

after(async () => {
  User.findById = origUserFindById;
  DiaryEntry.find = origDiaryFind;
  DiaryEntry.create = origDiaryCreate;
  DiaryEntry.findOne = origDiaryFindOne;
  MealPhotoEstimate.countDocuments = origEstCount;
  MealPhotoEstimate.create = origEstCreate;
  MealPhotoEstimate.findOne = origEstFindOne;
  MealPhotoEstimate.deleteMany = origEstDeleteMany;
  MealPhoto.create = origPhotoCreate;
  MealPhoto.findOne = origPhotoFindOne;
  MealPhoto.deleteOne = origPhotoDeleteOne;
});

beforeEach(() => {
  diaryStore = [];
  estimateStore = [];
  photoStore = [];
  app.locals.geminiFetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  name: "Chicken & Rice",
                  portions: 1,
                  portionUnit: "serving",
                  calories: 520,
                  proteinGrams: 42,
                  carbsGrams: 55,
                  fatGrams: 12,
                  notes: "Estimated 1 bowl",
                }),
              },
            ],
          },
        },
      ],
    }),
  });
});

test("detectImageFormat verifies JPEG, PNG, and WebP magic bytes and rejects fake files", () => {
  assert.equal(detectImageFormat(VALID_JPEG)?.format, "jpeg");
  assert.equal(detectImageFormat(VALID_PNG)?.format, "png");
  assert.equal(detectImageFormat(VALID_WEBP)?.format, "webp");
  assert.equal(detectImageFormat(Buffer.from("%PDF-1.4 fake image content")), null);
});

test("buildQuotaSummary grants higher daily limit to active premium users", () => {
  assert.equal(buildQuotaSummary({ id: "u1" }, 2).remaining, 3);
  assert.equal(
    buildQuotaSummary({ id: "u2", premiumExpiresAt: new Date(Date.now() + 86400000) }, 2).remaining,
    23,
  );
});

test("rejects disguised non-image file and files larger than 5 MB", async () => {
  const auth = tokenFor(FREE_USER);

  const fakeRes = await request(app)
    .post("/api/v1/diary/photo-estimates")
    .set("Authorization", auth)
    .field("date", "2026-12-03")
    .attach("photo", Buffer.from("not-an-image-at-all"), {
      filename: "meal.jpg",
      contentType: "image/jpeg",
    });
  assert.equal(fakeRes.status, 400);
  assert.ok(fakeRes.body.error.details.photo);

  const bigBuffer = Buffer.concat([VALID_JPEG, Buffer.alloc(5 * 1024 * 1024)]);
  const bigRes = await request(app)
    .post("/api/v1/diary/photo-estimates")
    .set("Authorization", auth)
    .field("date", "2026-12-03")
    .attach("photo", bigBuffer, {
      filename: "huge.jpg",
      contentType: "image/jpeg",
    });
  assert.equal(bigRes.status, 400);
});

test("photo estimate is not saved until confirmed, enforces ownership, and deletes photo with diary entry", async () => {
  const freeAuth = tokenFor(FREE_USER);
  const otherAuth = tokenFor(PREMIUM_USER);

  // 1. Upload & estimate -> creates pending estimate, diary remains empty
  const estRes = await request(app)
    .post("/api/v1/diary/photo-estimates")
    .set("Authorization", freeAuth)
    .field("date", "2026-12-03")
    .attach("photo", VALID_PNG, { filename: "lunch.png", contentType: "image/png" });

  assert.equal(estRes.status, 201);
  assert.equal(estRes.body.data.estimate.status, "pending");
  assert.equal(estRes.body.data.quota.remaining, 4);
  assert.equal(diaryStore.length, 0);

  const estimateId = estRes.body.data.estimate.id;
  assert.equal(estRes.body.data.estimate.photoId, undefined);
  assert.equal(photoStore.length, 1);
  assert.deepEqual(photoStore[0].data, VALID_PNG);

  const pendingPhoto = await request(app)
    .get(`/api/v1/diary/photo-estimates/${estimateId}/photo`)
    .set("Authorization", freeAuth);
  assert.equal(pendingPhoto.status, 200);
  assert.equal(pendingPhoto.headers["content-type"], "image/png");
  assert.deepEqual(pendingPhoto.body, VALID_PNG);

  // 2. Another user cannot access the private meal photo (404)
  const forbiddenPhoto = await request(app)
    .get(`/api/v1/diary/photo-estimates/${estimateId}/photo`)
    .set("Authorization", otherAuth);
  assert.equal(forbiddenPhoto.status, 404);

  // 3. Owner confirms & adjusts estimate -> saves to DiaryEntry
  const confirmRes = await request(app)
    .post("/api/v1/diary")
    .set("Authorization", freeAuth)
    .send({
      date: "2026-12-03",
      mealType: "lunch",
      photoEstimateId: estimateId,
      name: "Chicken & Rice (adjusted)",
      portions: 1,
      portionUnit: "serving",
      calories: 560,
      proteinGrams: 45,
      carbsGrams: 58,
      fatGrams: 14,
    });
  assert.equal(confirmRes.status, 201);
  assert.equal(confirmRes.body.data.entry.hasPhoto, true);
  assert.equal(confirmRes.body.data.entry.photoId, undefined);
  const entryId = confirmRes.body.data.entry.id;

  const entryPhoto = await request(app)
    .get(`/api/v1/diary/${entryId}/photo`)
    .set("Authorization", freeAuth);
  assert.equal(entryPhoto.status, 200);
  assert.deepEqual(entryPhoto.body, VALID_PNG);

  const otherEntryPhoto = await request(app)
    .get(`/api/v1/diary/${entryId}/photo`)
    .set("Authorization", otherAuth);
  assert.equal(otherEntryPhoto.status, 404);

  // 4. Another user cannot delete the saved meal (404)
  const otherDelete = await request(app)
    .delete(`/api/v1/diary/${entryId}`)
    .set("Authorization", otherAuth);
  assert.equal(otherDelete.status, 404);

  // 5. Owner deletes the saved meal -> entry and stored photo are both removed
  const delRes = await request(app)
    .delete(`/api/v1/diary/${entryId}`)
    .set("Authorization", freeAuth);
  assert.equal(delRes.status, 200);
  assert.equal(diaryStore.length, 0);
  assert.equal(photoStore.length, 0);
  assert.equal(estimateStore.length, 0);
});

test("discarding an estimate deletes its photo, but keeps a photo already saved to the diary", async () => {
  const auth = tokenFor(FREE_USER);
  const upload = () =>
    request(app)
      .post("/api/v1/diary/photo-estimates")
      .set("Authorization", auth)
      .field("date", "2026-12-05")
      .attach("photo", VALID_JPEG, { filename: "meal.jpg", contentType: "image/jpeg" });
  const discard = (id) =>
    request(app).delete(`/api/v1/diary/photo-estimates/${id}`).set("Authorization", auth);

  const pending = await upload();
  assert.equal((await discard(pending.body.data.estimate.id)).status, 200);
  assert.equal(photoStore.length, 0);

  const confirmed = await upload();
  const estimateId = confirmed.body.data.estimate.id;
  const saved = await request(app).post("/api/v1/diary").set("Authorization", auth).send({
    date: "2026-12-05",
    mealType: "lunch",
    photoEstimateId: estimateId,
    name: "Chicken & Rice",
    portions: 1,
    portionUnit: "serving",
    calories: 520,
    proteinGrams: 42,
    carbsGrams: 55,
    fatGrams: 12,
  });
  assert.equal(saved.status, 201);
  assert.equal((await discard(estimateId)).status, 200);
  assert.equal(photoStore.length, 1);
});

test("a failed estimate stores no photo", async () => {
  app.locals.geminiFetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const res = await request(app)
    .post("/api/v1/diary/photo-estimates")
    .set("Authorization", tokenFor(FREE_USER))
    .field("date", "2026-12-06")
    .attach("photo", VALID_JPEG, { filename: "meal.jpg", contentType: "image/jpeg" });
  assert.ok(res.status >= 500);
  assert.equal(photoStore.length, 0);
  assert.equal(estimateStore.length, 0);
});

test("enforces daily quota limit for free users and allows manual fallback when Gemini fails", async () => {
  const freeAuth = tokenFor(FREE_USER);

  // Use all 5 free daily estimates
  for (let i = 0; i < 5; i++) {
    const res = await request(app)
      .post("/api/v1/diary/photo-estimates")
      .set("Authorization", freeAuth)
      .field("date", "2026-12-04")
      .attach("photo", VALID_WEBP, { filename: "meal.webp", contentType: "image/webp" });
    assert.equal(res.status, 201);
  }

  // 6th estimate on the same day is blocked with 429
  const blockedRes = await request(app)
    .post("/api/v1/diary/photo-estimates")
    .set("Authorization", freeAuth)
    .field("date", "2026-12-04")
    .attach("photo", VALID_WEBP, { filename: "meal.webp", contentType: "image/webp" });
  assert.equal(blockedRes.status, 429);

  // Manual logging still succeeds on the same day
  const manualRes = await request(app)
    .post("/api/v1/diary")
    .set("Authorization", freeAuth)
    .send({
      date: "2026-12-04",
      mealType: "dinner",
      name: "Manual Oats & Whey",
      portions: 1,
      portionUnit: "serving",
      calories: 410,
      proteinGrams: 34,
      carbsGrams: 48,
      fatGrams: 8,
    });
  assert.equal(manualRes.status, 201);
  assert.equal(manualRes.body.data.entry.hasPhoto, false);
});