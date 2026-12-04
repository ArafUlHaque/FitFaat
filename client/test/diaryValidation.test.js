import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_PHOTO_BYTES,
  validateMealForm,
  validateSelectedPhoto,
} from "../src/features/food-diary/diaryValidation.js";

test("validateSelectedPhoto accepts JPEG/PNG/WebP up to 5 MB and rejects others", () => {
  assert.equal(validateSelectedPhoto({ type: "image/jpeg", size: 1024 }), null);
  assert.equal(validateSelectedPhoto({ type: "image/png", size: MAX_PHOTO_BYTES }), null);
  assert.ok(validateSelectedPhoto({ type: "image/gif", size: 1024 }));
  assert.ok(validateSelectedPhoto({ type: "image/webp", size: MAX_PHOTO_BYTES + 1 }));
});

test("validateMealForm validates meal name, portion, and macros", () => {
  assert.deepEqual(
    validateMealForm({
      name: "Chicken & Rice",
      portions: "1",
      calories: "520",
      proteinGrams: "42",
      carbsGrams: "55",
      fatGrams: "12",
    }),
    {},
  );

  const errors = validateMealForm({
    name: " ",
    portions: "0",
    calories: "-10",
    proteinGrams: "5",
    carbsGrams: "10",
    fatGrams: "2",
  });
  assert.deepEqual(Object.keys(errors).sort(), ["calories", "name", "portions"]);
});