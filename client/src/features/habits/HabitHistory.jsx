import { useEffect, useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { cn } from "@/utils/cn.js";
import {
  buildHistoryWeeks,
  describeCell,
  formatAmount,
  formatShortDate,
  habitDetailLine,
  historyStats,
  WEEKDAYS,
} from "./habitFormat.js";

// Square styles for the History Cell (Figma 138:363) and the legend dots.
const CELL_STYLES = {
  met: "bg-success",
  partly: "bg-success/40",
  missed: "bg-track",
  not_scheduled: "border-2 border-dashed border-field-border bg-transparent",
  not_started: "border-2 border-track bg-transparent",
};

const LEGEND = [
  { state: "met", label: "Goal met" },
  { state: "partly", label: "Partly" },
  { state: "missed", label: "Missed" },
  { state: "not_scheduled", label: "Not scheduled" },
];

function Stat({ label, value, note }) {
  return (
    <div className="flex min-w-36 flex-col gap-0.5 rounded-[14px] border-2 border-track bg-cream px-4 py-3">
      <span className="text-caption text-body">{label}</span>
      <span className="text-h3 text-primary">{value}</span>
      {note && <span className="text-caption text-body">{note}</span>}
    </div>
  );
}

/**
 * Logs or fixes one day: today, or the day picked in the grid.
 * Measured habits get a total to type; tick habits get Mark done or Clear.
 */
function DayEditor({ habit, cell, isToday, busy, onSave }) {
  const [text, setText] = useState(String(cell.value));
  const [error, setError] = useState(null);
  const dayName = isToday ? "today" : formatShortDate(cell.date);
  const unit = cell.unit ?? habit.unit;

  // Show the saved amount again after a "+" press or when another day is picked.
  useEffect(() => {
    setText(String(cell.value));
    setError(null);
  }, [cell.date, cell.value]);

  if (habit.goalType === "completion") {
    const done = cell.value >= 1;
    return (
      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        <p className="text-label text-primary">
          {done ? `Done ${dayName}` : `Not done ${dayName}`}
        </p>
        <Button variant="secondary" size="s" disabled={busy} onClick={() => onSave(cell.date, done ? 0 : 1)}>
          {done ? "Clear" : "Mark done"}
        </Button>
      </div>
    );
  }

  function handleSubmit(event) {
    event.preventDefault();
    const value = text.trim() === "" ? NaN : Number(text.replace(/,/g, ""));
    if (!Number.isFinite(value) || value < 0) {
      setError("Enter an amount of 0 or more");
      return;
    }
    setError(null);
    onSave(cell.date, value);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-wrap items-start gap-3">
      <Input
        label={`Total for ${dayName} (${unit})`}
        inputMode="decimal"
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={error}
        className="w-56"
      />
      <Button type="submit" variant="secondary" size="s" disabled={busy} className="mt-[26px]">
        Save total
      </Button>
    </form>
  );
}

/**
 * The panel under the tiles for the open habit: its last four weeks as a grid of days,
 * the days met, the streak, and Edit and Delete. Pick a day in the grid to log or fix it.
 * `history` is the server's answer from GET /habits/:id.
 */
export default function HabitHistory({ habit, history, error, onRetry, busy, onEdit, onDelete, onSetDay }) {
  const today = habit.today.date;
  const [pickedDate, setPickedDate] = useState(today);

  // Back to today when another habit is opened or the day rolls over.
  useEffect(() => setPickedDate(today), [habit.id, today]);

  const weeks = history ? buildHistoryWeeks(history.cells) : [];
  const pickedCell =
    history?.cells.find((c) => c.date === pickedDate) ?? history?.cells.find((c) => c.date === today);

  return (
    <section
      aria-labelledby="habit-history-title"
      className="chunky flex flex-col gap-6 rounded-[20px] border-ink bg-canvas p-6 lg:flex-row lg:gap-10"
    >
      {error && !history ? (
        <div className="flex-1">
          <AlertBanner
            action={
              <Button variant="secondary" size="s" onClick={onRetry}>
                Try again
              </Button>
            }
          >
            {error.message}
          </AlertBanner>
        </div>
      ) : !history ? (
        <div className="flex flex-1 flex-col gap-4" aria-busy="true">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <>
          <div className="flex shrink-0 flex-col gap-2 self-start">
            <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
              {WEEKDAYS.map((day) => (
                <span key={day.key} className="w-8 text-center text-caption text-body">
                  {day.short}
                </span>
              ))}
            </div>
            <ul className="flex flex-col gap-1.5" aria-label={`Last ${history.days} days. Pick a day to log or fix it.`}>
              {weeks.map((week, index) => (
                <li key={index} className="grid grid-cols-7 gap-1.5">
                  {week.map((cell, column) =>
                    cell ? (
                      <button
                        key={cell.date}
                        type="button"
                        onClick={() => setPickedDate(cell.date)}
                        aria-pressed={cell.date === pickedCell?.date}
                        className={cn(
                          "block size-8 rounded-md hover:outline-2 hover:outline-ink",
                          CELL_STYLES[cell.state],
                          cell.isToday && "ring-2 ring-purple-ink ring-offset-1",
                          cell.date === pickedCell?.date && "outline-[3px] outline-offset-2 outline-ink",
                        )}
                      >
                        <span className="sr-only">{describeCell(cell, habit)}</span>
                      </button>
                    ) : (
                      <span key={`gap-${column}`} className="size-8" aria-hidden="true" />
                    ),
                  )}
                </li>
              ))}
            </ul>
            <p className="max-w-[260px] text-caption text-body">Pick a day to log or fix it.</p>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h2 id="habit-history-title" className="truncate text-h2 text-primary">
                  {habit.name}
                </h2>
                <p className="text-body-s text-body">{habitDetailLine(habit)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="s" onClick={onEdit}>
                  Edit
                </Button>
                <Button variant="secondary" size="s" onClick={onDelete}>
                  Delete
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              {historyStats(history).map((stat) => (
                <Stat key={stat.label} {...stat} />
              ))}
            </div>

            {pickedCell && (
              <DayEditor
                habit={habit}
                cell={pickedCell}
                isToday={pickedCell.date === today}
                busy={busy}
                onSave={(date, value) => onSetDay(date, value, pickedCell.value)}
              />
            )}
            {pickedCell && pickedCell.state !== "not_started" && pickedCell.targetValue !== habit.targetValue && (
              <p className="text-caption text-body">
                The goal on {formatShortDate(pickedCell.date)} was {formatAmount(pickedCell.targetValue)}{" "}
                {pickedCell.unit ?? habit.unit}.
              </p>
            )}

            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-caption text-body" aria-label="Key">
              {[...LEGEND, ...(history.cells.some((c) => c.state === "not_started") ? [{ state: "not_started", label: "Before start" }] : [])].map((item) => (
                <li key={item.state} className="flex items-center gap-1.5">
                  <span className={cn("block size-3.5 rounded-full", CELL_STYLES[item.state])} aria-hidden="true" />
                  {item.label}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span className="block size-3.5 rounded-full bg-track ring-2 ring-purple-ink" aria-hidden="true" />
                Today
              </li>
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
