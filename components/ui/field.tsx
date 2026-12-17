"use client";

import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "peer w-full rounded-xl border-0 bg-white/90 px-4 py-3 text-[15px] text-[#30151B] shadow-[inset_0_1px_2px_rgba(127,29,45,0.06)] ring-1 ring-inset ring-[rgba(180,35,60,0.20)] " +
  "placeholder:text-[#765B62]/65 transition-all duration-200 hover:ring-[#B4233C]/40 " +
  "focus:outline-none focus:ring-2 focus:ring-[#B4233C] focus:shadow-[0_0_0_4px_rgba(180,35,60,0.14)] " +
  "aria-[invalid=true]:ring-[#B4233C]/75 aria-[invalid=true]:focus:ring-[#B4233C] disabled:bg-[#FFF1F3] disabled:text-[#765B62]";

interface FieldProps extends Omit<ComponentProps<"input">, "id"> {
  label: string;
  icon?: LucideIcon;
  error?: string[] | string;
  hint?: ReactNode;
  trailing?: ReactNode;
}

export function Field({ label, icon: Icon, error, hint, trailing, className, type, ...props }: FieldProps) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  const message = Array.isArray(error) ? error[0] : error;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-[#30151B]">
          {label}
        </label>
        {trailing}
      </div>
      <div className="relative">
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-err` : undefined}
          className={cn(inputClass, Icon && "pl-11", isPassword && "pr-12")}
          {...props}
        />
        {Icon && (
          <Icon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-[#765B62] transition-colors peer-focus:text-[#B4233C]"
          />
        )}
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-[#765B62] transition hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        )}
      </div>
      {message ? (
        <p id={`${id}-err`} className="animate-slide-down text-[13px] font-medium text-[#B4233C]">
          {message}
        </p>
      ) : hint ? (
        <div className="text-[13px] text-[#765B62]">{hint}</div>
      ) : null}
    </div>
  );
}

export function Alert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "success" | "info" | "warning";
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    error: "bg-[#FFF1F3] text-[#7F1D2D] ring-[#B4233C]/28 backdrop-blur-sm",
    success: "bg-emerald-50/90 text-emerald-900 ring-emerald-600/22 backdrop-blur-sm",
    info: "bg-[rgba(220,38,60,0.07)] text-[#7F1D2D] ring-[#B4233C]/22 backdrop-blur-sm",
    warning: "bg-amber-50/90 text-amber-900 ring-amber-600/25 backdrop-blur-sm",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("animate-scale-in rounded-xl px-4 py-3 text-sm ring-1 ring-inset", tones[tone], className)}>
      {children}
    </div>
  );
}
