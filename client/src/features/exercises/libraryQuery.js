// The library keeps its tab, search, filters and page in the URL
// (/exercises?search=press&muscle=4&page=2), so the back button, a refresh
// and a shared link all return to the same results.
// Plain functions with no React, so they are easy to test.

const SEARCH_MAX = 50; // the server's limit

// "4" stays "4"; anything that isn't a whole number of 1 or more becomes "".
const toId = (value) => (/^[1-9]\d*$/.test(value ?? "") ? value : "");

// Reads the URL's query into the values the page uses. Invalid values are ignored.
export function readLibraryQuery(params) {
  return {
    tab: params.get("tab") === "favourites" ? "favourites" : "all",
    search: (params.get("search") ?? "").trim().slice(0, SEARCH_MAX),
    muscle: toId(params.get("muscle")),
    equipment: toId(params.get("equipment")),
    page: Number(toId(params.get("page")) || 1),
  };
}

// Returns a copy of params with the changes applied. An empty value removes the key.
// Any change other than the page goes back to page 1.
export function changeLibraryQuery(params, changes) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  if (!("page" in changes) || changes.page === 1) next.delete("page");
  return next;
}

// Query string for GET /exercises, without empty values: "search=press&page=2".
export function exercisesApiQuery({ search, muscle, equipment, page }) {
  return changeLibraryQuery(new URLSearchParams(), { search, muscle, equipment, page }).toString();
}

// The No results text (Figma 63:852): 'Nothing matches "kettle squat" with Chest and Kettlebell.'
export function noResultsMessage(search, filterNames) {
  const filters = filterNames.join(" and ");
  if (search && filters) return `Nothing matches "${search}" with ${filters}.`;
  if (search) return `Nothing matches "${search}".`;
  return `No exercises match ${filters}.`;
}
