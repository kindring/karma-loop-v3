import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { ArtDirectionId, V2ObjectId } from './v2Types'

/**
 * Shared hidden SVG filters & dry-media colored-pencil hatch patterns.
 * Applied strictly to artwork / decorative frames — NEVER to text or hit targets.
 */
export function V2ArtDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        {/* Dry colored-pencil stroke edge (Direction C) */}
        <filter id="v2-pencil-stroke" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            seed="13"
            result="grain"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="grain"
            scale="1.85"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Subtle organic gouache paper bleed (Direction B) */}
        <filter id="v2-gouache-edge" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.32"
            numOctaves="2"
            seed="4"
            result="wash"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="wash"
            scale="1.2"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Diagonal colored-pencil dry hatching overlay pattern (Direction C fills) */}
        <pattern
          id="v2-pencil-hatch"
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(28)"
        >
          <line x1="0" y1="1.5" x2="7" y2="1.5" stroke="#ffffff" strokeOpacity="0.34" strokeWidth="1.2" />
          <line x1="0" y1="4.8" x2="7" y2="4.8" stroke="#53453b" strokeOpacity="0.14" strokeWidth="0.9" strokeDasharray="3 2" />
        </pattern>

        {/* Die-cut white sticker rim shadow (Direction A) */}
        <filter id="v2-sticker-outline" x="-16%" y="-16%" width="132%" height="132%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="expanded" />
          <feFlood floodColor="#ffffff" result="white" />
          <feComposite in="white" in2="expanded" operator="in" result="rim" />
          <feDropShadow dx="0" dy="1.8" stdDeviation="1.6" floodColor="#3c332c" floodOpacity="0.14" in="rim" result="shadowRim" />
          <feMerge>
            <feMergeNode in="shadowRim" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  )
}

/**
 * Original Living-Object Illustrations (64×64 viewBox)
 * Distinct art treatments across A (die-cut crisp sticker), B (sunlit botanical gouache), C (colored-pencil hatched picture-book).
 */
