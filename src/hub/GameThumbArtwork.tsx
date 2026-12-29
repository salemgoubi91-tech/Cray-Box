import type { ThumbnailTheme } from '../shared/hubSchemas';

interface GameThumbArtworkProps {
  theme: ThumbnailTheme;
  className?: string;
}

export function GameThumbArtwork({ theme, className }: GameThumbArtworkProps) {
  if (theme === 'courtyard') {
    return (
      <svg
        viewBox="0 0 400 220"
        preserveAspectRatio="xMidYMid slice"
        className={`block h-full w-full ${className ?? ''}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cb-sky-court" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d5fb8" />
            <stop offset="100%" stopColor="#9ed0f8" />
          </linearGradient>
        </defs>
        <rect width="400" height="220" fill="url(#cb-sky-court)" />
        {/* Sun */}
        <circle cx="328" cy="50" r="24" fill="#fde68a" opacity="0.92" />
        {/* Meadows */}
        <path d="M0 165 Q100 135 200 158 T400 150 V220 H0 Z" fill="#4e8f44" />
        <rect x="0" y="168" width="400" height="52" fill="#c9bda8" />
        <rect x="165" y="168" width="70" height="52" fill="#9e9280" />
        {/* Beacon tower arch */}
        <rect x="150" y="102" width="100" height="72" fill="#efeae0" />
        <rect x="180" y="128" width="40" height="46" fill="#7cb2e8" />
        <rect x="166" y="64" width="68" height="42" fill="#f3efe6" />
        <rect x="160" y="60" width="80" height="8" fill="#df5a47" />
        <rect x="176" y="38" width="48" height="22" fill="#a8d8ff" />
        <circle cx="200" cy="49" r="9" fill="#ffd166" />
        <polygon points="168,38 232,38 200,18" fill="#254f85" />
        {/* Gazebo */}
        <rect x="46" y="126" width="8" height="44" fill="#7f5534" />
        <rect x="106" y="126" width="8" height="44" fill="#7f5534" />
        <polygon points="32,126 128,126 112,102 48,102" fill="#346670" />
        <rect x="70" y="96" width="20" height="7" fill="#f2b33d" />
        {/* Stepping blocks */}
        <rect x="284" y="148" width="26" height="22" fill="#df5a47" />
        <rect x="314" y="132" width="28" height="38" fill="#2f78d6" />
        <rect x="346" y="114" width="28" height="56" fill="#f2b33d" />
        {/* Spawn pad */}
        <rect x="172" y="188" width="56" height="14" rx="2" fill="#f59e0b" />
      </svg>
    );
  }

  if (theme === 'skybridge') {
    return (
      <svg
        viewBox="0 0 400 220"
        preserveAspectRatio="xMidYMid slice"
        className={`block h-full w-full ${className ?? ''}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cb-sky-obby" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#bae6fd" />
          </linearGradient>
        </defs>
        <rect width="400" height="220" fill="url(#cb-sky-obby)" />
        {/* Clouds */}
        <rect x="24" y="42" width="82" height="22" rx="11" fill="#ffffff" opacity="0.88" />
        <rect x="290" y="64" width="90" height="24" rx="12" fill="#ffffff" opacity="0.82" />
        <rect x="0" y="188" width="400" height="32" fill="#e0f2fe" />
        {/* Ascending pads */}
        <rect x="38" y="156" width="66" height="18" rx="3" fill="#f8fafc" />
        <rect x="116" y="136" width="54" height="16" rx="3" fill="#38bdf8" />
        <rect x="178" y="116" width="54" height="16" rx="3" fill="#f59e0b" />
        <rect x="236" y="96" width="54" height="16" rx="3" fill="#fb7185" />
        {/* Finish island & golden arch */}
        <rect x="282" y="118" width="92" height="18" rx="3" fill="#fef3c7" />
        <rect x="300" y="54" width="12" height="64" fill="#f59e0b" />
        <rect x="344" y="54" width="12" height="64" fill="#f59e0b" />
        <rect x="292" y="42" width="72" height="14" rx="2" fill="#fde047" />
        {/* Support columns */}
        <rect x="137" y="152" width="10" height="44" fill="#cbd5e1" opacity="0.85" />
        <rect x="200" y="132" width="10" height="64" fill="#cbd5e1" opacity="0.85" />
        <rect x="258" y="112" width="10" height="84" fill="#cbd5e1" opacity="0.85" />
        <rect x="316" y="136" width="24" height="64" fill="#94a3b8" opacity="0.85" />
      </svg>
    );
  }

  if (theme === 'bazaar') {
    return (
      <svg
        viewBox="0 0 400 220"
        preserveAspectRatio="xMidYMid slice"
        className={`block h-full w-full ${className ?? ''}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cb-sky-bazaar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#312e81" />
            <stop offset="70%" stopColor="#ea580c" />
            <stop offset="100%" stopColor="#fed7aa" />
          </linearGradient>
        </defs>
        <rect width="400" height="220" fill="url(#cb-sky-bazaar)" />
        {/* Plaza */}
        <rect x="0" y="156" width="400" height="64" fill="#c29b70" />
        <rect x="40" y="164" width="320" height="56" fill="#d6b892" />
        {/* Market stalls */}
        <rect x="38" y="108" width="90" height="14" fill="#dc2626" />
        <rect x="48" y="122" width="70" height="44" fill="#7c4a26" />
        <rect x="272" y="108" width="90" height="14" fill="#0d9488" />
        <rect x="282" y="122" width="70" height="44" fill="#7c4a26" />
        {/* Center fountain */}
        <rect x="160" y="154" width="80" height="22" rx="4" fill="#9ca3af" />
        <rect x="168" y="150" width="64" height="6" rx="2" fill="#38bdf8" />
        <rect x="192" y="108" width="16" height="44" fill="#e5e7eb" />
        <circle cx="200" cy="96" r="14" fill="#fbbf24" />
        {/* Glowing lanterns */}
        <line x1="142" y1="168" x2="142" y2="96" stroke="#451a03" strokeWidth="6" />
        <circle cx="142" cy="88" r="10" fill="#fde047" />
        <line x1="258" y1="168" x2="258" y2="96" stroke="#451a03" strokeWidth="6" />
        <circle cx="258" cy="88" r="10" fill="#fde047" />
        {/* Subtle dusk glow */}
        <circle cx="200" cy="96" r="34" fill="#fbbf24" opacity="0.22" />
      </svg>
    );
  }

  if (theme === 'studio') {
    return (
      <svg
        viewBox="0 0 400 220"
        preserveAspectRatio="xMidYMid slice"
        className={`block h-full w-full ${className ?? ''}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cb-sky-studio" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#7dd3fc" />
          </linearGradient>
        </defs>
        <rect width="400" height="220" fill="url(#cb-sky-studio)" />
        <path d="M0 164 Q100 144 200 162 T400 156 V220 H0 Z" fill="#4d7c0f" />
        <rect x="64" y="156" width="272" height="52" rx="4" fill="#cbd5e1" />
        <rect x="110" y="96" width="16" height="64" fill="#f8fafc" />
        <rect x="274" y="96" width="16" height="64" fill="#f8fafc" />
        <rect x="98" y="84" width="204" height="16" rx="2" fill="#f59e0b" />
        <rect x="172" y="170" width="56" height="16" rx="3" fill="#0ea5e9" />
        <circle cx="200" cy="64" r="14" fill="#fde047" />
        <rect x="68" y="132" width="26" height="26" fill="#e11d48" />
        <rect x="306" y="128" width="28" height="30" fill="#14b8a6" />
      </svg>
    );
  }

  // Prism Arena
  return (
    <svg
      viewBox="0 0 400 220"
      preserveAspectRatio="xMidYMid slice"
      className={`block h-full w-full ${className ?? ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cb-sky-arena" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#164e63" />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill="url(#cb-sky-arena)" />
      {/* Floor */}
      <rect x="0" y="150" width="400" height="70" fill="#1e293b" />
      <rect x="30" y="156" width="340" height="42" fill="#334155" />
      {/* Glowing perimeter walls */}
      <rect x="30" y="128" width="120" height="18" fill="#06b6d4" />
      <rect x="250" y="128" width="120" height="18" fill="#f43f5e" />
      {/* Ramps & Center deck */}
      <polygon points="80,156 150,156 150,118" fill="#f43f5e" />
      <polygon points="320,156 250,156 250,118" fill="#06b6d4" />
      <rect x="148" y="114" width="104" height="16" fill="#0f766e" />
      <rect x="184" y="130" width="32" height="26" fill="#0f172a" />
      {/* Center beacon */}
      <circle cx="200" cy="86" r="18" fill="#5eead4" />
      <circle cx="200" cy="86" r="34" fill="#5eead4" opacity="0.2" />
      {/* Dynamic balls */}
      <circle cx="102" cy="178" r="14" fill="#f43f5e" />
      <circle cx="298" cy="178" r="14" fill="#38bdf8" />
    </svg>
  );
}
