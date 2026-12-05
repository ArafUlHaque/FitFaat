import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildChartSeries,
  computeMetricDelta,
  formatRelativeDateLabel,
  inferGoalType,
  validateGoalForm,
  validateMeasurementForm,
} from "../src/features/measurements/measurementValidation.js";
import {
  calculateGoalProgress,
  calculatePeriodDelta,
  filterMeasurementsByRange,
} from "../src/features/measurements/measurementAnalytics.js";

describe("validateMeasurementForm", () => {
  it("accepts valid weight and optional measurements without sending empty fields", () => {
    const result = validateMeasurementForm({
      date: "2026-10-15",
      weight: "78.5",
      waist: "83",
      chest: "",
      hips: "",
      arms: "35.5",
      bodyFat: "",
      bmi: "",
      notes: "  Morning fasted  ",
    });

    assert.equal(result.isValid, true);
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.payload, {
      date: "2026-10-15",
      weight: 78.5,
      waist: 83,
      arms: 35.5,
      notes: "Morning fasted",
    });
  });

  it("rejects missing weight, out-of-range values, and invalid calendar dates", () => {
    const result = validateMeasurementForm({
      date: "2026-02-30",
      weight: "",
      waist: "-5",
      chest: "501",
    });

    assert.equal(result.isValid, false);
    assert.ok(result.errors.date);
    assert.ok(result.errors.weight);
    assert.ok(result.errors.waist);
    assert.ok(result.errors.chest);
  });

  it("rejects a future date but accepts today and past dates", () => {
    const today = "2026-12-04";

    const future = validateMeasurementForm({ date: "2026-12-05", weight: "78" }, today);
    assert.equal(future.isValid, false);
    assert.equal(future.errors.date, "Date can't be in the future.");

    assert.equal(validateMeasurementForm({ date: today, weight: "78" }, today).isValid, true);
    assert.equal(validateMeasurementForm({ date: "2026-11-01", weight: "78" }, today).isValid, true);
  });
});

describe("validateGoalForm", () => {
  it("requires startWeight when no measurements or existing goal exist", () => {
    const result = validateGoalForm(
      { targetWeight: "74", startWeight: "", goalType: "weight_loss" },
      { hasMeasurements: false, hasExistingGoal: false },
    );

    assert.equal(result.isValid, false);
    assert.ok(result.errors.startWeight);
  });

  it("allows empty startWeight when measurements exist and sets resetStartWeight when provided on edit", () => {
    const newWithLogs = validateGoalForm(
      { targetWeight: "74", startWeight: "", goalType: "weight_loss" },
      { hasMeasurements: true, hasExistingGoal: false },
    );
    assert.equal(newWithLogs.isValid, true);
    assert.equal(newWithLogs.payload.targetWeight, 74);

    const editWithStart = validateGoalForm(
      { targetWeight: "72", startWeight: "80", targetDate: "2026-12-31", status: "active" },
      { hasMeasurements: true, hasExistingGoal: true },
    );
    assert.equal(editWithStart.isValid, true);
    assert.equal(editWithStart.payload.resetStartWeight, true);
    assert.equal(editWithStart.payload.startWeight, 80);
  });

  it("rejects startDate after targetDate", () => {
    const invalidDates = validateGoalForm(
      { targetWeight: "74", startWeight: "80", startDate: "2026-12-31", targetDate: "2026-12-01" },
      { hasMeasurements: true, hasExistingGoal: false },
    );
    assert.equal(invalidDates.isValid, false);
    assert.ok(invalidDates.errors.startDate);
  });

  it("inferGoalType syncs goalType from startWeight and targetWeight", () => {
    assert.equal(inferGoalType(82, 75), "weight_loss");
    assert.equal(inferGoalType(75, 78), "muscle_gain");
    assert.equal(inferGoalType(75, 75), "maintenance");
    assert.equal(inferGoalType("", 75), null);
  });
});

describe("buildChartSeries and computeMetricDelta", () => {
  it("sorts chronologically, filters missing optional values, and computes delta", () => {
    const measurements = [
      { id: "2", date: "2026-10-10", weight: 79.5, waist: null },
      { id: "1", date: "2026-10-01", weight: 80.5, waist: 85 },
      { id: "3", date: "2026-10-20", weight: 78.2, waist: 83.5 },
    ];

    const weightSeries = buildChartSeries(measurements, "weight");
    assert.equal(weightSeries.length, 3);
    assert.equal(weightSeries[0].date, "2026-10-01");
    assert.equal(computeMetricDelta(weightSeries), -2.3);

    const waistSeries = buildChartSeries(measurements, "waist");
    assert.equal(waistSeries.length, 2);
    assert.equal(computeMetricDelta(waistSeries), -1.5);
  });
});

