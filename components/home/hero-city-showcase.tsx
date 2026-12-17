"use client";

import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  Activity,
  CircleCheck,
  Construction,
  Droplets,
  Lightbulb,
  MapPin,
  Radio,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useClientMotionReady } from "./scroll-reveal";

interface CityPinNode {
  id: string;
  title: string;
  locality: string;
  department: string;
  status: "In progress" | "Resolved" | "Reported";
  color: string;
  chipClass: string;
  x: number;
  y: number;
  upvotes: number;
}

const CITY_NODES: CityPinNode[] = [
  {
    id: "CT-D1A100",
    title: "Pothole repair crew on-site",
    locality: "MP Nagar Zone 1",
    department: "Roads & PWD",
    status: "In progress",
    color: "#E85D75",
    chipClass: "bg-electric-500/25 text-[#B4233C] ring-cyber-400/40",
    x: 312,
    y: 196,
    upvotes: 34,
  },
  {
    id: "CT-D1A103",
    title: "6 LED street lights restored",
    locality: "Link Road No. 1",
    department: "Street Lighting",
    status: "Resolved",
    color: "#10b981",
    chipClass: "bg-emerald-50 text-emerald-700 ring-emerald-600/22",
    x: 392,
    y: 266,
    upvotes: 48,
  },
  {
    id: "CT-D1A104",
    title: "Water supply valve leak pinned",
    locality: "TT Nagar · New Market",
    department: "Water Supply",
    status: "Reported",
    color: "#E85D75",
    chipClass: "bg-neon-500/25 text-[#B4233C] ring-neon-400/40",
    x: 204,
    y: 254,
    upvotes: 12,
  },
];

const AMBIENT_PARTICLES = [
  { left: "10%", top: "16%", size: 4, delay: 0 },
  { left: "24%", top: "8%", size: 3, delay: 1.1 },
  { left: "78%", top: "14%", size: 5, delay: 0.6 },
  { left: "90%", top: "34%", size: 3.5, delay: 1.9 },
  { left: "14%", top: "74%", size: 4, delay: 2.3 },
  { left: "84%", top: "78%", size: 4.5, delay: 1.4 },
  { left: "54%", top: "10%", size: 3, delay: 2.8 },
];

