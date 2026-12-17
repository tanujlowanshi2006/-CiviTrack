"use client";

import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect, useState, type MouseEvent } from "react";
import { Activity, CircleCheck, Droplets, Lightbulb, MapPin, Navigation, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

interface CityNode {
  id: string;
  title: string;
  locality: string;
  status: "Reported" | "In progress" | "Resolved";
  statusColor: string;
  badgeClass: string;
  x: number;
  y: number;
  metric: string;
  href: string;
}

const BHOPAL_NODES: CityNode[] = [
  {
    id: "CT-D1A100",
    title: "Pothole repair crew active",
    locality: "MP Nagar Zone 1",
    status: "In progress",
    statusColor: "#B4233C",
    badgeClass: "bg-electric-500/20 text-[#B4233C] ring-cyber-400/30",
    x: 288,
    y: 192,
    metric: "34 upvotes · Roads & PWD",
    href: "/issues",
  },
  {
    id: "CT-D1A103",
    title: "6 LED street lights restored",
    locality: "Link Road No. 1",
    status: "Resolved",
    statusColor: "#10b981",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-600/22",
    x: 344,
    y: 256,
    metric: "Verified fix · Electrical",
    href: "/issues",
  },
  {
    id: "CT-D1A104",
    title: "Pipeline valve leak pinned",
    locality: "TT Nagar · New Market",
    status: "Reported",
    statusColor: "#E85D75",
    badgeClass: "bg-cyber-500/20 text-[#B4233C] ring-cyber-400/30",
    x: 194,
    y: 232,
    metric: "GPS locked · Water Supply",
    href: "/issues",
  },
];

export function Bhopal3DCity({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();
  const [fine, setFine] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setFine(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => {
      setActiveIdx((i) => (i + 1) % BHOPAL_NODES.length);
    }, 4200);
    return () => clearInterval(id);
  }, [reduce]);

  const rotX = useMotionValue(0);
  const rotY = useMotionValue(0);
  const springX = useSpring(rotX, { stiffness: 140, damping: 20 });
  const springY = useSpring(rotY, { stiffness: 140, damping: 20 });

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    if (reduce || !fine) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    rotX.set(-py * 12);
    rotY.set(px * 14);
  };

  const onLeave = () => {
    rotX.set(0);
    rotY.set(0);
  };

  const activeNode = BHOPAL_NODES[activeIdx];

  return (
    <div
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={cn("perspective-stage relative mx-auto w-full select-none", compact ? "max-w-md" : "max-w-xl")}
    >
      {/* Ambient multi-layered 3D aura */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-4 rounded-[2.5rem] bg-gradient-to-tr from-electric-500/25 via-cyber-400/20 to-neon-500/25 blur-2xl"
      />

      <motion.div
        style={!reduce && fine ? { rotateX: springX, rotateY: springY, transformStyle: "preserve-3d" } : undefined}
        className="glass-dark relative overflow-hidden rounded-[2rem] p-5 text-[#30151B] sm:p-6"
      >
        {/* Top live telemetry bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(180,35,60,0.16)] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping-slow rounded-full bg-cyber-400" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyber-400" />
            </span>
            <span className="font-mono text-[11px] font-semibold tracking-wider text-[#B4233C] uppercase">
              Bhopal Digital Twin · 85 Wards
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(220,38,60,0.07)] px-2.5 py-0.5 font-mono text-[11px] text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
            <Activity className="size-3 text-[#B4233C]" /> 23.2599°N, 77.4126°E
          </span>
        </div>

        {/* Isometric 3D Bhopal City SVG Canvas */}
        <div className="relative my-3 aspect-[5/4] w-full">
          <svg viewBox="0 0 500 390" className="h-full w-full overflow-visible" aria-label="3D model of Bhopal">
            <defs>
              <linearGradient id="slabTop" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F5C8D0" />
                <stop offset="100%" stopColor="#FDE7EB" />
              </linearGradient>
              <linearGradient id="bhojtal" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#B4233C" stopOpacity="0.65" />
                <stop offset="55%" stopColor="#B4233C" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#7F1D2D" stopOpacity="0.35" />
              </linearGradient>
              <linearGradient id="bldgFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B4233C" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#E85D75" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="bldgSide" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E85D75" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#F5C8D0" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="bldgTop" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FDE7EB" />
                <stop offset="100%" stopColor="#E85D75" />
              </linearGradient>
              <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#B4233C" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#B4233C" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Base shadow + 3D Isometric City Platform */}
            <polygon points="250,364 472,248 250,142 28,248" fill="#FFF1F3" opacity="0.65" />
            <polygon points="250,348 472,234 472,248 250,362" fill="#F5C8D0" />
            <polygon points="250,348 28,234 28,248 250,362" fill="#FDE7EB" />
            <polygon
              points="250,126 472,234 250,348 28,234"
              fill="url(#slabTop)"
              stroke="#E85D75"
              strokeOpacity="0.32"
              strokeWidth="1.4"
            />

            {/* Isometric Smart-Grid Street Lines */}
            {[0.2, 0.4, 0.6, 0.8].map((t) => {
              const x1 = 250 + (28 - 250) * t;
              const y1 = 126 + (234 - 126) * t;
              const x2 = x1 + (472 - 250);
              const y2 = y1 + (234 - 126);
              const gx1 = 250 + (472 - 250) * t;
              const gy1 = 126 + (234 - 126) * t;
              const gx2 = gx1 + (28 - 250);
              const gy2 = gy1 + (234 - 126);
              return (
                <g key={t} stroke="#E85D75" strokeOpacity="0.14" strokeWidth="1">
                  <line x1={x1} y1={y1} x2={x2} y2={y2} />
                  <line x1={gx1} y1={gy1} x2={gx2} y2={gy2} />
                </g>
              );
            })}

            {/* Upper Lake (Bhojtal) & Lower Lake glowing water bodies */}
            <path
              d="M78,232 C108,204 166,196 206,214 C232,226 218,256 178,268 C136,280 86,266 72,248 Z"
              fill="url(#bhojtal)"
              stroke="#7F1D2D"
              strokeOpacity="0.55"
              strokeWidth="1.3"
            />
            <text x="122" y="244" fill="#F5C8D0" fontSize="9.5" fontWeight="700" opacity="0.85">
              UPPER LAKE (BHOJTAL)
            </text>

            {/* VIP Road / Raja Bhoj Setu bridge arc over lake */}
            <path
              d="M118,214 Q166,192 214,220"
              fill="none"
              stroke="#7F1D2D"
              strokeWidth="2.4"
              strokeDasharray="4 3"
              opacity="0.85"
            />

            {/* Illuminated arterial transit corridors (Link Road, Hoshangabad Rd, VIP Rd) */}
            <path
              d="M194,232 L288,192 L385,228"
              fill="none"
              stroke="#B4233C"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.7"
            />
            <path
              d="M288,192 L344,256 L260,308"
              fill="none"
              stroke="#E85D75"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="5 4"
              opacity="0.75"
            />

            {/* 3D Isometric Architectural Blocks (MP Nagar, Secretariat, Arera, BHEL) */}
            {[
              { cx: 256, cy: 174, w: 18, h: 46 },
              { cx: 288, cy: 192, w: 22, h: 64 },
              { cx: 322, cy: 184, w: 16, h: 38 },
              { cx: 356, cy: 206, w: 20, h: 52 },
              { cx: 236, cy: 214, w: 15, h: 30 },
              { cx: 312, cy: 234, w: 18, h: 42 },
              { cx: 382, cy: 236, w: 16, h: 34 },
              { cx: 268, cy: 268, w: 20, h: 36 },
              { cx: 344, cy: 256, w: 17, h: 44 },
              { cx: 218, cy: 284, w: 16, h: 26 },
            ].map((b, idx) => (
              <IsoBuilding key={idx} cx={b.cx} cy={b.cy} w={b.w} h={b.h} />
            ))}

            {/* Radar sweep halo on currently selected Bhopal docket */}
            <circle cx={activeNode.x} cy={activeNode.y - 36} r="44" fill="url(#radarGlow)" />

            {/* Interactive 3D Complaint Beacons */}
            {BHOPAL_NODES.map((node, i) => {
              const isSelected = i === activeIdx;
              const beamTop = node.y - 44;
              return (
                <g
                  key={node.id}
                  onClick={() => setActiveIdx(i)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.locality}: ${node.title}`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setActiveIdx(i);
                  }}
                >
                  {/* Ground pulse ring */}
                  <ellipse
                    cx={node.x}
                    cy={node.y}
                    rx={isSelected ? 18 : 11}
                    ry={isSelected ? 9 : 5.5}
                    fill="none"
                    stroke={node.statusColor}
                    strokeWidth={isSelected ? 2 : 1.2}
                    opacity={isSelected ? 0.9 : 0.45}
                  />
                  {/* Vertical light beam */}
                  <line
                    x1={node.x}
                    y1={node.y}
                    x2={node.x}
                    y2={beamTop}
                    stroke={node.statusColor}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                    strokeDasharray={isSelected ? undefined : "3 3"}
                  />
                  {/* Floating 3D beacon orb */}
                  <circle
                    cx={node.x}
                    cy={beamTop}
                    r={isSelected ? 11 : 7.5}
                    fill={node.statusColor}
                    stroke="#ffffff"
                    strokeWidth="2.2"
                  />
                </g>
              );
            })}
          </svg>

          {/* Floating Glassmorphic Card #1 (Top-left live sensor chip) */}
          <motion.div
            animate={reduce ? undefined : { y: [0, -7, 0] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
            style={!reduce && fine ? { transform: "translateZ(36px)" } : undefined}
            className="pointer-events-none absolute top-1 left-1 hidden items-center gap-2.5 rounded-2xl bg-white/90 px-3.5 py-2.5 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md sm:flex"
          >
            <span className="grid size-8 place-items-center rounded-xl bg-cyber-500/20 text-[#B4233C] ring-1 ring-cyber-400/30">
              <Navigation className="size-4" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#30151B]">Auto-Routed to 7 BMC Wings</p>
              <p className="text-[10px] text-[#765B62]">PWD · Water · Electrical · Sanitation</p>
            </div>
          </motion.div>

          {/* Floating Glassmorphic Card #2 (Bottom-right SLA badge) */}
          {!compact && (
            <motion.div
              animate={reduce ? undefined : { y: [0, 8, 0] }}
              transition={{ duration: 6.1, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
              style={!reduce && fine ? { transform: "translateZ(42px)" } : undefined}
              className="pointer-events-none absolute right-1 bottom-2 hidden items-center gap-2.5 rounded-2xl bg-white/90 px-3.5 py-2.5 ring-1 ring-emerald-600/22 backdrop-blur-md sm:flex"
            >
              <span className="grid size-8 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <CircleCheck className="size-4" />
              </span>
              <div>
                <p className="text-[11px] font-bold text-[#30151B]">2.8d Avg. Turnaround</p>
                <p className="text-[10px] text-emerald-700">Publicly auditable timeline</p>
              </div>
            </motion.div>
          )}
        </div>

        {/* Interactive Node Selector & Live Docket Preview Card */}
        <div
          style={!reduce && fine ? { transform: "translateZ(26px)" } : undefined}
          className="relative z-10 rounded-2xl bg-[rgba(220,38,60,0.07)] p-4 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#B4233C]">{activeNode.id}</span>
              <span className="text-xs text-[#765B62]">· {activeNode.locality}</span>
            </div>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                activeNode.badgeClass,
              )}
            >
              {activeNode.status}
            </span>
          </div>

          <p className="mt-1.5 font-display text-base font-bold text-[#30151B]">{activeNode.title}</p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#765B62]">
              {activeIdx === 0 ? (
                <Wrench className="size-3.5 text-[#B4233C]" />
              ) : activeIdx === 1 ? (
                <Lightbulb className="size-3.5 text-emerald-700" />
              ) : (
                <Droplets className="size-3.5 text-[#B4233C]" />
              )}
              {activeNode.metric}
            </span>

            <div className="flex items-center gap-1.5">
              {BHOPAL_NODES.map((n, idx) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`Inspect ${n.locality}`}
                  className={cn(
                    "h-2 rounded-full transition-all",
                    idx === activeIdx ? "w-6 bg-cyber-400" : "w-2 bg-[rgba(220,38,60,0.07)] hover:bg-white/50",
                  )}
                />
              ))}
              <Link
                href="/map"
                className="ml-2 inline-flex items-center gap-1 font-semibold text-[#B4233C] hover:text-[#7F1D2D]"
              >
                <MapPin className="size-3.5" /> Live map &rarr;
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/** Renders a single 3D isometric extruded prism building */
function IsoBuilding({ cx, cy, w, h }: { cx: number; cy: number; w: number; h: number }) {
  const dy = w * 0.52;
  const topY = cy - h;

  const leftFace = `${cx - w},${cy - dy} ${cx},${cy} ${cx},${topY} ${cx - w},${topY - dy}`;
  const rightFace = `${cx},${cy} ${cx + w},${cy - dy} ${cx + w},${topY - dy} ${cx},${topY}`;
  const roofFace = `${cx},${topY} ${cx + w},${topY - dy} ${cx},${topY - dy * 2} ${cx - w},${topY - dy}`;

  return (
    <g>
      <polygon points={leftFace} fill="url(#bldgFront)" stroke="#E85D75" strokeOpacity="0.22" strokeWidth="0.7" />
      <polygon points={rightFace} fill="url(#bldgSide)" stroke="#B4233C" strokeOpacity="0.25" strokeWidth="0.7" />
      <polygon points={roofFace} fill="url(#bldgTop)" fillOpacity="0.88" />
    </g>
  );
}
