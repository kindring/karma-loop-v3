import type { PencilAssetId, PencilStrokeVariant } from './v2Types'

/** Hidden dry-media colored-pencil SVG filters & diagonal hatch patterns (artwork only, never text). */
export function CPencilDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        {/* C1 stronger grain displacement (baseline) */}
        <filter id="cp-grain-c1" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" seed="13" result="g" />
          <feDisplacementMap in="SourceGraphic" in2="g" scale="1.85" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        {/* C2/C3 refined paper-tooth colored pencil edge (natural dry pigment, never blurry) */}
        <filter id="cp-grain-soft" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.92" numOctaves="2" seed="19" result="g" />
          <feDisplacementMap in="SourceGraphic" in2="g" scale="1.15" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        {/* Subtle colored-pencil fill paper tooth */}
        <filter id="cp-fill-tooth" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="2" seed="9" result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale="1.05" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        {/* Diagonal colored-pencil dry hatching */}
        <pattern
          id="cp-hatch-light"
          width="6.5"
          height="6.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <line x1="0" y1="1.6" x2="6.5" y2="1.6" stroke="#ffffff" strokeOpacity="0.34" strokeWidth="1.15" />
          <line x1="0" y1="4.7" x2="6.5" y2="4.7" stroke="#6f5a46" strokeOpacity="0.11" strokeWidth="0.85" strokeDasharray="3.2 1.8" />
        </pattern>

        {/* Warm shading hatch for C2/C3 depth without dark outlines */}
        <pattern
          id="cp-hatch-shade"
          width="5.5"
          height="5.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-35)"
        >
          <line x1="0" y1="2.2" x2="5.5" y2="2.2" stroke="#7d6248" strokeOpacity="0.16" strokeWidth="0.95" />
        </pattern>
      </defs>
    </svg>
  )
}

/** Harmonic pencil stroke colors per material (C1 uses uniform dark charcoal; C2/C3 use hue-matched deeper colored pencils). */
function paletteFor(variant: PencilStrokeVariant) {
  if (variant === 'C1') {
    return {
      filter: 'url(#cp-grain-c1)',
      fillFilter: 'url(#cp-grain-c1)',
      outerW: 2.1,
      innerW: 1.55,
      brown: '#463930',
      clay: '#463930',
      coral: '#463930',
      leaf: '#463930',
      blue: '#463930',
      gold: '#463930',
      plum: '#463930',
      innerBrown: '#463930',
      innerBlue: '#463930',
      innerCoral: '#463930',
      innerGold: '#463930',
      innerLeaf: '#463930',
    }
  }
  if (variant === 'C2') {
    return {
      filter: 'url(#cp-grain-soft)',
      fillFilter: 'url(#cp-fill-tooth)',
      outerW: 1.42,
      innerW: 1.0,
      brown: '#8a6f59',
      clay: '#a86747',
      coral: '#b8634d',
      leaf: '#558255',
      blue: '#5382a8',
      gold: '#b88332',
      plum: '#866da6',
      innerBrown: '#b39982',
      innerBlue: '#79a5c7',
      innerCoral: '#cf8470',
      innerGold: '#cf9e4c',
      innerLeaf: '#7ba577',
    }
  }
  // C3: weak/no outer outline, whisper-fine inner structural accents only
  return {
    filter: 'url(#cp-grain-soft)',
    fillFilter: 'url(#cp-fill-tooth)',
    outerW: 0.78,
    innerW: 0.85,
    brown: '#b69c84',
    clay: '#c58362',
    coral: '#cf7c65',
    leaf: '#6b9a67',
    blue: '#6d9ec4',
    gold: '#cc9742',
    plum: '#9d85bc',
    innerBrown: '#baa28c',
    innerBlue: '#7da8c9',
    innerCoral: '#d38772',
    innerGold: '#d2a252',
    innerLeaf: '#7ca878',
  }
}

/**
 * Shared 64×64 Living-Object Colored-Pencil Renderer.
 * Guarantees IDENTICAL object silhouette, composition, and fills across C1 / C2 / C3 so stroke differences are compared apples-to-apples!
 */
