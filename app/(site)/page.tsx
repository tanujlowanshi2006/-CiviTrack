import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  CircleCheck,
  CircleHelp,
  Clock,
  Compass,
  FileCheck2,
  Landmark,
  Lock,
  LogIn,
  Map,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { CATEGORY_HINTS, CATEGORY_ICONS, FALLBACK_CATEGORIES, POPULAR_LOCALITIES } from "@/lib/constants";
import { getIssues, getIssueStats } from "@/lib/queries";
import { ButtonLink } from "@/components/ui/button";
import { IssueCard } from "@/components/issues/issue-card";
import { IssuesMap } from "@/components/map/issues-map";
import { PageTransition, TiltCard } from "@/components/ui/motion";
import { HeroCityShowcase } from "@/components/home/hero-city-showcase";
import { AnimatedCounter } from "@/components/home/animated-counter";
import {
  HeroEntrance,
  HeroParallaxBackdrop,
  ParallaxShift,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
  WorkflowScrollTimeline,
} from "@/components/home/scroll-reveal";

const CATEGORY_IMAGES: Record<string, { src: string; alt: string }> = {
  pothole: {
    src: "/images/civictrack/categories/roads-pothole.webp",
    alt: "Asphalt road surface with pothole damage",
  },
  garbage: {
    src: "/images/civictrack/categories/garbage-sanitation.webp",
    alt: "Municipal garbage collection vehicle on a city street",
  },
  streetlight: {
    src: "/images/civictrack/categories/streetlights-night.webp",
    alt: "Illuminated urban street lights along a road at night",
  },
  water: {
    src: "/images/civictrack/categories/water-supply-leak.webp",
    alt: "Municipal water supply pipeline leakage on a street",
  },
  drainage: {
    src: "/images/civictrack/categories/drainage-sewage.webp",
    alt: "Urban sidewalk trench drainage grate",
  },
  park: {
    src: "/images/civictrack/categories/parks-public-spaces.webp",
    alt: "Illuminated public city park pathway at night",
  },
  encroachment: {
    src: "/images/civictrack/operations/civic-workers.webp",
    alt: "Municipal road maintenance crew inspecting street infrastructure",
  },
  other: {
    src: "/images/civictrack/hero/bhopal-bhojtal-lake.webp",
    alt: "Bhojtal Upper Lake in Bhopal at dusk",
  },
};

async function LiveStatsStrip() {
  const stats = await getIssueStats();
  const resolutionRate = stats.total > 0 ? Math.round((stats.resolved / stats.total) * 100) : 0;

  const items: Array<{
    label: string;
    value: number | null;
    decimals: number;
    suffix: string;
    sub: string;
    icon: typeof FileCheck2;
    iconBg: string;
    accent: string;
  }> = [
    {
      label: "Total civic dockets",
      value: stats.total,
      decimals: 0,
      suffix: "",
      sub: "Recorded across Bhopal's 85 wards",
      icon: FileCheck2,
      iconBg: "from-[#B4233C] to-[#E85D75]",
      accent: "from-[#B4233C] to-[#E85D75]",
    },
    {
      label: "Active field tickets",
      value: stats.open,
      decimals: 0,
      suffix: "",
      sub: "Assigned to BMC engineering wings",
      icon: Activity,
      iconBg: "from-[#E85D75] to-[#E85D75]",
      accent: "from-[#E85D75] to-[#E85D75]",
    },
    {
      label: "Verified resolutions",
      value: stats.resolved,
      decimals: 0,
      suffix: "",
      sub: `${resolutionRate}% overall completion rate`,
      icon: CheckCircle2,
      iconBg: "from-emerald-500 to-[#E85D75]",
      accent: "from-emerald-400 to-[#E85D75]",
    },
    {
      label: "Avg. turnaround",
      value: stats.avg_resolution_days,
      decimals: 1,
      suffix: "d",
      sub: stats.avg_resolution_days !== null ? "From street pin to verified fix" : "Awaiting resolved dockets",
      icon: Zap,
      iconBg: "from-[#E85D75] to-[#B4233C]",
      accent: "from-[#E85D75] to-[#B4233C]",
    },
  ];

  return (
    <StaggerGroup stagger={0.08} className="grid grid-cols-1 gap-3.5 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-5">
      {items.map((item) => (
        <StaggerItem key={item.label} className="h-full">
          <TiltCard intensity={6} className="h-full rounded-3xl">
            <div className="glass-civic glass-civic-hover relative flex h-full flex-col justify-between overflow-hidden rounded-3xl p-5 sm:p-6">
              <span
                aria-hidden
                className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${item.accent}`}
              />
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wider text-[#765B62] uppercase">{item.label}</span>
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${item.iconBg} text-white shadow-md ring-1 ring-[rgba(180,35,60,0.16)]`}
                >
                  <item.icon className="size-4" />
                </span>
              </div>
              <div className="mt-3">
                <p className="font-display text-3xl font-extrabold tabular-nums text-[#30151B] sm:text-4xl">
                  {item.value !== null ? (
                    <AnimatedCounter value={item.value} decimals={item.decimals} suffix={item.suffix} />
                  ) : (
                    "—"
                  )}
                </p>
                <p className="mt-1 text-xs font-medium text-[#765B62]">{item.sub}</p>
              </div>
            </div>
          </TiltCard>
        </StaggerItem>
      ))}
    </StaggerGroup>
  );
}

