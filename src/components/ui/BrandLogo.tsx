import React from 'react';

interface BrandLogoProps {
  showWordmark?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function BrandLogo({
  showWordmark = true,
  size = 'md',
  className = '',
}: BrandLogoProps) {
  const iconBoxSize = size === 'sm' ? 'h-8 w-8 rounded-[7px]' : 'h-9 w-9 rounded-[8px]';
  const wordmarkSize = size === 'sm' ? 'text-[15px]' : 'text-[17px]';

  return (
    <span
      dir="ltr"
      className={`inline-flex items-center gap-2.5 select-none shrink-0 ${className}`}
    >
      <span
        className={`relative inline-flex items-center justify-center overflow-hidden border border-[var(--cb-logo-frame-border)] bg-[var(--cb-logo-frame)] shrink-0 ${iconBoxSize}`}
        aria-hidden="true"
      >
        <img
          src="/assets/aistudio/1798567893943_7c534fce.png"
          alt=""
          className="h-full w-full object-cover object-[50%_24%] scale-[1.65]"
          draggable={false}
        />
      </span>
      {showWordmark && (
        <span
          className={`font-bold tracking-[0.06em] text-[var(--cb-text-primary)] whitespace-nowrap ${wordmarkSize}`}
          style={{ fontFamily: 'var(--cb-font-en)' }}
        >
          CRAY BOX
        </span>
      )}
    </span>
  );
}
