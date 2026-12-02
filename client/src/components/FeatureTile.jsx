import { cn } from "@/utils/cn.js";
import { featureColour } from "./featureColours.js";

// Feature Tile (Figma 29:252): icon, title and description, used on the landing page.
export default function FeatureTile({ colour = "lime", icon: Icon, title, children, className }) {
  const { pale, ink } = featureColour(colour);
  return (
    <div
      className={cn(
        "chunky flex flex-col items-start gap-2.5 rounded-[20px] border-ink px-6 pt-6 pb-[26px]",
        pale,
        className,
      )}
    >
      <span className="flex size-[52px] shrink-0 items-center justify-center rounded-[14px] border-2 border-ink bg-canvas">
        {Icon && <Icon size={28} stroke={2} className={ink} aria-hidden="true" />}
      </span>
      <h3 className="text-h3 text-primary">{title}</h3>
      <p className="text-body-s text-body">{children}</p>
    </div>
  );
}
