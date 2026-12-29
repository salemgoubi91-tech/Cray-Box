import React from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'cyan'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'age';

interface BadgeProps {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const BADGE_STYLES: Record<BadgeVariant, string> = {
  neutral:
    'bg-[var(--cb-subtle)] text-[var(--cb-text-secondary)] border-[var(--cb-border)]',
  cyan:
    'bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-link)] border-[var(--cb-accent-cyan)]/30',
  success:
    'bg-[var(--cb-success-soft)] text-[var(--cb-success)] border-[var(--cb-success)]/30',
  warning:
    'bg-[var(--cb-warning-soft)] text-[var(--cb-warning)] border-[var(--cb-warning)]/30',
  error:
    'bg-[var(--cb-error-soft)] text-[var(--cb-error)] border-[var(--cb-error)]/30',
  info:
    'bg-[var(--cb-info-soft)] text-[var(--cb-info)] border-[var(--cb-info)]/30',
  age:
    'bg-[var(--cb-surface)]/95 text-[var(--cb-text-primary)] border-[var(--cb-border)] font-semibold',
};

export function Badge({
  variant = 'neutral',
  icon,
  children,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={[
        'cb-label-md inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 whitespace-nowrap tabular-nums',
        BADGE_STYLES[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
