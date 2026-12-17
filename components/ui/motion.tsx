"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { useEffect, useState, type ComponentPropsWithoutRef, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Detects desktop pointer devices so low-end touch devices skip continuous 3D pointer tilt */
function useFinePointer() {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setFine(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return fine;
}

/**
 * Smooth page entrance wrapper.
 * Uses CSS keyframe animation (not JS-gated `opacity: 0` inline style) so prerendered HTML
 * and Next.js Partial Prefetching shells are 100% visible immediately on direct load.
 */
export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("animate-fade-up", className)}>{children}</div>;
}

/**
 * Scroll-triggered reveal block.
 * Starts visible on SSR (`initial={false}` fallback) and gently animates on scroll once hydrated,
 * preventing any invisible prerendered sections.
 */
export function FadeInView({
  children,
  delay = 0,
  className,
  ...rest
}: ComponentPropsWithoutRef<"div"> & { delay?: number; y?: number }) {
  return (
    <div
      style={delay ? { animationDelay: `${Math.round(delay * 1000)}ms` } : undefined}
      className={cn("animate-fade-up", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * Interactive 3D Tilt + radial spotlight card.
 * Automatically disables pointer tilt on touch/mobile devices or when prefers-reduced-motion is active.
 */
export function TiltCard({
  children,
  className,
  intensity = 7,
  glare = true,
}: {
  children: ReactNode;
  className?: string;
  intensity?: number;
  glare?: boolean;
}) {
  const reduce = useReducedMotion();
  const finePointer = useFinePointer();
  const enabled = !reduce && finePointer;

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);

  const springX = useSpring(rotateX, { stiffness: 240, damping: 22, mass: 0.5 });
  const springY = useSpring(rotateY, { stiffness: 240, damping: 22, mass: 0.5 });

  const spotlight = useMotionTemplate`radial-gradient(380px circle at ${mouseX}% ${mouseY}%, rgba(6, 182, 212, 0.14), transparent 75%)`;

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!enabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rotateX.set((0.5 - py) * intensity * 2);
    rotateY.set((px - 0.5) * intensity * 2);
    mouseX.set(px * 100);
    mouseY.set(py * 100);
  };

  const handleLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  if (!enabled) {
    return <div className={cn("relative", className)}>{children}</div>;
  }

  return (
    <motion.div
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        rotateX: springX,
        rotateY: springY,
        transformPerspective: 1000,
      }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className={cn("group/tilt relative will-change-transform", className)}
    >
      {children}
      {glare && (
        <motion.div
          aria-hidden
          style={{ background: spotlight }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100"
        />
      )}
    </motion.div>
  );
}
