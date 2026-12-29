import React, { useId } from 'react';

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  errorText?: string;
  startIcon?: React.ReactNode;
  endAction?: React.ReactNode;
  containerClassName?: string;
}

export function Input({
  label,
  helperText,
  errorText,
  startIcon,
  endAction,
  containerClassName = '',
  className = '',
  id,
  disabled,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const feedbackId = `${inputId}-feedback`;
  const hasError = Boolean(errorText);

  return (
    <div className={`flex flex-col gap-1.5 w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="cb-body-sm font-medium text-[var(--cb-text-primary)] text-start"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {startIcon && (
          <span
            className="pointer-events-none absolute start-3.5 inline-flex items-center text-[var(--cb-text-muted)]"
            aria-hidden="true"
          >
            {startIcon}
          </span>
        )}
        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={hasError}
          aria-describedby={hasError || helperText ? feedbackId : undefined}
          className={[
            'cb-body-md w-full min-h-[44px] rounded-[8px] border bg-[var(--cb-surface)] text-[var(--cb-text-primary)] placeholder:text-[var(--cb-text-muted)] transition-colors duration-150 focus:outline-none',
            startIcon ? 'ps-10' : 'ps-3.5',
            endAction ? 'pe-14' : 'pe-3.5',
            hasError
              ? 'border-[var(--cb-error)] focus:ring-2 focus:ring-[var(--cb-error)]/30'
              : 'border-[var(--cb-border)] focus:border-[var(--cb-focus-ring)] focus:ring-2 focus:ring-[var(--cb-focus-ring)]/25',
            disabled ? 'opacity-60 cursor-not-allowed bg-[var(--cb-subtle)]' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />
        {endAction && (
          <div className="absolute end-1.5 inline-flex items-center">{endAction}</div>
        )}
      </div>
      {(hasError || helperText) && (
        <p
          id={feedbackId}
          className={`cb-caption text-start ${
            hasError ? 'text-[var(--cb-error)]' : 'text-[var(--cb-text-muted)]'
          }`}
        >
          {errorText || helperText}
        </p>
      )}
    </div>
  );
}
