/*
 * Food diary & AI meal photo rules (requirement 4.2 & Food Diary)
 * -----------------------------------------------------------------
 * Pure functions (no database, no network, no filesystem) for easy unit testing.
 */

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const FREE_DAILY_ESTIMATE_LIMIT = 5;
export const PREMIUM_DAILY_ESTIMATE_LIMIT = 25;

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function round1(num) {
  return Math.round((num + Number.EPSILON) * 10) / 10;
}

function round2(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

// Inspects actual file bytes (magic numbers) rather than trusting file extensions or MIME headers.
export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (
    buffer[0] === JPEG_MAGIC[0] &&
    buffer[1] === JPEG_MAGIC[1] &&
    buffer[2] === JPEG_MAGIC[2]
  ) {
    return { format: "jpeg", mimeType: "image/jpeg", ext: "jpg" };
  }

  if (PNG_MAGIC.every((byte, idx) => buffer[idx] === byte)) {
    return { format: "png", mimeType: "image/png", ext: "png" };
  }

  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { format: "webp", mimeType: "image/webp", ext: "webp" };
  }

  return null;
}

export function validatePhotoBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { error: "Select a food photo to upload" };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { error: "Food photo must be 5 MB or smaller" };
  }
  const detected = detectImageFormat(buffer);
  if (!detected) {
    return { error: "File content must be a valid JPEG, PNG, or WebP image" };
  }
  return { value: detected };
}

export function isUserPremium(user, now = new Date()) {
  if (!user) return false;
  if (user.premiumExpiresAt) {
    const expiry = new Date(user.premiumExpiresAt);
    if (!Number.isNaN(expiry.getTime()) && expiry > now) return true;
  }
  return Boolean(user.isPremium);
}

export function buildQuotaSummary(user, usedToday = 0, now = new Date()) {
  const premium = isUserPremium(user, now);
  const limit = premium ? PREMIUM_DAILY_ESTIMATE_LIMIT : FREE_DAILY_ESTIMATE_LIMIT;
  const used = Math.max(0, Math.floor(Number(usedToday) || 0));
  return {
    tier: premium ? "premium" : "free",
    limit,
    used,
    remaining: Math.max(0, limit - used),
  };
}

function clampNonNegative(val, max = 20000) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(max, num);
}

export function normalizeGeminiEstimate(raw = {}) {
  const name =
    typeof raw.name === "string" && raw.name.trim()
      ? raw.name.trim().slice(0, 100)
      : "Estimated meal";

  const portionUnit = raw.portionUnit === "g" ? "g" : "serving";
  const rawPortions = Number(raw.portions);
  const portions =
    Number.isFinite(rawPortions) && rawPortions >= 0.01
      ? Math.min(10000, round2(rawPortions))
      : portionUnit === "g"
        ? 100
        : 1;

  const calories = Math.round(clampNonNegative(raw.calories, 20000));
  const proteinGrams = round1(clampNonNegative(raw.proteinGrams, 2000));
  const carbsGrams = round1(clampNonNegative(raw.carbsGrams, 2000));
  const fatGrams = round1(clampNonNegative(raw.fatGrams, 2000));
  const notes =
    typeof raw.notes === "string"
      ? raw.notes.trim().slice(0, 300)
      : "Rough AI estimate. Review and adjust before saving.";

  return {
    name,
    portions,
    portionUnit,
    calories,
    proteinGrams,
    carbsGrams,
    fatGrams,
    notes,
  };
}

export function summarizeDailyDiary(entries = []) {
  const totals = entries.reduce(
    (acc, entry) => ({
      calories: acc.calories + (Number(entry.calories) || 0),
      proteinGrams: acc.proteinGrams + (Number(entry.proteinGrams) || 0),
      carbsGrams: acc.carbsGrams + (Number(entry.carbsGrams) || 0),
      fatGrams: acc.fatGrams + (Number(entry.fatGrams) || 0),
    }),
    { calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
  );

  return {
    entryCount: entries.length,
    calories: Math.round(totals.calories),
    proteinGrams: round1(totals.proteinGrams),
    carbsGrams: round1(totals.carbsGrams),
    fatGrams: round1(totals.fatGrams),
  };
}

export function formatDiaryEntry(entryDoc) {
  const entry = typeof entryDoc.toJSON === "function" ? entryDoc.toJSON() : { ...entryDoc };
  delete entry.photoPath;
  delete entry.photoMimeType;
  return {
    ...entry,
    hasPhoto: Boolean(entry.hasPhoto),
    photoUrl: entry.hasPhoto ? `/api/v1/diary/${entry.id}/photo` : null,
  };
}

export function formatPhotoEstimate(estimateDoc) {
  const est = typeof estimateDoc.toJSON === "function" ? estimateDoc.toJSON() : { ...estimateDoc };
  delete est.storagePath;
  return {
    ...est,
    photoUrl: `/api/v1/diary/photo-estimates/${est.id}/photo`,
  };
}