import React from "react";
import Link from "next/link";
import { ChevronDown, Search, Menu, X } from "lucide-react";
export { Modal } from "./Modal";

/* Shared editorial design system primitives strictly adhering to DESIGN.md Pro */

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "wide"
  | "light"
  | "graphite"
  | "small"
  | "small-dark"
  | "icon"
  | "icon-dark";

  const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "h-9 px-6 justify-center rounded-[10px] bg-[var(--fg-ink)] text-[var(--bg-canvas)] border border-[var(--fg-ink)] hover:opacity-90 type-body",
  secondary:
    "h-9 px-6 justify-center rounded-[10px] bg-[var(--bg-strong)] text-[#30302e] dark:text-[#faf9f5] border border-[var(--line)] hover:border-[var(--line-strong)] type-body",
  wide:
    "h-9 w-full justify-between pl-6 pr-5 rounded-[10px] bg-[var(--bg-strong)] text-[#30302e] dark:text-[#faf9f5] border border-[var(--line)] hover:border-[var(--line-strong)] type-body",
  light:
    "h-9 px-6 justify-center rounded-[10px] bg-[#faf9f5] text-[#141413] border border-[#faf9f5] hover:bg-[#f5f4ed] type-body",
  graphite:
    "h-9 px-6 justify-center rounded-[10px] bg-[#30302e] text-[#faf9f5] border border-[#30302e] hover:bg-[#3d3d3a] type-body",
  small:
    "h-7 pl-4 pr-3 justify-center rounded-[8px] bg-[var(--bg-strong)] text-[#30302e] dark:text-[#faf9f5] border border-[var(--line)] hover:border-[var(--line-strong)] type-caption",
  "small-dark":
    "h-7 pl-4 pr-3 justify-center rounded-[8px] bg-[#30302e] text-[#faf9f5] border border-[#30302e] hover:bg-[#3d3d3a] type-caption",
  icon:
    "h-7 w-7 p-0 justify-center rounded-[8px] bg-[var(--bg-card)] text-[#30302e] dark:text-[#faf9f5] border border-[var(--bg-strong)] hover:border-[var(--line-strong)]",
  "icon-dark":
    "h-7 w-7 p-0 justify-center rounded-[8px] bg-[#262624] text-[#faf9f5] border border-[#3d3d3a] hover:bg-[#30302e]",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  asChild?: boolean;
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fg-ink)]",
        buttonStyles[variant],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  className,
  children,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: ButtonVariant;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex items-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fg-ink)]",
        buttonStyles[variant],
        className
      )}
      {...rest}
    >
      {children}
    </Link>
  );
}

export function NavPill({
  href,
  active,
  dark,
  chevron,
  title,
  children,
  className,
}: {
  href: string;
  active?: boolean;
  dark?: boolean;
  chevron?: boolean;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      title={title}
      aria-current={active ? "page" : undefined}
      className={cx(
        "inline-flex items-center gap-1.5 h-8 rounded-full type-caption whitespace-nowrap transition-all duration-150 active:scale-[0.98]",
        chevron ? "pl-4 pr-2.5" : "px-3.5",
        dark
          ? active
            ? "bg-[#30302e] text-[#faf9f5] border border-[#30302e]"
            : "bg-[#262624] text-[#faf9f5] border border-[#3d3d3a] hover:bg-[#30302e]"
          : active
            ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border border-[var(--fg-ink)]"
            : "bg-[var(--bg-card)] text-[var(--fg-ink)] border border-[var(--line)] hover:bg-[var(--bg-strong)] hover:border-[var(--line-strong)]",
        className
      )}
    >
      {children}
      {chevron && <ChevronDown className="w-3 h-3 opacity-70" />}
    </Link>
  );
}

export function RelatedDots({
  label,
  meta,
  dark,
  className,
}: {
  label?: string;
  meta?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cx("flex items-center gap-2.5 min-w-0", className)}>
      <span
        aria-hidden="true"
        className={cx(
          "inline-flex items-center justify-center w-9 h-[18px] rounded-full type-caption leading-none shrink-0",
          dark
            ? "bg-[#262624] text-[#faf9f5] border border-[#3d3d3a]"
            : "bg-[var(--bg-strong)] text-[#30302e] dark:text-[#faf9f5] border border-[var(--line)]"
        )}
      >
        ···
      </span>
      {label && (
        <span
          className={cx(
            "type-caption truncate",
            dark ? "text-[#b0aea5]" : "text-[var(--fg-muted)]"
          )}
        >
          {label}
        </span>
      )}
      {meta && (
        <span
          className={cx(
            "type-caption shrink-0",
            dark ? "text-[#87867f]" : "text-[var(--fg-subtle)]"
          )}
        >
          {meta}
        </span>
      )}
    </div>
  );
}

