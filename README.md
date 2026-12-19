# FitFaat

FitFaat is a fitness and nutrition web application developed by a
three-member team for a System Design course.

It helps users record workouts, track food intake, create workout
and meal plans, and review their progress.

## Project Status

The Express server is set up with a shared MongoDB Atlas connection,
sign-up and sign-in, and a health check. The React client has the
shared design tokens and components, the landing page, login, sign-up,
the home hub and the exercise library. Feature pages that aren't built
yet show a placeholder.

Features listed below are planned, not completed.

## Technology Stack

- Frontend: React, Vite, JavaScript
- Styling: Tailwind CSS, with the team's own components from
  `DESIGN.md`
- Backend: Node.js, Express
- Database: MongoDB, Mongoose
- Deployment: Render (frontend and backend), MongoDB Atlas (database)
- Package manager: npm
- Version control: Git and GitHub
- Project management: Jira with Scrum
- AI development tools: Codex and Claude Code

## Planned Features

| Module | Member 1 | Member 2 | Member 3 |
| --- | --- | --- | --- |
| 1 | Exercise library with favourites (wger API) | AI meal photo nutrition estimate (Gemini API) | Measurements, goals, and progress |
| 2 | Workout sessions | Recipe nutrition calculator | Activity tracking |
| 3 | Workout programme generator | Meal scheduling and shopping list | Weekly review and suggestions |
| 3 | Workout programme adjustment | Habit tracking | Premium packages (SSLCOMMERZ sandbox) |

Sign-up, sign-in, profiles, the food diary, and the dashboard
support these features but are not counted as features.

See [requirements](docs/requirements/requirements.md) for the detailed
feature list.

## Main Directories

- `client/`: React frontend (not created yet)
- `server/`: Express backend
- `docs/requirements/`: Feature requirements
- `docs/api/`: API documentation and Postman collection

## Project Documents

- `README.md`: Project overview and setup
- `docs/requirements/requirements.md`: Feature list
- `AGENTS.md`: Shared development instructions for AI tools
- `DESIGN.md`: Visual design language and Figma links

## Development Setup

Requires Node.js 20 or later.

### Backend

1. Install dependencies from the repository root:

   ```bash
   npm install
   ```

2. Copy `server/.env.example` to `server/.env` and fill it in:
   - `MONGODB_URI`: your own database user for the shared Atlas
     cluster (ask Araf). Everyone uses the same `fitfaat_dev` database.
   - `PORT`: the last four digits of your student ID.
   - `JWT_SECRET`: a long random string.

3. Start the server with automatic restarts:

   ```bash
   npm run dev:server
   ```

   `GET http://localhost:<PORT>/api/v1/health` should report
   `"database": "connected"`.

   If startup fails with `querySrv ECONNREFUSED`, Node can't look up
   the Atlas address through your DNS settings. Add
   `DNS_SERVERS=8.8.8.8,1.1.1.1` to `server/.env`.

4. Run the tests:

   ```bash
   npm run test:server
   ```

5. Reference data: the programme templates live in
   `server/src/modules/programmes/templates.data.js`. After changing
   that file, copy it into the database (safe to run more than once):

   ```bash
   npm run seed:templates
   ```

### Shared database rules

- All members use one Atlas cluster and the `fitfaat_dev` database.
- Change only your own feature's collections. The `users` collection
  is shared; agree changes with the team first.
- Never drop collections or delete all documents in `fitfaat_dev`.
- Add reference data, such as templates or food lists, through a seed
  script in your module, not by hand.

### Backend conventions

- Feature code goes in `server/src/modules/<feature>/`, with its
  routes mounted in `server/src/app.js` under `/api/v1/`.
- Protect private routes with `requireAuth`, then use `req.userId`
  as the owner of every record. Never trust a user ID from the
  request body.
- Successful responses use `{ "success": true, "data": ... }`.
- Throw `new ApiError(status, message, details)` for errors; the
  error handler sends `{ "success": false, "error": { "message",
  "details" } }`.

Auth endpoints:

| Method | Endpoint | Body | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/register` | `name`, `email`, `password` | None |
| POST | `/api/v1/auth/login` | `email`, `password` | None |
| GET | `/api/v1/auth/me` | None | `Authorization: Bearer <token>` |

Register and login return `{ user, token }`. Sign out by discarding
the token on the client.

Exercise library and favourites (4.1). Exercise data comes from the
public [wger API](https://wger.de/api/v2/); if wger is unreachable the
API returns `503` with an explanation.

| Method | Endpoint | Body / query | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/exercises` | `search`, `muscle`, `equipment` (wger ids), `page`, `limit` | None |
| GET | `/api/v1/exercises/filters` | None | None |
| GET | `/api/v1/exercises/:id` | None | None |
| GET | `/api/v1/favourites` | None | Bearer token |
| POST | `/api/v1/favourites` | `exerciseId` | Bearer token |
| DELETE | `/api/v1/favourites/:exerciseId` | None | Bearer token |