describe("measurementAnalytics", () => {
  it("filterMeasurementsByRange filters 7D, 30D, 90D, and ALL sorted chronologically", () => {
    const records = [
      { id: "4", date: "2026-12-04", weight: 78.0 },
      { id: "1", date: "2026-08-01", weight: 84.0 },
      { id: "3", date: "2026-11-20", weight: 79.5 },
      { id: "2", date: "2026-10-15", weight: 81.0 },
    ];
    const ref = "2026-12-04";

    const d7 = filterMeasurementsByRange(records, "7D", ref);
    assert.deepEqual(
      d7.map((r) => r.id),
      ["4"],
    );

    const d30 = filterMeasurementsByRange(records, "30D", ref);
    assert.deepEqual(
      d30.map((r) => r.id),
      ["3", "4"],
    );

    const d90 = filterMeasurementsByRange(records, "90D", ref);
    assert.deepEqual(
      d90.map((r) => r.id),
      ["2", "3", "4"],
    );

    const all = filterMeasurementsByRange(records, "ALL", ref);
    assert.deepEqual(
      all.map((r) => r.id),
      ["1", "2", "3", "4"],
    );
  });

  it("calculatePeriodDelta computes delta, percentChange, and count or returns null", () => {
    assert.equal(calculatePeriodDelta([{ date: "2026-12-01", weight: 80 }], "weight"), null);
    assert.equal(
      calculatePeriodDelta(
        [
          { date: "2026-12-01", weight: 80, waist: 85 },
          { date: "2026-12-04", weight: 78, waist: null },
        ],
        "waist",
      ),
      null,
    );

    const res = calculatePeriodDelta(
      [
        { date: "2026-12-04", weight: 78.0 },
        { date: "2026-11-04", weight: 80.0 },
      ],
      "weight",
    );
    assert.deepEqual(res, { delta: -2.0, percentChange: -2.5, count: 2 });
  });

  it("formatRelativeDateLabel returns Today, Yesterday, or formatted short date", () => {
    const ref = "2026-12-05";
    assert.equal(formatRelativeDateLabel("2026-12-05", ref), "Today");
    assert.equal(formatRelativeDateLabel("2026-12-04", ref), "Yesterday");
    assert.equal(formatRelativeDateLabel("2026-12-01", ref), "Dec 1, 2026");
  });

  it("calculateGoalProgress handles 82->75 loss, exact hit/overshoot, regression rollback, and 75->78 gain", () => {
    // 82 -> 75 at 78.5 = 50%, 3.5 kg remaining
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 82, currentWeight: 78.5, targetWeight: 75 }),
      {
        totalChange: -3.5,
        remainingToGoal: 3.5,
        progressPercentage: 50,
        isAchieved: false,
        direction: "loss",
      },
    );

    // Exact hit (75) and overshoot (74.5) = 100% Achieved
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 82, currentWeight: 75, targetWeight: 75 }),
      {
        totalChange: -7,
        remainingToGoal: 0,
        progressPercentage: 100,
        isAchieved: true,
        direction: "loss",
      },
    );
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 82, currentWeight: 74.5, targetWeight: 75 }),
      {
        totalChange: -7.5,
        remainingToGoal: 0,
        progressPercentage: 100,
        isAchieved: true,
        direction: "loss",
      },
    );

    // Regression rollback (75 edited/deleted back to 76) reverts Achieved state
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 82, currentWeight: 76, targetWeight: 75 }),
      {
        totalChange: -6,
        remainingToGoal: 1,
        progressPercentage: 85.7,
        isAchieved: false,
        direction: "loss",
      },
    );

    // Switching to 75 -> 78 gain goal
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 75, currentWeight: 75, targetWeight: 78 }),
      {
        totalChange: 0,
        remainingToGoal: 3,
        progressPercentage: 0,
        isAchieved: false,
        direction: "gain",
      },
    );
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 75, currentWeight: 76.5, targetWeight: 78 }),
      {
        totalChange: 1.5,
        remainingToGoal: 1.5,
        progressPercentage: 50,
        isAchieved: false,
        direction: "gain",
      },
    );
    assert.deepEqual(
      calculateGoalProgress({ startWeight: 75, currentWeight: 78.2, targetWeight: 78 }),
      {
        totalChange: 3.2,
        remainingToGoal: 0,
        progressPercentage: 100,
        isAchieved: true,
        direction: "gain",
      },
    );
  });
});
