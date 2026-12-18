import React from 'react';

export type GrooveOnLogoVariant = 'brand' | 'mono-dark' | 'mono-muted';

interface GrooveOnLogoProps {
  className?: string;
  size?: number;
  title?: string;
  variant?: GrooveOnLogoVariant;
}

const VARIANT_PALETTES: Record<GrooveOnLogoVariant, { pick: string; detail: string }> = {
  brand: { pick: '#1DB954', detail: '#000000' },
  'mono-dark': { pick: '#111111', detail: '#FFFFFF' },
  'mono-muted': { pick: '#383838', detail: '#121212' },
};

export function GrooveOnLogo({
  className = 'w-6 h-6',
  size,
  title,
  variant = 'brand',
}: GrooveOnLogoProps) {
  const palette = VARIANT_PALETTES[variant];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      width={size}
      height={size}
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path
        d="M 64 18 C 90 18, 106 27, 106 46 C 106 68, 75 110, 64 110 C 53 110, 22 68, 22 46 C 22 27, 38 18, 64 18 Z"
        fill={palette.pick}
      />
      <path
        d="M 37 56 C 41.5 39, 50.5 39, 55 56 C 59.5 73, 68.5 73, 73 56 C 77.5 39, 86.5 39, 91 56"
        stroke={palette.detail}
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <circle cx="64" cy="86" r="5.5" fill={palette.detail} />
    </svg>
  );
}