export function NewBadge({ children = "NEW" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center h-[21px] px-2 rounded-[4px] bg-[#141413] text-[#faf9f5] type-micro uppercase tracking-wider shrink-0">
      {children}
    </span>
  );
}

export function CodeChip({
  children,
  dark,
  className,
}: {
  children: React.ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <code
      className={cx(
        "inline-flex items-center px-1.5 py-[2px] rounded-[4px] type-code",
        dark
          ? "bg-[#262624] text-[#faf9f5] border border-[#3d3d3a]"
          : "bg-[var(--bg-strong)] text-[#30302e] dark:text-[#faf9f5] border border-[var(--line)]",
        className
      )}
    >
      {children}
    </code>
  );
}

export function SpecRow({
  label,
  value,
  href,
  dark,
}: {
  label: string;
  value: React.ReactNode;
  href?: string;
  dark?: boolean;
}) {
  const inner = (
    <div
      className={cx(
        "flex items-center justify-between gap-4 py-3 px-0.5 min-h-[51px] border-t",
        dark ? "border-[#3d3d3a] text-[#faf9f5]" : "border-[var(--line)] text-[var(--fg-ink)]"
      )}
    >
      <span className="type-body-sm">{label}</span>
      <span className={cx("type-body-sm text-right", dark ? "text-[#b0aea5]" : "text-[var(--fg-muted)]")}>
        {value}
      </span>
    </div>
  );
  if (href) {
    return (
      <Link href={href} className="block hover:opacity-75 transition-opacity">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function SearchField({
  value,
  onChange,
  placeholder = "Enter search...",
  dark,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cx("relative w-full sm:w-[240px]", className)}>
      <Search
        className={cx(
          "w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none",
          dark ? "text-[#b0aea5]" : "text-[var(--fg-subtle)]"
        )}
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cx(
          "w-full h-9 pl-9 pr-4 rounded-[8px] type-caption outline-none transition-colors",
          dark
            ? "bg-[#262624] text-[#faf9f5] placeholder:text-[#a3a199] border border-[#3d3d3a] focus:border-[#b0aea5]"
            : "bg-[var(--bg-card)] text-[var(--fg-ink)] placeholder:text-[var(--fg-subtle)] border border-[var(--line)] focus:border-[var(--fg-ink)]"
        )}
      />
    </div>
  );
}

export function SelectFilter({
  value,
  onChange,
  options,
  label,
  dark,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  label?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cx("relative inline-flex items-center min-w-0", className)}>
      <select
        aria-label={label || "Filter"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(
          "min-w-0 w-full h-9 pl-3 sm:pl-3.5 pr-3 rounded-[8px] type-caption cursor-pointer outline-none transition-colors duration-150",
          dark
            ? "bg-[#262624] text-[#faf9f5] border border-[#3d3d3a] focus:border-[#b0aea5]"
            : "bg-[var(--bg-card)] text-[var(--fg-ink)] border border-[var(--line)] focus:border-[var(--fg-ink)]"
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function SectionCountBar({
  count,
  noun,
  right,
  dark,
}: {
  count: number | string;
  noun: string;
  right?: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <div
      className={cx(
        "flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4 py-6 border-b w-full min-w-0",
        dark ? "border-[#3d3d3a]" : "border-[var(--line)]"
      )}
    >
      <div className="type-label-mono flex items-center gap-2 shrink-0">
        <span className={dark ? "text-[#faf9f5]" : "text-[var(--fg-ink)]"}>{count}</span>
        <span className={dark ? "text-[#87867f]" : "text-[var(--fg-subtle)]"}>{noun}</span>
      </div>
      {right && <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 min-w-0">{right}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  dark,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <div
      className={cx(
        "rounded-[16px] p-8 sm:p-10 text-center border",
        dark
          ? "bg-[#1d1d1b] border-[#3d3d3a] text-[#faf9f5]"
          : "bg-[var(--bg-card)] border-[var(--line)] text-[var(--fg-ink)]"
      )}
    >
      <h3 className="type-heading-sm">{title}</h3>
      <p
        className={cx(
          "type-body-sm mt-2 max-w-md mx-auto",
          dark ? "text-[#b0aea5]" : "text-[var(--fg-muted)]"
        )}
      >
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function MenuIcon() {
  return <Menu className="w-3.5 h-3.5" />;
}
