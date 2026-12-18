import type { SVGProps } from 'react'
import type { IconMode } from './types'
import { METAPHOR_CATALOG, type MetaphorId } from './metaphorCatalog'

const METAPHOR_BY_ID = new Map(METAPHOR_CATALOG.map((item) => [item.id, item]))

function renderMetaphorArtwork(id: MetaphorId, mode: IconMode) {
  const watercolor = mode === 'watercolor'

  switch (id) {
    case 'book':
      return (
        <>
          {watercolor && (
            <g opacity="0.88">
              <ellipse cx="25" cy="26.5" rx="18" ry="13.5" fill="#f7ead6" opacity="0.55" />
              <path
                d="M10.5 17c5-2.5 11.5-2 15.5 1.5v17.8c-4-3-10.5-3.5-15.5-1.5V17Z"
                fill="#eed5b3"
              />
              <path
                d="M26 18.5c4.5-3 10.5-3.5 15-1V35.3c-4.5-2-10.5-1.5-15 1V18.5Z"
                fill="#f8d89b"
              />
              <path d="M31 15.5v12l3-2.5 3 2.5V15.5Z" fill="#e597a4" opacity="0.9" />
            </g>
          )}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M24 16.5c-4.5-3.2-10-3.6-14.8-1.4v18.8c4.8-2.1 10.3-1.8 14.8 1.5 4.5-3.3 10-3.6 14.8-1.5V15.1c-4.8-2.2-10.3-1.8-14.8 1.4Z" />
            <path d="M24 16.5v18.9" />
            <path d="M13 21.2c3-.7 5.8-.5 7.8.5M13 26.2c3-.7 5.8-.5 7.8.5" strokeWidth="1.35" opacity="0.7" />
            <path d="M29.8 14.8v10.2l2.6-2.1 2.6 2.1V14.4" strokeWidth="1.5" />
            <path d="M28.2 28.6c2.6-.7 5-.7 7.2 0" strokeWidth="1.35" opacity="0.7" />
          </g>
        </>
      )

    case 'seed':
      return (
        <>
          {watercolor && (
            <g opacity="0.88">
              <ellipse cx="24.5" cy="28" rx="16.5" ry="13.5" fill="#f9ecc8" opacity="0.52" />
              <path d="M14.5 34.5c4.2-3.8 14.5-3.8 20.2 0-5.2 3.8-14.8 3.8-20.2 0Z" fill="#dfbe8e" />
              <path d="M25.5 22c5.5 0 8.8 5.2 7 10.8-1.7 4-6.8 5.2-10.6 3.5-4.2-2-5.2-8.2-2-12 1.5-1.6 3.5-2.3 5.6-2.3Z" fill="#f2bf6c" />
              <path d="M25 18c1-5.2 5.6-8.2 10.4-7.6-1 4.6-4.7 8-10.4 7.6Z" fill="#b7d48c" />
            </g>
          )}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M11.5 36.2c6.8-2.4 18.2-2.4 25 0" />
            <path d="M23.5 21.8c5.2.2 8.4 4.8 6.8 9.8-1.3 3.9-6.6 5.2-10.4 3.4-4.1-1.9-4.7-7.7-1.6-11.2 1.4-1.5 3.3-2.1 5.2-2Z" />
            <path d="M23.6 21.8c-.2-4.6 1.8-8.2 5.4-10.2" />
            <path d="M24.6 17.8c1-4.8 5.2-7.5 9.8-7.1-.9 4.5-4.4 7.4-9.8 7.1Z" />
            <path d="M21 26.8c-.6 1.8-.3 3.8.8 5" strokeWidth="1.3" opacity="0.65" />
          </g>
        </>
      )

    case 'plant':
      return (
        <>
          {watercolor && (
            <g opacity="0.88">
              <ellipse cx="24.5" cy="25.5" rx="16.5" ry="15" fill="#e5f0d2" opacity="0.5" />
              <path d="M16.2 28h17l-2 10.8c-.4 1.5-1.5 2-3.2 2h-6.6c-1.8 0-2.8-.6-3.2-2L16.2 28Z" fill="#dfa983" />
              <path d="M24.5 23c-7.5-1-12.2-6-11.2-11.8 6.2.2 10.7 4.4 11.2 11.8Z" fill="#b7d58d" />
              <path d="M25.5 21.5c1-7.2 6.2-11.8 12.2-11.4-.8 6.6-5.3 11-12.2 11.4Z" fill="#cbe1a3" />
            </g>
          )}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14.2 26.5h19.6l-1.4 3.2H15.6l-1.4-3.2Z" />
            <path d="M16.4 29.7l1.8 8.8c.3 1.2 1.2 2 2.5 2h6.6c1.3 0 2.2-.8 2.5-2l1.8-8.8" />
            <path d="M24 26.5V15.5" />
            <path d="M24 22.8c-6.8-.6-11-5-10.5-10.4 5.8.2 9.8 4 10.5 10.4Z" />
            <path d="M24 20.4c.9-6.6 5.4-10.7 11.3-10.4-.8 6-4.8 10-11.3 10.4Z" />
            <path d="M21 34.4h6" strokeWidth="1.35" opacity="0.6" />
          </g>
        </>
      )

    case 'ticket':
      return (
        <>
          {watercolor && (
            <g opacity="0.88">
              <ellipse cx="24.5" cy="25" rx="18" ry="12.5" fill="#deedf9" opacity="0.52" />
              <path d="M10.5 15.5h28.8v5.5a3.5 3.5 0 0 0 0 7v6.6H10.5V28a3.5 3.5 0 0 0 0-7v-5.5Z" fill="#bfdcf3" />
              <rect x="29.2" y="16" width="9" height="18.2" rx="1.5" fill="#f5ca82" opacity="0.78" />
            </g>
          )}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9.5 14.8h29v6a3.4 3.4 0 0 0 0 6.8v6.2h-29v-6.2a3.4 3.4 0 0 0 0-6.8v-6Z" />
            <path d="M28.2 15.5v17.6" strokeDasharray="2.2 3" strokeWidth="1.4" />
            <path d="M15.2 21.2h8.6M15.2 25.8h6.2" strokeWidth="1.5" />
            <path d="M32.4 23.8l1.2 1.2 2.2-2.4" strokeWidth="1.5" />
          </g>
        </>
      )

    case 'stamp':
      return (
        <>
          {watercolor && (
            <g opacity="0.88">
              <ellipse cx="24.5" cy="25.5" rx="16.5" ry="13.5" fill="#eae2f4" opacity="0.54" />
              <path d="M20.2 13c0-3.4 8-3.4 8 0 0 2.6-1.6 4.4-1.6 7h-4.8c0-2.6-1.6-4.4-1.6-7Z" fill="#e1be8e" />
              <rect x="12.2" y="21" width="24.5" height="7" rx="3" fill="#cfc0e6" />
              <path d="M12.5 34.2h24" stroke="#e49aa6" strokeWidth="5" strokeLinecap="round" opacity="0.78" />
            </g>
          )}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20.2 13.8c0-2.6 1.7-4.3 3.8-4.3s3.8 1.7 3.8 4.3c0 2.4-1.7 3.8-1.6 6.7h-4.4c.1-2.9-1.6-4.3-1.6-6.7Z" />
            <rect x="11.5" y="20.5" width="25" height="6.6" rx="2.6" />
            <path d="M13.5 27.1v3.1h21v-3.1" />
            <path d="M10.5 34.8h27" strokeWidth="1.6" />
            <path d="M15.5 38.2h17" strokeWidth="1.3" strokeDasharray="2.5 3" opacity="0.65" />
          </g>
        </>
      )

    case 'gift':
      return (
        <>
          {watercolor && (
            <g opacity="0.88">
              <ellipse cx="24.5" cy="26.5" rx="17" ry="14" fill="#fae2e5" opacity="0.52" />
              <rect x="12.8" y="22.5" width="24" height="15.8" rx="3" fill="#f3b2bc" />
              <rect x="10.2" y="17.5" width="28.6" height="5.6" rx="2" fill="#f6d28e" />
              <rect x="22" y="17.5" width="4.8" height="20.8" fill="#efa367" opacity="0.82" />
            </g>
          )}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="12" y="22.2" width="24" height="15.5" rx="2.8" />
            <rect x="9.8" y="17.2" width="28.4" height="5.2" rx="2" />
            <path d="M24 17.2v20.5" />
            <path d="M24 17.2c-5.4-.2-7.8-4.5-5.6-6.4 2.1-1.8 5.4 1.8 5.6 6.4Zm0 0c5.4-.2 7.8-4.5 5.6-6.4-2.1-1.8-5.4 1.8-5.6 6.4Z" />
            <path d="M35.5 11.2v3.6m-1.8-1.8h3.6" strokeWidth="1.4" opacity="0.7" />
          </g>
        </>
      )
  }
}

