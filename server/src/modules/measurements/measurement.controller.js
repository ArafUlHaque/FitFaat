import mongoose from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { MeasurementLog } from "./measurement.model.js";
import { FitnessGoal } from "../goals/goal.model.js";

// Validate required/optional measurement numeric fields (positive finite numbers <= 500)
function validateMeasurementNumber(val, fieldName) {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0 || val > 500) {
    throw new ApiError(400, "Validation failed", {
      [fieldName]: `${fieldName} must be a finite number between 0 and 500`,
    });
  }
  return val;
}

// Strictly parse YYYY-MM-DD (or ISO-8601) dates without rolling over invalid calendar dates
function parseStrictDate(rawDate) {
  if (typeof rawDate !== "string" || rawDate.trim() === "") {
    throw new ApiError(400, "Validation failed", {
      date: "Date must be a valid YYYY-MM-DD string",
    });
  }

  const trimmed = rawDate.trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() + 1 !== month ||
      parsed.getUTCDate() !== day
    ) {
      throw new ApiError(400, "Validation failed", {
        date: "Invalid calendar date",
      });
    }
    return parsed;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})T/.exec(trimmed);
  if (!isoMatch) {
    throw new ApiError(400, "Validation failed", {
      date: "Invalid date format",
    });
  }

  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]);
  const day = Number(isoMatch[3]);
  const parsed = new Date(trimmed);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new ApiError(400, "Validation failed", {
      date: "Invalid calendar date",
    });
  }
  return parsed;
}

// A measurement can't be dated in the future: it would become the "latest" weight
// and skew goal progress and charts. Allow one day ahead, because a user in a
// timezone ahead of UTC (Bangladesh is UTC+6) can be on "tomorrow" while the
// server's UTC date is still "today".
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function rejectFutureDate(date) {
  if (date.getTime() > Date.now() + ONE_DAY_MS) {
    throw new ApiError(400, "Validation failed", {
      date: "Date cannot be in the future",
    });
  }
  return date;
}

// POST /api/measurements
export async function createMeasurement(req, res) {
  const body = req.body || {};
  const rawWeight = body.weight !== undefined ? body.weight : body.weightKg;
  if (rawWeight === undefined || typeof rawWeight !== "number" || !Number.isFinite(rawWeight) || rawWeight <= 0 || rawWeight > 500) {
    throw new ApiError(400, "Validation failed", {
      weight: "Body weight is required and must be a finite number between 0 and 500",
    });
  }

  const date = body.date !== undefined ? rejectFutureDate(parseStrictDate(body.date)) : new Date();

  const rawWaist = body.waist !== undefined ? body.waist : body.waistCm;
  const rawChest = body.chest !== undefined ? body.chest : body.chestCm;
  const rawHips = body.hips !== undefined ? body.hips : body.hipsCm;

  const waist = rawWaist !== undefined ? validateMeasurementNumber(rawWaist, "waist") : null;
  const chest = rawChest !== undefined ? validateMeasurementNumber(rawChest, "chest") : null;
  const hips = rawHips !== undefined ? validateMeasurementNumber(rawHips, "hips") : null;
  const bodyFat = body.bodyFat !== undefined ? validateMeasurementNumber(body.bodyFat, "bodyFat") : null;
  const arms = body.arms !== undefined ? validateMeasurementNumber(body.arms, "arms") : null;
  if (body.thighs !== undefined) {
    validateMeasurementNumber(body.thighs, "thighs");
  }
  const bmi = body.bmi !== undefined ? validateMeasurementNumber(body.bmi, "bmi") : null;
  const notes = body.notes ? String(body.notes).trim() : "";

  const measurement = await MeasurementLog.create({
    userId: req.user._id,
    date,
    weight: rawWeight,
    waist,
    chest,
    hips,
    bodyFat,
    arms,
    bmi,
    notes,
  });

  res.status(201).json({
    success: true,
    data: { measurement },
  });
}

