import React, { memo, useState } from 'react';
import { BRAND, BurgerNameStyle, PRESSURE_SCALE_GUIDE } from '../data/menuData';

export const OfficialLogo = memo(function OfficialLogo({
  sizeClass = 'w-11 h-11',
  className = '',
  alt = 'Logo Arcon Burguer — Na Brasa',
}: {
  sizeClass?: string;
  className?: string;
  alt?: string;
}) {
  return (
    <div
      className={`rounded-full aspect-square overflow-hidden bg-[#070709] border border-slate-900/10 dark:border-white/15 shrink-0 p-[4%] flex items-center justify-center ${sizeClass} ${className}`}
    >
      <img
        src={BRAND.logoSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover rounded-full"
        loading="eager"
        decoding="async"
      />
    </div>
  );
});

/**
 * Authorial Brasa e Gelo geometric inline vector line-art backdrop.
 * Zero stock images, strokeWidth=1, no fill, subtle 6% opacity.
 */
export const BackgroundLineArt = memo(function BackgroundLineArt() {
  return (
    <div
      aria-hidden="true"
      style={{ contain: 'layout paint style' }}
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none transform-gpu"
    >
      <svg
        className="w-full h-full opacity-[0.06] dark:opacity-[0.06]"
        viewBox="0 0 1440 1600"
        fill="none"
        preserveAspectRatio="xMidYMin slice"
      >
        {/* Left Ice Crystal Geometry */}
        <g stroke="#38BDF8" strokeWidth="1" strokeLinecap="round">
          <circle cx="150" cy="240" r="145" strokeDasharray="4 8" />
          <line x1="150" y1="65" x2="150" y2="415" />
          <line x1="0" y1="240" x2="300" y2="240" />
          <line x1="44" y1="134" x2="256" y2="346" />
          <line x1="256" y1="134" x2="44" y2="346" />
          <polygon points="150,150 228,195 228,285 150,330 72,285 72,195" />
          <polygon points="150,190 193,215 193,265 150,290 107,265 107,215" />
          {/* Secondary lower left crystal */}
          <circle cx="110" cy="1120" r="110" strokeDasharray="3 9" />
          <polygon points="110,1040 179,1080 179,1160 110,1200 41,1160 41,1080" />
          <line x1="110" y1="1000" x2="110" y2="1240" />
          <line x1="-10" y1="1120" x2="230" y2="1120" />
        </g>

        {/* Right Ember Arcs & Thermal Rings */}
        <g stroke="#FF5A00" strokeWidth="1" strokeLinecap="round">
          <path d="M1140 80 C1240 170, 1340 280, 1290 420" />
          <path d="M1195 60 C1310 170, 1410 310, 1340 480" />
          <path d="M1255 95 C1355 215, 1420 355, 1375 510" />
          <circle cx="1310" cy="310" r="165" strokeDasharray="5 10" />
          <circle cx="1310" cy="310" r="112" />
          {/* Lower right ember arcs */}
          <path d="M1180 980 C1290 1060, 1390 1180, 1330 1340" />
          <path d="M1240 940 C1360 1040, 1440 1190, 1380 1390" />
          <circle cx="1320" cy="1160" r="130" strokeDasharray="4 8" />
        </g>

        {/* Technical Manifold Pressure Gauge Ticks */}
        <g stroke="currentColor" strokeWidth="1" strokeLinecap="round">
          <circle cx="720" cy="700" r="240" strokeDasharray="2 12" />
          <path d="M512 760 A218 218 0 1 1 928 760" />
          <line x1="720" y1="468" x2="720" y2="492" />
          <line x1="564" y1="534" x2="582" y2="552" />
          <line x1="876" y1="534" x2="858" y2="552" />
          <line x1="498" y1="690" x2="522" y2="690" />
          <line x1="942" y1="690" x2="918" y2="690" />
        </g>
      </svg>
    </div>
  );
});

export const FlameIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 2.2c.3 2.5-1.1 4.4-2.4 5.9-1.1 1.2-1.9 2.4-1.7 4 .9-.4 1.6-1.1 2-2 .7 1.3 1.4 2.5 1.4 4.1 0 1.9-1.4 3.4-3.3 3.4-2 0-3.4-1.6-3.4-3.8 0-2.5 1.5-4.7 3.1-6.5.4-.5.9-1 1.3-1.5C8 6.4 5.5 9.6 5.5 13.7 5.5 18 8.9 21.5 13 21.5c4.2 0 7.5-3.4 7.5-7.8 0-4.8-3.2-9-7-11.5z" />
  </svg>
);