export function LivingMetaphorIcon({
  metaphor,
  mode = 'sticker',
  className = 'size-11',
  decorative = true,
}: {
  metaphor: MetaphorId
  mode?: IconMode
  className?: string
  decorative?: boolean
}) {
  const meta = METAPHOR_BY_ID.get(metaphor)!
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : meta.name}
      focusable="false"
    >
      {mode === 'sticker' && (
        <g>
          {/* Die-cut white sticker rim + gentle offset shadow */}
          <path
            d={meta.blobPath}
            fill="color-mix(in srgb, var(--color-text-primary) 8%, transparent)"
            transform="translate(1 1.5)"
          />
          <path
            d={meta.blobPath}
            fill="#ffffff"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d={meta.blobPath}
            fill={meta.pastelVar}
            fillOpacity="0.68"
            stroke="color-mix(in srgb, var(--color-text-primary) 16%, transparent)"
            strokeWidth="1"
          />
        </g>
      )}
      {renderMetaphorArtwork(metaphor, mode)}
    </svg>
  )
}

/** Original minimalist mascot: 小芽 (Sprout) — serene, warm, non-cutesy companion */
export function SproutMascot({
  mood = 'calm',
  className = 'size-12',
}: {
  mood?: 'calm' | 'happy' | 'rest'
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      {/* Warm circular sticker halo */}
      <path
        d="M11 33c0-13 9-22 22-22 12 0 21 9 20 22-1 13-9 21-22 21-12 0-20-9-20-21Z"
        fill="var(--sd-pastel-green)"
        fillOpacity="0.52"
      />
      {/* Gentle soil mound */}
      <path
        d="M16 49c6-4.5 26-4.5 32 0"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M20 48.5c5.5-3.2 18.5-3.2 24 0"
        fill="var(--sd-pastel-oat)"
        fillOpacity="0.8"
      />
      {/* Stem */}
      <path
        d="M32 45.5c0-6.5.3-13.5 0-19.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Left leaf */}
      <path
        d="M32 30.5c-8.8-.8-14.2-6-13-12.5 7.4-.2 12.2 4.6 13 12.5Z"
        fill="#d7e8ba"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Right leaf */}
      <path
        d="M32 27.5c1.3-8.2 6.8-13 13.8-12.4-.9 7.2-5.6 12-13.8 12.4Z"
        fill="#e2efca"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Minimal serene face on the warm soil pebble */}
      {mood === 'rest' ? (
        <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M26.5 41.2c.8.8 1.8.8 2.6 0" />
          <path d="M34.9 41.2c.8.8 1.8.8 2.6 0" />
          <path d="M30.5 43.2h3" />
        </g>
      ) : (
        <g>
          <circle cx="27.8" cy="40.6" r="1.25" fill="currentColor" />
          <circle cx="36.2" cy="40.6" r="1.25" fill="currentColor" />
          <path
            d={mood === 'happy' ? 'M29.6 42.6c1.4 1.6 3.4 1.6 4.8 0' : 'M30.2 43c1.2.9 2.4.9 3.6 0'}
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
          {mood === 'happy' && (
            <>
              <circle cx="24.5" cy="42.2" r="1.6" fill="var(--sd-pastel-pink)" opacity="0.85" />
              <circle cx="39.5" cy="42.2" r="1.6" fill="var(--sd-pastel-pink)" opacity="0.85" />
            </>
          )}
        </g>
      )}
      {mood === 'happy' && (
        <path
          d="M50 18v5m-2.5-2.5h5M15 21v3.5m-1.75-1.75h3.5"
          stroke="var(--color-accent)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  )
}

/* Unified 24×24 rounded-stroke navigation icons (replaces boxy text characters 今/习/记/收/设) */
type NavIconProps = SVGProps<SVGSVGElement>

export function NavTodayIcon({ className = 'size-5', ...props }: NavIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...props}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18" />
    </svg>
  )
}

