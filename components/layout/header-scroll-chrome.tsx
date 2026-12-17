"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);
  return mounted;
}

/**
 * Top scroll-progress ribbon powered by Framer Motion useScroll + useSpring.
 * Renders identical base DOM on SSR and initial hydration to guarantee zero React #418 warnings.
 */
export function ScrollProgressBar() {
  const mounted = useMounted();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  if (!mounted || reduce) {
    return <div className="tricolor h-[3px] w-full" />;
  }

  return (
    <div className="relative h-[3px] w-full overflow-hidden bg-[#F5C8D0]/45">
      <div className="tricolor absolute inset-0 opacity-30" />
      <motion.div
        style={{ scaleX, transformOrigin: "0% 50%" }}
        className="tricolor relative h-full w-full shadow-[0_0_10px_rgba(180,35,60,0.45)]"
      />
    </div>
  );
}

/**
 * Sticky header surface that smoothly transitions its glassmorphism opacity,
 * border contrast, and elevation shadow as the user scrolls down the page.
 */
export function StickyHeaderSurface({ children }: { children: ReactNode }) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);

  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 24;
    setScrolled((prev) => (prev === next ? prev : next));
  });

  return (
    <div
      className={cn(
        "transition-all duration-300 ease-out",
        scrolled
          ? "border-b border-[rgba(180,35,60,0.18)] bg-white/88 shadow-[0_10px_30px_-14px_rgba(127,29,45,0.16)] backdrop-blur-xl backdrop-saturate-150"
          : "border-b border-[rgba(180,35,60,0.12)] bg-[#FFF7F7]/75 shadow-[0_4px_18px_-14px_rgba(127,29,45,0.10)] backdrop-blur-md backdrop-saturate-140",
      )}
    >
      {children}
    </div>
  );
}
