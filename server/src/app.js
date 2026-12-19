import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { isDBConnected } from "./config/db.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import authRoutes from "./modules/auth/auth.routes.js";
import exerciseRoutes from "./modules/exercises/exercise.routes.js";
import favouriteRoutes from "./modules/favourites/favourite.routes.js";
import programmeRoutes from "./modules/programmes/programme.routes.js";
import workoutRoutes from "./modules/workouts/workout.routes.js";
import recipeRoutes from "./modules/recipes/recipe.routes.js";
import habitRoutes from "./modules/habits/habit.routes.js";
import diaryRoutes from "./modules/diary/diary.routes.js";
import mealPlanRoutes from "./modules/meal-plans/mealPlan.routes.js";
import measurementRoutes from "./modules/measurements/measurement.routes.js";
import goalRoutes from "./modules/goals/goal.routes.js";
import packageRoutes from "./modules/packages/package.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import { handleStripeWebhook } from "./modules/payments/payment.controller.js";
import subscriptionRoutes from "./modules/subscriptions/subscription.routes.js";
import weeklyReviewRoutes from "./modules/weekly-review/weeklyReview.routes.js";
import activityRoutes from "./modules/activities/activity.routes.js";

const app = express();

app.use(cors({ origin: env.clientOrigin }));

// Stripe webhook MUST receive the raw Buffer before global express.json() parses the body.
app.post("/api/v1/payments/webhook", express.raw({ type: "application/json" }), handleStripeWebhook);
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), handleStripeWebhook);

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
app.use("/api/v1/workouts", workoutRoutes); // Member 1: 4.4 Workout sessions
app.use("/api/v1/recipes", recipeRoutes); // Member 2: 4.5 Recipe nutrition calculator
app.use("/api/v1/habits", habitRoutes); // Member 2: 4.10 Habit tracking
app.use("/api/v1/diary", diaryRoutes); // Member 2: 4.2 AI meal photo estimate & food diary
app.use("/api/v1/meal-plans", mealPlanRoutes); // Member 2: 4.9 Meal scheduling and shopping list

// Feature 1: Body Measurements, Personal Goals, and Progress Charts (Member 3: 4.3)
app.use("/api/v1/measurements", measurementRoutes);
app.use("/api/measurements", measurementRoutes);
app.use("/api/v1/goals", goalRoutes);
app.use("/api/goals", goalRoutes);

// Feature 2: Premium Packages, Internal Sandbox Payments & Subscriptions (Member 3: 4.12)
app.use("/api/v1/packages", packageRoutes);
app.use("/api/packages", packageRoutes);
app.use("/api/v1/payments", paymentRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/v1/subscriptions", subscriptionRoutes);
app.use("/api/subscriptions", subscriptionRoutes);

// Feature 4.11: Weekly Review and Suggestions (Member 3)
app.use("/api/v1/weekly-review", weeklyReviewRoutes);

// Feature 4.6: Activity Tracking (Member 3)
app.use("/api/v1/activities", activityRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
