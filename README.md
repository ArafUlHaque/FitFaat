# FitFaat

FitFaat is a fitness and nutrition web application built with the MERN
stack. Users can browse exercises, follow generated workout programmes,
log workouts and meals, plan their week, build habits, and review their
progress.

It was developed by a three-member team as a System Design course
project.

## Features

All twelve features below are implemented on `main`.

| Area | Feature | Owner |
| --- | --- | --- |
| Training | **Exercise library**: search and filter exercises from the wger API and save favourites | Member 1 |
| Training | **Workout sessions**: log sets, reps, weight and effort live, with a rest timer and comparison with last time | Member 1 |
| Training | **Programme generator**: answer a short quiz to get a weekly programme, or build a custom one | Member 1 |
| Training | **Programme adjustment**: adapt a programme to missing equipment, less time or a missed session, with version history | Member 1 |
| Nutrition | **AI meal photo estimate**: estimate a meal's nutrition from a photo with the Gemini API, confirmed by the user before saving | Member 2 |
| Nutrition | **Recipe nutrition calculator**: work out nutrition per serving or per gram and log portions to the food diary | Member 2 |
| Nutrition | **Meal scheduling and shopping list**: plan meals up to four weeks ahead against daily targets and build shopping lists | Member 2 |
| Nutrition | **Habit tracking**: daily completion or measurable habits with streaks, history and reminders | Member 2 |
| Progress | **Measurements and goals**: record body measurements, set goals and chart progress | Member 3 |
| Progress | **Activity tracking**: log activities with a live timer, step goals and estimated calories | Member 3 |
| Progress | **Weekly review**: a summary of the week with suggestions | Member 3 |
| Account | **Premium packages**: monthly and yearly plans bought through Stripe test mode | Member 3 |

Accounts, profiles, the food diary and the home dashboard support these
features. See [the requirements](docs/requirements/requirements.md) for
the full specification.

## Tech Stack

- **Frontend:** React, Vite, React Router, Tailwind CSS, Recharts,
  Tabler Icons
- **Backend:** Node.js, Express
- **Database:** MongoDB Atlas with Mongoose
- **Authentication:** JSON Web Tokens and bcrypt
- **External services:** wger (exercise data), Google Gemini (meal
  photo estimates), Stripe test mode (payments)
- **Hosting:** Render (client and server), MongoDB Atlas (database)

## Project Structure

```text
FitFaat/
├── client/              React frontend (Vite)
│   ├── src/
│   │   ├── app/         Routes and navigation
│   │   ├── components/  Shared UI components
│   │   ├── features/    One folder per feature
│   │   ├── services/    API client
│   │   └── styles/      Design tokens and Tailwind setup
│   └── test/
├── server/              Express API
│   ├── src/
│   │   ├── config/      Environment and database setup
│   │   ├── middleware/  Authentication and error handling
│   │   ├── modules/     One folder per feature
│   │   └── scripts/     Seed scripts
│   └── test/
├── docs/requirements/   Feature requirements
├── AGENTS.md            Development guidelines
└── DESIGN.md            Design system and Figma links
```

## Getting Started

### Prerequisites

- Node.js 24 (the version in `.node-version`)
- A MongoDB connection string (for example, a free MongoDB Atlas
  cluster)

### Installation

1. Clone the repository and install the dependencies from the root
   folder:

   ```bash
   git clone https://github.com/ArafUlHaque/FItFaat.git
   cd FItFaat
   npm install
   ```

2. Create the environment files from the examples:

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

3. Fill in `server/.env`. The main settings are:

   | Variable | Required | Description |
   | --- | --- | --- |
   | `MONGODB_URI` | Yes | MongoDB connection string |
   | `JWT_SECRET` | Yes | A long random string used to sign sign-in tokens |
   | `PORT` | No | Port for the API (default `5000`) |
   | `CLIENT_ORIGIN` | No | Frontend address allowed by CORS (default `http://localhost:5173`) |
   | `GEMINI_API_KEY` | No | Enables AI meal photo estimates |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | No | Enable premium test purchases |

   `server/.env.example` lists every setting with comments. The client
   needs no settings in development.

4. Load the programme templates into the database (safe to run more
   than once):

   ```bash
   npm run seed:templates
   ```

### Running Locally

Start the API and the client in two terminals:

```bash
npm run dev:server
```

```bash
npm run dev:client
```

Open http://localhost:5173. In development, Vite forwards `/api`
requests to the server.

To check the API, open `http://localhost:5000/api/v1/health`. It should
report `"database": "connected"`.

If the server fails to start with `querySrv ECONNREFUSED`, add
`DNS_SERVERS=8.8.8.8,1.1.1.1` to `server/.env`.

## Scripts

Run these from the repository root.

| Command | Description |
| --- | --- |
| `npm run dev:server` | Start the API with automatic restarts |
| `npm run dev:client` | Start the Vite development server |
| `npm run build:client` | Build the client for production |
| `npm run test:server` | Run the server tests |
| `npm run test:client` | Run the client tests |
| `npm run seed:templates` | Load the workout programme templates into the database |

## Deployment

The client and server are deployed separately on Render, with the
database on MongoDB Atlas. When the client is hosted apart from the
server, set `VITE_API_URL` in the client to the server's address, and
set `CLIENT_ORIGIN` and `CLIENT_URL` in the server to the client's
address.

Render reads the Node version from `.node-version`. Meal photos are
stored in MongoDB, because the server's disk is wiped on every restart.

## Documentation

- [Requirements](docs/requirements/requirements.md): features and
  acceptance rules
- [DESIGN.md](DESIGN.md): colours, typography, components and Figma
  links
- [AGENTS.md](AGENTS.md): development and code guidelines

## Contributing

1. Create a branch from the latest `main`, for example
   `feat/workout-sessions` or `fix/measurement-dates`.
2. Keep each change focused on one feature or fix, and add tests for
   new behaviour.
3. Run `npm run test:server` and `npm run test:client`.
4. Open a pull request and have a teammate review it before merging.

Never commit `.env` files, credentials or uploaded images.

## Team

| Member | Responsibilities |
| --- | --- |
| Member 1 | Exercise library, workout sessions, programme generator, programme adjustment |
| Member 2 | AI meal photo estimate, recipes, meal scheduling, habit tracking |
| Member 3 | Measurements and goals, activity tracking, weekly review, premium packages |
