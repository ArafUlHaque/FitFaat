import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";
import { MEAL_TYPES } from "../diary/diary.model.js";
import { PLAN_SOURCES, PORTION_UNITS } from "./mealPlan.rules.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const perUnitSchema = new mongoose.Schema(
  {
    calories: { type: Number, required: true, min: 0 },
    proteinGrams: { type: Number, required: true, min: 0 },
    carbsGrams: { type: Number, required: true, min: 0 },
    fatGrams: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const ingredientPerUnitSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    grams: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// Collection: "plannedmeals". One food or recipe portion scheduled for a date and meal.
// Planned food is not eaten food: it only reaches the diary through POST /items/:id/log.
const plannedMealSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true, match: DATE_PATTERN }, // the user's local date
    mealType: { type: String, enum: MEAL_TYPES, required: true },
    sourceType: { type: String, enum: PLAN_SOURCES, required: true },
    recipeId: { type: mongoose.Schema.Types.ObjectId, ref: "Recipe", default: null },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 0.01 }, // servings or grams
    portionUnit: { type: String, enum: PORTION_UNITS, required: true },
    // Snapshot per serving or per gram. Recipes are recalculated from the live recipe when
    // read; the snapshot is the fallback if that recipe is deleted.
    perUnit: { type: perUnitSchema, required: true },
    ingredientsPerUnit: { type: [ingredientPerUnitSchema], default: [] },
    diaryEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "DiaryEntry", default: null },
    loggedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: cleanJSON },
);

plannedMealSchema.index({ user: 1, date: 1 });

export const PlannedMeal = mongoose.model("PlannedMeal", plannedMealSchema);

// Collection: "nutritiontargets". One per user: the daily targets planned days are compared with.
const nutritionTargetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    calories: { type: Number, required: true, min: 1 },
    proteinGrams: { type: Number, default: null, min: 0 },
    carbsGrams: { type: Number, default: null, min: 0 },
    fatGrams: { type: Number, default: null, min: 0 },
  },
  { timestamps: true, toJSON: cleanJSON },
);

export const NutritionTarget = mongoose.model("NutritionTarget", nutritionTargetSchema);

const shoppingItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    grams: { type: Number, default: null, min: 0 }, // null = no amount, e.g. "kitchen roll"
    checked: { type: Boolean, default: false },
    source: { type: String, enum: ["plan", "manual"], default: "manual" },
    forMeals: { type: [String], default: [] },
  },
  { toJSON: cleanJSON },
);

// Collection: "shoppinglists". Made from selected planned meals, then freely edited.
const shoppingListSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    fromDate: { type: String, default: null, match: DATE_PATTERN },
    toDate: { type: String, default: null, match: DATE_PATTERN },
    plannedMealIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    items: { type: [shoppingItemSchema], default: [] },
  },
  { timestamps: true, toJSON: cleanJSON },
);

shoppingListSchema.index({ user: 1, createdAt: -1 });

export const ShoppingList = mongoose.model("ShoppingList", shoppingListSchema);
