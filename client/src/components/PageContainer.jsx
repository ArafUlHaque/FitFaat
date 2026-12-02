import { cn } from "@/utils/cn.js";

// Centres page content at the 1440px design width with the page side padding:
// 80px on desktop and 20px on mobile (DESIGN.md → Shape and Spacing).
export default function PageContainer({ as: Element = "div", className, children }) {
  return (
    <Element className={cn("mx-auto w-full max-w-[1440px] px-5 md:px-10 xl:px-20", className)}>
      {children}
    </Element>
  );
}
