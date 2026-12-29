import React from 'react';
import { LucideIcon } from 'lucide-react';

interface DirectionalIconProps {
  icon: LucideIcon;
  size?: number;
  className?: string;
  /** Keep false for Play / media transport icons that must remain right-pointing in RTL. */
  mirrorInRtl?: boolean;
}

export function DirectionalIcon({
  icon: Icon,
  size = 18,
  className = '',
  mirrorInRtl = true,
}: DirectionalIconProps) {
  return (
    <Icon
      size={size}
      aria-hidden="true"
      className={`shrink-0 ${mirrorInRtl ? 'rtl:-scale-x-100' : ''} ${className}`}
    />
  );
}
