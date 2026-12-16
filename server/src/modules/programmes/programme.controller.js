import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { Programme } from "./programme.model.js";
import { generateProgrammes, toTemplateSummary, withAlternatives } from "./programme.rules.js";
import {
  validateAnswers,
  validateCustomProgramme,
  validateProgramme,
  validateProgrammeUpdate,
} from "./programme.validation.js";
import { ProgrammeTemplate } from "./programmeTemplate.model.js";
import { addVersion, writeFirstVersion } from "./programme.versions.js";
import { ProgrammeVersion } from "./programmeVersion.model.js";

async function loadTemplates() {
  const templates = await ProgrammeTemplate.find().sort({ name: 1 }).lean();
  if (!templates.length) {
    throw new ApiError(503, "Programme templates are not set up yet. Run `npm run seed:templates` in server/.");
  }
  return templates;
}

// GET /api/v1/programmes/templates
export async function listTemplates(req, res) {
  const templates = await loadTemplates();
  res.json({ success: true, data: { templates: templates.map(toTemplateSummary) } });
}

// POST /api/v1/programmes/generate
// body: { goal, experience, equipment: [...], daysPerWeek, sessionMinutes }
// Nothing is saved: the user reviews and edits the proposal first.
export async function generate(req, res) {
  const { errors, value: answers } = validateAnswers(req.body);
  failIfInvalid(errors);

  const result = generateProgrammes(await loadTemplates(), answers);
  // "No template fits" is a valid answer, not an error, so it is still 200.
  res.json({ success: true, data: { answers, ...result } });
}

// POST /api/v1/programmes   (save the reviewed programme)
export async function createProgramme(req, res) {
  const { errors, value } = validateProgramme(req.body);
  failIfInvalid(errors);

  const template = await ProgrammeTemplate.findOne({ key: value.templateKey }).lean();
  if (!template) {
    throw new ApiError(400, "Validation failed", { templateKey: "No template has this key" });
  }

  const programme = await Programme.create({
    user: req.userId,
    name: value.name || template.name,
    templateKey: template.key,
    answers: value.answers,
    schedule: value.schedule,
    version: 1,
  });
  await writeFirstVersion(programme);
  res.status(201).json({ success: true, data: { programme } });
}

// POST /api/v1/programmes/custom   body: { name, schedule }
// A programme the user built from scratch: no quiz or template. Like a generated one,
// it becomes the current programme (activatedAt defaults to now).
export async function createCustomProgramme(req, res) {
  const { errors, value } = validateCustomProgramme(req.body);
  failIfInvalid(errors);

  const programme = await Programme.create({
    user: req.userId,
    source: "custom",
    name: value.name,
    schedule: value.schedule,
    version: 1,
  });
  await writeFirstVersion(programme);
  res.status(201).json({ success: true, data: { programme } });
}

// GET /api/v1/programmes   (my saved programmes, the current one first)
// The current programme is the one chosen most recently; Workouts and the home page
// use the first one in this list. Programmes saved before activatedAt existed have
// none, so they come after any chosen one, newest first.
export async function listProgrammes(req, res) {
  const programmes = await Programme.find({ user: req.userId }).sort({ activatedAt: -1, createdAt: -1 });
  res.json({ success: true, data: { programmes } });
}

// Every query includes user: req.userId, so one user can never read,
// change or delete another user's programme. Someone else's id looks
// exactly like a missing one (404), which hides that it exists.
async function findOwnProgramme(req) {
  const programme = await Programme.findOne({ _id: req.params.id, user: req.userId });
  if (!programme) throw new ApiError(404, "Programme not found");
  return programme;
}

// GET /api/v1/programmes/:id   (each exercise comes with its swap options)
export async function getProgramme(req, res) {
  const programme = await findOwnProgramme(req);
  res.json({ success: true, data: { programme: withAlternatives(programme) } });
}

// PATCH /api/v1/programmes/:id   body: { name?, schedule? }
// A new name changes the programme in place. A new schedule is saved as a new
// version (4.8), so the earlier one stays in the history. Workouts already logged
// keep their own copy of the exercises, so they don't change (requirement 4.4).
export async function updateProgramme(req, res) {
  const programme = await findOwnProgramme(req);
  const { errors, value } = validateProgrammeUpdate(req.body, programme.toObject().answers ?? {});
  failIfInvalid(errors);

  if (value.name !== undefined) programme.name = value.name;
  if (value.schedule !== undefined && !sameSchedule(programme.toObject().schedule, value.schedule)) {
    await addVersion(programme, { reason: "edited", summary: "Edited by you", schedule: value.schedule });
  } else {
    await programme.save();
  }
  res.json({ success: true, data: { programme: withAlternatives(programme) } });
}

// Saving an unchanged schedule (e.g. only the name was edited) shouldn't add a version.
function sameSchedule(saved, edited) {
  const plain = (schedule) =>
    JSON.stringify(schedule.map((d) => ({
      weekday: d.weekday,
      title: d.title,
      exercises: d.exercises.map(({ pattern, exerciseId, name, sets, reps, restSeconds }) => ({
        pattern: pattern ?? null, exerciseId, name, sets, reps, restSeconds,
      })),
    })));
  return plain(saved) === plain(edited);
}

// POST /api/v1/programmes/:id/activate   (make it the current programme for Workouts)
export async function activateProgramme(req, res) {
  const programme = await findOwnProgramme(req);
  programme.activatedAt = new Date();
  await programme.save();
  res.json({ success: true, data: { programme } });
}

// DELETE /api/v1/programmes/:id   (its versions go too; logged workouts stay)
export async function deleteProgramme(req, res) {
  const programme = await findOwnProgramme(req);
  await programme.deleteOne();
  await ProgrammeVersion.deleteMany({ programme: programme._id, user: req.userId });
  res.json({ success: true, data: { id: programme.id, deleted: true } });
}
