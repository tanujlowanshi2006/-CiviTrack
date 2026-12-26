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

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("animate-fade-up", className)}>{children}</div>;
}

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
