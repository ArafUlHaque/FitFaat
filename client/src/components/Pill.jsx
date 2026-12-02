import { cn } from "@/utils/cn.js";
import { featureColour } from "./featureColours.js";

// Pill (Figma 29:337): a small tag such as "Example" or a status. Pale fill with ink text.
export default function Pill({ colour = "purple", icon: Icon, className, children }) {
  const { pale, ink } = featureColour(colour);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-caption whitespace-nowrap",
        pale,
        ink,
        className,
      )}
    >
      {Icon && <Icon size={16} stroke={2} aria-hidden="true" />}
      {children}
    </span>
  );
}
