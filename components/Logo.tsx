export interface LogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_DIMENSIONS: Record<NonNullable<LogoProps["size"]>, { width: number; height: number }> = {
  sm: { width: 108, height: 34 },
  md: { width: 132, height: 42 },
  lg: { width: 176, height: 56 },
};

export const HAGGLE_COLORS = {
  lightText: "#0F2A20",
  lightAccent: "#0B7A4F",
  darkBg: "#10241D",
  darkText: "#FFFFFF",
  darkAccent: "#6EF0B0",
} as const;

/**
 * Inline geometric SVG wordmark for "haggle" with accent double-g and
 * downward-sloping trendline ending in a dot. No external font or image file.
 */
export default function Logo({
  variant = "light",
  size = "md",
  className,
}: LogoProps) {
  const textColor =
    variant === "dark" ? HAGGLE_COLORS.darkText : HAGGLE_COLORS.lightText;
  const accentColor =
    variant === "dark" ? HAGGLE_COLORS.darkAccent : HAGGLE_COLORS.lightAccent;
  const { width, height } = SIZE_DIMENSIONS[size];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 180 58"
      width={width}
      height={height}
      role="img"
      aria-label="Haggle"
      className={className}
    >
      {/* h */}
      <path
        fill={textColor}
        d="M8 5h5.6v11.6c1.5-2.1 3.9-3.3 6.7-3.3 5 0 8.1 3.3 8.1 8.8V35h-5.6V22.9c0-3.1-1.6-5-4.3-5-2.9 0-4.9 2.1-4.9 5.3V35H8V5Z"
      />

      {/* a */}
      <path
        fill={textColor}
        fillRule="evenodd"
        clipRule="evenodd"
        d="M41.3 13.3c5.6 0 9.1 3 9.1 8.3V35h-5.2v-2.4c-1.4 1.8-3.6 2.9-6.4 2.9-4.3 0-7.2-2.6-7.2-6.3 0-3.9 3-6.2 8.1-6.6l5.3-.4v-.5c0-2.4-1.5-3.8-4.1-3.8-2.2 0-3.8.9-4.6 2.5l-4.6-2.1c1.5-3.1 4.9-5 9.6-5Zm3.7 12.9-4.3.3c-2.4.2-3.7 1-3.7 2.5 0 1.5 1.3 2.5 3.3 2.5 2.7 0 4.7-1.8 4.7-4.4v-.9Z"
      />

      {/* g (1st) */}
      <path
        fill={accentColor}
        fillRule="evenodd"
        clipRule="evenodd"
        d="M64.2 13.3c3 0 5.3 1.2 6.7 3.2v-2.7h5.4v20c0 6-3.9 9.7-10.3 9.7-4.4 0-7.8-1.5-9.8-4.2l4.2-2.9c1.2 1.6 3.1 2.5 5.4 2.5 3.3 0 5.1-1.7 5.1-4.8v-1.7c-1.4 1.8-3.7 2.9-6.7 2.9-5.7 0-9.8-4.5-9.8-11s4.1-11 9.8-11Zm1.3 4.8c-3.2 0-5.4 2.4-5.4 6.2s2.2 6.2 5.4 6.2 5.4-2.4 5.4-6.2-2.2-6.2-5.4-6.2Z"
      />

      {/* g (2nd) */}
      <path
        fill={accentColor}
        fillRule="evenodd"
        clipRule="evenodd"
        d="M90.4 13.3c3 0 5.3 1.2 6.7 3.2v-2.7h5.4v20c0 6-3.9 9.7-10.3 9.7-4.4 0-7.8-1.5-9.8-4.2l4.2-2.9c1.2 1.6 3.1 2.5 5.4 2.5 3.3 0 5.1-1.7 5.1-4.8v-1.7c-1.4 1.8-3.7 2.9-6.7 2.9-5.7 0-9.8-4.5-9.8-11s4.1-11 9.8-11Zm1.3 4.8c-3.2 0-5.4 2.4-5.4 6.2s2.2 6.2 5.4 6.2 5.4-2.4 5.4-6.2-2.2-6.2-5.4-6.2Z"
      />

      {/* l */}
      <rect x="108" y="5" width="5.6" height="30" rx="1" fill={textColor} />

      {/* e */}
      <path
        fill={textColor}
        fillRule="evenodd"
        clipRule="evenodd"
        d="M128.7 13.3c6.3 0 10.4 4.5 10.4 11.2v1.6h-15.4c.5 3.1 2.5 4.8 5.6 4.8 2.3 0 4-.9 5.1-2.5l4.2 2.7c-1.9 2.9-5.2 4.5-9.5 4.5-6.6 0-11.2-4.5-11.2-11.2s4.6-11.1 10.8-11.1Zm-4.9 8.7h9.8c-.4-2.6-2.1-4.2-4.8-4.2-2.6 0-4.4 1.5-5 4.2Z"
      />

      {/* Downward-sloping trendline underline ending in a round dot */}
      <polyline
        fill="none"
        stroke={accentColor}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points="11,47 50,48 80,50.5 108,51 137,53.5"
      />
      <circle cx="138" cy="53.5" r="3" fill={accentColor} />
    </svg>
  );
}
