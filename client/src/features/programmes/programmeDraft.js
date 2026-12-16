// The new-programme draft (quiz answers, matches and the edited proposal), kept in
// sessionStorage so a page refresh doesn't lose it. It is cleared after saving and
// disappears when the browser tab closes. Nothing here is sent to the server.

// The same is done for a custom programme being built (/programmes/custom) under its own key.

const DRAFT_KEY = "fitfaat.programmeDraft";
export const CUSTOM_DRAFT_KEY = "fitfaat.customProgrammeDraft";

export function loadDraft(key = DRAFT_KEY) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? null;
  } catch {
    return null; // storage blocked, or something unreadable: start fresh
  }
}

export function saveDraft(draft, key = DRAFT_KEY) {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the page still works, it just won't survive a refresh.
  }
}

export function clearDraft(key = DRAFT_KEY) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}
