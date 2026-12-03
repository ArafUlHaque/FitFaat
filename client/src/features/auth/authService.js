import { apiRequest } from "@/services/api.js";

// The auth endpoints (server/src/modules/auth). Each returns the response's `data`.

// → { user, token }
export function register({ name, email, password }) {
  return apiRequest("/auth/register", { method: "POST", body: { name, email, password } });
}

// → { user, token }
export function login({ email, password }) {
  return apiRequest("/auth/login", { method: "POST", body: { email, password } });
}

// → { user }. Needs the stored token.
export function getMe({ signal } = {}) {
  return apiRequest("/auth/me", { signal });
}
