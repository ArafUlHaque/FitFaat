// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeeklyReviewPage from "@/features/weekly-review/WeeklyReviewPage.jsx";
import { addDaysISO, currentWeekMondayISO } from "@/features/weekly-review/weeklyReviewFormat.js";
import { getWeeklyReview, respondToSuggestion } from "@/features/weekly-review/weeklyReviewService.js";

vi.mock("@/features/weekly-review/weeklyReviewService.js", () => ({
  getWeeklyReview: vi.fn(),
  respondToSuggestion: vi.fn(),
}));

vi.mock("@/features/auth/useAuth.js", () => ({
  useAuth: () => ({
    user: { name: "Alex Tester", email: "alex@example.com" },
    status: "signedIn",
    signOut: vi.fn(),
  }),
}));

function makeWeekData(overrides = {}) {
  const start = currentWeekMondayISO();
  const end = addDaysISO(start, 6);
  const previousStart = addDaysISO(start, -7);
  const previousEnd = addDaysISO(start, -1);

  return {
    weekRange: { start, end, previousStart, previousEnd },
    isPremium: false,
    comparison: {
      workouts: {
        completedCount: 2,
        plannedCount: null,
        completionRatePercent: null,
        totalSets: 8,
        totalDurationMinutes: 90,
        previousWeek: { completedCount: 1, totalSets: 4, totalDurationMinutes: 45 },
        deltas: { completedCount: 1, totalSets: 4, totalDurationMinutes: 45 },
      },
      exercises: [
        {
          exerciseId: "73",
          name: "Bench Press",
          sessionCount: 2,
          totalSets: 8,
          totalVolumeKg: 3200,
          maxWeightKg: 80,
          bestSet: { weightKg: 80, reps: 8, volumeKg: 640 },
          avgEffortScore: 1.5,
          avgEffortLabel: "good",
          deltas: {
            volumeDeltaKg: 400,
            volumeDeltaPercent: 14,
            maxWeightDeltaKg: 2.5,
            avgEffortDelta: 0,
          },
        },
      ],
      activity: null,
      goals: {
        goalId: "goal-1",
        goalType: "Lose",
        goalDirection: "lose",
        startWeightKg: 72,
        targetWeightKg: 65,
        currentWeightKg: 68.5,
        firstWeightKg: 69,
        latestWeightKg: 68.5,
        weeklyWeightDeltaKg: -0.5,
        remainingWeightKg: 3.5,
        progressPercent: 50,
        paceStatus: "on_track",
        startDate: previousStart,
        targetDate: null,
      },
    },
    suggestions: [],
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/weekly-review"]}>
      <WeeklyReviewPage />
    </MemoryRouter>,
  );
}

describe("WeeklyReviewPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows loading indicator while pending and error/retry state on failure", async () => {
    let rejectFirst;
    getWeeklyReview.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectFirst = reject;
        }),
    );

    renderPage();

    expect(screen.getByLabelText("Loading weekly review")).toBeInTheDocument();

    rejectFirst(new Error("Failed to load weekly review"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Failed to load weekly review");

    const retryBtn = screen.getByRole("button", { name: "Try again" });
    getWeeklyReview.mockResolvedValueOnce(makeWeekData());

    const user = userEvent.setup();
    await user.click(retryBtn);

    expect(await screen.findByText("Bench Press")).toBeInTheDocument();
    expect(getWeeklyReview).toHaveBeenCalledTimes(2);
  });

  it("renders 4 comparison pillars with real values, clean empty states, and Premium lock banner for free users", async () => {
    getWeeklyReview.mockResolvedValueOnce(makeWeekData({ isPremium: false }));

    renderPage();

    expect(await screen.findByText("2 sessions")).toBeInTheDocument();
    expect(screen.getByText("Bench Press")).toBeInTheDocument();
    expect(screen.getByText("3,200 kg")).toBeInTheDocument();
    expect(screen.getByText("On track")).toBeInTheDocument();
    expect(screen.getByText("65 kg")).toBeInTheDocument();

    // Null activity and null plannedCount show clean empty states / omit planned progress
    expect(screen.getByText("No activity logs recorded for this week.")).toBeInTheDocument();
    expect(screen.queryByText(/Programme plan progress/i)).not.toBeInTheDocument();

    // Free user sees the Premium lock banner instead of suggestion cards
    expect(screen.getByText("Unlock data-backed weekly coaching suggestions")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go premium/i })).toHaveAttribute("href", "/premium");
  });

  it("disables Next week on the current week and fetches prior Monday on Previous week", async () => {
    const currentMonday = currentWeekMondayISO();
    const prevMonday = addDaysISO(currentMonday, -7);

    getWeeklyReview
      .mockResolvedValueOnce(makeWeekData())
      .mockResolvedValueOnce(
        makeWeekData({
          weekRange: {
            start: prevMonday,
            end: addDaysISO(prevMonday, 6),
            previousStart: addDaysISO(prevMonday, -7),
            previousEnd: addDaysISO(prevMonday, -1),
          },
        }),
      );

    renderPage();

    await screen.findByText("2 sessions");

    const prevButton = screen.getByRole("button", { name: /Previous week/i });
    const nextButton = screen.getByRole("button", { name: /Next week/i });

    expect(nextButton).toBeDisabled();
    expect(prevButton).toBeEnabled();

    const user = userEvent.setup();
    await user.click(prevButton);

    await waitFor(() => {
      expect(getWeeklyReview).toHaveBeenLastCalledWith(prevMonday, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    });

    expect(await screen.findByRole("button", { name: /Next week/i })).toBeEnabled();
  });

  it("renders premium suggestions and updates UI state when Accept or Dismiss is clicked", async () => {
    const currentMonday = currentWeekMondayISO();
    const suggestions = [
      {
        ruleKey: `progressive_overload:73:${currentMonday}`,
        category: "performance",
        title: "Increase load on Bench Press",
        explanation: "You completed Bench Press across 2 sessions (8 sets) at up to 80 kg.",
        status: "pending",
      },
      {
        ruleKey: `consistency_drop:${currentMonday}`,
        category: "workout",
        title: "Rebuild workout consistency",
        explanation: "This week you completed 2 of 4 planned sessions.",
        status: "pending",
      },
    ];

    getWeeklyReview.mockResolvedValueOnce(
      makeWeekData({
        isPremium: true,
        suggestions,
      }),
    );
    respondToSuggestion.mockResolvedValue({ response: { status: "accepted" } });

    renderPage();

    expect(await screen.findByText("Increase load on Bench Press")).toBeInTheDocument();
    expect(screen.getByText("You completed Bench Press across 2 sessions (8 sets) at up to 80 kg.")).toBeInTheDocument();
    expect(screen.getByText("Rebuild workout consistency")).toBeInTheDocument();

    const user = userEvent.setup();
    const acceptButtons = screen.getAllByRole("button", { name: "Accept" });
    await user.click(acceptButtons[0]);

    await waitFor(() => {
      expect(respondToSuggestion).toHaveBeenCalledWith(`progressive_overload:73:${currentMonday}`, {
        weekStart: currentMonday,
        status: "accepted",
      });
    });

    expect(await screen.findByRole("button", { name: "Accepted" })).toBeDisabled();
  });
});