export function CPencilObject({
  asset,
  variant,
  size,
  className = '',
  label,
}: {
  asset: PencilAssetId
  variant: PencilStrokeVariant
  size?: number
  className?: string
  label?: string
}) {
  const p = paletteFor(variant)
  const isC1 = variant === 'C1'
  const isC2 = variant === 'C2'
  const isC3 = variant === 'C3'

  const renderAsset = () => {
    switch (asset) {
      /* 1. 书本 — 晨读与热茶 */
      case 'reading':
        return (
          <g>
            {/* Soft sunlit colored-pencil backdrop */}
            <g filter={p.fillFilter}>
              <ellipse cx="32" cy="37" rx="23.5" ry="18.5" fill="#ffecba" />
              <ellipse cx="32" cy="37" rx="23.5" ry="18.5" fill="url(#cp-hatch-light)" />
            </g>

            {/* Book fills with slight organic color bleed on C2/C3 */}
            <g filter={p.fillFilter}>
              {/* Book warm cover under-shadow */}
              <path
                d="M10.2 46.8c7-3 15-2.6 21.8 2 6.8-4.6 14.8-5 21.8-2v2.4c-7-2.8-15-2.4-21.8 2-6.8-4.4-14.8-4.8-21.8-2v-2.4Z"
                fill="#dfb98d"
              />
              <path
                d="M10.5 25c7-3.4 15-3 21.5 2.2v21.5c-6.5-4.3-14.5-4.7-21.5-1.8V25Z"
                fill="#fffdf8"
              />
              <path
                d="M32 27.2c6.5-5.2 14.5-5.6 21.5-2.2v21.9c-7-2.9-15-2.5-21.5 1.8V27.2Z"
                fill="#ffe5c2"
                transform={isC1 ? undefined : 'translate(0.7 0.5)'}
              />
              <path
                d="M32 27.2c6.5-5.2 14.5-5.6 21.5-2.2v21.9c-7-2.9-15-2.5-21.5 1.8V27.2Z"
                fill="url(#cp-hatch-light)"
              />
              {/* Soft spine crease shading for C2/C3 volume */}
              {!isC1 && (
                <path d="M29.8 26.8h4.4v21.4h-4.4z" fill="#e8c79e" opacity="0.45" />
              )}
              {/* Coral bookmark */}
              <path d="M40 23.2v14.2l3.6-2.8 3.6 2.8V23.2Z" fill="#f7967d" />
              <path d="M40 23.2v14.2l3.6-2.8 3.6 2.8V23.2Z" fill="url(#cp-hatch-light)" />
            </g>

            {/* Green teacup perched top-left */}
            <g filter={p.fillFilter}>
              <path d="M15.8 14h10.4v6.2a5.2 5.2 0 0 1-10.4 0V14Z" fill="#92cc82" />
              <path d="M15.8 14h10.4v6.2a5.2 5.2 0 0 1-10.4 0V14Z" fill="url(#cp-hatch-light)" />
              {!isC1 && (
                <path d="M22.2 14h4v6a5 5 0 0 1-4.5 5c1.2-1.8 1-6.5.5-11Z" fill="#72ad68" opacity="0.4" />
              )}
            </g>

            {/* Teacup strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              {isC1 && (
                <path d="M16 14h10v6a5 5 0 0 1-10 0v-6Z" stroke={p.leaf} strokeWidth={p.outerW} />
              )}
              {isC2 && (
                <>
                  <path d="M16 14.2v5.8a5 5 0 0 0 10 0v-4.2" stroke={p.leaf} strokeWidth={p.outerW} />
                  <path d="M16.4 14h8.6" stroke={p.innerLeaf} strokeWidth={p.innerW} />
                </>
              )}
              {isC3 && (
                <path d="M17.2 21.5a4.5 4.5 0 0 0 8.2-1" stroke={p.innerLeaf} strokeWidth={p.innerW} />
              )}
              <path d="M26 15.6c2.2 0 3 1.1 3 2.4s-1 2.4-3 2.4" stroke={p.leaf} strokeWidth={isC1 ? 1.7 : 1.25} />
              <path d="M19 10.6c-.7-1.3.7-2.2 0-3.3M23 10.6c-.7-1.3.7-2.2 0-3.3" stroke={isC1 ? '#e39a6f' : '#d68f64'} strokeWidth={isC1 ? 1.6 : 1.25} />
            </g>

            {/* Book strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              {isC1 && (
                <>
                  <path
                    d="M32 27.2c-6.5-4.8-14-5.2-21-2.2v21.9c7-3 14.5-2.6 21 1.8 6.5-4.4 14-4.8 21-1.8V25c-7-3-14.5-2.6-21 2.2Z"
                    stroke={p.brown}
                    strokeWidth={p.outerW}
                  />
                  <path d="M32 27.2v21.5" stroke={p.brown} strokeWidth={p.outerW} />
                  <path d="M40 23.8v13.5l3.5-2.7 3.5 2.7V23.4" stroke={p.coral} strokeWidth={1.65} />
                </>
              )}
              {isC2 && (
                <>
                  {/* Broken sunlit top edge + gentle harmonic brown outer contour */}
                  <path d="M11 26.2v20.7c7-3 14.5-2.6 21 1.8 6.5-4.4 14-4.8 21-1.8V25.5" stroke={p.brown} strokeWidth={p.outerW} />
                  <path d="M11.6 24.8c5.8-2.5 12-2.8 18 0.5" stroke={p.brown} strokeWidth={1.25} />
                  <path d="M34 25.8c4.8-3 10.5-3.6 16.5-1.8" stroke={p.brown} strokeWidth={1.25} />
                  <path d="M32 27.6v20.8" stroke={p.innerBrown} strokeWidth={p.innerW} />
                  <path d="M40 24.5v12.8l3.6-2.7 3.6 2.7V24.2" stroke={p.coral} strokeWidth={1.2} />
                </>
              )}
              {isC3 && (
                <>
                  <path d="M12 46.5c6.5-2.6 13.5-2.2 20 2 6.5-4.2 13.5-4.6 20-2" stroke={p.innerBrown} strokeWidth={1.0} />
                  <path d="M32 28.5v19.5" stroke={p.innerBrown} strokeWidth={0.9} />
                </>
              )}
              {/* Inner page writing lines (always lighter & thinner than outer contour in C2/C3) */}
              <path
                d="M15.5 32.4c4-.9 8-.7 11.2.6M15.5 38.2c4-.9 8-.7 11.2.6M36.5 40.6c3.5-.9 7.2-.9 10.5 0"
                stroke={p.innerBrown}
                strokeWidth={p.innerW}
                opacity={isC1 ? '0.68' : '0.82'}
              />
            </g>
          </g>
        )

      /* 2. 水杯 — 柠檬薄荷水杯 */
      case 'water':
        return (
          <g>
            <g filter={p.fillFilter}>
              <ellipse cx="32" cy="35" rx="22.5" ry="19.5" fill="#d2ebfd" />
              <ellipse cx="32" cy="35" rx="22.5" ry="19.5" fill="url(#cp-hatch-light)" />
            </g>

            {/* Glass body + sky-blue water + lemon slice */}
            <path d="M19 20h26l-3 31c-.4 2.5-2 4-4.5 4h-11c-2.5 0-4.1-1.5-4.5-4L19 20Z" fill="#ffffff" />
            <g filter={p.fillFilter}>
              <path
                d="M20.4 31c5 2.4 18.2-2.2 23.2 0l-1.9 20.2c-.3 2-1.8 3.2-3.8 3.2h-11.8c-2 0-3.5-1.2-3.8-3.2L20.4 31Z"
                fill="#83c4f5"
                transform={isC1 ? undefined : 'translate(0.5 0.4)'}
              />
              <path
                d="M20.4 31c5 2.4 18.2-2.2 23.2 0l-1.9 20.2c-.3 2-1.8 3.2-3.8 3.2h-11.8c-2 0-3.5-1.2-3.8-3.2L20.4 31Z"
                fill="url(#cp-hatch-light)"
              />
              {!isC1 && (
                <path
                  d="M22.2 48.5h19.6l-.5 3c-.3 1.8-1.6 2.8-3.4 2.8H26.1c-1.8 0-3.1-1-3.4-2.8l-.5-3Z"
                  fill="#66a7dc"
                  opacity="0.38"
                />
              )}
              <circle cx="37.5" cy="38.2" r="6.3" fill="#ffd45e" />
              <circle cx="37.5" cy="38.2" r="3.9" fill="#fff4c9" />
              {/* Mint leaves */}
              <path d="M24 20c-2-6.5 2-11.5 8.2-12 0 6-3.6 10.5-8.2 12Z" fill="#8cc97c" />
              <path d="M25.5 20.5c3-4.5 7.5-6.5 11.6-5-2 4.5-6.6 6.5-11.6 5Z" fill="#b3de9e" />
              {/* Droplet */}
              <path d="M50 14s3.6 4.2 3.6 6.6a3.6 3.6 0 1 1-7.2 0C46.4 18.2 50 14 50 14Z" fill="#83c4f5" />
            </g>

            {/* Strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              {isC1 && (
                <>
                  <path d="M18.5 20h27l-3.1 30.8c-.4 2.5-2 4.2-4.6 4.2H26.2c-2.6 0-4.2-1.7-4.6-4.2L18.5 20Z" stroke={p.blue} strokeWidth={p.outerW} />
                  <path d="M24 20c-2-6.5 2-11.5 8-12 0 6-3.5 10.5-8 12ZM25.5 20.5c3-4.5 7.5-6.5 11.5-5-2 4.5-6.5 6.5-11.5 5Z" stroke={p.leaf} strokeWidth={1.75} />
                  <path d="M50 14s3.5 4.2 3.5 6.6a3.5 3.5 0 1 1-7 0C46.5 18.2 50 14 50 14Z" stroke={p.blue} strokeWidth={1.6} />
                </>
              )}
              {isC2 && (
                <>
                  {/* Soft slate-blue glass rim & sides, gently broken on sunny right rim */}
                  <path d="M18.8 20.4l2.9 30.2c.4 2.5 2 4.2 4.5 4.2h11.6c2.5 0 4.1-1.7 4.5-4.2l2.6-26.2" stroke={p.blue} strokeWidth={p.outerW} />
                  <path d="M19 20h15.5" stroke={p.innerBlue} strokeWidth={1.15} />
                  <path d="M24.2 19.6c-1.8-6 1.8-10.8 7.6-11.5" stroke={p.leaf} strokeWidth={1.25} />
                  <path d="M26 20c2.8-4 7-5.8 10.8-4.6" stroke={p.innerLeaf} strokeWidth={1.1} />
                  <path d="M47 21.2a3.3 3.3 0 0 0 6.2 0" stroke={p.blue} strokeWidth={1.15} />
                </>
              )}
              {isC3 && (
                <>
                  <path d="M19.5 20.5h25M21.8 51c.5 2.2 2 3.6 4.4 3.6h11.6c2.4 0 3.9-1.4 4.4-3.6" stroke={p.innerBlue} strokeWidth={0.95} />
                  <path d="M24.8 18.8c1.5-3.8 3.6-6.8 6.2-8.8" stroke={p.innerLeaf} strokeWidth={0.9} />
                </>
              )}
              {/* Water surface ripple + glass shine */}
              <path d="M21 31.2c5.5 2.2 16.5-2.2 22 0" stroke={p.innerBlue} strokeWidth={p.innerW} />
              <path d="M24.5 26l1 14.5" stroke="#ffffff" strokeWidth="2.1" opacity="0.88" />
              <circle cx="29" cy="44" r="1.5" fill="#ffffff" />
              <circle cx="33" cy="48" r="1.1" fill="#ffffff" />
            </g>
          </g>
        )

      /* 3. 鞋子 — 晴天帆布鞋 */
      case 'walk':
        return (
          <g>
            <g filter={p.fillFilter}>
              <ellipse cx="32" cy="36" rx="23.5" ry="18.5" fill="#d9eeca" />
              <ellipse cx="32" cy="36" rx="23.5" ry="18.5" fill="url(#cp-hatch-light)" />
              {/* Tiny sun */}
              <circle cx="48" cy="17" r="6" fill="#ffd662" />
            </g>

            {/* Sneaker fills */}
            <g filter={p.fillFilter}>
              <path
                d="M12.8 38.2c1-8.2 5-15 11.2-16 4 4.2 8 6.2 14.2 7.2 6.2 1 11.2 4 12.2 9.2v4.8H12.8v-5.2Z"
                fill="#ffaa8b"
                transform={isC1 ? undefined : 'translate(0.5 -0.4)'}
              />
              <path
                d="M12.8 38.2c1-8.2 5-15 11.2-16 4 4.2 8 6.2 14.2 7.2 6.2 1 11.2 4 12.2 9.2v4.8H12.8v-5.2Z"
                fill="url(#cp-hatch-light)"
              />
              {/* Soft coral-terracotta heel shadow for C2/C3 */}
              {!isC1 && (
                <path d="M13 36.5c1-5 3.5-10 7-12.5 1 6 .5 13 .5 18.5H13v-6Z" fill="#e8896b" opacity="0.35" />
              )}
              {/* Cream sole & toe cap */}
              <path d="M12 43h39v5.2a2.5 2.5 0 0 1-2.5 2.5h-34A2.5 2.5 0 0 1 12 48.2V43Z" fill="#fffdf7" />
              {!isC1 && (
                <path d="M12.5 47.2h38v1a2.4 2.4 0 0 1-2.4 2.4H14.9a2.4 2.4 0 0 1-2.4-2.4v-1Z" fill="#e7d9c4" opacity="0.7" />
              )}
              <path d="M40 31.5c5 1 9 4.5 10 11.5h-9c-.5-5 0-8.5-1-11.5Z" fill="#fff4d6" />
            </g>

            {/* Strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              <path d="M12 19c4-3 8-2 10 0" stroke="#7fb974" strokeWidth={isC1 ? 2 : 1.5} />
              {isC1 && (
                <>
                  <circle cx="48" cy="17" r="6" stroke={p.gold} strokeWidth={1.6} />
                  <path d="M13 43v-4.5c1-8 5-14.5 11-16 3.8 4.2 8 6.2 14.5 7.2 6.2 1 11 4.2 11.5 9.8V43" stroke={p.coral} strokeWidth={p.outerW} />
                  <path d="M11.8 43h39.4v4.8a2.6 2.6 0 0 1-2.6 2.6H14.4a2.6 2.6 0 0 1-2.6-2.6V43Z" stroke={p.brown} strokeWidth={p.outerW} />
                </>
              )}
              {isC2 && (
                <>
                  {/* Harmonic warm terracotta upper + warm tan sole, softly open at toe light */}
                  <path d="M13 42.5v-4c1-7.8 4.8-14.2 10.8-15.8 3.8 4.2 8 6.2 14.4 7.2 5.4.9 9.8 3.5 11.2 8" stroke={p.coral} strokeWidth={p.outerW} />
                  <path d="M12.2 43h38.6v4.6a2.6 2.6 0 0 1-2.6 2.6H14.8a2.6 2.6 0 0 1-2.6-2.6v-2.2" stroke={p.brown} strokeWidth={1.32} />
                  <path d="M44 13a6 6 0 0 1 8.8 6.5" stroke={p.gold} strokeWidth={1.15} />
                </>
              )}
              {isC3 && (
                <>
                  <path d="M13 43h37.5M14.5 50.2h34" stroke={p.innerBrown} strokeWidth={0.95} />
                </>
              )}
              {/* Shoelaces (always crisp & lighter in C2/C3) */}
              <path d="M27.5 26.8l3.8-2M31 30.2l3.8-1.9M34.5 33.6l3.6-1.5" stroke={isC1 ? p.coral : '#fff8ee'} strokeWidth={isC1 ? 1.65 : 1.7} />
              {!isC1 && (
                <path d="M27.5 26.8l3.8-2M31 30.2l3.8-1.9M34.5 33.6l3.6-1.5" stroke={p.innerCoral} strokeWidth="0.95" />
              )}
            </g>
          </g>
        )

      /* 4. 台灯 — 暖灯与弯月 */
      case 'sleep':
        return (
          <g>
            <g filter={p.fillFilter}>
              <ellipse cx="32" cy="35" rx="22.5" ry="19.5" fill="#e5dbf7" />
              <ellipse cx="32" cy="35" rx="22.5" ry="19.5" fill="url(#cp-hatch-light)" />
            </g>

            {/* Warm lamp light cone */}
            <path d="M19 34h26l6 15H13l6-15Z" fill="#fff1bc" opacity="0.72" />

            {/* Moon + Shade + Terracotta Base */}
            <g filter={p.fillFilter}>
              <path d="M46.5 11.5a7.5 7.5 0 1 0 6.5 11 6.5 6.5 0 0 1-6.5-11Z" fill="#ffd662" />
              <path
                d="M21 19h22l5 15H16l5-15Z"
                fill="#ffd676"
                transform={isC1 ? undefined : 'translate(-0.4 0.3)'}
              />
              <path d="M21 19h22l5 15H16l5-15Z" fill="url(#cp-hatch-light)" />
              {!isC1 && (
                <path d="M37 19h6l5 15h-7.5L37 19Z" fill="#efb555" opacity="0.34" />
              )}
              <path d="M24 47c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5v3.5H24V47Z" fill="#e09467" />
              <path d="M24 47c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5v3.5H24V47Z" fill="url(#cp-hatch-light)" />
            </g>

            {/* Strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              {isC1 && (
                <>
                  <path d="M46.5 11.5a7.5 7.5 0 1 0 6.5 11 6.5 6.5 0 0 1-6.5-11Z" stroke={p.gold} strokeWidth={1.7} />
                  <path d="M21 19h22l5 15H16l5-15Z" stroke={p.gold} strokeWidth={p.outerW} />
                  <path d="M32 34v8.5" stroke={p.clay} strokeWidth={p.outerW} />
                  <path d="M24 47c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5v3.5H24V47Z" stroke={p.clay} strokeWidth={p.outerW} />
                </>
              )}
              {isC2 && (
                <>
                  <path d="M46.5 12a7.2 7.2 0 1 0 6.2 10.4" stroke={p.gold} strokeWidth={1.2} />
                  {/* Warm honey-ochre lampshade contour, softly broken at top highlight */}
                  <path d="M21 19.4L16.2 34h31.6L43 19.4" stroke={p.gold} strokeWidth={p.outerW} />
                  <path d="M22.5 19h17" stroke={p.innerGold} strokeWidth={p.innerW} />
                  <path d="M32 34.4v8.1" stroke={p.clay} strokeWidth={1.45} />
                  <path d="M24.2 47.2c0-2.8 3.4-4.3 7.8-4.3s7.8 1.5 7.8 4.3v3.2H24.2v-2.2" stroke={p.clay} strokeWidth={1.35} />
                </>
              )}
              {isC3 && (
                <>
                  <path d="M17 34h30" stroke={p.innerGold} strokeWidth={0.95} />
                  <path d="M32 34.4v8.1" stroke={p.clay} strokeWidth={1.4} />
                  <path d="M24.8 50.3h14.4" stroke={p.clay} strokeWidth={0.95} />
                </>
              )}
              {/* Pull chain & sparkle */}
              <path d="M37 34v5.5" stroke={p.innerGold} strokeWidth={isC1 ? 1.5 : 1.05} />
              <circle cx="37" cy="40.5" r="1.5" fill="#ffad8f" stroke={p.coral} strokeWidth={isC1 ? 1.4 : 0.95} />
              <path d="M14 15v4m-2-2h4" stroke={p.plum} strokeWidth={isC1 ? 1.7 : 1.3} />
            </g>
          </g>
        )

      /* 5. 植物 — 窗台迷迭香盆栽 */
      case 'plant':
        return (
          <g>
            <g filter={p.fillFilter}>
              <ellipse cx="32" cy="35" rx="22.5" ry="19.5" fill="#e2f2d3" />
              <ellipse cx="32" cy="35" rx="22.5" ry="19.5" fill="url(#cp-hatch-light)" />
            </g>

            {/* Terracotta pot + two layered botanical leaves */}
            <g filter={p.fillFilter}>
              <path d="M16 30h32l-1.5 4.2H17.5L16 30Z" fill="#e8a47b" />
              <path
                d="M18.5 34.2h27l-3 15.8c-.5 2-2 3-4.2 3H25.7c-2.2 0-3.7-1-4.2-3l-3-15.8Z"
                fill="#df956a"
                transform={isC1 ? undefined : 'translate(0.4 0.3)'}
              />
              <path d="M18.5 34.2h27l-3 15.8c-.5 2-2 3-4.2 3H25.7c-2.2 0-3.7-1-4.2-3l-3-15.8Z" fill="url(#cp-hatch-light)" />
              {!isC1 && (
                <path d="M18.5 34.2h27l-.7 3.4H19.2l-.7-3.4Z" fill="#be754d" opacity="0.34" />
              )}

              {/* Lush green leaves */}
              <path d="M32 30c-9.5-1.2-15.5-7.2-14.2-14.5 8.2.2 13.2 5.4 14.2 14.5Z" fill="#8cc97d" />
              <path d="M32 30c-9.5-1.2-15.5-7.2-14.2-14.5 8.2.2 13.2 5.4 14.2 14.5Z" fill="url(#cp-hatch-light)" />
              <path
                d="M32 27.5c1.5-9.2 7.5-15 15.8-14.5-1 8.5-6.6 14-15.8 14.5Z"
                fill="#b1de9a"
                transform={isC1 ? undefined : 'translate(0.5 -0.4)'}
              />
              <path d="M32 27.5c1.5-9.2 7.5-15 15.8-14.5-1 8.5-6.6 14-15.8 14.5Z" fill="url(#cp-hatch-light)" />
            </g>

            {/* Strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              {isC1 && (
                <>
                  <path d="M15.5 30h33l-1.5 4.2H17L15.5 30Z" stroke={p.clay} strokeWidth={p.outerW} />
                  <path d="M18.5 34.2l3 15.8c.5 2 2 3 4.2 3h12.6c2.2 0 3.7-1 4.2-3l3-15.8" stroke={p.clay} strokeWidth={p.outerW} />
                  <path d="M32 30V15" stroke={p.leaf} strokeWidth={p.outerW} />
                  <path d="M32 29.5c-9-1-14.8-6.8-13.8-13.8 7.8.2 12.8 5 13.8 13.8Z" stroke={p.leaf} strokeWidth={p.outerW} />
                  <path d="M32 27c1.5-8.8 7.2-14.2 15-13.8-1 8-6.2 13.2-15 13.8Z" stroke={p.leaf} strokeWidth={p.outerW} />
                </>
              )}
              {isC2 && (
                <>
                  <path d="M16.2 30.2h31.2l-1.3 3.8H17.5" stroke={p.clay} strokeWidth={1.32} />
                  <path d="M18.8 34.6l2.8 15.2c.5 2 2 3 4.2 3h12.4c2.2 0 3.7-1 4.2-3l2.6-13.8" stroke={p.clay} strokeWidth={p.outerW} />
                  <path d="M32 30V16" stroke={p.leaf} strokeWidth={1.4} />
                  <path d="M31.6 29.2c-8.6-1-14.2-6.6-13.4-13.4 6 .2 10.4 3.4 12.4 9" stroke={p.leaf} strokeWidth={1.35} />
                  <path d="M32.4 26.8c1.5-8.4 6.8-13.8 14.4-13.4-1 7-5 11.8-12 13" stroke={p.leaf} strokeWidth={1.35} />
                  {/* Delicate leaf veins */}
                  <path d="M22.5 20.5c3.2 2 5.6 4.4 8 7.5M42 18.2c-3.5 2-6.2 4.5-8.8 7.6" stroke={p.innerLeaf} strokeWidth={p.innerW} />
                </>
              )}
              {isC3 && (
                <>
                  <path d="M32 30V16.5" stroke={p.leaf} strokeWidth={1.2} />
                  <path d="M22.5 20.5c3.2 2 5.6 4.4 8 7.5M42 18.2c-3.5 2-6.2 4.5-8.8 7.6" stroke={p.innerLeaf} strokeWidth={0.9} />
                  <path d="M19 34.4h26" stroke={p.clay} strokeWidth={0.95} />
                </>
              )}
            </g>
          </g>
        )

      /* 6. 太阳 — 晨光与微云 */
      case 'sun':
        return (
          <g>
            {/* Soft warm halo */}
            <g filter={p.fillFilter}>
              <circle cx="30" cy="30" r="22" fill="#fff4cf" opacity="0.82" />
              <circle cx="30" cy="30" r="14.5" fill="#ffd55f" />
              <circle cx="30" cy="30" r="14.5" fill="url(#cp-hatch-light)" />
              {!isC1 && (
                <path d="M22 39a14.5 14.5 0 0 0 21-15 13 13 0 0 1-21 15Z" fill="#f3ad52" opacity="0.35" />
              )}
              {/* Soft drifting sky cloud */}
              <path
                d="M27 42a6.8 6.8 0 0 1 12.8-2.6 5.8 5.8 0 0 1 9.4 5 5.2 5.2 0 0 1-1.6 9.6H28a6 6 0 0 1-1-12Z"
                fill="#d4ecfd"
                transform={isC1 ? undefined : 'translate(0.5 0.4)'}
              />
              <path
                d="M27 42a6.8 6.8 0 0 1 12.8-2.6 5.8 5.8 0 0 1 9.4 5 5.2 5.2 0 0 1-1.6 9.6H28a6 6 0 0 1-1-12Z"
                fill="url(#cp-hatch-light)"
              />
            </g>

            {/* Rays + sun/cloud strokes */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
              <g stroke={isC1 ? '#e39a6f' : '#e6a34c'} strokeWidth={isC1 ? 2.1 : 1.75}>
                <path d="M30 8.5v4.2M14.5 14.5l3 3M8.5 30h4.2M14.5 45.5l3-3M45.5 14.5l-3 3M51.5 30h-4.2" />
              </g>
              {isC1 && (
                <>
                  <circle cx="30" cy="30" r="14.5" stroke={p.gold} strokeWidth={p.outerW} />
                  <path
                    d="M27 42a6.8 6.8 0 0 1 12.8-2.6 5.8 5.8 0 0 1 9.4 5 5.2 5.2 0 0 1-1.6 9.6H28a6 6 0 0 1-1-12Z"
                    stroke={p.blue}
                    strokeWidth={p.outerW}
                  />
                </>
              )}
              {isC2 && (
                <>
                  {/* Open sunlit top-left, warm ochre arc on lower-right */}
                  <path d="M17.2 23.5a14.5 14.5 0 0 1 23.5-4.2M43.8 34.5a14.5 14.5 0 0 1-19 8.8" stroke={p.gold} strokeWidth={1.35} />
                  <path
                    d="M27.2 42a6.8 6.8 0 0 1 12.5-2.6 5.8 5.8 0 0 1 9.3 5 5.2 5.2 0 0 1-1.6 9.6H28.8"
                    stroke={p.blue}
                    strokeWidth={1.3}
                  />
                </>
              )}
              {isC3 && (
                <>
                  <path d="M29.5 53.5h17" stroke={p.innerBlue} strokeWidth={0.95} />
                </>
              )}
            </g>
          </g>
        )
    }
  }

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
    >
      {renderAsset()}
    </svg>
  )
}

