import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "light";
type Size = "sm" | "md" | "lg";

const base =
  "group/btn relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold overflow-hidden " +
  "transition-all duration-200 ease-out select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B4233C]";

const variants: Record<Variant, string> = {
  primary:
    "bg-[#B4233C] text-white ring-1 ring-inset ring-white/20 " +
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_24px_-8px_rgba(180,35,60,0.48)] " +
    "hover:bg-[#7F1D2D] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-8px_rgba(127,29,45,0.52)]",
  accent:
    "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white ring-1 ring-inset ring-white/25 " +
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_10px_26px_-8px_rgba(180,35,60,0.52)] " +
    "hover:from-[#7F1D2D] hover:to-[#B4233C] hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-8px_rgba(127,29,45,0.55)]",
  secondary:
    "bg-white/85 text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.18)] shadow-sm backdrop-blur-md " +
    "hover:bg-[#FFF1F3] hover:ring-[#B4233C]/35 hover:-translate-y-0.5",
  ghost:
    "text-[#765B62] hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]",
  danger:
    "bg-[#B4233C]/10 text-[#7F1D2D] ring-1 ring-inset ring-[#B4233C]/28 backdrop-blur-sm " +
    "hover:bg-[#B4233C]/18 hover:text-[#7F1D2D] hover:ring-[#B4233C]/45",
  light:
    "bg-white/80 text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] backdrop-blur-md " +
    "hover:bg-white hover:ring-[#B4233C]/35 hover:-translate-y-0.5",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-7 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
