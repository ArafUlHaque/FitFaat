export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export const MEAL_OPTIONS = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

export function todayLocalISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function validateSelectedPhoto(file) {
  if (!file) return "Select a food photo to upload.";
  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    return "Please choose a JPEG, PNG, or WebP food photo.";
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return "Food photo must be 5 MB or smaller.";
  }
  return null;
}

export function validateMealForm(values) {
  const errors = {};
  if (!values.name || !values.name.trim()) {
    errors.name = "Enter a meal name";
  } else if (values.name.trim().length > 100) {
    errors.name = "Use 100 characters or fewer";
  }

  const portions = Number(values.portions);
  if (!Number.isFinite(portions) || portions < 0.01 || portions > 10000) {
    errors.portions = "Enter a portion of at least 0.01";
  }

  const calories = Number(values.calories);
  if (!Number.isFinite(calories) || calories < 0 || calories > 20000) {
    errors.calories = "Enter calories between 0 and 20,000 kcal";
  }

  const proteinGrams = Number(values.proteinGrams);
  if (!Number.isFinite(proteinGrams) || proteinGrams < 0 || proteinGrams > 2000) {
    errors.proteinGrams = "Enter protein between 0 and 2,000 g";
  }

  const carbsGrams = Number(values.carbsGrams);
  if (!Number.isFinite(carbsGrams) || carbsGrams < 0 || carbsGrams > 2000) {
    errors.carbsGrams = "Enter carbs between 0 and 2,000 g";
  }

  const fatGrams = Number(values.fatGrams);
  if (!Number.isFinite(fatGrams) || fatGrams < 0 || fatGrams > 2000) {
    errors.fatGrams = "Enter fat between 0 and 2,000 g";
  }

  return errors;
}