export function V2LivingObject({
  object,
  direction,
  className = 'size-13',
  label,
}: {
  object: V2ObjectId
  direction: ArtDirectionId
  className?: string
  label?: string
}) {
  const ink = direction === 'B' ? '#4a3d34' : direction === 'C' ? '#463930' : '#3a322c'
  const strokeFilter = direction === 'C' ? 'url(#v2-pencil-stroke)' : undefined
  const washFilter = direction === 'B' ? 'url(#v2-gouache-edge)' : undefined
  const outerFilter = direction === 'A' ? 'url(#v2-sticker-outline)' : undefined
  const isCrayon = direction === 'C'
  const isNatural = direction === 'B'

  const renderObject = () => {
    switch (object) {
      /* 1. Morning Reading: Open Sunlit Book + Bookmark + Steaming Tea Cup */
      case 'reading':
        return (
          <g>
            {/* Soft aura / sunlight puddle */}
            {direction === 'A' && (
              <path
                d="M9 36c0-14 10-24 23-24s23 9 23 22c0 12-9 20-23 20S9 48 9 36Z"
                fill="#fff0bd"
              />
            )}
            {isNatural && (
              <ellipse cx="33" cy="36" rx="24" ry="20" fill="#fff2cc" opacity="0.72" filter={washFilter} />
            )}
            {isCrayon && (
              <g filter={strokeFilter}>
                <ellipse cx="32" cy="37" rx="23" ry="18" fill="#ffe8a8" opacity="0.7" />
                <ellipse cx="32" cy="37" rx="23" ry="18" fill="url(#v2-pencil-hatch)" />
              </g>
            )}

            {/* Open Book Pages */}
            <g filter={washFilter}>
              <path
                d="M11 25c7-3.5 14.5-3 21 2.2v21.5c-6.5-4.4-14-4.8-21-1.8V25Z"
                fill={isNatural ? '#fffaf0' : '#ffffff'}
              />
              <path
                d="M32 27.2c6.5-5.2 14-5.7 21-2.2v21.9c-7-3-14.5-2.6-21 1.8V27.2Z"
                fill={isCrayon ? '#ffe6c7' : '#fff4dd'}
              />
              {isCrayon && (
                <path
                  d="M32 27.2c6.5-5.2 14-5.7 21-2.2v21.9c-7-3-14.5-2.6-21 1.8V27.2Z"
                  fill="url(#v2-pencil-hatch)"
                />
              )}
              {/* Coral bookmark ribbon */}
              <path d="M40 23.5v14l3.5-2.8 3.5 2.8v-14Z" fill="#ff9e85" />
            </g>

            {/* Little steaming tea cup perched top-left for life metaphor */}
            <g>
              <path d="M16 14h10v6a5 5 0 0 1-10 0v-6Z" fill="#9bd38b" />
              {isCrayon && <path d="M16 14h10v6a5 5 0 0 1-10 0v-6Z" fill="url(#v2-pencil-hatch)" />}
              <path
                d="M16 14h10v6a5 5 0 0 1-10 0v-6Z"
                fill="none"
                stroke={ink}
                strokeWidth="1.9"
                strokeLinejoin="round"
                filter={strokeFilter}
              />
              <path d="M26 15.5c2.2 0 3 1.2 3 2.5s-1 2.5-3 2.5" fill="none" stroke={ink} strokeWidth="1.7" strokeLinecap="round" />
              <path d="M19 10.5c-.8-1.4.8-2.4 0-3.5M23 10.5c-.8-1.4.8-2.4 0-3.5" fill="none" stroke="#e39a6f" strokeWidth="1.6" strokeLinecap="round" />
            </g>

            {/* Book Ink Linework */}
            <g
              fill="none"
              stroke={ink}
              strokeWidth={isCrayon ? '2.1' : '1.9'}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={strokeFilter}
            >
              <path d="M32 27.2c-6.5-4.8-14-5.2-21-2.2v21.9c7-3 14.5-2.6 21 1.8 6.5-4.4 14-4.8 21-1.8V25c-7-3-14.5-2.6-21 2.2Z" />
              <path d="M32 27.2v21.5" />
              <path d="M15.5 32.2c4-.9 8-.7 11.5.7M15.5 38.2c4-.9 8-.7 11.5.7" strokeWidth="1.5" opacity="0.65" />
              <path d="M40 23.8v13.5l3.5-2.7 3.5 2.7V23.4" strokeWidth="1.65" />
              <path d="M36.5 40.5c3.5-1 7.5-1 11 0" strokeWidth="1.5" opacity="0.65" />
            </g>

            {/* Direction-specific finishing touches */}
            {direction === 'A' && (
              <path d="M54 14v5m-2.5-2.5h5" stroke="#ffad8f" strokeWidth="2" strokeLinecap="round" />
            )}
            {isNatural && (
              <path d="M51 16c2.5-3.5 6-4 7.5-2-1 3-4.5 4.5-7.5 2Z" fill="#96cf86" stroke={ink} strokeWidth="1.3" />
            )}
          </g>
        )

      /* 2. Drinking Water: Sunlit Glass Tumbler + Citrus Slice + Mint Leaf */
      case 'water':
        return (
          <g>
            {direction === 'A' && (
              <path
                d="M12 34c-1-13 9-23 21-23 13 0 21 9 20 22-1 13-8 21-21 21-12 0-19-8-20-20Z"
                fill="#d9effe"
              />
            )}
            {isNatural && (
              <ellipse cx="32" cy="34" rx="22" ry="21" fill="#d9effe" opacity="0.72" filter={washFilter} />
            )}
            {isCrayon && (
              <g filter={strokeFilter}>
                <ellipse cx="32" cy="35" rx="22" ry="19" fill="#cde8fc" opacity="0.78" />
                <ellipse cx="32" cy="35" rx="22" ry="19" fill="url(#v2-pencil-hatch)" />
              </g>
            )}

            {/* Glass body + bright sky-blue water fill */}
            <path d="M19 20h26l-3 31c-.4 2.5-2 4-4.5 4h-11c-2.5 0-4.1-1.5-4.5-4L19 20Z" fill="#ffffff" />
            <g filter={washFilter}>
              <path
                d="M20.6 31c5 2.4 17.8-2.2 22.8 0l-1.9 20c-.3 2-1.8 3.2-3.8 3.2h-11.4c-2 0-3.5-1.2-3.8-3.2l-1.9-20Z"
                fill="#8ac8f6"
              />
              {isCrayon && (
                <path
                  d="M20.6 31c5 2.4 17.8-2.2 22.8 0l-1.9 20c-.3 2-1.8 3.2-3.8 3.2h-11.4c-2 0-3.5-1.2-3.8-3.2l-1.9-20Z"
                  fill="url(#v2-pencil-hatch)"
                />
              )}
              {/* Sunny lemon slice */}
              <circle cx="37.5" cy="38" r="6.2" fill="#ffd86b" />
              <circle cx="37.5" cy="38" r="4" fill="#fff3c4" />
            </g>

            {/* Mint leaf sprig perched on rim */}
            <path
              d="M24 20c-2-6.5 2-11.5 8-12 0 6-3.5 10.5-8 12Z"
              fill="#94cf84"
              stroke={ink}
              strokeWidth="1.8"
              strokeLinejoin="round"
              filter={strokeFilter}
            />
            <path
              d="M25.5 20.5c3-4.5 7.5-6.5 11.5-5-2 4.5-6.5 6.5-11.5 5Z"
              fill="#b5e0a2"
              stroke={ink}
              strokeWidth="1.7"
              strokeLinejoin="round"
              filter={strokeFilter}
            />

            {/* Glass ink outline + sparkles */}
            <g
              fill="none"
              stroke={ink}
              strokeWidth={isCrayon ? '2.1' : '1.9'}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={strokeFilter}
            >
              <path d="M18.5 20h27l-3.1 30.8c-.4 2.5-2 4.2-4.6 4.2H26.2c-2.6 0-4.2-1.7-4.6-4.2L18.5 20Z" />
              <path d="M21 31.2c5.5 2.2 16.5-2.2 22 0" strokeWidth="1.55" />
              <path d="M24.5 26l1 15" stroke="#ffffff" strokeWidth="2.1" opacity="0.85" />
              <circle cx="29" cy="44" r="1.6" fill="#ffffff" stroke="none" />
              <circle cx="33" cy="48" r="1.2" fill="#ffffff" stroke="none" />
            </g>
            {/* Joyful water droplet */}
            <path
              d="M50 14s3.5 4.2 3.5 6.6a3.5 3.5 0 1 1-7 0C46.5 18.2 50 14 50 14Z"
              fill="#8ac8f6"
              stroke={ink}
              strokeWidth="1.6"
            />
          </g>
        )

      /* 3. Evening Walk: Sunlit Canvas Sneaker + Potted/Wildflower Path */
      case 'walk':
        return (
          <g>
            {direction === 'A' && (
              <path
                d="M10 35c0-13 10-22 23-22 14 0 22 9 21 22-1 12-9 19-22 19-13 0-22-7-22-19Z"
                fill="#e2f2d2"
              />
            )}
            {isNatural && (
              <ellipse cx="32" cy="36" rx="23" ry="19" fill="#e0f0ce" opacity="0.78" filter={washFilter} />
            )}
            {isCrayon && (
              <g filter={strokeFilter}>
                <ellipse cx="32" cy="36" rx="23" ry="18" fill="#d7ecc2" opacity="0.8" />
                <ellipse cx="32" cy="36" rx="23" ry="18" fill="url(#v2-pencil-hatch)" />
              </g>
            )}

            {/* Warm golden sun & breeze curl */}
            <circle cx="48" cy="17" r="6" fill="#ffd86b" stroke={ink} strokeWidth="1.6" filter={strokeFilter} />
            <path d="M12 19c4-3 8-2 10 0" fill="none" stroke="#96cf86" strokeWidth="2" strokeLinecap="round" />

            {/* Cozy hand-drawn walking sneaker */}
            <g filter={washFilter}>
              <path
                d="M13 38c1-8 5-15 11-16 4 4 8 6 14 7 6 1 11 4 12 9v5H13v-5Z"
                fill="#ffad8f"
              />
              {isCrayon && (
                <path
                  d="M13 38c1-8 5-15 11-16 4 4 8 6 14 7 6 1 11 4 12 9v5H13v-5Z"
                  fill="url(#v2-pencil-hatch)"
                />
              )}
              <path d="M12 43h39v5.2a2.5 2.5 0 0 1-2.5 2.5h-34A2.5 2.5 0 0 1 12 48.2V43Z" fill="#fffdf7" />
              <path d="M40 31.5c5 1 9 4.5 10 11.5h-9c-.5-5 0-8.5-1-11.5Z" fill="#fff3d6" />
            </g>

            {/* Sneaker Ink Linework */}
            <g
              fill="none"
              stroke={ink}
              strokeWidth={isCrayon ? '2.1' : '1.9'}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={strokeFilter}
            >
              <path d="M13 43v-4.5c1-8 5-14.5 11-16 3.8 4.2 8 6.2 14.5 7.2 6.2 1 11 4.2 11.5 9.8V43" />
              <path d="M11.8 43h39.4v4.8a2.6 2.6 0 0 1-2.6 2.6H14.4a2.6 2.6 0 0 1-2.6-2.6V43Z" />
              <path d="M27.5 26.5l4-2.2M31 30l4-2M34.5 33.5l3.8-1.6" strokeWidth="1.65" />
            </g>

            {/* Tiny blossom along the path */}
            <g transform="translate(15 47)">
              <circle cx="0" cy="-28" r="2.6" fill="#fffdf7" stroke="#f9bac3" strokeWidth="1.4" />
              <circle cx="0" cy="-28" r="1" fill="#ffd86b" />
            </g>
          </g>
        )

      /* 4. Sleep Before 23:00: Warm Bedside Lamp + Glowing Crescent Moon */
      case 'sleep':
        return (
          <g>
            {direction === 'A' && (
              <path
                d="M11 35c0-14 9-23 22-23s21 9 21 22c0 13-9 20-21 20s-22-7-22-19Z"
                fill="#ebe2fa"
              />
            )}
            {isNatural && (
              <ellipse cx="32" cy="35" rx="22" ry="20" fill="#ece4f9" opacity="0.78" filter={washFilter} />
            )}
            {isCrayon && (
              <g filter={strokeFilter}>
                <ellipse cx="32" cy="35" rx="22" ry="19" fill="#e2d7f5" opacity="0.82" />
                <ellipse cx="32" cy="35" rx="22" ry="19" fill="url(#v2-pencil-hatch)" />
              </g>
            )}

            {/* Soft warm lamp glow cone */}
            <path d="M19 34h26l6 15H13l6-15Z" fill="#fff0b8" opacity="0.65" />

            {/* Crescent moon perched top right */}
            <path
              d="M46.5 11.5a7.5 7.5 0 1 0 6.5 11 6.5 6.5 0 0 1-6.5-11Z"
              fill="#ffd86b"
              stroke={ink}
              strokeWidth="1.7"
              strokeLinejoin="round"
              filter={strokeFilter}
            />

            {/* Cozy bedside lamp shade + wooden base */}
            <g filter={washFilter}>
              <path d="M21 19h22l5 15H16l5-15Z" fill="#ffd87e" />
              {isCrayon && <path d="M21 19h22l5 15H16l5-15Z" fill="url(#v2-pencil-hatch)" />}
              <path d="M24 47c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5v3.5H24V47Z" fill="#e39a6f" />
            </g>

            {/* Lamp Ink Linework */}
            <g
              fill="none"
              stroke={ink}
              strokeWidth={isCrayon ? '2.1' : '1.9'}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={strokeFilter}
            >
              <path d="M21 19h22l5 15H16l5-15Z" />
              <path d="M32 34v8.5" />
              <path d="M24 47c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5v3.5H24V47Z" />
              <path d="M37 34v5.5" strokeWidth="1.5" />
              <circle cx="37" cy="40.5" r="1.5" fill="#ffad8f" stroke={ink} strokeWidth="1.4" />
            </g>
            <path d="M14 15v4m-2-2h4" stroke="#b99ce8" strokeWidth="1.7" strokeLinecap="round" />
          </g>
        )

      /* 5. Receipt / Lunch Bowl for Ticket */
      case 'noodle':
        return (
          <g>
            <ellipse cx="32" cy="36" rx="22" ry="18" fill="#ffe7c2" opacity="0.72" filter={washFilter} />
            <path d="M13 31h38c-1.5 12-8.5 19-19 19s-17.5-7-19-19Z" fill="#ffad8f" filter={washFilter} />
            {isCrayon && <path d="M13 31h38c-1.5 12-8.5 19-19 19s-17.5-7-19-19Z" fill="url(#v2-pencil-hatch)" />}
            <ellipse cx="32" cy="31" rx="19" ry="5" fill="#fff7dc" />
            {/* Poached egg + tomato */}
            <ellipse cx="28" cy="30" rx="6" ry="3.2" fill="#ffffff" />
            <circle cx="28" cy="29.8" r="2.2" fill="#ffd15c" />
            <circle cx="39" cy="30.2" r="3" fill="#f27d6b" />
            <g fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" filter={strokeFilter}>
              <path d="M13 31h38c-1.5 12-8.5 19-19 19s-17.5-7-19-19Z" />
              <path d="M23 50h18" />
              <path d="M35 27l13-12M39 28l11-8" strokeWidth="1.7" />
              <path d="M22 21c-1-2.5 1.2-3.5 0-6M29 19c-1-2.5 1.2-3.5 0-6" stroke="#e39a6f" strokeWidth="1.6" />
            </g>
          </g>
        )

      /* 6. Rosemary Pot for Event Ticket */
      case 'rosemary':
        return (
          <g>
            <ellipse cx="32" cy="35" rx="22" ry="19" fill="#dff0cf" opacity="0.75" filter={washFilter} />
            <g filter={washFilter}>
              <path d="M18 33h28l-3.5 17c-.5 2-2 3-4.2 3H25.7c-2.2 0-3.7-1-4.2-3L18 33Z" fill="#e39a6f" />
              {isCrayon && <path d="M18 33h28l-3.5 17c-.5 2-2 3-4.2 3H25.7c-2.2 0-3.7-1-4.2-3L18 33Z" fill="url(#v2-pencil-hatch)" />}
              <path d="M32 32c-9-1-15-7-14-14 8 0 13 5 14 14Z" fill="#96cf86" />
              <path d="M32 29c1.5-9 7.5-15 15.5-14.5-1 8.5-6.5 14-15.5 14.5Z" fill="#b4df9e" />
            </g>
            <g fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" filter={strokeFilter}>
              <path d="M15.5 30h33l-1.5 4.2H17L15.5 30Z" />
              <path d="M18.5 34.2l3 15.8c.5 2 2 3 4.2 3h12.6c2.2 0 3.7-1 4.2-3l3-15.8" />
              <path d="M32 30V15" />
              <path d="M32 29c-9-1-14.5-6.8-13.5-13.5 7.5.2 12.5 5 13.5 13.5Z" />
              <path d="M32 26.5c1.5-8.5 7-14 14.8-13.6-1 8-6 13-14.8 13.6Z" />
            </g>
          </g>
        )
    }
  }

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} ${direction === 'A' ? 'v2-sticker-lift' : ''}`}
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
    >
      <g filter={outerFilter}>{renderObject()}</g>
    </svg>
  )
}

/**
 * Morning Sunlit Scene Vignette for Today Hero Header (140×84 viewBox)
 * Shows genuine living-object art style differences across A / B / C!
 */
export function V2MorningVignette({
  direction,
  className = 'h-16 w-28 sm:h-20 sm:w-36',
}: {
  direction: ArtDirectionId
  className?: string
}) {
  const ink = direction === 'B' ? '#4a3d34' : '#3c332c'
  const strokeFilter = direction === 'C' ? 'url(#v2-pencil-stroke)' : undefined
  const washFilter = direction === 'B' ? 'url(#v2-gouache-edge)' : undefined

  if (direction === 'A') {
    /* A: Crisp joyful sticker cluster (smiling sun + tiny sprout + sparkle) */
    return (
      <svg viewBox="0 0 140 84" className={`${className} v2-sticker-lift`} aria-hidden="true" focusable="false">
        <g filter="url(#v2-sticker-outline)">
          <circle cx="44" cy="40" r="19" fill="#ffd86b" stroke={ink} strokeWidth="2.1" />
          <g stroke="#ffb84d" strokeWidth="2.4" strokeLinecap="round">
            <line x1="44" y1="12" x2="44" y2="17" />
            <line x1="44" y1="63" x2="44" y2="68" />
            <line x1="16" y1="40" x2="21" y2="40" />
            <line x1="67" y1="40" x2="72" y2="40" />
            <line x1="24" y1="20" x2="28" y2="24" />
            <line x1="60" y1="56" x2="64" y2="60" />
            <line x1="64" y1="20" x2="60" y2="24" />
            <line x1="28" y1="56" x2="24" y2="60" />
          </g>
          <circle cx="38.5" cy="39" r="1.7" fill={ink} />
          <circle cx="49.5" cy="39" r="1.7" fill={ink} />
          <path d="M41 44c1.8 2 4.2 2 6 0" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="34" cy="43" r="2.5" fill="#ffad8f" opacity="0.7" />
          <circle cx="54" cy="43" r="2.5" fill="#ffad8f" opacity="0.7" />

          {/* Tiny pastel potted leaf sticker */}
          <path d="M88 50h26l-3 17H91l-3-17Z" fill="#ffad8f" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
          <path d="M101 50V34" stroke={ink} strokeWidth="2" strokeLinecap="round" />
          <path d="M101 44c-9-.5-14-6-13-13 8 0 12.5 5 13 13Z" fill="#96cf86" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
          <path d="M101 41c1.5-8.5 7-13.5 14.5-13-1 8-6 12.5-14.5 13Z" fill="#bce3a4" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
          <path d="M124 20v6m-3-3h6" stroke="#93cbf6" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </svg>
    )
  }

  if (direction === 'B') {
    /* B: Sunlit botanical windowsill (window sunbeam + terracotta rosemary pot + ceramic tea mug) */
    return (
      <svg viewBox="0 0 140 84" className={className} aria-hidden="true" focusable="false">
        <g filter={washFilter}>
          <path d="M18 12h48l22 58H10L18 12Z" fill="#fff2c2" opacity="0.6" />
          <circle cx="34" cy="24" r="11" fill="#ffd86b" opacity="0.88" />
          {/* Ceramic mug */}
          <path d="M36 47h20v16a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8V47Z" fill="#93cbf6" opacity="0.82" />
          {/* Terracotta pot */}
          <path d="M79 48h28l-4 22H83l-4-22Z" fill="#e39a6f" />
          {/* Botanical sprigs */}
          <path d="M93 47c-12-2-19-10-18-19 11 0 17 7 18 19Z" fill="#8bc97e" />
          <path d="M93 44c2-12 9-20 20-19-1 11-8 18-20 19Z" fill="#aedc98" />
          <path d="M93 36c-5-8-4-16 1-21 5 6 5 14-1 21Z" fill="#77b870" />
        </g>
        <g fill="none" stroke={ink} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 71h116" strokeOpacity="0.45" />
          <path d="M36 47h20v15a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8V47Z" />
          <path d="M56 51c4.5 0 6 2.2 6 5s-1.8 5-6 5" />
          <path d="M43 41c-1.5-2.5 1.5-4 0-6.5M50 40c-1.5-2.5 1.5-4 0-6.5" stroke="#e39a6f" strokeWidth="1.5" />
          <path d="M77 45h32l-1.5 4H78.5L77 45Z" />
          <path d="M80 49l3.5 21h19L106 49" />
          <path d="M93 45V21" />
          <path d="M93 44c-11-2-17.5-9-16.5-17.5 10 0 15.5 6.5 16.5 17.5Z" />
          <path d="M93 41c2-11 8.5-18 18.5-17.5-1 10-7.5 16.5-18.5 17.5Z" />
        </g>
      </svg>
    )
  }

  /* C: Colored-pencil storybook morning (hatched sun, cozy cloud, blooming seedling) */
  return (
    <svg viewBox="0 0 140 84" className={className} aria-hidden="true" focusable="false">
      <g filter={strokeFilter}>
        {/* Hatched sunlit hill */}
        <path d="M10 72c22-16 98-16 120 0H10Z" fill="#d7ecc2" />
        <path d="M10 72c22-16 98-16 120 0H10Z" fill="url(#v2-pencil-hatch)" />
        {/* Crayon sun */}
        <circle cx="38" cy="30" r="14" fill="#ffd86b" />
        <circle cx="38" cy="30" r="14" fill="url(#v2-pencil-hatch)" />
        <circle cx="38" cy="30" r="14" fill="none" stroke="#e39a6f" strokeWidth="2.1" />
        <path d="M38 9v4M38 47v4M17 30h4M55 30h4M23 15l3 3M50 42l3 3M53 15l-3 3M26 42l-3 3" stroke="#e39a6f" strokeWidth="2" strokeLinecap="round" />
        {/* Soft crayon cloud */}
        <path d="M68 35a8 8 0 0 1 15-3 7 7 0 0 1 11 6 6 6 0 0 1-2 11H69a7 7 0 0 1-1-14Z" fill="#d9effe" />
        <path d="M68 35a8 8 0 0 1 15-3 7 7 0 0 1 11 6 6 6 0 0 1-2 11H69a7 7 0 0 1-1-14Z" fill="url(#v2-pencil-hatch)" stroke="#7eb4e2" strokeWidth="1.7" />
        {/* Storybook flower & sprout */}
        <path d="M106 66V38" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M106 55c-9-1-13-6-12-12 7 0 11 4.5 12 12Z" fill="#96cf86" stroke={ink} strokeWidth="1.8" />
        <path d="M106 52c2-8 7-12 13-11-1 7-6 11-13 11Z" fill="#b4df9e" stroke={ink} strokeWidth="1.8" />
        <circle cx="106" cy="32" r="7.5" fill="#f9bac3" stroke={ink} strokeWidth="1.8" />
        <circle cx="106" cy="32" r="3" fill="#ffd86b" />
        <path d="M10 72c22-16 98-16 120 0" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/**
 * Three genuinely distinct Status Stamps (88×88 viewBox)
 */
export function V2StatusStamp({
  direction,
  text = '已完成',
  className = 'size-12',
  animated = false,
}: {
  direction: ArtDirectionId
  text?: string
  className?: string
  animated?: boolean
}) {
  if (direction === 'A') {
    /* A: Crisp bright scalloped stationery sticker stamp */
    return (
      <svg
        viewBox="0 0 88 88"
        aria-hidden="true"
        focusable="false"
        className={`${className} v2-sticker-lift ${animated ? 'sd-stamp-animate' : ''}`}
      >
        <g transform="rotate(-7 44 44)" filter="url(#v2-sticker-outline)">
          <path
            d="M44 7l6 5 8-2 4 7 8 1 1 8 7 4-2 8 5 6-5 6 2 8-7 4-1 8-8 1-4 7-8-2-6 5-6-5-8 2-4-7-8-1-1-8-7-4 2-8-5-6 5-6-2-8 7-4 1-8 8-1 4-7 8 2Z"
            fill="#d9f0cb"
            stroke="#4d8a5c"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="44" r="26" fill="#ffffff" stroke="#4d8a5c" strokeWidth="1.4" strokeDasharray="3 2.5" />
          <path d="M32 41l8 8 16-16" fill="none" stroke="#36825b" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="44" y="62" textAnchor="middle" fill="#36825b" fontSize="10.5" fontWeight="800" letterSpacing="1">
            {text}
          </text>
        </g>
      </svg>
    )
  }

  if (direction === 'B') {
    /* B: Organic botanical leaf-wreath ink seal */
    return (
      <svg
        viewBox="0 0 88 88"
        aria-hidden="true"
        focusable="false"
        className={`${className} ${animated ? 'sd-stamp-animate' : ''}`}
      >
        <g transform="rotate(-6 44 44)">
          <circle cx="44" cy="44" r="34" fill="#edf6e4" opacity="0.85" />
          <circle cx="44" cy="44" r="31" fill="none" stroke="#5c8763" strokeWidth="1.8" strokeDasharray="16 5 5 5" />
          {/* Tiny pressed leaves on wreath */}
          <path d="M18 32c-4-4-2-9 3-8 2 4 1 7-3 8ZM70 32c4-4 2-9-3-8-2 4-1 7 3 8Z" fill="#8bc97e" stroke="#4f7c58" strokeWidth="1.3" />
          <path d="M22 58c-5 2-8-2-6-6 4-1 6 1 6 6ZM66 58c5 2 8-2 6-6-4-1-6 1-6 6Z" fill="#b4df9e" stroke="#4f7c58" strokeWidth="1.3" />
          <path d="M31 41l9 9 18-18" fill="none" stroke="#457452" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M27 56h34" stroke="#5c8763" strokeWidth="1" opacity="0.55" />
          <text x="44" y="67" textAnchor="middle" fill="#457452" fontSize="10" fontWeight="700" letterSpacing="1.6">
            {text}
          </text>
        </g>
      </svg>
    )
  }

  /* C: Colored-pencil / crayon star & ringed stamp */
  return (
    <svg
      viewBox="0 0 88 88"
      aria-hidden="true"
      focusable="false"
      className={`${className} ${animated ? 'sd-stamp-animate' : ''}`}
    >
      <g transform="rotate(-8 44 44)" filter="url(#v2-pencil-stroke)">
        <circle cx="44" cy="44" r="33" fill="#fff0bf" />
        <circle cx="44" cy="44" r="33" fill="url(#v2-pencil-hatch)" />
        <circle cx="44" cy="44" r="33" fill="none" stroke="#e39a6f" strokeWidth="2.6" />
        <circle cx="44" cy="44" r="28.5" fill="none" stroke="#463930" strokeWidth="1.4" strokeDasharray="5 3" opacity="0.7" />
        <path
          d="M44 19l4.8 10 11 1.4-8 7.5 2 10.8L44 43.4 34.2 48.7l2-10.8-8-7.5 11-1.4Z"
          fill="#ffd86b"
          stroke="#463930"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <text x="44" y="65" textAnchor="middle" fill="#463930" fontSize="10.5" fontWeight="800" letterSpacing="1.4">
          {text}
        </text>
      </g>
    </svg>
  )
}

function buildCrayonBoxPath(width: number, height: number, inset = 2): string {
  const w = Math.max(width, 60)
  const h = Math.max(height, 60)
  const r = Math.min(20, (w - inset * 2) / 3, (h - inset * 2) / 3)
  const x0 = inset
  const y0 = inset
  const x1 = w - inset
  const y1 = h - inset
  const k = r * 0.552
  const f = (n: number) => n.toFixed(1)
  return [
    `M ${f(x0 + r)} ${f(y0)}`,
    `C ${f(x0 + (x1 - x0) * 0.35)} ${f(y0 + 0.8)}, ${f(x0 + (x1 - x0) * 0.7)} ${f(y0 - 0.7)}, ${f(x1 - r)} ${f(y0)}`,
    `C ${f(x1 - r + k)} ${f(y0)}, ${f(x1)} ${f(y0 + r - k)}, ${f(x1)} ${f(y0 + r)}`,
    `C ${f(x1 - 0.7)} ${f(y0 + (y1 - y0) * 0.4)}, ${f(x1 + 0.8)} ${f(y0 + (y1 - y0) * 0.7)}, ${f(x1)} ${f(y1 - r)}`,
    `C ${f(x1)} ${f(y1 - r + k)}, ${f(x1 - r + k)} ${f(y1)}, ${f(x1 - r)} ${f(y1)}`,
    `C ${f(x0 + (x1 - x0) * 0.65)} ${f(y1 + 0.7)}, ${f(x0 + (x1 - x0) * 0.3)} ${f(y1 - 0.8)}, ${f(x0 + r)} ${f(y1)}`,
    `C ${f(x0 + r - k)} ${f(y1)}, ${f(x0)} ${f(y1 - r + k)}, ${f(x0)} ${f(y1 - r)}`,
    `C ${f(x0 + 0.8)} ${f(y0 + (y1 - y0) * 0.65)}, ${f(x0 - 0.6)} ${f(y0 + (y1 - y0) * 0.35)}, ${f(x0)} ${f(y0 + r)}`,
    `C ${f(x0)} ${f(y0 + r - k)}, ${f(x0 + r - k)} ${f(y0)}, ${f(x0 + r)} ${f(y0)} Z`,
  ].join(' ')
}

/**
 * Emotional Hero Frame: ONLY used on emotional focal cards (Today Greeting Hero & Showcase).
 * Never wraps routine lists. Strictly single unified edge (zero double borders!).
 */
export function V2EmotionalHeroCard({
  direction,
  className = '',
  children,
  'aria-label': ariaLabel,
}: {
  direction: ArtDirectionId
  className?: string
  children: ReactNode
  'aria-label'?: string
}) {
  const ref = useRef<HTMLElement | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || direction !== 'C') return
    const update = () => {
      const rect = el.getBoundingClientRect()
      const w = Math.round(rect.width)
      const h = Math.round(rect.height)
      if (w > 0 && h > 0) setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    update()
    const raf = window.requestAnimationFrame(update)
    window.addEventListener('resize', update)
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    obs?.observe(el)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', update)
      obs?.disconnect()
    }
  }, [direction])

  const crayonPath = direction === 'C' && box.w > 0 && box.h > 0 ? buildCrayonBoxPath(box.w, box.h, 2) : ''

  return (
    <section
      ref={ref}
      aria-label={ariaLabel}
      className={`v2-hero-card v2-hero-${direction} ${className}`}
    >
      {/* Direction A: Crisp bright card + Washi-tape tab + corner sparkle */}
      {direction === 'A' && (
        <>
          <span aria-hidden="true" className="v2-washi-tape" />
          <svg
            aria-hidden="true"
            viewBox="0 0 36 36"
            className="pointer-events-none absolute -top-2.5 right-6 size-6 text-[#ffad8f]"
          >
            <path
              d="M18 4l2.5 9.5L30 16l-9.5 2.5L18 28l-2.5-9.5L6 16l9.5-2.5Z"
              fill="currentColor"
            />
          </svg>
        </>
      )}

      {/* Direction B: Open sunlit botanical sprig corner accent at top-right (never overlaps left heading) */}
      {direction === 'B' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 120 52"
          className="pointer-events-none absolute -top-1 right-3 h-11 w-24 opacity-85"
          style={{ transform: 'scaleX(-1)' }}
        >
          <path d="M4 40C16 20 38 10 74 8" fill="none" stroke="#85b57c" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M22 22c-6-6-4-13 2-12 4 4 3 9-2 12Z" fill="#b4df9e" stroke="#5d8b5b" strokeWidth="1.1" />
          <path d="M38 14c-3-7 2-12 7-9 1 5-2 9-7 9Z" fill="#96cf86" stroke="#5d8b5b" strokeWidth="1.1" />
          <path d="M54 10c2-5 8-7 11-3-3 4-7 5-11 3Z" fill="#cde8b6" stroke="#5d8b5b" strokeWidth="1" />
        </svg>
      )}

      {/* Direction C: Single-edge dry colored-pencil storybook frame (clipped fill + textured crayon stroke) */}
      {direction === 'C' && crayonPath && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              filter: 'drop-shadow(0 4px 14px color-mix(in srgb, var(--color-text-primary) 5.5%, transparent))',
            }}
          >
            <div
              className="absolute inset-0 bg-[#fffefb]"
              style={{ clipPath: `path('${crayonPath}')` }}
            />
          </div>
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox={`0 0 ${box.w} ${box.h}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 z-[2] h-full w-full overflow-visible"
          >
            {/* Warm colored-pencil under-stroke + charcoal graphite top-stroke right on the single edge */}
            <path
              d={crayonPath}
              fill="none"
              stroke="#e3a67c"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.48"
              vectorEffect="non-scaling-stroke"
              filter="url(#v2-pencil-stroke)"
            />
            <path
              d={crayonPath}
              fill="none"
              stroke="#5c5047"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.72"
              vectorEffect="non-scaling-stroke"
              filter="url(#v2-pencil-stroke)"
            />
          </svg>
        </>
      )}

      <div className="relative z-[1]">{children}</div>
    </section>
  )
}
