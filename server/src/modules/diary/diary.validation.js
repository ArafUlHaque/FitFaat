import { isValidISODate, todayLocalISO } from "../habits/habit.rules.js";
import { MEAL_TYPES } from "./diary.model.js";

const isText = (s, min, max) =>
  typeof s === "string" && s.trim().length >= min && s.trim().length <= max;

const isNumberInRange = (n, min, max) =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;

export function validateDiaryDateQuery(query = {}) {
  const errors = {};
  const date = query.date === undefined ? todayLocalISO() : query.date;

  if (!isValidISODate(date)) {
    errors.date = "date must be a valid calendar date in YYYY-MM-DD format";
  }

  return {
    errors,
    value: { date: typeof date === "string" ? date.trim() : todayLocalISO() },
  };
}

export function validateDiaryEntryCreate(body = {}) {
  const errors = {};

  const date = body.date === undefined ? todayLocalISO() : body.date;
  if (!isValidISODate(date)) {
    errors.date = "date must be a valid calendar date in YYYY-MM-DD format";
  }

  if (!MEAL_TYPES.includes(body.mealType)) {
    errors.mealType = `mealType must be one of: ${MEAL_TYPES.join(", ")}`;
  }

  if (!isText(body.name, 1, 100)) {
    errors.name = "Meal name is required (1 to 100 characters)";
  }

  const portionUnit = body.portionUnit ?? "serving";
  if (!["serving", "g"].includes(portionUnit)) {
    errors.portionUnit = "portionUnit must be serving or g";
  }

  const portions = body.portions ?? 1;
  if (!isNumberInRange(portions, 0.01, 10000)) {
    errors.portions = "Portion must be at least 0.01";
  }

  if (!isNumberInRange(body.calories, 0, 20000)) {
    errors.calories = "Calories must be between 0 and 20,000 kcal";
  }
  if (!isNumberInRange(body.proteinGrams, 0, 2000)) {
    errors.proteinGrams = "Protein must be between 0 and 2,000 g";
  }
  if (!isNumberInRange(body.carbsGrams, 0, 2000)) {
    errors.carbsGrams = "Carbohydrates must be between 0 and 2,000 g";
  }
  if (!isNumberInRange(body.fatGrams, 0, 2000)) {
    errors.fatGrams = "Fat must be between 0 and 2,000 g";
  }

  let photoEstimateId = null;
  if (body.photoEstimateId !== undefined && body.photoEstimateId !== null && body.photoEstimateId !== "") {
    if (typeof body.photoEstimateId !== "string" || !/^[a-f\d]{24}$/i.test(body.photoEstimateId.trim())) {
      errors.photoEstimateId = "Invalid photoEstimateId";
    } else {
      photoEstimateId = body.photoEstimateId.trim();
    }
  }

  const sourceType = photoEstimateId ? "photo" : (body.sourceType ?? "custom");
  if (!["custom", "photo", "catalogue", "planned"].includes(sourceType)) {
    errors.sourceType = "Invalid sourceType";
  }

  return {
    errors,
    value: {
      date: typeof date === "string" ? date.trim() : todayLocalISO(),
      mealType: body.mealType,
      sourceType,
      photoEstimateId,
      name: body.name?.trim?.(),
      portions: Math.round((portions + Number.EPSILON) * 100) / 100,
      portionUnit,
      calories: Math.round(body.calories),
      proteinGrams: Math.round((body.proteinGrams + Number.EPSILON) * 10) / 10,
      carbsGrams: Math.round((body.carbsGrams + Number.EPSILON) * 10) / 10,
      fatGrams: Math.round((body.fatGrams + Number.EPSILON) * 10) / 10,
    },
  };
}

export function validateDiaryEntryPatch(body = {}) {
  const errors = {};
  const updates = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    errors.body = "Request body must be a JSON object";
    return { errors, value: updates };
  }

  const allowed = ["mealType", "name", "portions", "portionUnit", "calories", "proteinGrams", "carbsGrams", "fatGrams"];
  if (!allowed.some((k) => body[k] !== undefined)) {
    errors.body = "Provide at least one field to update";
    return { errors, value: updates };
  }

  if (body.mealType !== undefined) {
    if (!MEAL_TYPES.includes(body.mealType)) {
      errors.mealType = `mealType must be one of: ${MEAL_TYPES.join(", ")}`;
    } else {
      updates.mealType = body.mealType;
    }
  }

  if (body.name !== undefined) {
    if (!isText(body.name, 1, 100)) {
      errors.name = "Meal name must be 1 to 100 characters";
    } else {
      updates.name = body.name.trim();
    }
  }

  if (body.portionUnit !== undefined) {
    if (!["serving", "g"].includes(body.portionUnit)) {
      errors.portionUnit = "portionUnit must be serving or g";
    } else {
      updates.portionUnit = body.portionUnit;
    }
  }

  if (body.portions !== undefined) {
    if (!isNumberInRange(body.portions, 0.01, 10000)) {
      errors.portions = "Portion must be at least 0.01";
    } else {
      updates.portions = Math.round((body.portions + Number.EPSILON) * 100) / 100;
    }
  }

  if (body.calories !== undefined) {
    if (!isNumberInRange(body.calories, 0, 20000)) {
      errors.calories = "Calories must be between 0 and 20,000 kcal";
    } else {
      updates.calories = Math.round(body.calories);
    }
  }

  for (const field of ["proteinGrams", "carbsGrams", "fatGrams"]) {
    if (body[field] !== undefined) {
      if (!isNumberInRange(body[field], 0, 2000)) {
        errors[field] = `${field} must be between 0 and 2,000 g`;
      } else {
        updates[field] = Math.round((body[field] + Number.EPSILON) * 10) / 10;
      }
    }
  }

  return { errors, value: updates };
}