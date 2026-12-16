// Starting a programme day when a workout is already open. The server allows one open
// workout at a time and answers 409 with that workout's id.
//   - If the open workout is still empty (no exercises added), nothing would be lost,
//     so it is discarded and the programme day starts with its exercises.
//   - If it has exercises, it is kept: the error gets `openSession: { id, name }`, so
//     the page can explain and offer Resume instead of quietly opening it.
//
// `api` is { startSession, getSession, deleteSession } from workoutService.js (passed
// in so the tests can use stand-ins).
export async function startProgrammeDay(body, api) {
  try {
    return await api.startSession(body);
  } catch (error) {
    const openId = error.details?.sessionId;
    if (!openId) throw error;

    const { session: open } = await api.getSession(openId);
    if (open.exercises.length > 0) {
      error.openSession = { id: open.id, name: open.name };
      throw error;
    }
    await api.deleteSession(openId);
    return api.startSession(body);
  }
}

// The message shown when an unfinished workout with exercises blocks a programme day.
export const openWorkoutMessage = (name) =>
  `${name} is still open, with exercises in it. Finish or discard it before starting a programme day.`;
