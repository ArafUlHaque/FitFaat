import { useEffect, useState } from "react";
import { IconCheck, IconClock, IconPlayerPause, IconPlayerPlay, IconRotateClockwise } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";

function formatElapsed(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function ActivityTimer({ onUseTime }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [startedAtMs, setStartedAtMs] = useState(null);
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isRunning) return undefined;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const elapsedMs = isRunning && startedAtMs !== null
    ? accumulatedMs + Math.max(0, nowMs - startedAtMs)
    : accumulatedMs;

  function handleStartPause() {
    if (isRunning) {
      const current = Date.now();
      setAccumulatedMs((prev) => prev + (startedAtMs !== null ? Math.max(0, current - startedAtMs) : 0));
      setStartedAtMs(null);
      setIsRunning(false);
    } else {
      const current = Date.now();
      setStartedAtMs(current);
      setNowMs(current);
      setIsRunning(true);
    }
  }

  function handleReset() {
    setIsRunning(false);
    setStartedAtMs(null);
    setAccumulatedMs(0);
  }

  function handleUseTime() {
    if (elapsedMs < 1000) return;
    const minutes = Number((elapsedMs / 60000).toFixed(2));
    onUseTime(minutes);
    handleReset();
    setIsOpen(false);
  }

  if (!isOpen) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-[12px] px-2 py-1 text-caption font-bold text-purple-ink hover:bg-purple-pale focus-visible:outline-2 focus-visible:outline-purple-ink"
        >
          <IconClock size={16} stroke={2} aria-hidden="true" />
          Use live timer
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-[16px] border-2 border-field-border bg-cream/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconClock size={18} stroke={2} className="text-body" aria-hidden="true" />
          <span className="text-label text-primary">Live stopwatch</span>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="rounded-[10px] px-2 py-1 text-caption font-bold text-body hover:bg-track focus-visible:outline-2 focus-visible:outline-purple-ink"
        >
          Hide
        </button>
      </div>

      <p className="font-mono text-h2 text-primary tabular-nums" aria-live="off">
        {formatElapsed(elapsedMs)}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="s"
          icon={isRunning ? IconPlayerPause : IconPlayerPlay}
          onClick={handleStartPause}
        >
          {isRunning ? "Pause" : elapsedMs > 0 ? "Resume" : "Start"}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="s"
          icon={IconRotateClockwise}
          onClick={handleReset}
          disabled={elapsedMs === 0 && !isRunning}
        >
          Reset
        </Button>

        <Button
          type="button"
          variant="dark"
          size="s"
          icon={IconCheck}
          onClick={handleUseTime}
          disabled={elapsedMs < 1000}
        >
          Use time
        </Button>
      </div>
    </div>
  );
}
