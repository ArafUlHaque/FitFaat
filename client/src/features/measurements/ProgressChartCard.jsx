import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { IconChartLine } from "@tabler/icons-react";
import Pill from "@/components/Pill.jsx";
import { cn } from "@/utils/cn.js";
import {
  TIMEFRAME_OPTIONS,
  calculatePeriodDelta,
  filterMeasurementsByRange,
} from "./measurementAnalytics.js";
import {
  METRIC_OPTIONS,
  formatChartAxisDate,
  formatShortDate,
  formatSignedDelta,
} from "./measurementValidation.js";

function ChartTooltip({ active, payload, unit }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="chunky-sm rounded-[14px] border-ink bg-ink px-3.5 py-2.5 text-white">
      <p className="text-caption text-lime">{formatShortDate(point.date)}</p>
      <p className="text-title text-white">
        {point.value}
        {unit ? ` ${unit}` : ""}
      </p>
      {point.notes && (
        <p className="mt-0.5 max-w-[200px] truncate text-caption text-field-border">{point.notes}</p>
      )}
    </div>
  );
}

function emptyRangeTitle(timeframe, metricLabel) {
  if (timeframe === "7D") return "No entries in the last 7 days";
  if (timeframe === "30D") return "No entries in the last 30 days";
  if (timeframe === "90D") return "No entries in the last 90 days";
  return `No ${metricLabel.toLowerCase()} data yet`;
}

