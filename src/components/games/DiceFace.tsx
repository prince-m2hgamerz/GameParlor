"use client";

import React, { useId } from "react";
import { cx } from "@/components/design-system";

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[28, 26]],
  2: [[17, 15], [39, 37]],
  3: [[17, 15], [28, 26], [39, 37]],
  4: [[17, 15], [39, 15], [17, 37], [39, 37]],
  5: [[17, 15], [39, 15], [28, 26], [17, 37], [39, 37]],
  6: [[17, 13.5], [39, 13.5], [17, 26], [39, 26], [17, 38.5], [39, 38.5]],
};

export function DiceFace({
  value,
  rolling = false,
  size = 54,
  dark = false,
}: {
  value: number | null;
  rolling?: boolean;
  size?: number;
  dark?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const dots = value && PIPS[value] ? PIPS[value] : [];
  const bodyGrad = `dice-body-${uid}`;
  const bevelGrad = `dice-bevel-${uid}`;
  const shadowId = `dice-shadow-${uid}`;
  const pipGrad = `dice-pip-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      className={cx("shrink-0 overflow-visible select-none", rolling && "animate-dice-roll")}
      aria-label={value ? `Die showing ${value}` : "Die ready"}
    >
      <defs>
        <linearGradient id={bodyGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          {dark ? (
            <>
              <stop offset="0%" stopColor="#464642" />
              <stop offset="48%" stopColor="#222220" />
              <stop offset="100%" stopColor="#0f0f0e" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="52%" stopColor="#f6f4ec" />
              <stop offset="100%" stopColor="#dcd7c8" />
            </>
          )}
        </linearGradient>

        <linearGradient id={bevelGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          {dark ? (
            <>
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.55" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#9d9686" stopOpacity="0.35" />
            </>
          )}
        </linearGradient>

        <radialGradient id={pipGrad} cx="42%" cy="35%" r="65%">
          {dark ? (
            <>
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#ece9df" />
              <stop offset="100%" stopColor="#b8b3a6" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#2f2e2b" />
              <stop offset="70%" stopColor="#141413" />
              <stop offset="100%" stopColor="#000000" />
            </>
          )}
        </radialGradient>

        <filter id={shadowId} x="-15%" y="-15%" width="140%" height="145%">
          <feDropShadow dx="0" dy="3.5" stdDeviation="2.5" floodColor="#141413" floodOpacity="0.32" />
        </filter>
      </defs>

      {/* Grounded contact shadow */}
      <ellipse cx="28" cy="51.5" rx="20" ry="3.2" fill="#141413" fillOpacity="0.18" />

      {/* 3D Side extrusion */}
      <rect
        x="4"
        y="6.5"
        width="48"
        height="45"
        rx="10"
        fill={dark ? "#090908" : "#bdb7a6"}
        stroke={dark ? "#050505" : "#8b8577"}
        strokeWidth="1"
      />

      {/* Top main face */}
      <g filter={`url(#${shadowId})`}>
        <rect
          x="4"
          y="3"
          width="48"
          height="46"
          rx="10"
          fill={`url(#${bodyGrad})`}
          stroke={dark ? "#565650" : "#b9b3a3"}
          strokeWidth="1.2"
        />
      </g>

      {/* Inner beveled edge sheen */}
      <rect
        x="6.5"
        y="5.5"
        width="43"
        height="41"
        rx="8"
        fill="none"
        stroke={`url(#${bevelGrad})`}
        strokeWidth="1.6"
      />

      {/* Recessed concave pips */}
      {value ? (
        dots.map(([px, py], i) => {
          const isSingleRed = !dark && value === 1;
          return (
            <g key={i}>
              <circle
                cx={px}
                cy={py + 0.8}
                r={isSingleRed ? 5.6 : 4.2}
                fill={dark ? "#000000" : "#ffffff"}
                fillOpacity={dark ? 0.55 : 0.85}
              />
              <circle
                cx={px}
                cy={py}
                r={isSingleRed ? 5.3 : 4}
                fill={isSingleRed ? "#b94235" : `url(#${pipGrad})`}
              />
              {/* Tiny concave inner catchlight */}
              <circle
                cx={px - 1.1}
                cy={py + 1.1}
                r={isSingleRed ? 1.1 : 0.8}
                fill="#ffffff"
                fillOpacity={dark ? 0.35 : 0.2}
              />
            </g>
          );
        })
      ) : (
        <text
          x="28"
          y="32"
          textAnchor="middle"
          fontSize="18"
          fontWeight="600"
          fontFamily="monospace"
          fill={dark ? "#b0aea5" : "#87867f"}
        >
          ?
        </text>
      )}
    </svg>
  );
}