async function RecentCivicFeed() {
  const { issues } = await getIssues({ limit: 6 });

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <ScrollReveal direction="right" distance={30} className="h-full">
          <div className="glass-civic relative h-72 overflow-hidden rounded-3xl p-2 sm:h-96 lg:h-full lg:min-h-[25rem]">
            <div className="relative h-full w-full overflow-hidden rounded-[1.25rem]">
              <IssuesMap issues={issues} />
              <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-[400] flex items-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 text-[11px] font-medium text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur sm:right-auto sm:text-xs">
                <span className="size-2 shrink-0 rounded-full bg-cyber-400" />
                <span className="truncate">
                  {issues.length > 0
                    ? "Authorized pins across Bhopal · Tap any marker"
                    : "Bhopal municipal GIS map · Sign in to view your pins"}
                </span>
              </div>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal direction="left" distance={30} delay={0.08} className="h-full">
          <TiltCard intensity={4} className="h-full rounded-3xl">
            <div className="glass-civic glass-civic-hover relative flex h-full flex-col justify-between overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
              <Image
                src="/images/civictrack/operations/smart-city-gis-aerial.webp"
                alt="Aerial night view of an illuminated urban road network"
                fill
                sizes="(max-width: 1024px) 100vw, 45vw"
                className="pointer-events-none object-cover opacity-20"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FFF7F7]/92 via-[#FFF7F7]/80 to-[#FFF7F7]/90" />
              <div className="pointer-events-none absolute -top-20 -right-20 size-64 rounded-full bg-[rgba(220,38,60,0.08)] blur-3xl" />

              <div className="relative space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.08)] px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-[#B4233C]/30">
                  <Landmark className="size-3.5 shrink-0" /> Bhopal Smart-City Spatial Ledger
                </span>
                <h3 className="font-display text-2xl font-bold text-[#30151B] sm:text-3xl">
                  Track your complaints across Bhopal&apos;s 85 wards
                </h3>
                <p className="text-sm leading-relaxed text-[#765B62]">
                  From MP Nagar, New Market and Arera Colony to Kolar Road, Indrapuri, BHEL and Bairagarh — every docket is privacy-protected and visible strictly to its reporter, assigned officer, and BMC administrators.
                </p>

                {/* Quick ward jump pills */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {POPULAR_LOCALITIES.slice(0, 6).map((loc) => (
                    <Link
                      key={loc.name}
                      href={`/issues?ward=${encodeURIComponent(loc.name)}`}
                      className="inline-flex items-center gap-1 rounded-full bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[rgba(220,38,60,0.10)] hover:text-[#7F1D2D] hover:ring-cyber-400/40"
                    >
                      <MapPin className="size-3 text-[#B4233C]" />
                      {loc.name}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="relative mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <ButtonLink href="/map" variant="accent" size="md" className="w-full sm:w-auto">
                  <Map className="size-4" /> Launch Bhopal map
                </ButtonLink>
                <ButtonLink href="/me" variant="light" size="md" className="w-full sm:w-auto">
                  <Activity className="size-4" /> My Reports
                </ButtonLink>
              </div>
            </div>
          </TiltCard>
        </ScrollReveal>
      </div>

      {issues.length > 0 ? (
        <StaggerGroup stagger={0.075} className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {issues.slice(0, 6).map((issue) => (
            <StaggerItem key={issue.id} className="h-full">
              <IssueCard issue={issue} />
            </StaggerItem>
          ))}
        </StaggerGroup>
      ) : (
        <ScrollReveal>
          <div className="glass-civic relative flex flex-col items-center justify-between gap-5 overflow-hidden rounded-3xl p-6 text-center sm:flex-row sm:p-8 sm:text-left">
            <div className="pointer-events-none absolute -right-12 -bottom-12 size-48 rounded-full bg-[rgba(220,38,60,0.10)] blur-3xl" />
            <div className="relative flex flex-col items-center gap-4 sm:flex-row">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] text-[#B4233C] ring-1 ring-[#B4233C]/30">
                <Lock className="size-5" />
              </span>
              <div className="max-w-xl space-y-1">
                <h3 className="font-display text-lg font-bold text-[#30151B]">
                  Individual citizen dockets are privacy-protected
                </h3>
                <p className="text-sm leading-relaxed text-[#765B62]">
                  To protect citizen privacy, only authorized complaints you filed or are assigned to appear here. Sign in to track your reports or file a new civic issue.
                </p>
              </div>
            </div>
            <div className="relative flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row">
              <ButtonLink href="/login" variant="secondary" size="md" className="w-full sm:w-auto">
                <LogIn className="size-4" /> Sign in
              </ButtonLink>
              <ButtonLink href="/issues/new" variant="accent" size="md" className="w-full sm:w-auto">
                <Plus className="size-4" /> File a report
              </ButtonLink>
            </div>
          </div>
        </ScrollReveal>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <PageTransition>
      {/* ==================== 1. Premium Cinematic 3D Smart-City Hero ==================== */}
      <section className="relative overflow-hidden border-b border-[rgba(180,35,60,0.16)] bg-[#FFF7F7] text-[#30151B]">
        {/* Representative night smart-city skyline backdrop */}
        <Image
          src="/images/civictrack/hero/hero-smart-city-skyline.webp"
          alt="Illuminated modern smart-city skyline at night"
          fill
          priority
          sizes="100vw"
          className="pointer-events-none object-cover object-center opacity-30"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FFF7F7]/95 via-[#FFF7F7]/85 to-[#FFF7F7]/70" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FFF7F7] via-transparent to-[#FFF7F7]/60" />

        {/* Scroll-linked parallax grid & shifting aurora gradients */}
        <HeroParallaxBackdrop />

        <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pt-8 pb-16 sm:gap-10 sm:px-6 sm:pt-12 sm:pb-24 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 lg:px-8 lg:pt-16 lg:pb-28">
          {/* Left Hero Copy & Staggered Load Entrance */}
          <div className="min-w-0 space-y-5 sm:space-y-6">
            <HeroEntrance>
              <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/75 px-3 py-1.5 text-[11px] font-semibold text-[#B4233C] ring-1 ring-[#B4233C]/30 backdrop-blur-md sm:px-3.5 sm:text-xs">
                <Sparkles className="size-3.5 shrink-0 text-[#B4233C]" />
                <span className="truncate">Smart-City Civic Grievance Portal · Bhopal, MP</span>
              </div>
            </HeroEntrance>

            <HeroEntrance delayClass="delay-1">
              <h1 className="font-display text-[1.95rem] leading-[1.08] font-extrabold tracking-tight text-[#30151B] min-[375px]:text-[2.2rem] sm:text-5xl lg:text-[3.35rem] xl:text-[3.65rem]">
                Spot a civic problem in Bhopal?{" "}
                <span className="text-gradient-cyber">Pin it live,</span> track it to resolution.
              </h1>
            </HeroEntrance>

            <HeroEntrance delayClass="delay-2">
              <p className="max-w-xl text-sm leading-relaxed text-[#765B62] sm:text-base lg:text-lg">
                Report potholes, uncollected garbage, dark street lights or water pipeline leaks with street-accurate GPS coordinates and private photo evidence. Every report creates an auditable docket routed directly to Bhopal Municipal Corporation wings.
              </p>
            </HeroEntrance>

            {/* Touch-friendly full-width CTAs on mobile, inline on sm+ */}
            <HeroEntrance delayClass="delay-3">
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <ButtonLink href="/issues/new" variant="accent" size="lg" className="w-full sm:w-auto">
                  <Plus className="size-5 transition-transform duration-300 group-hover/btn:rotate-90" />
                  Report an issue now
                </ButtonLink>
                <ButtonLink href="/me" variant="light" size="lg" className="w-full sm:w-auto">
                  Track my reports{" "}
                  <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-0.5" />
                </ButtonLink>
              </div>
            </HeroEntrance>

            {/* Trust & Architecture Badges + Smooth Section Anchor Links */}
            <HeroEntrance delayClass="delay-4" className="space-y-3 pt-1">
              <div className="grid grid-cols-1 gap-2.5 text-xs font-medium text-[#30151B] sm:grid-cols-3">
                <div className="glass-civic-subtle flex items-center gap-2.5 rounded-xl px-3.5 py-2.5">
                  <ShieldCheck className="size-4 shrink-0 text-emerald-700" />
                  <span>Private verified dockets</span>
                </div>
                <div className="glass-civic-subtle flex items-center gap-2.5 rounded-xl px-3.5 py-2.5">
                  <Building2 className="size-4 shrink-0 text-[#B4233C]" />
                  <span>7 BMC departments</span>
                </div>
                <div className="glass-civic-subtle flex items-center gap-2.5 rounded-xl px-3.5 py-2.5">
                  <Clock className="size-4 shrink-0 text-[#B4233C]" />
                  <span>SLA &amp; status timeline</span>
                </div>
              </div>

              {/* Smooth scroll quick-jump anchors */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-semibold text-[#765B62]">
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-1 text-[#B4233C] transition hover:text-[#7F1D2D]"
                >
                  <ArrowDown className="size-3.5 animate-bounce" /> How it works
                </a>
                <span className="text-[#B4233C]/25">·</span>
                <a href="#categories" className="transition hover:text-[#7F1D2D]">
                  8 BMC Categories
                </a>
                <span className="text-[#B4233C]/25">·</span>
                <a href="#live-ledger" className="transition hover:text-[#7F1D2D]">
                  Live Bhopal Map
                </a>
              </div>
            </HeroEntrance>
          </div>

          {/* Right 3D Animated Bhopal City Stage with multi-speed scroll parallax */}
          <HeroEntrance delayClass="delay-2" className="min-w-0">
            <HeroCityShowcase />
          </HeroEntrance>
        </div>
      </section>

      {/* ==================== 2. Animated Live Telemetry Stats ==================== */}
      <section
        id="stats"
        aria-label="Bhopal civic statistics"
        className="relative z-10 mx-auto -mt-8 max-w-7xl scroll-mt-24 px-4 sm:-mt-11 sm:px-6 lg:px-8"
      >
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-3.5 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton h-32 rounded-3xl" />
              ))}
            </div>
          }
        >
          <LiveStatsStrip />
        </Suspense>
      </section>

      {/* ==================== 3. Progressive Timeline: How CiviTrack Works ==================== */}
      <section
        id="how-it-works"
        className="relative mx-auto mt-16 max-w-7xl scroll-mt-24 px-4 sm:mt-24 sm:px-6 lg:px-8"
      >
        <ScrollReveal className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.18em] text-[#B4233C] uppercase">
            <Compass className="size-3.5" /> Transparent Civic Workflow
          </span>
          <h2 className="font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl lg:text-4xl">
            Three steps from street hazard to verified municipal fix
          </h2>
          <p className="text-sm text-[#765B62] sm:text-base">
            Designed so citizens never have to chase multiple offices—every milestone updates along an auditable timeline with SLA tracking.
          </p>
        </ScrollReveal>

        <WorkflowScrollTimeline>
          <StaggerGroup stagger={0.12} className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: MapPin,
                step: "01",
                title: "Pin exact Bhopal coordinates",
                body: "Tap the interactive street map, search any Bhopal landmark, or use device GPS to lock street-level coordinates.",
                glow: "from-[#B4233C] to-[#E85D75]",
              },
              {
                icon: Camera,
                step: "02",
                title: "Attach photo & smart routing",
                body: "Select from 8 civic categories so CiviTrack automatically routes your ticket to the responsible BMC wing with private photo evidence.",
                glow: "from-[#E85D75] to-[#E85D75]",
              },
              {
                icon: CircleCheck,
                step: "03",
                title: "Follow live timeline updates",
                body: "Track every milestone from Reported to Resolved with notifications, officer remarks, and verified resolution feedback.",
                glow: "from-emerald-500 to-[#E85D75]",
              },
            ].map((card) => (
              <StaggerItem key={card.step} className="h-full">
                <TiltCard intensity={6} className="h-full rounded-3xl">
                  <div className="glass-civic glass-civic-hover group relative h-full overflow-hidden rounded-3xl p-6 sm:p-7">
                    <div className="flex items-center justify-between">
                      <span
                        className={`grid size-12 place-items-center rounded-2xl bg-gradient-to-br ${card.glow} text-white shadow-lg ring-2 ring-[rgba(180,35,60,0.16)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3`}
                      >
                        <card.icon className="size-5" />
                      </span>
                      <span className="rounded-full bg-[#FFF7F7] px-2.5 py-1 font-mono text-xs font-bold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
                        STEP {card.step}
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-xl font-bold text-[#30151B]">{card.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#765B62]">{card.body}</p>
                  </div>
                </TiltCard>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </WorkflowScrollTimeline>
      </section>

      {/* ==================== 4. Staggered Visual Department Category Launcher ==================== */}
      <section
        id="categories"
        className="relative mx-auto mt-16 max-w-7xl scroll-mt-24 px-4 sm:mt-24 sm:px-6 lg:px-8"
      >
        <ScrollReveal className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-bold tracking-[0.18em] text-[#B4233C] uppercase">Department Routing</span>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
              Report by civic infrastructure category
            </h2>
          </div>
          <Link
            href="/issues/new"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#B4233C] transition hover:gap-2 hover:text-[#7F1D2D]"
          >
            Submit a report <ArrowRight className="size-4" />
          </Link>
        </ScrollReveal>

        <StaggerGroup stagger={0.055} className="mt-7 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
          {FALLBACK_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.slug] ?? CircleHelp;
            const media = CATEGORY_IMAGES[cat.slug] ?? CATEGORY_IMAGES.other;
            return (
              <StaggerItem key={cat.id} className="h-full">
                <TiltCard intensity={6} className="h-full rounded-2xl">
                  <Link
                    href={`/issues?category=${cat.slug}`}
                    className="glass-civic glass-civic-hover group flex h-full flex-col overflow-hidden rounded-2xl"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#FFF7F7]">
                      <Image
                        src={media.src}
                        alt={media.alt}
                        fill
                        sizes="(max-width: 480px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FFF7F7] via-[#FFF7F7]/30 to-transparent" />
                      <span
                        className="absolute bottom-3 left-3 grid size-9 place-items-center rounded-xl text-white shadow-md ring-1 ring-[rgba(180,35,60,0.16)] transition-transform duration-300 group-hover:scale-110"
                        style={{ backgroundColor: cat.color ?? "#B4233C" }}
                      >
                        <Icon className="size-4" />
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                      <div>
                        <p className="font-display text-base font-bold text-[#30151B] transition-colors group-hover:text-[#B4233C]">
                          {cat.name}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#765B62]">
                          {CATEGORY_HINTS[cat.slug]}
                        </p>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyber-300/90 transition group-hover:gap-1.5 group-hover:text-[#7F1D2D]">
                        View category <ArrowRight className="size-3.5" />
                      </span>
                    </div>
                  </Link>
                </TiltCard>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </section>

      {/* ==================== 5. Live Map + Authorized Recent Reports ==================== */}
      <section
        id="live-ledger"
        className="mx-auto mt-16 max-w-7xl scroll-mt-24 px-4 sm:mt-24 sm:px-6 lg:px-8"
      >
        <ScrollReveal className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-bold tracking-[0.18em] text-[#B4233C] uppercase">Spatial Ledger</span>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
              Your recent civic dockets
            </h2>
          </div>
          <ButtonLink href="/issues" variant="secondary" size="sm" className="self-start sm:self-auto">
            Open docket directory <ArrowRight className="size-4" />
          </ButtonLink>
        </ScrollReveal>

        <Suspense fallback={<div className="skeleton h-[34rem] rounded-3xl" />}>
          <RecentCivicFeed />
        </Suspense>
      </section>

      {/* ==================== 6. Parallax Smart-City Citizen CTA Banner ==================== */}
      <section className="mx-auto mt-16 max-w-7xl px-4 sm:mt-24 sm:px-6 lg:px-8">
        <ParallaxShift offset={18}>
          <ScrollReveal direction="scale">
            <div className="glass-civic relative overflow-hidden rounded-3xl px-5 py-10 text-[#30151B] sm:px-10 sm:py-14">
              <Image
                src="/images/civictrack/hero/hero-video-poster.webp"
                alt="Illuminated cable-stayed bridge over water at night"
                fill
                sizes="(max-width: 1280px) 100vw, 1280px"
                className="pointer-events-none object-cover object-center opacity-35"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FFF7F7]/92 via-[#FFF7F7]/84 to-[#FFF7F7]/72" />
              <div className="pointer-events-none absolute -top-24 left-1/4 size-72 rounded-full bg-[rgba(220,38,60,0.10)] blur-3xl" />
              <div className="pointer-events-none absolute -right-16 -bottom-24 size-72 rounded-full bg-[rgba(220,38,60,0.08)] blur-3xl" />

              <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-2xl space-y-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-[#B4233C]/30">
                    <Sparkles className="size-3.5" /> Citizen-Powered Smart Bhopal
                  </span>
                  <h2 className="font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl lg:text-4xl">
                    Notice a broken road, dark street or water leak in your ward?
                  </h2>
                  <p className="text-sm leading-relaxed text-[#765B62] sm:text-base">
                    Pin it on the Bhopal map in under 60 seconds and follow every department update on a private, auditable timeline.
                  </p>
                </div>

                <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                  <ButtonLink href="/issues/new" variant="accent" size="lg" className="w-full sm:w-auto">
                    <Plus className="size-5" /> File a report now
                  </ButtonLink>
                  <ButtonLink href="/signup" variant="light" size="lg" className="w-full sm:w-auto">
                    Create citizen account
                  </ButtonLink>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </ParallaxShift>
      </section>
    </PageTransition>
  );
}