Programme generator (4.7). The matching rules are documented at the
top of `server/src/modules/programmes/programme.rules.js`.

| Method | Endpoint | Body | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/programmes/templates` | None | None |
| POST | `/api/v1/programmes/generate` | `goal`, `experience`, `equipment`, `trainingDays` or `daysPerWeek`, `sessionMinutes` | None |
| POST | `/api/v1/programmes` | `templateKey`, `name?`, `answers`, `schedule` | Bearer token |
| POST | `/api/v1/programmes/custom` | `name`, `schedule` (a programme the user builds: no quiz, any weekdays) | Bearer token |
| GET | `/api/v1/programmes` | None | Bearer token |
| GET | `/api/v1/programmes/:id` | None | Bearer token |
| PATCH | `/api/v1/programmes/:id` | `name?`, `schedule?` (at least one; days must fit the saved answers, any weekdays for a custom programme) | Bearer token |
| POST | `/api/v1/programmes/:id/activate` | None (makes it the current programme, listed first) | Bearer token |
| DELETE | `/api/v1/programmes/:id` | None | Bearer token |

Training days can be sent as the weekdays the user can train,
`"trainingDays": ["mon", "wed", "sat"]`, so sessions land on those days.
Sending only a count, `"daysPerWeek": 3`, keeps each template's own weekdays.

Programme adjustment and versions (4.8). The adjustment rules are documented at
the top of `server/src/modules/programmes/programme.adjust.js`. A preview saves
nothing; only the changes listed in `accept` become a new version, and earlier
versions are never changed. Editing the schedule with PATCH also saves a version.

| Method | Endpoint | Body | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/programmes/:id/adjustments/preview` | `kind` and its input: `"equipment"` + `missingEquipment`, `"time"` + `sessionMinutes`, or `"missed"` + `weekday`, `toWeekday?` | Bearer token |
| POST | `/api/v1/programmes/:id/versions` | The preview's body plus `accept` (change ids) and `baseVersion` | Bearer token |
| GET | `/api/v1/programmes/:id/versions` | None (newest first) | Bearer token |
| GET | `/api/v1/programmes/:id/versions/:number` | None | Bearer token |
| POST | `/api/v1/programmes/:id/versions/:number/restore` | None (copies it into a new version) | Bearer token |
| GET | `/api/v1/programmes/:id/missed?today=YYYY-MM-DD` | None | Bearer token |

Workout sessions (4.4). A session is saved as you go: Start creates an
unfinished session, and each typed value or ticked set is saved at once.
A user can have one unfinished session at a time. Weights are in kg; a
set can be ticked only with a weight, reps and an effort (`easy`,
`good` or `hard`). Session responses include `comparison`, the "last
time" for each exercise. The rules are documented at the top of
`server/src/modules/workouts/workout.rules.js`.

| Method | Endpoint | Body / query | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/workouts/summary` | `date?` (`YYYY-MM-DD`) | Bearer token |
| GET | `/api/v1/workouts` | `status?` (`completed` or `in_progress`), `page`, `limit` | Bearer token |
| POST | `/api/v1/workouts` | `programmeId` + `weekday`, or `name?`; `date?` | Bearer token |
| GET | `/api/v1/workouts/:id` | None | Bearer token |
| PATCH | `/api/v1/workouts/:id` | `name?`, `date?`, `durationMinutes?` (after finishing) | Bearer token |
| DELETE | `/api/v1/workouts/:id` | None | Bearer token |
| POST | `/api/v1/workouts/:id/finish` | None | Bearer token |
| POST | `/api/v1/workouts/:id/reopen` | None | Bearer token |
| POST | `/api/v1/workouts/:id/exercises` | `exerciseId`, `sets?`, `name?` (used only if wger is down) | Bearer token |
| DELETE | `/api/v1/workouts/:id/exercises/:entryId` | None | Bearer token |
| POST | `/api/v1/workouts/:id/exercises/:entryId/sets` | `weightKg?`, `reps?`, `effort?` | Bearer token |
| PATCH | `/api/v1/workouts/:id/exercises/:entryId/sets/:setId` | `weightKg?`, `reps?`, `effort?`, `done?` | Bearer token |
| DELETE | `/api/v1/workouts/:id/exercises/:entryId/sets/:setId` | None | Bearer token |

A new exercise starts with one set; Add set and the × on a set row add
and remove sets. The rest timer runs in the browser: it counts from the
ticked set's `completedAt`, so it survives a page refresh. Its length is
the one the user picks for that exercise (kept in the browser's
`localStorage`), else the programme's `plan.restSeconds`, else 90 s.

Never commit real credentials, local environment files, or uploaded
user images.

Recipe nutrition calculator (4.5). Portions logged to the food diary store a frozen nutrition snapshot so later recipe edits do not alter past diary entries.

| Method | Endpoint | Body / query | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/recipes` | None | Bearer token |
| POST | `/api/v1/recipes` | `name`, `notes?`, `splitMode`, `servings?`, `cookedWeightGrams?`, `ingredients` | Bearer token |
| GET | `/api/v1/recipes/:id` | None | Bearer token |
| PUT | `/api/v1/recipes/:id` | `name`, `notes?`, `splitMode`, `servings?`, `cookedWeightGrams?`, `ingredients` | Bearer token |
| DELETE | `/api/v1/recipes/:id` | None | Bearer token |
| POST | `/api/v1/recipes/:id/log` | `date?`, `mealType?`, `amount?` | Bearer token |

