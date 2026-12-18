/**
 * Global dry-media colored-pencil SVG filters & diagonal hatching defs (SD-003).
 * Mounted once at root layout; strictly referenced by decorative artwork only (never text/inputs).
 */
export function CPencilDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        <filter id="cp-grain-soft" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.92"
            numOctaves="2"
            seed="19"
            result="g"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="g"
            scale="1.15"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <filter id="cp-fill-tooth" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.65"
            numOctaves="2"
            seed="9"
            result="t"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="t"
            scale="1.05"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <pattern
          id="cp-hatch-light"
          width="6.5"
          height="6.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <line
            x1="0"
            y1="1.6"
            x2="6.5"
            y2="1.6"
            stroke="#ffffff"
            strokeOpacity="0.34"
            strokeWidth="1.15"
          />
          <line
            x1="0"
            y1="4.7"
            x2="6.5"
            y2="4.7"
            stroke="#6f5a46"
            strokeOpacity="0.11"
            strokeWidth="0.85"
            strokeDasharray="3.2 1.8"
          />
        </pattern>
      </defs>
    </svg>
  )
}
