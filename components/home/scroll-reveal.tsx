"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Returns `false` during SSR AND initial client hydration (guaranteeing 100% identical DOM/styles
 * and zero React #418 hydration errors), then flips to `true` right after hydration so
 * Framer Motion `whileInView` and scroll effects activate smoothly.
 */
export function useClientMotionReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
  }, []);
  return ready;
}

type Direction = "up" | "down" | "left" | "right" | "scale";

/**
 * Scroll-triggered reveal powered by Framer Motion `whileInView`.
 */
export function ScrollReveal({
  children,
  delay = 0,
  direction = "up",
  distance = 28,
  className,
}: {
  children: ReactNode;
  delay?: number;
  direction?: Direction;
  distance?: number;
  className?: string;
}) {
  const ready = useClientMotionReady();
  const reduce = useReducedMotion();

  if (!ready || reduce) {
    return <div className={className}>{children}</div>;
  }

  const offset =
    direction === "up"
      ? { y: distance, x: 0, scale: 1 }
      : direction === "down"
        ? { y: -distance, x: 0, scale: 1 }
        : direction === "left"
          ? { x: distance, y: 0, scale: 1 }
          : direction === "right"
            ? { x: -distance, y: 0, scale: 1 }
            : { x: 0, y: 14, scale: 0.95 };

  return (
    <motion.div
      initial={{ opacity: 0, ...offset }}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.14, margin: "0px 0px -40px 0px" }}
      transition={{ duration: 0.62, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered card grid container powered by Framer Motion `whileInView` + `staggerChildren`.
 */
export function StaggerGroup({
  children,
  stagger = 0.08,
  delayChildren = 0.04,
  className,
}: {
  children: ReactNode;
  stagger?: number;
  delayChildren?: number;
  className?: string;
}) {
  const ready = useClientMotionReady();
  const reduce = useReducedMotion();

  if (!ready || reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12, margin: "0px 0px -35px 0px" }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
            delayChildren,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ready = useClientMotionReady();
  const reduce = useReducedMotion();

  if (!ready || reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 26, scale: 0.96 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.58, ease: [0.16, 1, 0.3, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Hero entrance stagger on initial page load.
 */
export function HeroEntrance({
  children,
  delayClass = "",
  className,
}: {
  children: ReactNode;
  delayClass?: string;
  className?: string;
}) {
  return <div className={cn("animate-fade-up", delayClass, className)}>{children}</div>;
}

/**
 * Scroll-linked parallax wrapper using `useScroll` + `useTransform`.
 */
export function ParallaxShift({
  children,
  offset = 32,
  className,
}: {
  children: ReactNode;
  offset?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const ready = useClientMotionReady();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const rawY = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  const y = useSpring(rawY, { stiffness: 120, damping: 26 });

  return (
    <div ref={ref} className={className}>
      {ready && !reduce ? <motion.div style={{ y }}>{children}</motion.div> : children}
    </div>
  );
}

/**
 * Hero background parallax & gradient drift layer driven by `useScroll` + `useTransform`.
 */
export function HeroParallaxBackdrop() {
  const ready = useClientMotionReady();
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();

  const gridY = useTransform(scrollY, [0, 700], [0, 110]);
  const orbTopY = useTransform(scrollY, [0, 700], [0, -90]);
  const orbBottomY = useTransform(scrollY, [0, 700], [0, 85]);
  const orbScale = useTransform(scrollY, [0, 700], [1, 1.18]);
  const hueOpacity = useTransform(scrollY, [0, 600], [0.85, 0.35]);
  const active = ready && !reduce;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        style={active ? { y: gridY, opacity: hueOpacity } : undefined}
        className="bg-grid-dark mask-fade-b absolute inset-0 opacity-80"
      />
      <motion.div
        style={active ? { y: orbTopY, scale: orbScale } : undefined}
        className="animate-pulse-glow absolute -top-36 left-1/4 size-[26rem] rounded-full bg-electric-500/28 blur-3xl sm:size-[32rem]"
      />
      <motion.div
        style={active ? { y: orbBottomY } : undefined}
        className="animate-pulse-glow absolute right-0 -bottom-36 size-[22rem] rounded-full bg-cyber-500/22 blur-3xl sm:size-[28rem]"
      />
      <motion.div
        style={active ? { y: orbTopY } : undefined}
        className="absolute top-1/3 right-1/3 size-72 rounded-full bg-neon-500/18 blur-3xl"
      />
    </div>
  );
}

/**
 * Progressive scroll-driven connector beam for the 3-step civic workflow timeline.
 */
export function WorkflowScrollTimeline({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const ready = useClientMotionReady();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 82%", "end 55%"],
  });
  const scaleX = useSpring(scrollYProgress, { stiffness: 150, damping: 28 });
  const scaleY = useSpring(scrollYProgress, { stiffness: 150, damping: 28 });
  const active = ready && !reduce;

  return (
    <div ref={ref} className="relative mt-8">
      {/* Desktop horizontal glowing progress line behind the 3 step cards */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-12 right-16 left-16 hidden h-[3px] overflow-hidden rounded-full bg-ink-200/70 md:block"
      >
        <motion.div
          style={active ? { scaleX, transformOrigin: "0% 50%" } : undefined}
          className="h-full w-full bg-gradient-to-r from-electric-500 via-cyber-400 to-leaf-500 shadow-[0_0_12px_rgba(6,182,212,0.65)]"
        />
      </div>

      {/* Mobile vertical glowing progress line along left edge */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-8 bottom-8 left-6 w-[3px] overflow-hidden rounded-full bg-ink-200/60 md:hidden"
      >
        <motion.div
          style={active ? { scaleY, transformOrigin: "50% 0%" } : undefined}
          className="h-full w-full bg-gradient-to-b from-electric-500 via-cyber-400 to-leaf-500"
        />
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
}
