import React, { useMemo } from 'react';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

/**
 * Deterministic crisp 21x21 QR-style SVG graphic for Quick Login and 2SV Authenticator setup.
 */
export function QrCodeSvg({ value, size = 136, label = 'QR Code' }: QrCodeSvgProps) {
  const modules = useMemo(() => {
    const dim = 21;
    const grid: boolean[][] = Array.from({ length: dim }, () => Array(dim).fill(false));

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r += 1) {
        for (let c = 0; c < 7; c += 1) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = isBorder || isCenter;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, dim - 7);
    drawFinder(dim - 7, 0);

    // Timing patterns
    for (let i = 8; i < dim - 8; i += 1) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Deterministic data fill from value hash
    let seed = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    for (let r = 0; r < dim; r += 1) {
      for (let c = 0; c < dim; c += 1) {
        const inFinder =
          (r < 8 && c < 8) ||
          (r < 8 && c >= dim - 8) ||
          (r >= dim - 8 && c < 8);
        const onTiming = r === 6 || c === 6;
        if (inFinder || onTiming) continue;

        seed ^= (r * 31 + c * 17) | 0;
        seed = Math.imul(seed, 16777619);
        grid[r][c] = ((seed >>> 0) & 1) === 1;
      }
    }

    return grid;
  }, [value]);

  return (
    <div
      className="inline-flex items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-white p-2.5 shrink-0"
      role="img"
      aria-label={label}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 21 21"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect width="21" height="21" fill="#FFFFFF" />
        {modules.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#13141A" />
            ) : null,
          ),
        )}
      </svg>
    </div>
  );
}