export const SnowflakeIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="12" y1="2" x2="12" y2="22" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    <line x1="19.07" y1="4.93" x2="4.93" y2="19.07" />
    <polyline points="9 4 12 7 15 4" />
    <polyline points="9 20 12 17 15 20" />
    <polyline points="4 9 7 12 4 15" />
    <polyline points="20 9 17 12 20 15" />
  </svg>
);

export const SauceBottleIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M10 3h4l-.8 3.2h-2.4L10 3z" />
    <rect x="8.5" y="6.2" width="7" height="2.3" rx="0.8" />
    <path d="M7.5 11.2c0-1.5 1.2-2.7 2.7-2.7h3.6c1.5 0 2.7 1.2 2.7 2.7V19a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-7.8z" />
    <path d="M7.5 14h9" />
  </svg>
);

export const DropletIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2.5C12 2.5 5.5 10.1 5.5 14.7A6.5 6.5 0 0 0 12 21.2a6.5 6.5 0 0 0 6.5-6.5C18.5 10.1 12 2.5 12 2.5z" />
  </svg>
);

export const WhatsAppIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.04 3C8.87 3 3.04 8.82 3.04 16c0 2.3.6 4.54 1.74 6.52L3 29l6.65-1.74A12.95 12.95 0 0 0 16.04 29C23.2 29 29.04 23.18 29.04 16S23.2 3 16.04 3zm0 23.62a10.7 10.7 0 0 1-5.45-1.49l-.39-.23-3.95 1.03 1.05-3.85-.25-.4a10.63 10.63 0 0 1-1.63-5.68c0-5.88 4.78-10.66 10.66-10.66 5.88 0 10.66 4.78 10.66 10.66 0 5.88-4.78 10.62-10.7 10.62zm5.84-7.98c-.32-.16-1.9-.94-2.19-1.05-.29-.11-.5-.16-.72.16-.21.32-.83 1.05-1.01 1.26-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.58-1.59-.95-.85-1.6-1.9-1.79-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.99-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.1-1.12 2.67s1.15 3.1 1.31 3.31c.16.21 2.26 3.45 5.47 4.83.76.33 1.36.53 1.82.67.77.24 1.46.21 2.01.13.61-.09 1.9-.78 2.16-1.53.27-.75.27-1.39.19-1.53-.08-.13-.29-.21-.61-.37z" />
  </svg>
);

export const InstagramIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const MapPinIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);

export const StarIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.3l-5.9 3.2 1.2-6.6-4.8-4.6 6.6-.9L12 2.4z" />
  </svg>
);

export const BagIcon = ({ className = 'w-6 h-6' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M6.5 8h11l1 12.2a1.6 1.6 0 0 1-1.6 1.8H7.1a1.6 1.6 0 0 1-1.6-1.8L6.5 8z" />
    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);

/**
 * Authorial inline SVG combining a speech bubble with a burger + ice/ember crest.
 * Strictly NO sparkles and NO generic robot icon.
 */
export const AssistantEmblemIcon = ({
  className = 'w-7 h-7',
}: {
  className?: string;
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    {/* Chat Bubble Silhouette */}
    <path
      d="M5 14.5C5 8.9 9.9 4.5 16 4.5s11 4.4 11 10-4.9 10-11 10c-1.5 0-3-.28-4.3-.78L6.6 26l1.3-4.1C6.1 20 5 17.4 5 14.5z"
      stroke="#FF5A00"
      strokeWidth="1.6"
      fill="#111827"
    />
    {/* Ice-Blue Top Bun Arc */}
    <path
      d="M10.5 13.4c.5-2.6 2.8-4.1 5.5-4.1s5 1.5 5.5 4.1H10.5z"
      stroke="#38BDF8"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {/* Ember Patty Bar */}
    <line
      x1="10"
      y1="15.8"
      x2="22"
      y2="15.8"
      stroke="#FF5A00"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    {/* Bottom Bun */}
    <path
      d="M11 18.2h10c0 1.3-1.1 2.2-2.5 2.2h-5c-1.4 0-2.5-.9-2.5-2.2z"
      stroke="#F8FAFC"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);

export const SunIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const MoonIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
  </svg>
);

export const SearchIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <line x1="20" y1="20" x2="16.2" y2="16.2" />
  </svg>
);

