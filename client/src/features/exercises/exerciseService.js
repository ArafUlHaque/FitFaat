import { apiRequest } from "@/services/api.js";
import { exercisesApiQuery } from "./libraryQuery.js";

// Member 1's exercise library and favourites endpoints (server/src/modules/exercises and favourites).

// { exercises, page, limit, total, totalPages }
export function listExercises(query, signal) {
  return apiRequest(`/exercises?${exercisesApiQuery(query)}`, { signal });
}

// Search by name for the exercise picker (Add exercise in Workouts and Programmes):
// { exercises, ... }, at most 10.
export function searchExercises(search, signal) {
  return apiRequest(`/exercises?search=${encodeURIComponent(search)}&limit=10`, { signal });
}

// { muscles: [{ id, name }], equipment: [{ id, name }] }
export function getFilters(signal) {
  return apiRequest("/exercises/filters", { signal });
}

export async function getExercise(id, signal) {
  const { exercise } = await apiRequest(`/exercises/${encodeURIComponent(id)}`, { signal });
  return exercise;
}

export async function listFavourites(signal) {
  const { favourites } = await apiRequest("/favourites", { signal });
  return favourites;
}

export function addFavourite(exerciseId) {
  return apiRequest("/favourites", { method: "POST", body: { exerciseId } });
}

export function removeFavourite(exerciseId) {
  return apiRequest(`/favourites/${exerciseId}`, { method: "DELETE" });
}
