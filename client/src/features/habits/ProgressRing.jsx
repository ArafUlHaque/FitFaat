import { cn } from "@/utils/cn.js";

const SIZE = 104;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * The progress ring on a Habit Tile (Figma 138:352). A green arc grows round a pale track;
 * `percent` is 0 to 100 and `label` ("60%", "5 / 5") sits in the middle. The numbers are also
 * written next to the ring, so the ring itself is hidden from screen readers.
 */
export default function ProgressRing({ percent, label, complete = false }) {
  const shown = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative size-[104px] shrink-0" aria-hidden="true">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-track" />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - shown / 100)}
          className={cn("stroke-success motion-safe:transition-[stroke-dashoffset] motion-safe:duration-300", shown === 0 && "opacity-0")}
        />
      </svg>
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center text-h3",
          complete ? "text-lime-ink" : "text-primary",
        )}
      >
        {label}
      </span>
    </div>
  );
}