export const MenuIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="4" y1="7" x2="20" y2="7" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="17" x2="20" y2="17" />
  </svg>
);

export const CloseIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="6" y1="6" x2="18" y2="18" />
    <line x1="18" y1="6" x2="6" y2="18" />
  </svg>
);

export const PlusIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const ChevronDownIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export const ClockIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15.5 14" />
  </svg>
);

export const CopyIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const CheckIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <polyline points="5 12.5 10 17.5 19 7" />
  </svg>
);

export const DownloadIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 4v11" />
    <polyline points="7 10 12 15 17 10" />
    <path d="M4 19h16" />
  </svg>
);

/**
 * Stylized Brush / Torn-Edge Section Banner Ribbon
 */
export const SectionRibbon = memo(function SectionRibbon({
  title,
  variant,
}: {
  title: string;
  variant: 'orange' | 'blue' | 'silver';
}) {
  const palette = {
    orange: {
      fillStart: '#FF5A00',
      fillEnd: '#EA580C',
      textClass: 'text-white',
      icon: <FlameIcon className="w-5 h-5 sm:w-6 sm:h-6 text-amber-100 shrink-0" />,
    },
    blue: {
      fillStart: '#0284C7',
      fillEnd: '#38BDF8',
      textClass: 'text-white',
      icon: <SnowflakeIcon className="w-5 h-5 sm:w-6 sm:h-6 text-sky-100 shrink-0" />,
    },
    silver: {
      fillStart: '#CBD5E1',
      fillEnd: '#94A3B8',
      textClass: 'text-slate-950',
      icon: <SauceBottleIcon className="w-5 h-5 sm:w-6 sm:h-6 text-slate-900 shrink-0" />,
    },
  }[variant];

  const gradId = `ribbon-${variant}-${title.replace(/\W+/g, '')}`;

  return (
    <div className="relative inline-flex items-center px-5 py-2.5 sm:px-6 sm:py-3">
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.fillStart} />
            <stop offset="100%" stopColor={palette.fillEnd} />
          </linearGradient>
        </defs>
        <path
          d="M8 6 L348 3 L358 14 L349 27 L357 42 L344 53 L12 52 L2 40 L9 27 L2 15 Z"
          fill={`url(#${gradId})`}
        />
      </svg>
      <div className={`relative z-10 flex items-center gap-2.5 ${palette.textClass}`}>
        {palette.icon}
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide uppercase leading-none">
          {title}
        </h2>
      </div>
    </div>
  );
});

export const LineSubheading = memo(function LineSubheading({
  label,
}: {
  label: string;
}) {
  return (
    <div className="flex items-center gap-3 mb-4 mt-2">
      <span className="w-4 h-1 rounded-full bg-[#38BDF8] shrink-0" aria-hidden="true" />
      <h3 className="font-display text-lg sm:text-xl font-bold tracking-wider uppercase text-slate-900 dark:text-slate-100 whitespace-nowrap">
        {label}
      </h3>
      <span
        className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9]/70 to-[#FF5A00]"
        aria-hidden="true"
      />
    </div>
  );
});