Habit tracking (4.10). Supports completion-based and measurable daily goals, 28-day history grids, streaks, and in-app reminders. Each habit keeps its past goals (`versions`), so editing a goal or its days doesn't change how earlier days are counted, and days before its `startDate` don't count as missed. Two saves of the same habit at once are retried instead of overwriting each other.

| Method | Endpoint | Body / query | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/habits` | `date?` (`YYYY-MM-DD`) | Bearer token |
| GET | `/api/v1/habits/reminders` | `date?`, `time?` (`HH:MM`) | Bearer token |
| POST | `/api/v1/habits` | `name`, `goalType`, `targetValue?`, `unit?`, `quickAddAmount?`, `repeatDays?`, `reminderEnabled?`, `reminderTime?`, `startDate?` (user's today) | Bearer token |
| GET | `/api/v1/habits/:id` | `date?`, `days?` (1–90, default 28) | Bearer token |
| PATCH | `/api/v1/habits/:id` | `name`, `goalType`, `targetValue?`, `unit?`, `quickAddAmount?`, `repeatDays?`, `reminderEnabled?`, `reminderTime?`, `date?` (day a goal change applies from) | Bearer token |
| DELETE | `/api/v1/habits/:id` | None | Bearer token |
| POST | `/api/v1/habits/:id/progress` | `date?` (not in the future), `value?` or `delta?` | Bearer token |
| POST | `/api/v1/habits/:id/dismiss-reminder` | `date?` | Bearer token |

Meal scheduling and shopping list (4.9). A planned meal is a saved recipe
(in servings, or grams of a cooked-weight recipe) or another food entered
with its grams, kcal and macros. Changing the portion rescales its
nutrition. Meals can be planned (or moved) from today up to 4 weeks
ahead; any week can be viewed, and meals already on past days can still
be resized and logged. Recipe meals follow the recipe as it is now; if the recipe is
deleted, the numbers saved with the meal are used. Planned food is not
eaten food: it reaches the food diary only through `/log`, as a
`planned` entry with its own copy of the numbers. Each day is compared
with the user's daily targets, and within 10% counts as on target. A
shopping list adds up the ingredients of the selected meals by name;
after that it is edited freely. The rules are documented at the top of
`server/src/modules/meal-plans/mealPlan.rules.js`.

| Method | Endpoint | Body / query | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/meal-plans` | `from?` (`YYYY-MM-DD`, default today), `days?` (1–14, default 7) | Bearer token |
| POST | `/api/v1/meal-plans/items` | `date` (today to 28 days ahead), `mealType`, and `recipeId` + `amount?` or `food` (`name`, `grams`, `calories`, `proteinGrams?`, `carbsGrams?`, `fatGrams?`) | Bearer token |
| PATCH | `/api/v1/meal-plans/items/:id` | `date?` (today to 28 days ahead), `mealType?`, `amount?`, or `recipeId` / `food` to replace it | Bearer token |
| DELETE | `/api/v1/meal-plans/items/:id` | None (a diary entry it was logged to stays) | Bearer token |
| POST | `/api/v1/meal-plans/items/:id/log` | `date?`, `mealType?` (default: the planned ones) | Bearer token |
| GET | `/api/v1/meal-plans/targets` | None | Bearer token |
| PUT | `/api/v1/meal-plans/targets` | `calories` (500–10,000), `proteinGrams?`, `carbsGrams?`, `fatGrams?` | Bearer token |
| DELETE | `/api/v1/meal-plans/targets` | None | Bearer token |
| GET | `/api/v1/meal-plans/shopping-lists` | None | Bearer token |
| POST | `/api/v1/meal-plans/shopping-lists` | `plannedMealIds`, `name?` | Bearer token |
| GET | `/api/v1/meal-plans/shopping-lists/:id` | None | Bearer token |
| PUT | `/api/v1/meal-plans/shopping-lists/:id` | `name`, `items` (`id?`, `name`, `grams?`, `checked?`) | Bearer token |
| DELETE | `/api/v1/meal-plans/shopping-lists/:id` | None | Bearer token |

