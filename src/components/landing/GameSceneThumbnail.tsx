import React from 'react';

export type LandingSceneVariant = 'sunlitTower' | 'skyObby' | 'cubeMaze' | 'orbitRace';

interface GameSceneThumbnailProps {
  variant: LandingSceneVariant;
  title: string;
}

export function GameSceneThumbnail({ variant, title }: GameSceneThumbnailProps) {
  if (variant === 'sunlitTower') {
    return (
      <svg viewBox="0 0 640 360" className="h-full w-full object-cover" role="img" aria-label={title}>
        <rect width="640" height="360" fill="#DCEAF6" className="dark:fill-[#182230]" />
        <rect x="0" y="232" width="640" height="128" fill="#B7D2B0" className="dark:fill-[#223228]" />
        <rect x="190" y="218" width="260" height="16" fill="#C7D1DC" className="dark:fill-[#2B3442]" />
        <rect x="214" y="132" width="76" height="86" fill="#F2F4F8" className="dark:fill-[#262E3C]" />
        <rect x="290" y="96" width="84" height="122" fill="#E3E8F0" className="dark:fill-[#30394A]" />
        <rect x="374" y="152" width="56" height="66" fill="#F2F4F8" className="dark:fill-[#262E3C]" />
        <rect x="308" y="116" width="22" height="22" fill="#00A8C6" />
        <rect x="336" y="116" width="22" height="22" fill="#00A8C6" />
        <rect x="234" y="154" width="28" height="34" fill="#FF3B5C" />
        <circle cx="518" cy="78" r="26" fill="#F7C96B" className="dark:fill-[#C79A43]" />
        <rect x="92" y="196" width="46" height="36" fill="#D9820B" />
        <rect x="492" y="190" width="52" height="42" fill="#2B7BB9" />
      </svg>
    );
  }

  if (variant === 'skyObby') {
    return (
      <svg viewBox="0 0 640 360" className="h-full w-full object-cover" role="img" aria-label={title}>
        <rect width="640" height="360" fill="#E3EEF8" className="dark:fill-[#16202C]" />
        <rect x="64" y="254" width="110" height="24" rx="4" fill="#FFFFFF" className="dark:fill-[#2B3442]" />
        <rect x="200" y="210" width="96" height="22" rx="4" fill="#00A8C6" />
        <rect x="322" y="164" width="96" height="22" rx="4" fill="#FF3B5C" />
        <rect x="444" y="122" width="124" height="26" rx="4" fill="#FFFFFF" className="dark:fill-[#2B3442]" />
        <rect x="492" y="72" width="28" height="50" fill="#1F9D63" />
        <polygon points="520,72 560,84 520,96" fill="#FF3B5C" />
        <rect x="108" y="212" width="26" height="42" fill="#2B7BB9" />
        <rect x="108" y="194" width="26" height="16" fill="#F2F4F8" className="dark:fill-[#CBD5E1]" />
      </svg>
    );
  }

  if (variant === 'cubeMaze') {
    return (
      <svg viewBox="0 0 640 360" className="h-full w-full object-cover" role="img" aria-label={title}>
        <rect width="640" height="360" fill="#EFF1F5" className="dark:fill-[#1A1E28]" />
        <rect x="80" y="60" width="480" height="240" fill="#E3E6ED" className="dark:fill-[#232836]" />
        <rect x="110" y="90" width="140" height="32" fill="#FFFFFF" className="dark:fill-[#313748]" />
        <rect x="290" y="90" width="32" height="120" fill="#FFFFFF" className="dark:fill-[#313748]" />
        <rect x="360" y="90" width="170" height="32" fill="#FFFFFF" className="dark:fill-[#313748]" />
        <rect x="110" y="160" width="140" height="32" fill="#00A8C6" />
        <rect x="110" y="230" width="212" height="32" fill="#FFFFFF" className="dark:fill-[#313748]" />
        <rect x="360" y="160" width="32" height="102" fill="#FFFFFF" className="dark:fill-[#313748]" />
        <rect x="440" y="160" width="90" height="102" fill="#D9820B" />
        <rect x="132" y="128" width="24" height="24" fill="#FF3B5C" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 640 360" className="h-full w-full object-cover" role="img" aria-label={title}>
      <rect width="640" height="360" fill="#1D202A" />
      <rect x="0" y="238" width="640" height="122" fill="#242834" />
      <rect x="76" y="210" width="488" height="32" fill="#2B2F3D" />
      <rect x="110" y="222" width="64" height="8" fill="#00E5FF" />
      <rect x="230" y="222" width="64" height="8" fill="#00E5FF" />
      <rect x="350" y="222" width="64" height="8" fill="#00E5FF" />
      <rect x="470" y="222" width="64" height="8" fill="#00E5FF" />
      <rect x="176" y="168" width="96" height="42" rx="6" fill="#FF3B5C" />
      <rect x="200" y="150" width="48" height="18" rx="4" fill="#E3E6ED" />
      <circle cx="196" cy="210" r="14" fill="#13141A" />
      <circle cx="252" cy="210" r="14" fill="#13141A" />
      <circle cx="488" cy="96" r="34" fill="#2B7BB9" />
      <circle cx="128" cy="84" r="12" fill="#FFFFFF" />
    </svg>
  );
}