export function HeroCityShowcase() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hydrated = useClientMotionReady();
  const reduce = useReducedMotion();
  const [finePointer, setFinePointer] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setFinePointer(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduce) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % CITY_NODES.length);
    }, 4400);
    return () => clearInterval(timer);
  }, [reduce]);

  // Pointer-driven camera parallax on desktop
  const ptrX = useMotionValue(0);
  const ptrY = useMotionValue(0);
  const camX = useSpring(ptrX, { stiffness: 120, damping: 22, mass: 0.6 });
  const camY = useSpring(ptrY, { stiffness: 120, damping: 22, mass: 0.6 });

  const tiltX = useTransform(camY, [-0.5, 0.5], [9, -9]);
  const tiltY = useTransform(camX, [-0.5, 0.5], [-11, 11]);
  const cardShiftX = useTransform(camX, [-0.5, 0.5], [-10, 10]);

  // Scroll-linked multi-speed parallax (useScroll + useTransform)
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end start"],
  });
  const cityParallaxY = useSpring(useTransform(scrollYProgress, [0, 1], [0, 38]), {
    stiffness: 130,
    damping: 26,
  });
  const fastCardScrollY = useSpring(useTransform(scrollYProgress, [0, 1], [0, -46]), {
    stiffness: 130,
    damping: 26,
  });
  const slowCardScrollY = useSpring(useTransform(scrollYProgress, [0, 1], [0, -22]), {
    stiffness: 130,
    damping: 26,
  });
  const auraScale = useTransform(scrollYProgress, [0, 1], [1, 1.14]);

  const handlePointerMove = (e: MouseEvent<HTMLDivElement>) => {
    if (reduce || !finePointer) return;
    const rect = e.currentTarget.getBoundingClientRect();
    ptrX.set((e.clientX - rect.left) / rect.width - 0.5);
    ptrY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    ptrX.set(0);
    ptrY.set(0);
  };

  const activeNode = CITY_NODES[activeIdx];
  const enable3D = hydrated && !reduce && finePointer;
  const enableScrollMotion = hydrated && !reduce;

  return (
    <div
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="perspective-stage relative mx-auto w-full max-w-[36rem] select-none lg:max-w-none"
    >
      {/* Multi-layered smart-city radial glow with scroll breathing */}
      <motion.div
        aria-hidden
        style={enableScrollMotion ? { scale: auraScale } : undefined}
        className="pointer-events-none absolute -inset-3 rounded-[2.25rem] bg-gradient-to-tr from-electric-500/30 via-cyber-400/20 to-neon-500/30 opacity-85 blur-2xl sm:-inset-5"
      />

      {/* Ambient floating light particles */}
      {enableScrollMotion &&
        AMBIENT_PARTICLES.map((p, idx) => (
          <motion.span
            key={idx}
            aria-hidden
            style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
            animate={{ y: [0, -14, 0], opacity: [0.3, 0.9, 0.3] }}
            transition={{ duration: 4.6 + idx * 0.4, repeat: Infinity, delay: p.delay, ease: "easeInOut" }}
            className="pointer-events-none absolute z-20 hidden rounded-full bg-cyber-300 shadow-[0_0_12px_#B4233C] sm:block"
          />
        ))}

      {/* Main 3D Smart-City Stage Card */}
      <motion.div
        style={
          enable3D
            ? { rotateX: tiltX, rotateY: tiltY, y: cityParallaxY, transformStyle: "preserve-3d" }
            : enableScrollMotion
              ? { y: cityParallaxY }
              : undefined
        }
        className="glass-dark relative overflow-hidden rounded-[1.75rem] p-3.5 text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] sm:rounded-[2rem] sm:p-5"
      >
        {/* Top live command telemetry strip */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(180,35,60,0.16)] pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex size-2.5 shrink-0">
              <span className="absolute inline-flex size-full animate-ping-slow rounded-full bg-cyber-400" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyber-300" />
            </span>
            <span className="truncate font-mono text-[10.5px] font-bold tracking-wider text-[#B4233C] uppercase sm:text-[11px]">
              Bhopal Smart-City Digital Twin
            </span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-2.5 py-0.5 font-mono text-[10px] text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] sm:text-[11px]">
            <Radio className="size-3 text-[#B4233C]" /> 85 Wards Live
          </span>
        </div>

        {/* 3D Isometric City Illustration Stage */}
        <div className="relative my-2 aspect-[16/12] w-full sm:my-3">
          <svg
            viewBox="0 0 560 410"
            className="h-full w-full"
            role="img"
            aria-label="Animated 3D smart-city illustration of Bhopal with Upper Lake, glowing transit routes, and live civic beacons"
          >
            <defs>
              <linearGradient id="heroSlabTop" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#EE8A9B" />
                <stop offset="55%" stopColor="#F5C8D0" />
                <stop offset="100%" stopColor="#FDE7EB" />
              </linearGradient>
              <linearGradient id="heroLake" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#B4233C" stopOpacity="0.78" />
                <stop offset="52%" stopColor="#B4233C" stopOpacity="0.58" />
                <stop offset="100%" stopColor="#7F1D2D" stopOpacity="0.4" />
              </linearGradient>
              <linearGradient id="towerLeft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B4233C" />
                <stop offset="100%" stopColor="#E85D75" />
              </linearGradient>
              <linearGradient id="towerRight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E85D75" />
                <stop offset="100%" stopColor="#F5C8D0" />
              </linearGradient>
              <linearGradient id="towerRoof" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFF7F7" />
                <stop offset="100%" stopColor="#E85D75" />
              </linearGradient>
              <linearGradient id="routeCyan" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#B4233C" />
                <stop offset="50%" stopColor="#E85D75" />
                <stop offset="100%" stopColor="#E85D75" />
              </linearGradient>
              <radialGradient id="beaconAura" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#B4233C" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#B4233C" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Ambient drop shadow beneath floating city platform */}
            <polygon points="280,392 532,262 280,144 28,262" fill="#FFF1F3" opacity="0.72" />

            {/* Extruded 3D City Platform Rim */}
            <polygon points="280,372 532,246 532,262 280,388" fill="#F5C8D0" />
            <polygon points="280,372 28,246 28,262 280,388" fill="#FDE7EB" />

            {/* Top Surface of Bhopal Isometric Deck */}
            <polygon
              points="280,122 532,246 280,372 28,246"
              fill="url(#heroSlabTop)"
              stroke="#E85D75"
              strokeOpacity="0.38"
              strokeWidth="1.5"
            />

            {/* Smart-City Isometric Road & Parcel Mesh */}
            {[0.18, 0.36, 0.54, 0.72, 0.86].map((t) => {
              const x1 = 280 + (28 - 280) * t;
              const y1 = 122 + (246 - 122) * t;
              const x2 = x1 + (532 - 280);
              const y2 = y1 + (246 - 122);
              const gx1 = 280 + (532 - 280) * t;
              const gy1 = 122 + (246 - 122) * t;
              const gx2 = gx1 + (28 - 280);
              const gy2 = gy1 + (246 - 122);
              return (
                <g key={t} stroke="#E85D75" strokeOpacity="0.14" strokeWidth="1">
                  <line x1={x1} y1={y1} x2={x2} y2={y2} />
                  <line x1={gx1} y1={gy1} x2={gx2} y2={gy2} />
                </g>
              );
            })}

            {/* Upper Lake (Bhojtal) & Green Van Vihar Shore */}
            <path
              d="M78,244 C112,212 178,202 224,222 C252,235 238,270 192,284 C144,298 90,282 72,262 Z"
              fill="url(#heroLake)"
              stroke="#7F1D2D"
              strokeOpacity="0.68"
              strokeWidth="1.5"
            />
            <ellipse cx="148" cy="248" rx="34" ry="12" fill="#FDE7EB" opacity="0.14" />
            <text x="112" y="254" fill="#FFF1F3" fontSize="9.5" fontWeight="700" letterSpacing="0.08em" opacity="0.9">
              BHOJTAL · UPPER LAKE
            </text>

            {/* Raja Bhoj Setu / VIP Road Illuminated Suspension Arc */}
            <path
              d="M116,224 Q172,196 226,228"
              fill="none"
              stroke="#7F1D2D"
              strokeWidth="2.5"
              strokeDasharray="5 3"
              opacity="0.9"
            />

            {/* Glowing Smart-City Arterial Transit Corridors */}
            <path
              id="routeMain"
              d="M126,226 C168,242 184,254 204,254 C246,254 276,214 312,196 C352,176 410,198 456,232"
              fill="none"
              stroke="url(#routeCyan)"
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.82"
            />
            <path
              d="M312,196 C340,224 366,246 392,266 C356,294 312,316 268,334"
              fill="none"
              stroke="#E85D75"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray="6 5"
              opacity="0.82"
            />

            {/* Animated Telemetry Pulses Travelling Along Bhopal Routes */}
            {enableScrollMotion && (
              <>
                <motion.circle
                  cx={126}
                  cy={226}
                  r="4.5"
                  fill="#7F1D2D"
                  initial={false}
                  animate={{
                    cx: [126, 204, 312, 456],
                    cy: [226, 254, 196, 232],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
                />
                <motion.circle
                  cx={312}
                  cy={196}
                  r="4"
                  fill="#F5C8D0"
                  initial={false}
                  animate={{
                    cx: [312, 392, 268],
                    cy: [196, 266, 334],
                    opacity: [0, 1, 0],
                  }}
                  transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut", delay: 1.3 }}
                />
              </>
            )}

            {/* 3D Isometric Bhopal Skyline */}
            {[
              { cx: 274, cy: 170, w: 18, h: 52, windows: true },
              { cx: 312, cy: 196, w: 23, h: 78, windows: true },
              { cx: 350, cy: 182, w: 17, h: 46, windows: false },
              { cx: 388, cy: 204, w: 21, h: 62, windows: true },
              { cx: 428, cy: 226, w: 17, h: 40, windows: false },
              { cx: 248, cy: 218, w: 16, h: 36, windows: false },
              { cx: 344, cy: 236, w: 19, h: 50, windows: true },
              { cx: 432, cy: 262, w: 16, h: 34, windows: false },
              { cx: 292, cy: 278, w: 21, h: 44, windows: true },
              { cx: 392, cy: 266, w: 18, h: 48, windows: false },
              { cx: 242, cy: 304, w: 17, h: 30, windows: false },
              { cx: 334, cy: 312, w: 18, h: 34, windows: false },
            ].map((b, idx) => (
              <SmartTower key={idx} cx={b.cx} cy={b.cy} w={b.w} h={b.h} windows={b.windows} />
            ))}

            {/* Active Spotlight Halo */}
            <circle cx={activeNode.x} cy={activeNode.y - 54} r="52" fill="url(#beaconAura)" />

            {/* Interactive Animated 3D Location Pins */}
            {CITY_NODES.map((node, idx) => {
              const isSelected = idx === activeIdx;
              const pinY = node.y - (isSelected ? 58 : 44);

              return (
                <g
                  key={node.id}
                  onClick={() => setActiveIdx(idx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveIdx(idx);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${node.locality}: ${node.title}`}
                  className="cursor-pointer focus:outline-none"
                >
                  <ellipse
                    cx={node.x}
                    cy={node.y}
                    rx={isSelected ? 22 : 12}
                    ry={isSelected ? 10 : 5.5}
                    fill="none"
                    stroke={node.color}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                    opacity={isSelected ? 0.95 : 0.5}
                  />
                  <line
                    x1={node.x}
                    y1={node.y}
                    x2={node.x}
                    y2={pinY + 12}
                    stroke={node.color}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    strokeDasharray={isSelected ? undefined : "3 3"}
                  />
                  <g transform={`translate(${node.x}, ${pinY})`}>
                    <path
                      d="M0 -16 C-8.5 -16 -15 -9.6 -15 -1.5 C-15 8.5 -2 18.5 0 20 C2 18.5 15 8.5 15 -1.5 C15 -9.6 8.5 -16 0 -16 Z"
                      fill={node.color}
                      stroke="#ffffff"
                      strokeWidth={isSelected ? 2.4 : 1.8}
                      transform={isSelected ? "scale(1.12)" : "scale(0.88)"}
                    />
                    <circle cx="0" cy="-2" r={isSelected ? 4.4 : 3.4} fill="#FFF1F3" />
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Floating Complaint Card A — Faster Scroll Parallax Layer (-46px on scroll) */}
          <motion.div
            style={
              enable3D
                ? { x: cardShiftX, y: fastCardScrollY, translateZ: 38 }
                : enableScrollMotion
                  ? { y: fastCardScrollY }
                  : undefined
            }
            className="pointer-events-none absolute top-1.5 left-1.5 hidden sm:block"
          >
            <motion.div
              animate={enableScrollMotion ? { y: [0, -8, 0] } : undefined}
              transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
              className="flex max-w-[13.5rem] items-center gap-2.5 rounded-2xl bg-white/92 px-3 py-2 shadow-soft ring-1 ring-[rgba(180,35,60,0.20)] backdrop-blur-md"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-electric-500/25 text-[#B4233C]">
                <Construction className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-cyber-400" />
                  <p className="truncate font-mono text-[10px] font-bold text-[#B4233C]">MP NAGAR · PWD</p>
                </div>
                <p className="truncate text-xs font-bold text-[#30151B]">Crew patching Zone-1 lane</p>
              </div>
            </motion.div>
          </motion.div>

          {/* Floating Complaint Card B — Medium Counter-Phase Scroll Parallax Layer (-22px on scroll) */}
          <motion.div
            style={
              enable3D
                ? { x: cardShiftX, y: slowCardScrollY, translateZ: 46 }
                : enableScrollMotion
                  ? { y: slowCardScrollY }
                  : undefined
            }
            className="pointer-events-none absolute right-1.5 bottom-1.5 hidden sm:block"
          >
            <motion.div
              animate={enableScrollMotion ? { y: [0, 8, 0] } : undefined}
              transition={{ duration: 6.4, repeat: Infinity, ease: "easeInOut", delay: 0.9 }}
              className="flex max-w-[13.5rem] items-center gap-2.5 rounded-2xl bg-white/92 px-3 py-2 shadow-soft ring-1 ring-emerald-600/22 backdrop-blur-md"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <CircleCheck className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold text-emerald-700">RESOLVED · 2.8D AVG</p>
                <p className="truncate text-xs font-bold text-[#30151B]">Link Rd LED grid restored</p>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Interactive Live Docket Inspector Dock with smooth entrance/exit transition */}
        <div
          style={enable3D ? { transform: "translateZ(24px)" } : undefined}
          className="relative z-10 rounded-2xl bg-[rgba(220,38,60,0.07)] p-3.5 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md sm:p-4"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeNode.id}
              initial={enableScrollMotion ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={enableScrollMotion ? { opacity: 0, y: -6 } : undefined}
              transition={{ duration: 0.24, ease: "easeOut" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 font-mono text-xs font-bold text-[#B4233C]">{activeNode.id}</span>
                  <span className="truncate text-xs text-[#30151B]">· {activeNode.locality}</span>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ring-1 ring-inset",
                    activeNode.chipClass,
                  )}
                >
                  {activeNode.status}
                </span>
              </div>

              <p className="mt-1.5 font-display text-sm font-bold text-[#30151B] sm:text-base">{activeNode.title}</p>
            </motion.div>
          </AnimatePresence>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#765B62]">
              {activeIdx === 0 ? (
                <Activity className="size-3.5 shrink-0 text-[#B4233C]" />
              ) : activeIdx === 1 ? (
                <Lightbulb className="size-3.5 shrink-0 text-emerald-700" />
              ) : (
                <Droplets className="size-3.5 shrink-0 text-[#B4233C]" />
              )}
              <span>
                {activeNode.department} · {activeNode.upvotes} upvotes
              </span>
            </span>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Featured Bhopal dockets">
                {CITY_NODES.map((node, idx) => (
                  <button
                    key={node.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeIdx}
                    aria-label={`Inspect ${node.locality}`}
                    onClick={() => setActiveIdx(idx)}
                    className={cn(
                      "h-2.5 rounded-full transition-all",
                      idx === activeIdx ? "w-6 bg-cyber-300" : "w-2.5 bg-[rgba(220,38,60,0.07)] hover:bg-white/50",
                    )}
                  />
                ))}
              </div>
              <Link
                href="/map"
                className="inline-flex items-center gap-1 font-semibold text-[#B4233C] transition hover:text-[#7F1D2D]"
              >
                <MapPin className="size-3.5" /> Explore map
              </Link>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Mobile-friendly floating status pills strip (<640px) */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
        <div className="flex items-center gap-2 rounded-2xl bg-[rgba(220,38,60,0.07)] px-3 py-2.5 ring-1 ring-[rgba(180,35,60,0.16)]">
          <Sparkles className="size-4 shrink-0 text-[#B4233C]" />
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold text-[#30151B]">7 BMC Wings</p>
            <p className="truncate text-[10px] text-[#765B62]">Smart auto-routing</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-[rgba(220,38,60,0.07)] px-3 py-2.5 ring-1 ring-[rgba(180,35,60,0.16)]">
          <CircleCheck className="size-4 shrink-0 text-leaf-500" />
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold text-[#30151B]">2.8d Turnaround</p>
            <p className="truncate text-[10px] text-[#765B62]">Verified fixes</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SmartTower({
  cx,
  cy,
  w,
  h,
  windows,
}: {
  cx: number;
  cy: number;
  w: number;
  h: number;
  windows?: boolean;
}) {
  const dy = w * 0.52;
  const topY = cy - h;

  const leftFace = `${cx - w},${cy - dy} ${cx},${cy} ${cx},${topY} ${cx - w},${topY - dy}`;
  const rightFace = `${cx},${cy} ${cx + w},${cy - dy} ${cx + w},${topY - dy} ${cx},${topY}`;
  const roofFace = `${cx},${topY} ${cx + w},${topY - dy} ${cx},${topY - dy * 2} ${cx - w},${topY - dy}`;

  return (
    <g>
      <polygon points={leftFace} fill="url(#towerLeft)" stroke="#E85D75" strokeOpacity="0.26" strokeWidth="0.75" />
      <polygon points={rightFace} fill="url(#towerRight)" stroke="#B4233C" strokeOpacity="0.3" strokeWidth="0.75" />
      <polygon points={roofFace} fill="url(#towerRoof)" fillOpacity="0.92" />
      {windows && h >= 44 && (
        <g stroke="#FDE7EB" strokeOpacity="0.45" strokeWidth="1.2">
          <line x1={cx - w * 0.65} y1={topY + 10} x2={cx - w * 0.25} y2={topY + 10 + dy * 0.4} />
          <line x1={cx - w * 0.65} y1={topY + 20} x2={cx - w * 0.25} y2={topY + 20 + dy * 0.4} />
          <line x1={cx - w * 0.65} y1={topY + 30} x2={cx - w * 0.25} y2={topY + 30 + dy * 0.4} />
        </g>
      )}
    </g>
  );
}