export function NavHabitsIcon({ className = 'size-5', ...props }: NavIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...props}>
      <path d="M12 20v-9" />
      <path d="M12 14c-4.5-.3-7-3-6.7-6.8 3.8.2 6.4 2.5 6.7 6.8Z" />
      <path d="M12 11.5c.7-4.4 3.6-7 7.4-6.7-.5 4-3.1 6.5-7.4 6.7Z" />
      <path d="M7.5 20h9" />
    </svg>
  )
}

export function NavRecordsIcon({ className = 'size-5', ...props }: NavIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...props}>
      <path d="M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" />
      <path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.2h4.2" />
    </svg>
  )
}

export function NavShopIcon({ className = 'size-5', ...props }: NavIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...props}>
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
      <path d="M3.5 7.5h17v3h-17zM12 7.5v12.5" />
      <path d="M12 7.5c-3-.2-4.2-2.6-3-3.7 1.3-1 3 1.2 3 3.7Zm0 0c3-.2 4.2-2.6 3-3.7-1.3-1-3 1.2-3 3.7Z" />
    </svg>
  )
}

export function NavSettingsIcon({ className = 'size-5', ...props }: NavIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...props}>
      <path d="M4.5 7h4M12.5 7h7M4.5 17h9M17.5 17h2M4.5 12h2M10.5 12h9" />
      <circle cx="10.5" cy="7" r="2" />
      <circle cx="8.5" cy="12" r="2" />
      <circle cx="15.5" cy="17" r="2" />
    </svg>
  )
}