/** Status Stamp across C1 (heavy charcoal) / C2 (soft harmonic ochre-terracotta pencil) / C3 (soft rimless painted star seal). */
export function CPencilStamp({
  variant,
  text = '已完成',
  size,
  className = '',
}: {
  variant: PencilStrokeVariant
  text?: string
  size?: number
  className?: string
}) {
  const isC1 = variant === 'C1'
  const isC2 = variant === 'C2'
  const isC3 = variant === 'C3'
  const filterId = isC1 ? 'url(#cp-grain-c1)' : 'url(#cp-grain-soft)'

  return (
    <svg
      viewBox="0 0 88 88"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g transform="rotate(-7 44 44)" filter={filterId}>
        <circle cx="44" cy="44" r="33" fill="#fff0be" />
        <circle cx="44" cy="44" r="33" fill="url(#cp-hatch-light)" />

        {isC1 && (
          <>
            <circle cx="44" cy="44" r="33" fill="none" stroke="#463930" strokeWidth="2.5" />
            <circle cx="44" cy="44" r="28" fill="none" stroke="#463930" strokeWidth="1.4" strokeDasharray="5 3" opacity="0.72" />
            <path
              d="M44 19l4.8 10 11 1.4-8 7.5 2 10.8L44 43.4 34.2 48.7l2-10.8-8-7.5 11-1.4Z"
              fill="#ffd662"
              stroke="#463930"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <text x="44" y="65" textAnchor="middle" fill="#463930" fontSize="10.5" fontWeight="800" letterSpacing="1.3">
              {text}
            </text>
          </>
        )}

        {isC2 && (
          <>
            {/* Soft warm terracotta-ochre outer pencil ring with gentle organic break */}
            <circle cx="44" cy="44" r="32.5" fill="none" stroke="#d4895d" strokeWidth="1.8" strokeDasharray="88 8 92 10" strokeLinecap="round" />
            <circle cx="44" cy="44" r="27.8" fill="none" stroke="#cfa15d" strokeWidth="1.05" strokeDasharray="4 3.5" />
            <path
              d="M44 19.5l4.6 9.8 10.6 1.4-7.8 7.3 1.9 10.4L44 43.3l-9.3 5.1 1.9-10.4-7.8-7.3 10.6-1.4Z"
              fill="#ffd45e"
              stroke="#bd8336"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <text x="44" y="65" textAnchor="middle" fill="#9a6439" fontSize="10.5" fontWeight="700" letterSpacing="1.3">
              {text}
            </text>
          </>
        )}

        {isC3 && (
          <>
            {/* Whisper-soft rimless painted seal: soft outer blush-ochre halo + shaded star */}
            <circle cx="44" cy="44" r="31" fill="none" stroke="#e4b27c" strokeWidth="0.95" strokeDasharray="10 5" opacity="0.8" />
            <path
              d="M44 19.5l4.6 9.8 10.6 1.4-7.8 7.3 1.9 10.4L44 43.3l-9.3 5.1 1.9-10.4-7.8-7.3 10.6-1.4Z"
              fill="#ffcf54"
            />
            <path
              d="M44 19.5l4.6 9.8 10.6 1.4-7.8 7.3 1.9 10.4L44 43.3Z"
              fill="#f0a943"
              opacity="0.28"
            />
            <text x="44" y="65" textAnchor="middle" fill="#a06a3f" fontSize="10.5" fontWeight="700" letterSpacing="1.3">
              {text}
            </text>
          </>
        )}
      </g>
    </svg>
  )
}