// GET /api/measurements
export async function listMeasurements(req, res) {
  const query = { userId: req.user._id };

  if (req.query.startDate || req.query.endDate) {
    query.date = {};

    if (req.query.startDate) {
      const start = new Date(req.query.startDate);
      if (isNaN(start.getTime())) {
        throw new ApiError(400, "Invalid startDate query parameter");
      }
      query.date.$gte = start;
    }

    if (req.query.endDate) {
      const end = new Date(req.query.endDate);
      if (isNaN(end.getTime())) {
        throw new ApiError(400, "Invalid endDate query parameter");
      }
      // If YYYY-MM-DD was provided, include the full end day up to 23:59:59.999
      if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)) {
        end.setUTCHours(23, 59, 59, 999);
      }
      query.date.$lte = end;
    }
  }

  const measurements = await MeasurementLog.find(query).sort({ date: 1, createdAt: 1 });

  res.json({
    success: true,
    data: { measurements },
  });
}

// GET /api/measurements/:id
export async function getMeasurementById(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid measurement ID");
  }

  const measurement = await MeasurementLog.findById(id);
  if (!measurement) {
    throw new ApiError(404, "Measurement not found");
  }

  if (measurement.userId.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "You do not have permission to view this measurement");
  }

  res.json({
    success: true,
    data: { measurement },
  });
}

// PUT /api/measurements/:id
export async function updateMeasurement(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid measurement ID");
  }

  const measurement = await MeasurementLog.findById(id);
  if (!measurement) {
    throw new ApiError(404, "Measurement not found");
  }

  if (measurement.userId.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "You do not have permission to modify this measurement");
  }

  const body = req.body || {};

  const rawWeight = body.weight !== undefined ? body.weight : body.weightKg;
  if (rawWeight !== undefined) {
    measurement.weight = validateMeasurementNumber(rawWeight, "weight");
  }

  if (body.date !== undefined) {
    measurement.date = rejectFutureDate(parseStrictDate(body.date));
  }

  const rawWaist = body.waist !== undefined ? body.waist : body.waistCm;
  if (rawWaist !== undefined) {
    measurement.waist = validateMeasurementNumber(rawWaist, "waist");
  }

  const rawChest = body.chest !== undefined ? body.chest : body.chestCm;
  if (rawChest !== undefined) {
    measurement.chest = validateMeasurementNumber(rawChest, "chest");
  }

  const rawHips = body.hips !== undefined ? body.hips : body.hipsCm;
  if (rawHips !== undefined) {
    measurement.hips = validateMeasurementNumber(rawHips, "hips");
  }

  if (body.bodyFat !== undefined) {
    measurement.bodyFat = validateMeasurementNumber(body.bodyFat, "bodyFat");
  }
  if (body.arms !== undefined) {
    measurement.arms = validateMeasurementNumber(body.arms, "arms");
  }
  if (body.thighs !== undefined) {
    measurement.thighs = validateMeasurementNumber(body.thighs, "thighs");
  }
  if (body.bmi !== undefined) {
    measurement.bmi = validateMeasurementNumber(body.bmi, "bmi");
  }
  if (body.notes !== undefined) {
    measurement.notes = body.notes ? String(body.notes).trim() : "";
  }

  await measurement.save();

  res.json({
    success: true,
    data: { measurement },
  });
}

// DELETE /api/measurements/:id
export async function deleteMeasurement(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid measurement ID");
  }

  const measurement = await MeasurementLog.findById(id);
  if (!measurement) {
    throw new ApiError(404, "Measurement not found");
  }

  if (measurement.userId.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "You do not have permission to delete this measurement");
  }

  await MeasurementLog.deleteOne({ _id: id });

  res.json({
    success: true,
    data: { id, deleted: true },
  });
}

