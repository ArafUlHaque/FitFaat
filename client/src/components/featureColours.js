// Class names for each feature colour (DESIGN.md → Feature colours).
// Tailwind only generates classes it can see written out in full, so they are listed here
// rather than built with template strings like `bg-${colour}`.
export const FEATURE_COLOURS = {
  lime: { main: "bg-lime", pale: "bg-lime-pale", ink: "text-lime-ink" },
  orange: { main: "bg-orange", pale: "bg-orange-pale", ink: "text-orange-ink" },
  purple: { main: "bg-purple", pale: "bg-purple-pale", ink: "text-purple-ink" },
  blue: { main: "bg-blue", pale: "bg-blue-pale", ink: "text-blue-ink" },
  yellow: { main: "bg-yellow", pale: "bg-yellow-pale", ink: "text-yellow-ink" },
  pink: { main: "bg-pink", pale: "bg-pink-pale", ink: "text-pink-ink" },
  teal: { main: "bg-teal", pale: "bg-teal-pale", ink: "text-teal-ink" },
  // For features without a colour yet (Activity, Habits, Weekly review).
  neutral: { main: "bg-track", pale: "bg-canvas", ink: "text-body" },
};

export function featureColour(colour) {
  return FEATURE_COLOURS[colour] ?? FEATURE_COLOURS.neutral;
}
