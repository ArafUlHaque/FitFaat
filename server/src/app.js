import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { isDBConnected } from "./config/db.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import authRoutes from "./modules/auth/auth.routes.js";
import exerciseRoutes from "./modules/exercises/exercise.routes.js";
import favouriteRoutes from "./modules/favourites/favourite.routes.js";
import programmeRoutes from "./modules/programmes/programme.routes.js";
import recipeRoutes from "./modules/recipes/recipe.routes.js";
import habitRoutes from "./modules/habits/habit.routes.js";
import diaryRoutes from "./modules/diary/diary.routes.js";
const app = express();

app.use(cors({ origin: env.clientOrigin }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/v1/health", (req, res) => {
  res.json({
    success: true,
    data: { status: "ok", database: isDBConnected() ? "connected" : "disconnected" },
  });
});

app.use("/api/v1/auth", authRoutes);
// Feature routes go here, one line per module.
app.use("/api/v1/exercises", exerciseRoutes); // Member 1: 4.1 Exercise library
app.use("/api/v1/favourites", favouriteRoutes); // Member 1: 4.1 Favourites
app.use("/api/v1/programmes", programmeRoutes); // Member 1: 4.7 Programme generator
app.use("/api/v1/recipes", recipeRoutes); // Member 2: 4.5 Recipe nutrition calculator
app.use("/api/v1/habits", habitRoutes); // Member 2: 4.10 Habit tracking
app.use("/api/v1/diary", diaryRoutes); // Member 2: 4.2 AI meal photo estimate & food diary
app.use(notFound);
app.use(errorHandler);

export default app;