/**
 * B's Natural Living Morning Windowsill Scene (sunbeam + ceramic tea mug + potted rosemary)
 * rendered in C1 / C2 / C3 colored-pencil craft!
 */
export function CPencilMorningScene({
  variant,
  className = 'h-16 w-28 sm:h-20 sm:w-36',
}: {
  variant: PencilStrokeVariant
  className?: string
}) {
  const p = paletteFor(variant)
  const isC1 = variant === 'C1'
  const isC2 = variant === 'C2'

  return (
    <svg viewBox="0 0 144 86" className={className} aria-hidden="true" focusable="false">
      <g filter={p.fillFilter}>
        {/* Sunlit window trapezoid beam */}
        <path d="M18 12h48l22 60H10L18 12Z" fill="#fff4cb" opacity="0.72" />
        <path d="M18 12h48l22 60H10L18 12Z" fill="url(#cp-hatch-light)" opacity="0.6" />
        {/* Warm sun */}
        <circle cx="34" cy="24" r="10.5" fill="#ffd55f" />
        <circle cx="34" cy="24" r="10.5" fill="url(#cp-hatch-light)" />
        {/* Ceramic sky-blue tea mug */}
        <path d="M36 48h20v16a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8V48Z" fill="#8dc9f5" />
        <path d="M36 48h20v16a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8V48Z" fill="url(#cp-hatch-light)" />
        {/* Terracotta rosemary pot */}
        <path d="M80 48h28l-4 24H84l-4-24Z" fill="#e1976b" />
        <path d="M80 48h28l-4 24H84l-4-24Z" fill="url(#cp-hatch-light)" />
        {/* Sunlit botanical leaves */}
        <path d="M94 47c-12-2-19-10-18-19 11 0 17 7 18 19Z" fill="#89c87c" />
        <path d="M94 44c2-12 9-20 20-19-1 11-8 18-20 19Z" fill="#b0de99" />
        <path d="M94 36c-5-8-4-16 1-21 5 6 5 14-1 21Z" fill="#75b66e" />
      </g>

      <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter={p.filter}>
        {/* Windowsill base line */}
        <path d="M12 72h120" stroke={p.innerBrown} strokeWidth={isC1 ? 1.8 : 1.15} opacity="0.7" />
        {/* Mug harmonic blue strokes */}
        {(isC1 || isC2) && (
          <>
            <path d="M36 48.5v15.5a8 8 0 0 0 8 8h4a8 8 0 0 0 8-8V48.5" stroke={p.blue} strokeWidth={isC1 ? 1.9 : 1.3} />
            <path d="M36.5 48h19" stroke={p.innerBlue} strokeWidth={isC1 ? 1.6 : 1.0} />
          </>
        )}
        <path d="M56 52c4.5 0 6 2.2 6 5s-1.8 5-6 5" stroke={p.blue} strokeWidth={isC1 ? 1.8 : 1.25} />
        <path d="M43 42c-1.4-2.4 1.4-3.8 0-6.2M50 41c-1.4-2.4 1.4-3.8 0-6.2" stroke="#d89266" strokeWidth={isC1 ? 1.5 : 1.2} />
        {/* Pot terracotta strokes */}
        {(isC1 || isC2) && (
          <>
            <path d="M78.5 46h31l-1.3 3.8H79.8" stroke={p.clay} strokeWidth={isC1 ? 1.9 : 1.25} />
            <path d="M81 49.8l3.5 22h19l3.2-20.5" stroke={p.clay} strokeWidth={isC1 ? 1.9 : 1.3} />
          </>
        )}
        {/* Stem & leaf veins */}
        <path d="M94 46V21" stroke={p.leaf} strokeWidth={isC1 ? 1.9 : 1.25} />
        {isC1 && (
          <>
            <path d="M94 44c-11-2-17.5-9-16.5-17.5 10 0 15.5 6.5 16.5 17.5Z" stroke={p.leaf} strokeWidth={1.8} />
            <path d="M94 41c2-11 8.5-18 18.5-17.5-1 10-7.5 16.5-18.5 17.5Z" stroke={p.leaf} strokeWidth={1.8} />
          </>
        )}
        {isC2 && (
          <>
            <path d="M93.5 44c-10.5-2-16.5-8.5-16-16.8 6.5.2 11.5 3.6 14 9.5" stroke={p.leaf} strokeWidth={1.2} />
            <path d="M94.5 41c2-10.2 8-17 17.5-16.8-1 8-5.5 13.8-13.2 15.8" stroke={p.leaf} strokeWidth={1.2} />
          </>
        )}
        {!isC1 && (
          <path d="M83 34c3.5 2 6.5 4.8 9.5 8.5M106 31c-4 2.2-7.2 5-10.5 8.5" stroke={p.innerLeaf} strokeWidth="0.95" />
        )}
      </g>
    </svg>
  )
}
