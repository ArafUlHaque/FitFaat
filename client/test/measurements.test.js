import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildChartSeries,
  computeMetricDelta,
  validateGoalForm,
  validateMeasurementForm,
} from "../src/features/measurements/measurementValidation.js";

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