export const PriceBrushTag = memo(function PriceBrushTag({
  formattedPrice,
}: {
  formattedPrice: string;
}) {
  return (
    <div className="relative inline-flex items-center justify-center px-3.5 py-1.5 shrink-0">
      <svg
        viewBox="0 0 124 38"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M5 4 L118 2 L123 12 L119 26 L122 35 L7 36 L1 24 L5 13 Z"
          fill="#FF5A00"
        />
      </svg>
      <span className="relative z-10 text-sm sm:text-[15px] font-bold text-white tabular-nums whitespace-nowrap">
        {formattedPrice}
      </span>
    </div>
  );
});

export const BurgerNameDisplay = memo(function BurgerNameDisplay({
  name,
  styleType,
}: {
  name: string;
  styleType: BurgerNameStyle;
}) {
  if (styleType === 'r-gas' && name.startsWith('R-')) {
    const numPart = name.slice(2);
    return (
      <h4 className="font-display text-3xl sm:text-[34px] font-extrabold tracking-tight leading-none">
        <span className="text-[#0284C7] dark:text-[#38BDF8]">R-</span>
        <span className="text-[#EA580C] dark:text-[#FF5A00]">{numPart}</span>
      </h4>
    );
  }

  if (styleType === 'psi') {
    const [num, unit] = name.split(' ');
    return (
      <h4 className="font-display text-3xl sm:text-[34px] font-extrabold tracking-tight leading-none">
        <span className="text-[#EA580C] dark:text-[#FF5A00] tabular-nums">{num}</span>{' '}
        <span className="text-[#0284C7] dark:text-[#38BDF8]">{unit}</span>
      </h4>
    );
  }

  return (
    <h4 className="font-display text-3xl sm:text-[34px] font-extrabold tracking-tight leading-none bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#FF5A00] dark:from-[#38BDF8] dark:via-[#7DD3FC] dark:to-[#FF5A00] bg-clip-text text-transparent">
      {name}
    </h4>
  );
});

/**
 * Vector SVG Pressure Gauge (Manômetro) showing exact PRESSÃO X/5
 * Needle angle maps 1..5 cleanly across -72deg .. +72deg.
 */
export const PressureGauge = memo(function PressureGauge({
  pressure,
  burgerName,
}: {
  pressure: 1 | 2 | 3 | 4 | 5;
  burgerName: string;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const angleDeg = -72 + (pressure - 1) * 36;
  const gradId = `gauge-arc-${burgerName.replace(/\W+/g, '')}-${pressure}`;

  return (
    <div className="relative flex items-center gap-2">
      <div className="flex items-center gap-1.5">
        <svg
          viewBox="0 0 44 28"
          className="w-10 h-6 shrink-0"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#FF5A00" />
            </linearGradient>
          </defs>
          {/* Background track arc */}
          <path
            d="M 5 24 A 17 17 0 0 1 39 24"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Colored pressure arc */}
          <path
            d="M 5 24 A 17 17 0 0 1 39 24"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray="53.4"
            strokeDashoffset={53.4 - (53.4 * pressure) / 5}
          />
          {/* Needle rotated from pivot (22, 24) */}
          <g transform={`rotate(${angleDeg} 22 24)`}>
            <line
              x1="22"
              y1="24"
              x2="22"
              y2="9.5"
              stroke="#FF5A00"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
          <circle cx="22" cy="24" r="2.6" fill="#38BDF8" />
        </svg>
        <span className="text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
          PRESSÃO <strong className="text-slate-900 dark:text-white">{pressure}/5</strong>
        </span>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowInfo((prev) => !prev);
        }}
        onBlur={() => setShowInfo(false)}
        aria-label={`Entender escala de pressão ${pressure} de 5 do ${burgerName}`}
        aria-expanded={showInfo}
        className="w-6 h-6 rounded-full border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/5 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-[#38BDF8] hover:text-[#0284C7] dark:hover:text-[#38BDF8] transition-colors flex items-center justify-center shrink-0"
      >
        i
      </button>

      {showInfo && (
        <div
          role="tooltip"
          className="absolute bottom-full left-0 mb-2 z-30 w-60 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] p-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200 shadow-lg"
        >
          {PRESSURE_SCALE_GUIDE[pressure]}
        </div>
      )}
    </div>
  );
});
