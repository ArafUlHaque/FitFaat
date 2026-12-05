import { apiRequest } from "@/services/api.js";

/**
 * Loads both the backend-calculated progress summary (including active goal)
 * and the full measurement list (which includes all optional fields such as
 * arms, bodyFat, and bmi).
 */
export async function loadMeasurementsPageData(signal) {
  const [progress, listData] = await Promise.all([
    apiRequest("/measurements/progress", { signal }),
    apiRequest("/measurements", { signal }),
  ]);

  return {
    progress,
    measurements: listData.measurements ?? [],
  };
}

export async function loadLatestMeasurement(signal) {
  const { measurements } = await apiRequest("/measurements", { signal });
  if (!Array.isArray(measurements) || measurements.length === 0) return null;
  return measurements[measurements.length - 1];
}

export async function createMeasurement(payload) {
  const { measurement } = await apiRequest("/measurements", {
    method: "POST",
    body: payload,
  });
  return measurement;
}

export async function updateMeasurement(id, payload) {
  const { measurement } = await apiRequest(`/measurements/${id}`, {
    method: "PUT",
    body: payload,
  });
  return measurement;
}

export async function deleteMeasurement(id) {
  return apiRequest(`/measurements/${id}`, {
    method: "DELETE",
  });
}

export async function savePersonalGoal(payload) {
  const { goal } = await apiRequest("/goals", {
    method: "POST",
    body: payload,
  });
  return goal;
}
