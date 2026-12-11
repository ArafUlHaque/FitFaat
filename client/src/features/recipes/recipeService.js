import { apiRequest } from "@/services/api.js";

export async function getRecipes({ signal } = {}) {
  const { recipes } = await apiRequest("/recipes", { signal });
  return recipes;
}

export async function createRecipe(payload) {
  const { recipe } = await apiRequest("/recipes", { method: "POST", body: payload });
  return recipe;
}

export async function updateRecipe(id, payload) {
  const { recipe } = await apiRequest(`/recipes/${id}`, { method: "PUT", body: payload });
  return recipe;
}

export function deleteRecipe(id) {
  return apiRequest(`/recipes/${id}`, { method: "DELETE" });
}

export async function logRecipePortion(id, payload) {
  const { entry } = await apiRequest(`/recipes/${id}/log`, { method: "POST", body: payload });
  return entry;
}