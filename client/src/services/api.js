// The one place the client talks to the Express API.
// Every feature service (exerciseService.js, recipeService.js, ...) should call apiRequest
// so the token, base URL and error format are handled the same way everywhere.

// In development VITE_API_URL is unset and Vite forwards /api to the server (see vite.config.js).
// On Render it holds the API's address, e.g. https://fitfaat-api.onrender.com
const API_BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;
const TOKEN_KEY = "fitfaat.token";

// Fired on window when the server rejects the stored token. AuthProvider listens for it.
export const SIGNED_OUT_EVENT = "fitfaat:signed-out";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

const UNREACHABLE_MESSAGE = "Can't reach the FitFaat server. Check your connection and try again.";

// Thrown for every failed request, so pages can show error.message
// and use error.status (0 = server unreachable) and error.details (per-field errors).
export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

/**
 * Sends a request and returns the response's `data`.
 * The server answers { success: true, data } or { success: false, error: { message, details } }.
 *
 *   const exercises = await apiRequest("/exercises?search=squat");
 *   await apiRequest("/favourites", { method: "POST", body: { exerciseId: 73 } });
 */
export async function apiRequest(path, { method = "GET", body, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError(0, UNREACHABLE_MESSAGE);
  }

  // 204 No Content, or a body that isn't JSON (for example a proxy error page).
  const payload = await response.json().catch(() => null);

  // A 502, 503 or 504 without our JSON format came from something in between, not from Express:
  // the Vite proxy in development when the server is stopped, or Render while it starts up.
  // Treat it like a failed fetch. (Express's own 503s, such as "wger unavailable", are JSON.)
  if (payload === null && [502, 503, 504].includes(response.status)) {
    throw new ApiError(0, UNREACHABLE_MESSAGE);
  }

  // A token we sent was rejected (expired, or the account was deleted): forget it and tell
  // AuthProvider, which signs the user out so the route guards send them to the login page.
  if (response.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }

  if (!response.ok || !payload?.success) {
    const message = payload?.error?.message ?? `Request failed (${response.status})`;
    throw new ApiError(response.status, message, payload?.error?.details);
  }

  return payload.data;
}