// GET /api/measurements/progress
export async function getProgress(req, res) {
  // Query measurements sorted by date ascending
  const measurements = await MeasurementLog.find({ userId: req.user._id }).sort({ date: 1, createdAt: 1 });
  const activeGoal = await FitnessGoal.findOne({ userId: req.user._id, status: "active" }).sort({ createdAt: -1 });

  // Chart-ready time-series arrays
  const labels = [];
  const datasets = {
    weight: [],
    waist: [],
    chest: [],
    hips: [],
  };

  const timeline = [];

  for (const m of measurements) {
    const dateStr = m.date instanceof Date
      ? m.date.toISOString().split("T")[0]
      : String(m.date).split("T")[0];

    labels.push(dateStr);
    datasets.weight.push(m.weight !== null && m.weight !== undefined ? m.weight : null);
    datasets.waist.push(m.waist !== null && m.waist !== undefined ? m.waist : null);
    datasets.chest.push(m.chest !== null && m.chest !== undefined ? m.chest : null);
    datasets.hips.push(m.hips !== null && m.hips !== undefined ? m.hips : null);

    timeline.push({
      id: m._id.toString(),
      date: dateStr,
      weight: m.weight,
      weightKg: m.weight,
      waist: m.waist,
      waistCm: m.waist,
      chest: m.chest,
      chestCm: m.chest,
      hips: m.hips,
      hipsCm: m.hips,
      notes: m.notes,
    });
  }

  // Summary statistics calculation
  let startWeight = null;
  let currentWeight = null;
  const targetWeight = activeGoal && typeof activeGoal.targetWeight === "number" ? activeGoal.targetWeight : null;
  let totalChange = 0;
  let remainingToGoal = 0;
  let progressPercentage = 0;

  if (measurements.length > 0) {
    const latest = measurements[measurements.length - 1];
    currentWeight = latest.weight;

    if (activeGoal && typeof activeGoal.startWeight === "number") {
      startWeight = activeGoal.startWeight;
    } else {
      startWeight = measurements[0].weight;
    }

    totalChange = Math.round((currentWeight - startWeight) * 10) / 10;

    if (targetWeight !== null) {
      if (targetWeight < startWeight) {
        // Weight loss goal: progress only counts when weight moves below startWeight
        remainingToGoal = Math.round(Math.max(0, currentWeight - targetWeight) * 10) / 10;
        const totalDistance = startWeight - targetWeight;
        const achieved = startWeight - currentWeight;
        progressPercentage = Math.min(100, Math.max(0, Math.round((achieved / totalDistance) * 1000) / 10));
      } else if (targetWeight > startWeight) {
        // Weight gain goal: progress only counts when weight moves above startWeight
        remainingToGoal = Math.round(Math.max(0, targetWeight - currentWeight) * 10) / 10;
        const totalDistance = targetWeight - startWeight;
        const achieved = currentWeight - startWeight;
        progressPercentage = Math.min(100, Math.max(0, Math.round((achieved / totalDistance) * 1000) / 10));
      } else {
        remainingToGoal = Math.round(Math.abs(currentWeight - targetWeight) * 10) / 10;
        progressPercentage = remainingToGoal === 0 ? 100 : 0;
      }
    }
  } else if (activeGoal && typeof activeGoal.startWeight === "number") {
    startWeight = activeGoal.startWeight;
    if (targetWeight !== null) {
      remainingToGoal = Math.round(Math.abs(startWeight - targetWeight) * 10) / 10;
    }
  }

  // Highlight metrics from the HTML page
  let waistDelta = null;
  const waistRecords = measurements.filter((m) => typeof m.waist === "number");
  if (waistRecords.length >= 2) {
    const firstW = waistRecords[0].waist;
    const lastW = waistRecords[waistRecords.length - 1].waist;
    waistDelta = Math.round((lastW - firstW) * 10) / 10;
  }

  let chestDelta = null;
  const chestRecords = measurements.filter((m) => typeof m.chest === "number");
  if (chestRecords.length >= 2) {
    const firstC = chestRecords[0].chest;
    const lastC = chestRecords[chestRecords.length - 1].chest;
    chestDelta = Math.round((lastC - firstC) * 10) / 10;
  }

  let weeklyPace = null;
  if (measurements.length >= 2) {
    const first = measurements[0];
    const last = measurements[measurements.length - 1];
    const dFirst = new Date(first.date);
    const dLast = new Date(last.date);
    const diffDays = (dLast - dFirst) / (1000 * 60 * 60 * 24);
    if (diffDays > 0) {
      const weeks = diffDays / 7;
      const deltaW = last.weight - first.weight;
      weeklyPace = Math.round((deltaW / weeks) * 10) / 10;
    }
  }

  const summary = {
    startWeight,
    currentWeight,
    targetWeight,
    totalChange,
    remainingToGoal,
    progressPercentage,
    waistDelta,
    chestDelta,
    weeklyPace,
  };

  res.json({
    success: true,
    data: {
      labels,
      datasets,
      timeline,
      startWeight,
      currentWeight,
      targetWeight,
      totalChange,
      remainingToGoal,
      progressPercentage,
      summary,
      goal: activeGoal || null,
    },
  });
}

