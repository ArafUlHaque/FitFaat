import { IconAlertCircle } from "@tabler/icons-react";
import { cn } from "@/utils/cn.js";

/**
 * Alert Banner (Figma 62:292): a page-level error.
 * The text stays dark for contrast; the red is on the border and the icon.
 * `action` is an optional control on the right, such as a "Try again" button.
 */
export default function AlertBanner({ action, className, children }) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-[14px] border-2 border-error bg-error-bg px-[18px] py-3.5",
        className,
      )}
    >
      <IconAlertCircle size={20} stroke={2} className="shrink-0 text-error" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-label text-primary">{children}</p>
      {action}
    </div>
  );
}
