import React, { useEffect, useRef, useState } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Debounce duration in ms to block accidental rapid double-clicks. */
  debounceMs?: number;
  /** Explains why the button is disabled (rendered on hover/focus title and optional helper). */
  disabledReason?: string;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--cb-accent-coral)] text-[var(--cb-accent-coral-text)] border border-transparent hover:bg-[var(--cb-accent-coral-hover)] active:bg-[var(--cb-accent-coral-pressed)]',
  secondary:
    'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)] border border-[var(--cb-border)] hover:bg-[var(--cb-border)]/70',
  outline:
    'bg-[var(--cb-surface)] text-[var(--cb-text-primary)] border border-[var(--cb-border)] hover:bg-[var(--cb-subtle)]',
  ghost:
    'bg-transparent text-[var(--cb-text-secondary)] border border-transparent hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)]',
  danger:
    'bg-[var(--cb-error)] text-white border border-transparent hover:opacity-90 active:opacity-80',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-[44px] min-w-[44px] px-4 py-2.5 rounded-[8px]',
  lg: 'min-h-[48px] min-w-[48px] px-6 py-3 rounded-[8px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  debounceMs = 0,
  disabled = false,
  disabledReason,
  startIcon,
  endIcon,
  fullWidth = false,
  onClick,
  children,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  const [isDebouncing, setIsDebouncing] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const isDisabled = disabled || loading || isDebouncing;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault();
      return;
    }
    if (debounceMs > 0) {
      setIsDebouncing(true);
      timerRef.current = window.setTimeout(() => {
        setIsDebouncing(false);
      }, debounceMs);
    }
    onClick?.(event);
  };

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-disabled={isDisabled}
      aria-busy={loading || isDebouncing}
      title={disabled && disabledReason ? disabledReason : rest.title}
      onClick={handleClick}
      className={[
        'cb-button-md cb-focus-ring inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors duration-150 select-none cursor-pointer',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        isDisabled ? 'opacity-55 cursor-not-allowed pointer-events-auto' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading && (
        <span
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
          aria-hidden="true"
        />
      )}
      {!loading && startIcon && <span className="inline-flex shrink-0">{startIcon}</span>}
      <span>{children}</span>
      {!loading && endIcon && <span className="inline-flex shrink-0">{endIcon}</span>}
    </button>
  );
}
