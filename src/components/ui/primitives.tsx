import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[#4880FF] text-white hover:bg-[#376DF0] focus-visible:ring-[#4880FF] shadow-[0_6px_14px_-4px_rgba(72,128,255,0.45)] font-semibold",
      secondary:
        "bg-[#6226EF] text-white hover:bg-[#511DD1] focus-visible:ring-[#6226EF] shadow-[0_6px_14px_-4px_rgba(98,38,239,0.35)] font-semibold",
      outline:
        "border border-[#D5D5D5] bg-[#FCFDFD] text-[#202224] hover:bg-[#F5F6FA] focus-visible:ring-[#4880FF] font-semibold",
      ghost:
        "text-[#202224]/80 hover:bg-[#F1F4F9] hover:text-[#202224] focus-visible:ring-[#4880FF] font-semibold",
      danger:
        "bg-[#EF3826] text-white hover:bg-[#D92D1C] focus-visible:ring-[#EF3826] shadow-sm font-semibold",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "min-h-[38px] sm:min-h-0 sm:h-8 px-3 py-1.5 sm:py-0 text-xs rounded-[6px]",
      md: "min-h-[44px] sm:min-h-0 sm:h-10 px-4 py-2 sm:py-0 text-sm rounded-[8px]",
      lg: "min-h-[48px] sm:min-h-0 sm:h-11 px-5 py-2.5 sm:py-0 text-sm rounded-[8px]",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          "flex h-11 sm:h-10 w-full rounded-[8px] border border-[#D5D5D5] bg-[#F5F6FA] px-3 py-2 text-base sm:text-sm text-[#202224] placeholder:text-[#A0A4A8] focus:bg-white focus:border-[#4880FF] focus:outline-none focus:ring-2 focus:ring-[#4880FF]/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          "flex h-11 sm:h-10 w-full rounded-[8px] border border-[#D5D5D5] bg-[#F5F6FA] px-3 py-2 text-base sm:text-sm text-[#202224] focus:bg-white focus:border-[#4880FF] focus:outline-none focus:ring-2 focus:ring-[#4880FF]/20 disabled:cursor-not-allowed disabled:bg-slate-100",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    );
  },
);
Select.displayName = "Select";

export function Card({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-[14px] border border-[#E8E8E8]/80 bg-white shadow-card",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  variant = "neutral",
  className,
  children,
}: {
  variant?: "neutral" | "success" | "warning" | "danger" | "brand";
  className?: string;
  children: React.ReactNode;
}) {
  const styles = {
    neutral: "bg-[#F1F4F9] text-[#565656]",
    success: "bg-[#00B69B]/15 text-[#009982]",
    warning: "bg-[#FFA756]/20 text-[#C96A09]",
    danger: "bg-[#EF3826]/15 text-[#D92D1C]",
    brand: "bg-[#4880FF]/15 text-[#376DF0]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-bold",
        styles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Alert({
  variant = "info",
  title,
  children,
  className,
}: {
  variant?: "info" | "success" | "warning" | "danger";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: "border-[#4880FF]/25 bg-[#4880FF]/10 text-[#1E47B8]",
    success: "border-[#00B69B]/30 bg-[#00B69B]/10 text-[#007D6A]",
    warning: "border-[#FFA756]/35 bg-[#FFA756]/15 text-[#9A4E04]",
    danger: "border-[#EF3826]/30 bg-[#EF3826]/10 text-[#B82012]",
  };

  return (
    <div
      role="alert"
      className={cn(
        "rounded-[12px] border px-4 py-3 text-sm",
        styles[variant],
        className,
      )}
    >
      {title && <p className="font-bold mb-1">{title}</p>}
      <div>{children}</div>
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  className,
}: {
  value: number;
  max: number;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className={cn(
        "h-3 w-full overflow-hidden rounded-full bg-[#EEF2F8]",
        className,
      )}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full bg-[#4880FF] transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