### Frontend

The client is React + Vite with Tailwind CSS v4. Start the server first,
then, in a second terminal:

```bash
npm run dev:client
```

Open http://localhost:5173. In development the client calls `/api/...`
and Vite forwards it to the server on the `PORT` in your `server/.env`,
so no extra client settings are needed.

- `http://localhost:5173/kit` shows every shared component with sample
  content (development only). Check new components there against Figma.
- Run the client tests with `npm run test:client`. They use Node's
  built-in test runner, so they cover plain JavaScript (calculations and
  form checks), not components. Put them in `client/test/`.
- Build for production with `npm run build:client`. When the client
  and server are hosted separately, set `VITE_API_URL` to the server's
  address (see `client/.env.example`).

### Frontend conventions

- Design tokens live in `client/src/styles/tokens.css`, named after the
  Figma variables (`brand/lime` → `--brand-lime`). Tailwind classes use
  short names: `bg-lime`, `text-body`, `border-ink`, `bg-purple-pale`.
- Text styles are classes named after the Figma styles: `text-h1`,
  `text-title`, `text-body-s`, `text-label`, `text-caption` and so on.
- The chunky border is `chunky` (2px, 4px bottom) or `chunky-sm`
  (3px bottom), plus a colour such as `border-ink`. Add `pressable` for
  the press effect.
- Shared components are in `client/src/components/`. Reuse them; if one is
  missing, add it there and to the `/kit` page.
- Icons come from `@tabler/icons-react`, using the names in Figma.
- Call the API only through `apiRequest` in `client/src/services/api.js`.
  It adds the sign-in token and throws an `ApiError` with the server's
  message. `useApiData` in `client/src/hooks/` handles loading and error
  states for a page.
- Feature pages go in `client/src/features/<feature>/`.
- Every signed-in feature page is listed in `client/src/app/navigation.js`
  (path, group, colour, icon). The hub tiles, the feature header's
  breadcrumb and pills, and the routes all read that list. Until your page
  is built, its route shows `FeaturePlaceholderPage`; when it's ready, add
  your page to `BUILT_PAGES` in `client/src/app/App.jsx`.
- Read who is signed in with `useAuth()` from
  `client/src/features/auth/useAuth.js`: `{ user, status, signOut }`.
  Routes inside `<RequireAuth>` in `App.jsx` are only for signed-in users.
- Add your feature's summary to the home hub in
  `client/src/features/hub/hubService.js` once your API is in `main`.
  Use real records only; leave the tile without a summary otherwise.

Client routes:

| Path | Page | Who can open it |
| --- | --- | --- |
| `/` | Landing page when signed out, home hub when signed in | Everyone |
| `/login`, `/signup` | Login and sign-up (one step) | Signed-out visitors |
| `/exercises` | Exercise library: search and filters, or `?tab=favourites` | Signed-in users |
| `/exercises/:id` | Exercise detail (wger id) | Signed-in users |
| `/workouts` | Workouts: this week, today's programme day, past sessions | Signed-in users |
| `/workouts/:id` | One workout: the live session while unfinished, the saved record once finished | Signed-in users |
| `/workouts/:id/summary` | Finish summary, compared with last time | Signed-in users |
| `/programmes/:id/adjust` | Adjust a programme: equipment missing, less time or a missed session | Signed-in users |
| `/programmes/:id/history` | A programme's versions, with View and Restore | Signed-in users |
| `/meal-plans` | Meal plan: 7 days from `?from=` (default today), or `?tab=shopping` for saved shopping lists | Signed-in users |
| `/meal-plans/shopping-lists/:id` | One shopping list: tick, edit, add and remove items | Signed-in users |
| `/programmes`, `/activity`, `/food-diary`, `/recipes`, `/habits`, `/measurements`, `/weekly-review`, `/premium` | Feature pages (placeholders for now) | Signed-in users |
| `/kit` | Component gallery | Development only |

## Team Workflow

Each member owns complete features, including their frontend,
backend, database logic, and relevant tests.

For each task:

1. Agree on the task and its acceptance criteria in Jira.
2. Create a short-lived branch from the latest `main`.
3. Implement and verify the change.
4. Open a pull request linked to the Jira task.
5. Have another teammate review it before merging.

Example branch: `feat/FIT-12-workout-logging`

Use the actual Jira project key once it has been created.

## AI-Assisted Development

Start AI sessions from the repository root.

Tell the AI to read `AGENTS.md` and the relevant sections of
`docs/requirements/requirements.md` before making changes.

Each developer remains responsible for understanding, testing,
and explaining the code they submit.
