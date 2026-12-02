import { cn } from "@/utils/cn.js";
import logoMark from "@/assets/logo-mark.svg";

// Playful Logo (Figma 29:324). "light" sits on cream or white, "dark" on ink.
export default function Logo({ theme = "light", className }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="chunky-sm flex size-10 shrink-0 items-center justify-center rounded-xl border-ink bg-lime">
        <img src={logoMark} alt="" width="22" height="22" />
      </span>
      <span className={cn("text-h2", theme === "dark" ? "text-white" : "text-primary")}>FitFaat</span>
    </span>
  );
}
