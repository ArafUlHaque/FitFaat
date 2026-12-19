import { apiRequest } from "@/services/api.js";

// Everything under /api/v1/meal-plans (server/src/modules/meal-plans).

export function getMealPlan(from, days, { signal } = {}) {
  return apiRequest(`/meal-plans?from=${encodeURIComponent(from)}&days=${days}`, { signal });
}

export async function addPlannedMeal(payload) {
  const { meal } = await apiRequest("/meal-plans/items", { method: "POST", body: payload });
  return meal;
}

// { amount } changes the portion; { date, mealType } moves it; { recipeId } or { food } replaces it.
export async function updatePlannedMeal(id, changes) {
  const { meal } = await apiRequest(`/meal-plans/items/${id}`, { method: "PATCH", body: changes });
  return meal;
}

export function deletePlannedMeal(id) {
  return apiRequest(`/meal-plans/items/${id}`, { method: "DELETE" });
}

// Copies the planned portion into the food diary. Returns { entry, meal }.
export function logPlannedMeal(id) {
  return apiRequest(`/meal-plans/items/${id}/log`, { method: "POST", body: {} });
}

export async function saveTargets(targets) {
  const data = await apiRequest("/meal-plans/targets", { method: "PUT", body: targets });
  return data.targets;
}

export function clearTargets() {
  return apiRequest("/meal-plans/targets", { method: "DELETE" });
}

export async function getShoppingLists({ signal } = {}) {
  const { lists } = await apiRequest("/meal-plans/shopping-lists", { signal });
  return lists;
}

export async function createShoppingList(plannedMealIds) {
  const { list } = await apiRequest("/meal-plans/shopping-lists", { method: "POST", body: { plannedMealIds } });
  return list;
}

export async function getShoppingList(id, { signal } = {}) {
  const { list } = await apiRequest(`/meal-plans/shopping-lists/${id}`, { signal });
  return list;
}

export async function saveShoppingList(id, payload) {
  const { list } = await apiRequest(`/meal-plans/shopping-lists/${id}`, { method: "PUT", body: payload });
  return list;
}

export function deleteShoppingList(id) {
  return apiRequest(`/meal-plans/shopping-lists/${id}`, { method: "DELETE" });
}
