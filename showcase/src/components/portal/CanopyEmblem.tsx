interface CanopyEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Orbital scan ring around a split leaf. Used as the CANOPY // GFW emblem.
 */
export default function CanopyEmblem({
  size = 28,
  className = "",
}: CanopyEmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="16"
        cy="16"
        r="14"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="0.9"
        strokeDasharray="2 2.4"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="14"
        ry="5.2"
        stroke="currentColor"
        strokeOpacity="0.38"
        strokeWidth="0.7"
        transform="rotate(-28 16 16)"
      />
      <path
        d="M10.6 20.2C10.9 13.2 15.1 9.3 22.2 9.1C22.4 16.1 18.8 20.5 12.1 21.1L10.6 20.2Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M11.4 20.2C13.2 16.2 16 13.4 20.1 11.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M15.1 16.7L14.8 14.5M17.4 14.8L19.6 14.7"
        stroke="currentColor"
        strokeOpacity="0.8"
        strokeWidth="0.8"
        strokeLinecap="round"
      />
      <circle cx="24.7" cy="8.3" r="1.6" fill="#38BDF8" />
      <circle cx="7.2" cy="23.2" r="1.1" fill="currentColor" />
    </svg>
  );
}
