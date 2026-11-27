import { ApiError } from "./ApiError.js";

// Small helpers shared by every module's *.validation.js and controllers.

// Throw a 400 with field errors if there are any. Use after a validator:
//   const { errors, value } = validateRecipe(req.body);
//   failIfInvalid(errors);
export function failIfInvalid(errors) {
  if (Object.keys(errors).length) throw new ApiError(400, "Validation failed", errors);
}

// Is n a whole number from min to max?
export const isWholeNumber = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// Is s text whose trimmed length is from min to max?
export const isText = (s, min, max) =>
  typeof s === "string" && s.trim().length >= min && s.trim().length <= max;

// Trim strings and leave anything else as it is. Safe to call on input that
// has already failed validation (e.g. a number sent where text was expected).
export const trimText = (s) => (typeof s === "string" ? s.trim() : s);
