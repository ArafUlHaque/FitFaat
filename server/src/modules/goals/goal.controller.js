import { ApiError } from "../../utils/ApiError.js";
import { FitnessGoal } from "./goal.model.js";
import { MeasurementLog } from "../measurements/measurement.model.js";

// Helper to safely get numeric or null
function parseOptionalNumber(val) {
  if (val === undefined || val === null || val === "") return null;
  const num = Number(val);
  return isNaN(num) ? null : num;
}

// Resolve startWeight from request body or fall back to user's latest logged weight
async function resolveStartWeight(body, userId) {
  const rawStartWeight = body.startWeight !== undefined ? body.startWeight : body.startWeightKg;

  if (rawStartWeight === undefined || rawStartWeight === null || rawStartWeight === "") {
    // Automatically use their latest logged weight
    const latestLog = await MeasurementLog.findOne({ userId }).sort({ date: -1, createdAt: -1 });
    if (latestLog && typeof latestLog.weight === "number") {
      return latestLog.weight;
    }
    throw new ApiError(400, "Validation failed", {
      startWeight: "startWeight is required when no previous measurement log exists",
    });
  }

  if (isNaN(Number(rawStartWeight)) || Number(rawStartWeight) <= 0) {
    throw new ApiError(400, "Validation failed", {
      startWeight: "Starting weight must be a positive number",
    });
  }

  return Number(rawStartWeight);
}

// POST /api/goals
export async function setOrUpdateGoal(req, res) {
  const body = req.body || {};
  const rawTargetWeight = body.targetWeight !== undefined ? body.targetWeight : body.targetWeightKg;
  if (
    rawTargetWeight === undefined ||
    rawTargetWeight === null ||
    rawTargetWeight === "" ||
    isNaN(Number(rawTargetWeight)) ||
    Number(rawTargetWeight) <= 0
  ) {
    throw new ApiError(400, "Validation failed", {
      targetWeight: "Target weight is required and must be a positive number",
    });
  }

  const targetWeight = Number(rawTargetWeight);

  const hasDeadlineField =
    Object.prototype.hasOwnProperty.call(body, "targetDate") ||
    Object.prototype.hasOwnProperty.call(body, "deadlineDate") ||
    Object.prototype.hasOwnProperty.call(body, "deadline");

  const rawTargetDate =
    body.targetDate !== undefined
      ? body.targetDate
      : body.deadlineDate !== undefined
        ? body.deadlineDate
        : body.deadline;

  let targetDate = null;
  if (rawTargetDate) {
    const parsedDate = new Date(rawTargetDate);
    if (isNaN(parsedDate.getTime())) {
      throw new ApiError(400, "Validation failed", {
        targetDate: "Invalid targetDate format",
      });
    }
    targetDate = parsedDate;
  }

  let startDate = new Date();
  if (body.startDate) {
    const parsedStart = new Date(body.startDate);
    if (isNaN(parsedStart.getTime())) {
      throw new ApiError(400, "Validation failed", {
        startDate: "Invalid startDate format",
      });
    }
    startDate = parsedStart;
  }

  const targetBodyFat = parseOptionalNumber(body.targetBodyFat);
  const goalType = body.goalType ? String(body.goalType).trim() : "weight_loss";
  const status = body.status || "active";

  // Check if user already has an active goal
  let goal = await FitnessGoal.findOne({ userId: req.user._id, status: "active" });

  if (goal) {
    if (body.startDate || hasDeadlineField) {
      const effectiveStartDate = body.startDate ? startDate : goal.startDate;
      const effectiveTargetDate = hasDeadlineField ? targetDate : goal.targetDate;
      if (effectiveStartDate && effectiveTargetDate) {
        const startDay = new Date(effectiveStartDate).toISOString().split("T")[0];
        const targetDay = new Date(effectiveTargetDate).toISOString().split("T")[0];
        if (startDay > targetDay) {
          throw new ApiError(400, "Validation failed", {
            startDate: "Start date cannot be after target deadline",
          });
        }
      }
    }

    goal.targetWeight = targetWeight;
    if (body.resetStartWeight || body.reset) {
      goal.startWeight = await resolveStartWeight(body, req.user._id);
    }
    if (hasDeadlineField) goal.targetDate = targetDate;
    if (body.startDate) goal.startDate = startDate;
    if (targetBodyFat !== null) goal.targetBodyFat = targetBodyFat;
    if (body.goalType) goal.goalType = goalType;
    if (body.status) goal.status = status;
    await goal.save();

    return res.json({
      success: true,
      data: { goal },
    });
  }

  if (startDate && targetDate) {
    const startDay = startDate.toISOString().split("T")[0];
    const targetDay = targetDate.toISOString().split("T")[0];
    if (startDay > targetDay) {
      throw new ApiError(400, "Validation failed", {
        startDate: "Start date cannot be after target deadline",
      });
    }
  }

  const startWeight = await resolveStartWeight(body, req.user._id);

  goal = await FitnessGoal.create({
    userId: req.user._id,
    targetWeight,
    startWeight,
    startDate,
    targetDate,
    targetBodyFat,
    goalType,
    status,
  });

  return res.status(201).json({
    success: true,
    data: { goal },
  });
}

// router.get("/", getActiveGoal);
// GET /api/goals
export async function getActiveGoal(req, res) {
  const goal = await FitnessGoal.findOne({ userId: req.user._id, status: "active" }).sort({ createdAt: -1 });

  res.json({
    success: true,
    data: { goal: goal || null },
  });
}

