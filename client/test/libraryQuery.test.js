import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeLibraryQuery,
  exercisesApiQuery,
  noResultsMessage,
  readLibraryQuery,
} from "../src/features/exercises/libraryQuery.js";

const read = (query) => readLibraryQuery(new URLSearchParams(query));

test("an empty URL means all exercises, page 1, no filters", () => {
  assert.deepEqual(read(""), { tab: "all", search: "", muscle: "", equipment: "", page: 1 });
});

test("valid values are read from the URL", () => {
  assert.deepEqual(read("tab=favourites&search=+press+&muscle=4&equipment=3&page=2"), {
    tab: "favourites",
    search: "press",
    muscle: "4",
    equipment: "3",
    page: 2,
  });
});

test("invalid ids, pages and tabs are ignored", () => {
  assert.deepEqual(read("tab=admin&muscle=chest&equipment=-1&page=0"), {
    tab: "all",
    search: "",
    muscle: "",
    equipment: "",
    page: 1,
  });
  assert.equal(read("page=2.5").page, 1);
});

test("a search longer than the server allows is cut to 50 characters", () => {
  assert.equal(read(`search=${"a".repeat(80)}`).search.length, 50);
});

test("changing a filter keeps the others and goes back to page 1", () => {
  const next = changeLibraryQuery(new URLSearchParams("search=press&muscle=4&page=3"), { equipment: "3" });
  assert.equal(next.toString(), "search=press&muscle=4&equipment=3");
});

test("an empty value removes the key, and page 1 is left out of the URL", () => {
  const params = new URLSearchParams("search=press&page=3");
  assert.equal(changeLibraryQuery(params, { search: "" }).toString(), "");
  assert.equal(changeLibraryQuery(params, { page: 1 }).toString(), "search=press");
  assert.equal(changeLibraryQuery(params, { page: 4 }).toString(), "search=press&page=4");
});

test("the API query leaves out empty values", () => {
  assert.equal(exercisesApiQuery({ search: "", muscle: "4", equipment: "", page: 1 }), "muscle=4");
  assert.equal(exercisesApiQuery({ search: "bench press", muscle: "", equipment: "", page: 2 }), "search=bench+press&page=2");
});

test("the no-results message names the search and the filters", () => {
  assert.equal(noResultsMessage("kettle squat", ["Chest", "Kettlebell"]), 'Nothing matches "kettle squat" with Chest and Kettlebell.');
  assert.equal(noResultsMessage("zzz", []), 'Nothing matches "zzz".');
  assert.equal(noResultsMessage("", ["Chest"]), "No exercises match Chest.");
});
