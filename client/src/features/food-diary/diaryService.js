import { ApiError, apiRequest, clearToken, getToken, SIGNED_OUT_EVENT } from "@/services/api.js";

const API_BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;

export function getDiaryDay(date, { signal } = {}) {
  return apiRequest(`/diary?date=${encodeURIComponent(date)}`, { signal });
}

export function saveDiaryEntry(entry) {
  return apiRequest("/diary", { method: "POST", body: entry });
}

export function updateDiaryEntry(id, updates) {
  return apiRequest(`/diary/${id}`, { method: "PATCH", body: updates });
}

export function deleteDiaryEntry(id) {
  return apiRequest(`/diary/${id}`, { method: "DELETE" });
}

export function discardPhotoEstimate(id) {
  return apiRequest(`/diary/photo-estimates/${id}`, { method: "DELETE" });
}

export async function estimateMealPhoto(file, date) {
  const formData = new FormData();
  formData.append("photo", file);
  formData.append("date", date);

  const headers = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE}/diary/photo-estimates`, {
      method: "POST",
      headers,
      body: formData,
    });
  } catch {
    throw new ApiError(0, "Can't reach the FitFaat server. Check your connection and try again.");
  }

  const payload = await response.json().catch(() => null);

  if (response.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }

  if (!response.ok || !payload?.success) {
    const message = payload?.error?.message ?? `Photo estimate failed (${response.status})`;
    throw new ApiError(response.status, message, payload?.error?.details);
  }

  return payload.data;
}

// Loads a private meal photo with the user's Bearer token and returns an object URL.
export async function loadPrivatePhotoUrl(apiPath, signal) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const cleanPath = apiPath.replace(/^\/api\/v1/, "");
  const response = await fetch(`${API_BASE}${cleanPath}`, { headers, signal });
  if (!response.ok) return null;

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}