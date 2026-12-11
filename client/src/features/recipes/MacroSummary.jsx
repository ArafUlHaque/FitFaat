import { cn } from "@/utils/cn.js";

const MACRO_LINES = [
  { key: "proteinGrams", label: "Protein", dot: "bg-protein" },
  { key: "carbsGrams", label: "Carbs", dot: "bg-carbs" },
  { key: "fatGrams", label: "Fat", dot: "bg-fat" },
];

export function MacroBar({ macroBar, valid = true, className }) {
  const p = valid ? (macroBar?.proteinPercent ?? 0) : 0;
  const c = valid ? (macroBar?.carbsPercent ?? 0) : 0;
  const f = valid ? (macroBar?.fatPercent ?? 0) : 0;
  const hasMacros = p + c + f > 0;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex h-2.5 w-full overflow-hidden rounded-full border border-ink bg-track",
        className,
      )}
    >
      {hasMacros && (
        <>
          {p > 0 && <span className="h-full bg-protein" style={{ width: `${p}%` }} />}
          {c > 0 && <span className="h-full bg-carbs" style={{ width: `${c}%` }} />}
          {f > 0 && <span className="h-full bg-fat" style={{ width: `${f}%` }} />}
        </>
      )}
    </div>
  );
}

export function MacroLines({ nutrition, valid = true, className }) {
  return (
    <dl className={cn("flex flex-col gap-1.5", className)}>
      {MACRO_LINES.map(({ key, label, dot }) => (
        <div key={key} className="flex items-center justify-between text-body-s">
          <dt className="flex items-center gap-2 text-body">
            <span className={cn("size-2.5 shrink-0 rounded-full", dot)} aria-hidden="true" />
            {label}
          </dt>
          <dd className="text-label text-primary">
            {valid ? `${nutrition?.[key] ?? 0} g` : "— g"}
          </dd>
        </div>
      ))}
    </dl>
  );
}