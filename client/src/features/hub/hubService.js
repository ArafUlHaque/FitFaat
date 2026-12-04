import { apiRequest } from "@/services/api.js";

// Where the home hub gets its summaries: one function per source.
// Teammates: when your API is merged into main, add a loader here and use it in HubPage.
// Summaries must come from the user's real records (requirements → Dashboard).

// Member 1, GET /programmes: the user's saved programmes, newest first.
export async function loadProgrammes(signal) {
  const { programmes } = await apiRequest("/programmes", { signal });
  return programmes;
}

// Member 1, GET /favourites: the user's favourite exercises.
export async function loadFavourites(signal) {
  const { favourites } = await apiRequest("/favourites", { signal });
  return favourites;
}
