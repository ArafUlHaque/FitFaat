import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { env } from "../../config/env.js";
import { isDBConnected } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { Subscription } from "../subscriptions/subscription.model.js";
import { checkIsPremium } from "../subscriptions/subscription.service.js";
import { isValidISODate, todayLocalISO } from "../habits/habit.rules.js";
import { DiaryEntry, MealPhotoEstimate } from "./diary.model.js";
import {
  buildQuotaSummary,
  formatDiaryEntry,
  formatPhotoEstimate,
  isUserPremium,
  MAX_PHOTO_BYTES,
  summarizeDailyDiary,
  validatePhotoBuffer,
} from "./diary.rules.js";
import {
  validateDiaryDateQuery,
  validateDiaryEntryCreate,
  validateDiaryEntryPatch,
} from "./diary.validation.js";
import { estimateMealWithGemini } from "./gemini.service.js";

function failIfInvalid(errors) {
  if (Object.keys(errors).length) throw new ApiError(400, "Validation failed", errors);
}

async function removeFileQuietly(filePath) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore missing files during cleanup
  }
}

async function findOwnEntry(req, { includePhotoPath = false } = {}) {
  const query = DiaryEntry.findOne({ _id: req.params.id, user: req.userId });
  if (includePhotoPath) query.select("+photoPath +photoMimeType");
  const entry = await query;
  if (!entry) throw new ApiError(404, "Diary entry not found");
  return entry;
}

async function findOwnEstimate(req, { includeStoragePath = false } = {}) {
  const query = MealPhotoEstimate.findOne({ _id: req.params.id, user: req.userId });
  if (includeStoragePath) query.select("+storagePath");
  const estimate = await query;
  if (!estimate) throw new ApiError(404, "Meal photo estimate not found");
  return estimate;
}

async function getDailyQuota(user, date) {
  const userId = user.id || user._id;
  const usedToday = await MealPhotoEstimate.countDocuments({ user: userId, date });
  if (!isUserPremium(user) && (isDBConnected() || Boolean(Subscription.findOne?.mock))) {
    const subPremium = await checkIsPremium(userId);
    return buildQuotaSummary({ isPremium: subPremium }, usedToday);
  }
  return buildQuotaSummary(user, usedToday);
}

async function parseUploadedMultipart(req) {
  const contentType = req.headers["content-type"] || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    throw new ApiError(400, "Upload a food photo using multipart/form-data");
  }

  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > MAX_PHOTO_BYTES + 131072) {
    throw new ApiError(400, "Validation failed", {
      photo: "Food photo must be 5 MB or smaller",
    });
  }

let formData;
  try {
    formData = await new Response(Readable.toWeb(req), { headers: req.headers }).formData();
  } catch {
    throw new ApiError(400, "Invalid multipart upload payload");
  }

  const file = formData.get("photo");
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new ApiError(400, "Validation failed", {
      photo: "Select a food photo to upload",
    });
  }

  if (file.size > MAX_PHOTO_BYTES) {
    throw new ApiError(400, "Validation failed", {
      photo: "Food photo must be 5 MB or smaller",
    });
  }

  const rawDate = formData.get("date");
  const date = rawDate === null || rawDate === "" ? todayLocalISO() : String(rawDate).trim();
  if (!isValidISODate(date)) {
    throw new ApiError(400, "Validation failed", {
      date: "date must be a valid calendar date in YYYY-MM-DD format",
    });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error, value } = validatePhotoBuffer(buffer);
  if (error) {
    throw new ApiError(400, "Validation failed", { photo: error });
  }

  return { buffer, imageInfo: value, date };
}

// GET /api/v1/diary?date=YYYY-MM-DD
export async function listDiaryEntries(req, res) {
  const { errors, value } = validateDiaryDateQuery(req.query);
  failIfInvalid(errors);

  const [entries, quota] = await Promise.all([
    DiaryEntry.find({ user: req.userId, date: value.date }).sort({ createdAt: 1 }),
    getDailyQuota(req.user, value.date),
  ]);

  res.json({
    success: true,
    data: {
      date: value.date,
      totals: summarizeDailyDiary(entries),
      entries: entries.map(formatDiaryEntry),
      quota,
    },
  });
}

// GET /api/v1/diary/photo-estimates/quota?date=YYYY-MM-DD
export async function getPhotoEstimateQuota(req, res) {
  const { errors, value } = validateDiaryDateQuery(req.query);
  failIfInvalid(errors);

  const quota = await getDailyQuota(req.user, value.date);
  res.json({ success: true, data: { date: value.date, quota } });
}

