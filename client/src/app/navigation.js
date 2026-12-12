import {
  IconBarbell,
  IconCalendarEvent,
  IconCalendarMonth,
  IconChartLine,
  IconChecklist,
  IconChefHat,
  IconDiamond,
  IconNotebook,
  IconRulerMeasure,
  IconToolsKitchen2,
  IconWalk,
} from "@tabler/icons-react";

/**
 * Every signed-in feature page, in the three home hub groups (DESIGN.md → App Shell).
 * The hub tiles, the feature header's breadcrumb and pills, and the routes all read this list,
 * so a new page only needs its entry here and its route in App.jsx.
 *
 * Teammates: edit only your own pages. When your real page is ready, give its route in
 * App.jsx your page component instead of FeaturePlaceholderPage.
 *
 * `title` is the full name (hub tile, page title); `pill` is the short name on the feature header.
 * Colours follow DESIGN.md → Feature colours; "neutral" means no colour assigned yet.
 */
export const FEATURE_GROUPS = [
  {
    key: "training",
    label: "Training",
    pages: [
      { key: "library", title: "Exercise library", pill: "Library", path: "/exercises", colour: "lime", icon: IconBarbell },
      { key: "workouts", title: "Workouts", pill: "Workouts", path: "/workouts", colour: "orange", icon: IconNotebook },
      { key: "programmes", title: "Programmes", pill: "Programmes", path: "/programmes", colour: "purple", icon: IconCalendarMonth },
      { key: "activity", title: "Activity", pill: "Activity", path: "/activity", colour: "neutral", icon: IconWalk },
    ],
  },
  {
    key: "nutrition",
    label: "Nutrition",
    pages: [
      { key: "foodDiary", title: "Food diary", pill: "Food diary", path: "/food-diary", colour: "blue", icon: IconToolsKitchen2 },
      { key: "recipes", title: "Recipes", pill: "Recipes", path: "/recipes", colour: "yellow", icon: IconChefHat },
      { key: "mealPlans", title: "Meal plans", pill: "Meal plans", path: "/meal-plans", colour: "yellow", icon: IconCalendarEvent },
      { key: "habits", title: "Habits", pill: "Habits", path: "/habits", colour: "neutral", icon: IconChecklist },
    ],
  },
  {
    key: "progress",
    label: "Progress",
    pages: [
      { key: "measurements", title: "Measurements", pill: "Measurements", path: "/measurements", colour: "pink", icon: IconRulerMeasure },
      { key: "weeklyReview", title: "Weekly review", pill: "Weekly review", path: "/weekly-review", colour: "neutral", icon: IconChartLine },
    ],
  },
];

// Premium sits outside the groups: the Go premium button and the wide hub tile link here.
export const PREMIUM_PAGE = { key: "premium", title: "FitFaat Premium", path: "/premium", colour: "teal", icon: IconDiamond };

export const ALL_FEATURE_PAGES = FEATURE_GROUPS.flatMap((group) => group.pages.map((page) => ({ ...page, group })));

// A page's entry (with its group) by its key: featurePage("library").title → "Exercise library".
export function featurePage(key) {
  const page = ALL_FEATURE_PAGES.find((item) => item.key === key);
  if (!page) throw new Error(`Unknown feature page: ${key}`);
  return page;
}

// Path of a page by its key, so links don't repeat path strings: pathOf("programmes") → "/programmes".
export function pathOf(key) {
  return featurePage(key).path;
}

// The feature header's pills for a group: [{ label, to, colour }].
export function groupNavPills(group) {
  return group.pages.map((page) => ({ label: page.pill, to: page.path, colour: page.colour }));
}