export default function ProgressChartCard({ measurements, progress }) {
  const [selectedMetric, setSelectedMetric] = useState("weight");
  const [timeframe, setTimeframe] = useState("ALL");

  const activeOption = METRIC_OPTIONS.find((m) => m.key === selectedMetric) ?? METRIC_OPTIONS[0];
  const filtered = filterMeasurementsByRange(measurements, timeframe);
  const series = filtered
    .filter((entry) => typeof entry[selectedMetric] === "number" && Number.isFinite(entry[selectedMetric]))
    .map((entry) => ({
      id: entry.id,
      date: entry.date,
      axisDate: formatChartAxisDate(entry.date),
      value: entry[selectedMetric],
      notes: entry.notes || "",
    }));

  const periodDelta = calculatePeriodDelta(filtered, selectedMetric);

  const summary = progress?.summary ?? {};
  const targetWeight = selectedMetric === "weight" ? summary.targetWeight : null;

  const yValues = series.map((p) => p.value);
  if (typeof targetWeight === "number") yValues.push(targetWeight);

  const minVal = yValues.length > 0 ? Math.min(...yValues) : 0;
  const maxVal = yValues.length > 0 ? Math.max(...yValues) : 100;
  const padding = Math.max(1, Math.round((maxVal - minVal) * 0.15 * 10) / 10);

  const timeframeLabel = TIMEFRAME_OPTIONS.find((t) => t.value === timeframe)?.label ?? "All";

  return (
    <div className="flex flex-col gap-6 lg:col-span-7">
      <section
        aria-labelledby="progress-chart-heading"
        className="chunky flex flex-col gap-5 rounded-[20px] border-ink bg-canvas p-6 md:p-8"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-track pb-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="progress-chart-heading" className="text-h3 text-primary">
                Progress over time
              </h2>
              <Pill colour="pink">Interactive chart</Pill>
            </div>
            <p className="text-body-s text-body">
              Trends calculated from your saved measurement entries.
            </p>
          </div>

          <div
            role="group"
            aria-label="Chart timeframe"
            className="inline-flex w-fit items-center rounded-[14px] border-2 border-ink bg-cream p-1"
          >
            {TIMEFRAME_OPTIONS.map((option) => {
              const active = option.value === timeframe;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTimeframe(option.value)}
                  className={cn(
                    "min-h-[34px] rounded-[10px] px-3 text-caption font-extrabold transition-colors",
                    active ? "bg-lime text-primary" : "text-body hover:text-primary",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Select measurement metric">
          {METRIC_OPTIONS.map((option) => {
            const isSelected = option.key === selectedMetric;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedMetric(option.key)}
                className={cn(
                  "pressable chunky-sm min-h-[38px] rounded-full px-3.5 py-1.5 text-caption whitespace-nowrap",
                  isSelected
                    ? "border-ink bg-pink text-primary"
                    : "border-field-border bg-canvas text-body hover:border-ink hover:text-primary",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 border-field-border bg-cream px-4 py-2.5 text-label">
          <div className="flex items-center gap-2 text-primary">
            <span className="size-3 rounded-full border border-ink bg-pink" aria-hidden="true" />
            <span>
              {activeOption.fullLabel}
              {activeOption.unit ? ` (${activeOption.unit})` : ""}
            </span>
          </div>

          {periodDelta ? (
            <span className="rounded-full border border-field-border bg-canvas px-2.5 py-0.5 text-caption font-extrabold text-primary">
              {formatSignedDelta(periodDelta.delta, activeOption.unit)} ({timeframeLabel})
            </span>
          ) : (
            <span className="text-caption text-body">
              {series.length === 1 ? "1 entry in range" : "No entries in range"}
            </span>
          )}
        </div>

        <div className="relative h-[280px] w-full rounded-[16px] border-2 border-field-border bg-canvas p-2">
          {series.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 14, right: 16, left: -8, bottom: 4 }}>
                <defs>
                  <linearGradient id="fitfaatPinkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F06292" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F06292" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#EAF0E0" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="axisDate"
                  tick={{ fill: "#4A4D45", fontSize: 12, fontWeight: 700 }}
                  axisLine={{ stroke: "#CBD5BE" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[Math.max(0, Math.floor(minVal - padding)), Math.ceil(maxVal + padding)]}
                  tick={{ fill: "#4A4D45", fontSize: 12, fontWeight: 700 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip content={<ChartTooltip unit={activeOption.unit} />} />
                {typeof targetWeight === "number" && (
                  <ReferenceLine
                    y={targetWeight}
                    stroke="#B02A55"
                    strokeDasharray="6 4"
                    strokeWidth={2}
                    label={{
                      value: `Goal ${targetWeight} kg`,
                      position: "insideTopRight",
                      fill: "#B02A55",
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#F06292"
                  strokeWidth={3}
                  fill="url(#fitfaatPinkFill)"
                  dot={{ r: 5, fill: "#FFFFFF", stroke: "#0E0F0C", strokeWidth: 2 }}
                  activeDot={{ r: 7, fill: "#F06292", stroke: "#0E0F0C", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="mb-2 flex size-12 items-center justify-center rounded-full border-2 border-pink bg-pink-pale text-pink-ink">
                <IconChartLine size={24} stroke={2} aria-hidden="true" />
              </div>
              <p className="text-title text-primary">
                {emptyRangeTitle(timeframe, activeOption.label)}
              </p>
              <p className="mt-1 max-w-xs text-body-s text-body">
                {timeframe !== "ALL"
                  ? "Switch to a wider timeframe or log a new measurement."
                  : `Log a measurement with ${activeOption.label.toLowerCase()} to see your trend line here.`}
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="chunky rounded-[20px] border-ink bg-canvas p-4">
          <span className="mb-1 block text-caption text-body">Waist change</span>
          <span className="text-h3 text-primary">
            {summary.waistDelta !== null && summary.waistDelta !== undefined
              ? formatSignedDelta(summary.waistDelta, "cm")
              : "—"}
          </span>
          <span className="mt-0.5 block text-caption text-body">
            {summary.waistDelta !== null && summary.waistDelta !== undefined
              ? "First to latest log"
              : "Needs 2+ waist logs"}
          </span>
        </div>

        <div className="chunky rounded-[20px] border-ink bg-canvas p-4">
          <span className="mb-1 block text-caption text-body">Chest change</span>
          <span className="text-h3 text-primary">
            {summary.chestDelta !== null && summary.chestDelta !== undefined
              ? formatSignedDelta(summary.chestDelta, "cm")
              : "—"}
          </span>
          <span className="mt-0.5 block text-caption text-body">
            {summary.chestDelta !== null && summary.chestDelta !== undefined
              ? "First to latest log"
              : "Needs 2+ chest logs"}
          </span>
        </div>

        <div className="chunky rounded-[20px] border-ink bg-canvas p-4">
          <span className="mb-1 block text-caption text-body">Weekly pace</span>
          <span className="text-h3 text-purple-ink">
            {summary.weeklyPace !== null && summary.weeklyPace !== undefined
              ? formatSignedDelta(summary.weeklyPace, "kg/wk")
              : "—"}
          </span>
          <span className="mt-0.5 block text-caption text-body">
            {summary.weeklyPace !== null && summary.weeklyPace !== undefined
              ? "Average weight rate"
              : "Needs 2+ dated logs"}
          </span>
        </div>
      </div>
    </div>
  );
}