// POST /api/v1/diary/photo-estimates
export async function createPhotoEstimate(req, res) {
  const { buffer, imageInfo, date } = await parseUploadedMultipart(req);

  const quotaBefore = await getDailyQuota(req.user, date);
  if (quotaBefore.remaining <= 0) {
    throw new ApiError(
      429,
      `Daily limit of ${quotaBefore.limit} meal photo estimates reached. You can still log meals manually.`,
      { quota: quotaBefore },
    );
  }

  const userDir = path.join(env.uploadDir, String(req.userId));
  await fs.mkdir(userDir, { recursive: true });
  const fileName = `${crypto.randomUUID()}.${imageInfo.ext}`;
  const storagePath = path.join(userDir, fileName);

  await fs.writeFile(storagePath, buffer);

  let suggestion;
  try {
    suggestion = await estimateMealWithGemini({
      buffer,
      mimeType: imageInfo.mimeType,
      fetchImpl: req.app.locals.geminiFetch || globalThis.fetch,
    });
  } catch (err) {
    await removeFileQuietly(storagePath);
    throw err;
  }

  const estimate = await MealPhotoEstimate.create({
    user: req.userId,
    date,
    status: "pending",
    storagePath,
    mimeType: imageInfo.mimeType,
    suggestion,
  });

  const quotaAfter = buildQuotaSummary(req.user, quotaBefore.used + 1);

  res.status(201).json({
    success: true,
    data: {
      estimate: formatPhotoEstimate(estimate),
      quota: quotaAfter,
    },
  });
}

// GET /api/v1/diary/photo-estimates/:id/photo
export async function getPendingEstimatePhoto(req, res) {
  const estimate = await findOwnEstimate(req, { includeStoragePath: true });
  const fileBuffer = await fs.readFile(estimate.storagePath).catch(() => null);
  if (!fileBuffer) throw new ApiError(404, "Meal photo file not found");

  res.setHeader("Content-Type", estimate.mimeType);
  res.setHeader("Cache-Control", "private, max-age=300");
  res.send(fileBuffer);
}

// DELETE /api/v1/diary/photo-estimates/:id
export async function discardPhotoEstimate(req, res) {
  const estimate = await findOwnEstimate(req, { includeStoragePath: true });
  if (estimate.status === "pending") {
    await removeFileQuietly(estimate.storagePath);
  }
  await estimate.deleteOne();
  res.json({ success: true, data: { id: estimate.id, deleted: true } });
}

// POST /api/v1/diary (confirms a photo estimate or creates a manual entry)
export async function createDiaryEntry(req, res) {
  const { errors, value } = validateDiaryEntryCreate(req.body);
  failIfInvalid(errors);

  let photoFields = { hasPhoto: false, photoPath: null, photoMimeType: null };
  let linkedEstimate = null;

  if (value.photoEstimateId) {
    linkedEstimate = await MealPhotoEstimate.findOne({
      _id: value.photoEstimateId,
      user: req.userId,
    }).select("+storagePath");

    if (!linkedEstimate) {
      throw new ApiError(404, "Meal photo estimate not found");
    }
    photoFields = {
      hasPhoto: true,
      photoPath: linkedEstimate.storagePath,
      photoMimeType: linkedEstimate.mimeType,
    };
  }

  const entry = await DiaryEntry.create({
    user: req.userId,
    date: value.date,
    mealType: value.mealType,
    sourceType: value.sourceType,
    name: value.name,
    portions: value.portions,
    portionUnit: value.portionUnit,
    calories: value.calories,
    proteinGrams: value.proteinGrams,
    carbsGrams: value.carbsGrams,
    fatGrams: value.fatGrams,
    ...photoFields,
  });

  if (linkedEstimate) {
    linkedEstimate.status = "confirmed";
    await linkedEstimate.save();
  }

  res.status(201).json({
    success: true,
    data: { entry: formatDiaryEntry(entry) },
  });
}

// GET /api/v1/diary/:id/photo
export async function getDiaryEntryPhoto(req, res) {
  const entry = await findOwnEntry(req, { includePhotoPath: true });
  if (!entry.hasPhoto || !entry.photoPath) {
    throw new ApiError(404, "Diary entry has no photo");
  }

  const fileBuffer = await fs.readFile(entry.photoPath).catch(() => null);
  if (!fileBuffer) throw new ApiError(404, "Meal photo file not found");

  res.setHeader("Content-Type", entry.photoMimeType || "image/jpeg");
  res.setHeader("Cache-Control", "private, max-age=300");
  res.send(fileBuffer);
}

// PATCH /api/v1/diary/:id
export async function updateDiaryEntry(req, res) {
  const entry = await findOwnEntry(req);
  const { errors, value } = validateDiaryEntryPatch(req.body);
  failIfInvalid(errors);

  Object.assign(entry, value);
  await entry.save();

  res.json({
    success: true,
    data: { entry: formatDiaryEntry(entry) },
  });
}

// DELETE /api/v1/diary/:id
export async function deleteDiaryEntry(req, res) {
  const entry = await findOwnEntry(req, { includePhotoPath: true });

  if (entry.photoPath) {
    await removeFileQuietly(entry.photoPath);
    await MealPhotoEstimate.deleteMany({ user: req.userId, storagePath: entry.photoPath });
  }

  await entry.deleteOne();
  res.json({ success: true, data: { id: entry.id, deleted: true } });
}