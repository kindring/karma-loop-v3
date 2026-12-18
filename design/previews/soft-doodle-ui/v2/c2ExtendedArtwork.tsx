/**
 * Extended C2「柔边彩铅」Art Assets for L2 Weekly Report & L3 Harvest Shop.
 * Strictly follows the confirmed C2 craft rules:
 * - Zero charcoal/pure-black strokes; every contour uses hue-matched deeper colored pencil.
 * - Outer strokes 1.25–1.45px, internal structural lines 0.9–1.05px in lighter tints.
 * - Selective sunlit edge breaks, slight organic color bleed, dry paper-tooth texture (#cp-grain-soft / #cp-fill-tooth).
 */

export type C2WishArtId = 'coffee' | 'botanical-book' | 'valley-camp' | 'gift-parcel' | 'daisy-bouquet' | 'seed-growth'

export function C2LifeObject({
  asset,
  size = 64,
  className = '',
  label,
}: {
  asset: C2WishArtId
  size?: number
  className?: string
  label?: string
}) {
  const render = () => {
    switch (asset) {
      /* 1. 手冲咖啡与巴斯克蛋糕 */
      case 'coffee':
        return (
          <g>
            <g filter="url(#cp-fill-tooth)">
              <ellipse cx="32" cy="36" rx="23" ry="18.5" fill="#ffefd0" />
              <ellipse cx="32" cy="36" rx="23" ry="18.5" fill="url(#cp-hatch-light)" />
              {/* Saucer */}
              <ellipse cx="30" cy="48.5" rx="18.5" ry="5" fill="#fffdf8" />
              <ellipse cx="30" cy="49.2" rx="14" ry="2.6" fill="#ebdcc8" opacity="0.55" />
              {/* Warm ceramic cup */}
              <path d="M17 28h23v12.5c0 5-4 8-11.5 8s-11.5-3-11.5-8V28Z" fill="#f7a283" transform="translate(0.4 0.3)" />
              <path d="M17 28h23v12.5c0 5-4 8-11.5 8s-11.5-3-11.5-8V28Z" fill="url(#cp-hatch-light)" />
              <path d="M33.5 28h6.5v12c0 4.5-3 7.2-7.5 7.8 2.4-2.5 2-11.5 1-19.8Z" fill="#df8262" opacity="0.34" />
              {/* Coffee surface */}
              <ellipse cx="28.5" cy="28" rx="11.5" ry="3.2" fill="#9c6b49" />
              <ellipse cx="27" cy="27.6" rx="6" ry="1.4" fill="#c7956d" opacity="0.6" />
              {/* Little Basque cheesecake slice on right */}
              <path d="M40 37l12.5-3v11.5l-12.5 3V37Z" fill="#ffe29c" transform="translate(0.4 0.3)" />
              <path d="M40 37l12.5-3v11.5l-12.5 3V37Z" fill="url(#cp-hatch-light)" />
              <path d="M39.5 36.8l13-3.2c-.8-1.8-4.5-2.6-9-1.4-2.8.8-4.2 2.4-4 4.6Z" fill="#c9804c" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
              {/* Cup soft terracotta outline (open sunlit top-left) */}
              <path d="M17.2 29v11.2c0 5 4 8 11.3 8s11.3-3 11.3-8V29.5" stroke="#b8634d" strokeWidth="1.38" />
              <path d="M19.5 27.6c4.5-1.5 13-1.5 18 0" stroke="#a86747" strokeWidth="1.05" />
              <path d="M40 31.5c4 0 5.4 1.8 5.4 4.2s-1.8 4.4-5.4 4.4" stroke="#b8634d" strokeWidth="1.3" />
              {/* Saucer rim */}
              <path d="M13 49.4c4 3.4 29 3.6 33.5.2" stroke="#9e846c" strokeWidth="1.2" />
              {/* Cake soft ochre outline */}
              <path d="M41.5 48.2l11-2.6V35.2" stroke="#b88332" strokeWidth="1.25" />
              <path d="M40.5 36.6l11.5-2.8" stroke="#a86747" strokeWidth="1.0" />
              {/* Gentle steam curls */}
              <path d="M24 21.5c-1.4-2.4 1.4-4 0-6.5M30.5 20.5c-1.3-2.2 1.3-3.6 0-5.8" stroke="#cfa178" strokeWidth="1.2" />
            </g>
          </g>
        )

      /* 2. 精装《植物图鉴》 */
      case 'botanical-book':
        return (
          <g>
            <g filter="url(#cp-fill-tooth)">
              <ellipse cx="32" cy="35" rx="23" ry="19" fill="#e2f2d3" />
              <ellipse cx="32" cy="35" rx="23" ry="19" fill="url(#cp-hatch-light)" />
              {/* Hardcover linen green book */}
              <rect x="15" y="13" width="33" height="39" rx="4.5" fill="#88c57b" transform="translate(0.5 0.4)" />
              <rect x="15" y="13" width="33" height="39" rx="4.5" fill="url(#cp-hatch-light)" />
              {/* Book spine tint */}
              <path d="M15 17.5A4.5 4.5 0 0 1 19.5 13H22v39h-2.5A4.5 4.5 0 0 1 15 47.5v-30Z" fill="#6ea965" opacity="0.52" />
              {/* Cream page fore-edge */}
              <path d="M18.5 50.5h28.5c1.5 0 2.5 1.2 2.5 2.4 0 1.4-1 2.4-2.5 2.4H18.5a2.4 2.4 0 0 1 0-4.8Z" fill="#fffdf6" />
              {/* Cream label plate on cover */}
              <rect x="24.5" y="19.5" width="18" height="22" rx="3" fill="#fffaf0" />
              {/* Pressed botanical leaf on cover */}
              <path d="M33.5 36.5c-5-1.2-7.8-4.5-6.8-8.8 4.4.4 6.6 3.5 6.8 8.8Z" fill="#92cc82" />
              <path d="M33.5 34.5c1.4-4.8 4.5-7.8 8.4-7.4-.6 4.4-3.6 7-8.4 7.4Z" fill="#b7e2a0" />
              {/* Coral ribbon bookmark peeking below */}
              <path d="M36 53.5v6.5l2.6-2 2.6 2v-6.5Z" fill="#f5957b" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
              <path d="M15.4 17.5A4.2 4.2 0 0 1 19.6 13.3h24.8A3.8 3.8 0 0 1 48.2 17v31.5" stroke="#558255" strokeWidth="1.4" />
              <path d="M15.4 21v28c0 2.8 1.8 4.8 4.4 4.8h27.2" stroke="#558255" strokeWidth="1.35" />
              <path d="M21.8 14.2v36" stroke="#7ba577" strokeWidth="1.0" />
              <rect x="24.8" y="19.8" width="17.4" height="21.4" rx="2.8" stroke="#b39982" strokeWidth="0.95" />
              <path d="M33.5 37.5V26.2" stroke="#558255" strokeWidth="1.1" />
              <path d="M36.2 54.5v5.3l2.4-1.8 2.4 1.8v-5.3" stroke="#b8634d" strokeWidth="1.15" />
            </g>
          </g>
        )

      /* 3. 近郊山谷观星帐篷 */
      case 'valley-camp':
        return (
          <g>
            <g filter="url(#cp-fill-tooth)">
              <ellipse cx="32" cy="34" rx="23.5" ry="19.5" fill="#dcebf9" />
              <ellipse cx="32" cy="34" rx="23.5" ry="19.5" fill="url(#cp-hatch-light)" />
              {/* Distant soft misty mountain */}
              <path d="M10 47l13-16 10 9 11-12 11 19H10Z" fill="#b4d9a6" opacity="0.72" />
              {/* Crescent moon */}
              <path d="M46 14.5a6 6 0 1 0 5.2 8.8 5.2 5.2 0 0 1-5.2-8.8Z" fill="#ffd55f" />
              {/* Cozy cream-amber tent */}
              <path d="M19 48l14-21 14 21H19Z" fill="#ffd98a" transform="translate(0.4 0.3)" />
              <path d="M19 48l14-21 14 21H19Z" fill="url(#cp-hatch-light)" />
              {/* Tent sunlit inner doorway */}
              <path d="M28.5 48l4.5-10.5L37.5 48h-9Z" fill="#e59d6e" />
              {/* Pine tree on left */}
              <path d="M16 48l4.5-11 4.5 11H16Z" fill="#7eb973" />
              <path d="M17.2 41.5l3.3-8 3.3 8h-6.6Z" fill="#98ce88" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
              <path d="M19.2 47.8L33 27.4l13.2 19.6" stroke="#b88332" strokeWidth="1.4" />
              <path d="M28.8 47.6L33 37.8l4.2 9.8" stroke="#a86747" strokeWidth="1.15" />
              <path d="M13 48.2h38" stroke="#7ba577" strokeWidth="1.15" />
              <path d="M17.2 41.2l3.3-7.6 3.1 7.2" stroke="#558255" strokeWidth="1.15" />
              <path d="M45.8 14.8a5.8 5.8 0 1 0 5 8.5" stroke="#b88332" strokeWidth="1.15" />
              {/* Little star sparkles */}
              <path d="M22 18v3.6m-1.8-1.8h3.6M35 16v3m-1.5-1.5h3" stroke="#cf9e4c" strokeWidth="1.2" />
            </g>
          </g>
        )

      /* 4. 温暖小礼盒 */
      case 'gift-parcel':
        return (
          <g>
            <g filter="url(#cp-fill-tooth)">
              <ellipse cx="32" cy="36" rx="22.5" ry="18.5" fill="#fde5dc" />
              <ellipse cx="32" cy="36" rx="22.5" ry="18.5" fill="url(#cp-hatch-light)" />
              {/* Kraft box body */}
              <rect x="16" y="27" width="32" height="23" rx="4" fill="#f3d2a4" transform="translate(0.5 0.4)" />
              <rect x="16" y="27" width="32" height="23" rx="4" fill="url(#cp-hatch-light)" />
              {/* Lid */}
              <rect x="14" y="21.5" width="36" height="7.5" rx="3" fill="#fae2be" />
              {/* Coral ribbon cross */}
              <rect x="29.2" y="21.5" width="5.6" height="28.8" rx="1.5" fill="#f7967d" />
              <rect x="16" y="36" width="32" height="4.8" fill="#f7967d" opacity="0.82" />
              {/* Soft bow loops */}
              <path d="M32 21.8c-4.5-6.5-11.5-6-11-1.5.5 3.2 5.5 3.5 11 1.5Z" fill="#f7967d" />
              <path d="M32 21.8c4.5-6.5 11.5-6 11-1.5-.5 3.2-5.5 3.5-11 1.5Z" fill="#ffad94" />
              {/* Tiny rosemary sprig tucked under bow */}
              <path d="M34 21.5c3-5.5 7-8.2 10.8-8-.8 4.4-4.5 7.4-10.8 8Z" fill="#92cc82" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
              <path d="M16.2 29.2v17.4a3.8 3.8 0 0 0 3.8 3.8h24a3.8 3.8 0 0 0 3.8-3.8V29.5" stroke="#a86747" strokeWidth="1.38" />
              <path d="M14.4 25.4V24a2.6 2.6 0 0 1 2.6-2.6h29.8a2.6 2.6 0 0 1 2.6 2.6v2.2a2.6 2.6 0 0 1-2.6 2.6H17.5" stroke="#a86747" strokeWidth="1.28" />
              <path d="M31.5 21.6c-4-5.8-10.5-5.5-10.2-1.4.4 2.8 5 3.2 10.2 1.4ZM32.5 21.6c4-5.8 10.5-5.5 10.2-1.4-.4 2.8-5 3.2-10.2 1.4Z" stroke="#b8634d" strokeWidth="1.25" />
              <path d="M29.4 22.5v27.2M34.6 22.5v27.2" stroke="#cf8470" strokeWidth="1.0" />
            </g>
          </g>
        )

      /* 5. 小雏菊花束 */
      case 'daisy-bouquet':
        return (
          <g>
            <g filter="url(#cp-fill-tooth)">
              <ellipse cx="32" cy="35" rx="22.5" ry="19" fill="#fff3d2" />
              <ellipse cx="32" cy="35" rx="22.5" ry="19" fill="url(#cp-hatch-light)" />
              {/* Linen paper cone wrap */}
              <path d="M20 31l12 22 12-22H20Z" fill="#f1d3a8" transform="translate(0.4 0.3)" />
              <path d="M20 31l12 22 12-22H20Z" fill="url(#cp-hatch-light)" />
              {/* Leaves */}
              <path d="M24 31c-6-4-8-9-5-13 4.5 2 6.5 7 5 13Z" fill="#92cc82" />
              <path d="M40 31c6-4 8-9 5-13-4.5 2-6.5 7-5 13Z" fill="#b1de9a" />
              {/* Three daisies */}
              {[
                { cx: 24, cy: 23, r: 5.5 },
                { cx: 39.5, cy: 23.5, r: 5.2 },
                { cx: 32, cy: 18.5, r: 6.2 },
              ].map((d, i) => (
                <g key={i}>
                  <circle cx={d.cx} cy={d.cy - d.r * 0.65} r={d.r * 0.45} fill="#ffffff" />
                  <circle cx={d.cx} cy={d.cy + d.r * 0.65} r={d.r * 0.45} fill="#ffffff" />
                  <circle cx={d.cx - d.r * 0.65} cy={d.cy} r={d.r * 0.45} fill="#ffffff" />
                  <circle cx={d.cx + d.r * 0.65} cy={d.cy} r={d.r * 0.45} fill="#ffffff" />
                  <circle cx={d.cx} cy={d.cy} r={d.r * 0.46} fill="#ffd45e" />
                </g>
              ))}
              {/* Ribbon tie */}
              <rect x="27.5" y="42.5" width="9" height="3.2" rx="1.6" fill="#f7967d" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
              <path d="M20.5 31.5L32 52.8l11.2-20.8" stroke="#a86747" strokeWidth="1.35" />
              <path d="M21.5 31.2h21" stroke="#b39982" strokeWidth="1.0" />
              <circle cx="32" cy="18.5" r="2.8" stroke="#b88332" strokeWidth="1.0" />
              <circle cx="24" cy="23" r="2.4" stroke="#b88332" strokeWidth="0.95" />
              <circle cx="39.5" cy="23.5" r="2.3" stroke="#b88332" strokeWidth="0.95" />
              <path d="M27.8 44.2h8.4" stroke="#b8634d" strokeWidth="1.2" />
            </g>
          </g>
        )

      /* 6. 萌芽种子（周报里程碑） */
      case 'seed-growth':
        return (
          <g>
            <g filter="url(#cp-fill-tooth)">
              <circle cx="32" cy="32" r="22" fill="#e6f4d8" />
              <circle cx="32" cy="32" r="22" fill="url(#cp-hatch-light)" />
              {/* Warm loam mound */}
              <path d="M14 48c3.5-7 10.5-10.5 18-10.5S46.5 41 50 48H14Z" fill="#dfa57b" transform="translate(0.4 0.3)" />
              <path d="M14 48c3.5-7 10.5-10.5 18-10.5S46.5 41 50 48H14Z" fill="url(#cp-hatch-light)" />
              {/* Golden sun halo behind sprout */}
              <circle cx="32" cy="24" r="11" fill="#fff2bf" opacity="0.85" />
              {/* Two tender sprouting leaves */}
              <path d="M32 34c-9-1-14-6-13-12.5 7.5 0 12 4.5 13 12.5Z" fill="#88c77a" />
              <path d="M32 31.5c1.5-8.5 7-13.5 14.5-13-1 7.8-6 12.6-14.5 13Z" fill="#b3df9c" transform="translate(0.4 -0.3)" />
              {/* Little glowing pollen dots */}
              <circle cx="22" cy="17" r="2" fill="#ffd55f" />
              <circle cx="44" cy="15.5" r="1.6" fill="#ffd55f" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
              <path d="M15 47.6c3.5-6.6 10-10 17-10s13.5 3.4 17 10" stroke="#a86747" strokeWidth="1.35" />
              <path d="M32 38.5V23" stroke="#558255" strokeWidth="1.4" />
              <path d="M31.6 33.8c-8.2-1-13-5.8-12.2-11.8 5.4.2 9.4 3 11.4 8" stroke="#558255" strokeWidth="1.3" />
              <path d="M32.4 31.2c1.5-7.8 6.5-12.6 13.4-12.2-1 6.5-4.8 11-11.4 12" stroke="#558255" strokeWidth="1.3" />
              <path d="M23.5 25.8c2.6 1.8 5 4 7.2 6.8M41.5 23.2c-3 1.8-5.5 4-8 6.8" stroke="#7ba577" strokeWidth="0.95" />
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
      {render()}
    </svg>
  )
}

/**
 * L2 Weekly Cover Horizon Scene in C2 Soft Colored-Pencil:
 * Sunlit rolling sage & wheat hills, warm sun, drifting clouds, and tiny botanical foreground.
 */
export function C2WeeklyHorizonScene({ className = 'h-24 w-48 sm:h-28 sm:w-56' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 112" className={className} aria-hidden="true" focusable="false">
      <g filter="url(#cp-fill-tooth)">
        {/* Warm sunlit sky halo */}
        <circle cx="164" cy="34" r="24" fill="#fff3c8" opacity="0.88" />
        <circle cx="164" cy="34" r="14.5" fill="#ffd55f" />
        <circle cx="164" cy="34" r="14.5" fill="url(#cp-hatch-light)" />

        {/* Soft sky cloud */}
        <path
          d="M42 36a8.5 8.5 0 0 1 16-3.2 7.2 7.2 0 0 1 11.8 6.2 6 6 0 0 1-2 11.5H43.5a7.2 7.2 0 0 1-1.5-14.5Z"
          fill="#d7eefc"
        />
        <path
          d="M42 36a8.5 8.5 0 0 1 16-3.2 7.2 7.2 0 0 1 11.8 6.2 6 6 0 0 1-2 11.5H43.5a7.2 7.2 0 0 1-1.5-14.5Z"
          fill="url(#cp-hatch-light)"
        />

        {/* Far warm wheat hill */}
        <path d="M8 96c28-30 62-42 104-32 36 8 68-8 100 10v22H8Z" fill="#f4e0b1" />
        <path d="M8 96c28-30 62-42 104-32 36 8 68-8 100 10v22H8Z" fill="url(#cp-hatch-light)" />

        {/* Mid sage-green hill */}
        <path d="M8 98c44-24 88-18 134-34 28-10 52-4 70 10v24H8Z" fill="#b4df9e" />
        <path d="M8 98c44-24 88-18 134-34 28-10 52-4 70 10v24H8Z" fill="url(#cp-hatch-light)" />

        {/* Foreground meadow */}
        <path d="M8 98c50-12 104-14 204-2v4H8Z" fill="#8bc77d" />

        {/* Tiny wooden cabin silhouette on mid hill */}
        <path d="M138 71h18v12h-18V71Z" fill="#fff9ee" />
        <path d="M135 72l12-9 12 9h-24Z" fill="#f39d7d" />
        <rect x="145" y="75" width="4.5" height="6" rx="1" fill="#ffd86e" />
      </g>

      <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
        {/* Sun rays & open ochre arc */}
        <path d="M164 13v3.8M185 34h-3.8M179 19l-2.8 2.8M149 19l2.8 2.8" stroke="#e4a24a" strokeWidth="1.5" />
        <path d="M153 24a14.5 14.5 0 0 1 22-1" stroke="#c78d39" strokeWidth="1.15" />

        {/* Cloud whisper blue stroke */}
        <path d="M43 36.2a8.4 8.4 0 0 1 15.6-3 7 7 0 0 1 11.4 6 5.8 5.8 0 0 1-2 11.2H45.5" stroke="#6c99be" strokeWidth="1.15" />

        {/* Rolling hill soft colored-pencil contours */}
        <path d="M12 91c26-26 58-36 98-27" stroke="#c49d5a" strokeWidth="1.2" />
        <path d="M24 94c40-18 82-15 124-30 22-8 44-4 60 7" stroke="#679663" strokeWidth="1.3" />
        <path d="M10 99h200" stroke="#8aa884" strokeWidth="1.1" opacity="0.7" />

        {/* Tiny cottage strokes */}
        <path d="M136 71.5l11-8.4 11 8.4" stroke="#b8634d" strokeWidth="1.25" />
        <path d="M138.5 72v10.2h17V72" stroke="#9e846c" strokeWidth="1.1" />

        {/* Tiny birds + foreground wildflower sprig */}
        <path d="M102 36c3-3 6-3 8 0 2-3 5-3 8 0" stroke="#8a7460" strokeWidth="1.15" />
        <path d="M88 46c2-2 4-2 5.5 0 1.5-2 3.5-2 5.5 0" stroke="#9e8770" strokeWidth="1.0" />
        <path d="M36 96c-2-6-1-12 2-17M37 87c-5-2-7-6-6-9M38 84c4-2 7-5 7-8" stroke="#558255" strokeWidth="1.2" />
        <circle cx="38" cy="77" r="2.2" fill="#ffd55f" stroke="#b88332" strokeWidth="0.9" />
      </g>
    </svg>
  )
}

/**
 * L3 Harvest Hero Scene in C2 Soft Colored-Pencil:
 * Wrapped botanical bouquet (daisy, peach rose, tulip, eucalyptus) + tiny sunlit gift tag.
 */
export function C2HarvestCornerScene({ className = 'h-36 w-44 sm:h-44 sm:w-56' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 170" className={className} aria-hidden="true" focusable="false">
      <g filter="url(#cp-fill-tooth)">
        {/* Soft sunlit background halo (C3-like whisper depth behind C2 foreground bouquet) */}
        <circle cx="116" cy="78" r="64" fill="#fff4cf" opacity="0.76" />
        <circle cx="152" cy="46" r="18" fill="#ffe79e" opacity="0.6" />

        {/* Back kraft wrapping paper */}
        <path d="M62 78l44 76 48-76-18-16H80L62 78Z" fill="#e9c496" />
        <path d="M62 78l44 76 48-76-18-16H80L62 78Z" fill="url(#cp-hatch-light)" />

        {/* Eucalyptus & sage leaves */}
        <path d="M98 86c-22-8-34-24-30-42 18 4 28 18 30 42Z" fill="#89c77b" />
        <path d="M116 86c22-8 36-22 34-40-18 2-30 16-34 40Z" fill="#a8da95" />
        <path d="M108 78c-6-22-2-42 8-54 10 14 10 34-8 54Z" fill="#77b76e" />
        <path d="M108 78c-6-22-2-42 8-54 10 14 10 34-8 54Z" fill="url(#cp-hatch-light)" />

        {/* Left white daisy */}
        <g transform="translate(82 54)">
          <circle cx="0" cy="-10" r="6" fill="#ffffff" />
          <circle cx="0" cy="10" r="6" fill="#ffffff" />
          <circle cx="-10" cy="0" r="6" fill="#ffffff" />
          <circle cx="10" cy="0" r="6" fill="#ffffff" />
          <circle cx="-7" cy="-7" r="5.5" fill="#fffef9" />
          <circle cx="7" cy="-7" r="5.5" fill="#fffef9" />
          <circle cx="-7" cy="7" r="5.5" fill="#fffef9" />
          <circle cx="7" cy="7" r="5.5" fill="#fffef9" />
          <circle cx="0" cy="0" r="6.5" fill="#ffd55f" />
        </g>

        {/* Center warm peach-rose bloom */}
        <g transform="translate(114 44)">
          <circle cx="0" cy="0" r="17" fill="#ffad92" />
          <circle cx="0" cy="0" r="17" fill="url(#cp-hatch-light)" />
          <circle cx="-2" cy="-2" r="11" fill="#ffc4ae" />
          <circle cx="1" cy="1" r="6.5" fill="#f58d74" opacity="0.58" />
        </g>

        {/* Right tulip */}
        <g transform="translate(142 60) rotate(16)">
          <path d="M-12 2c0-13 5-20 12-20s12 7 12 20c0 8-5 12-12 12s-12-4-12-12Z" fill="#f7a0b6" />
          <path d="M-12 2c0-13 5-20 12-20s12 7 12 20c0 8-5 12-12 12s-12-4-12-12Z" fill="url(#cp-hatch-light)" />
          <path d="M-4 10c-2-10 0-22 4-26 4 4 6 16 4 26h-8Z" fill="#ffd2dc" opacity="0.55" />
        </g>

        {/* Front folded cream-kraft paper */}
        <path d="M68 82l38 72 42-72-40 16-40-16Z" fill="#f6dfb8" transform="translate(0.5 0.4)" />
        <path d="M68 82l38 72 42-72-40 16-40-16Z" fill="url(#cp-hatch-light)" />

        {/* Terracotta cotton ribbon & bow */}
        <rect x="92" y="118" width="29" height="7" rx="3.5" fill="#f59277" />
        <path d="M106 122c-12-7-20-3-18 4 2 6 11 4 18-4Z" fill="#f59277" />
        <path d="M107 122c12-7 20-3 18 4-2 6-11 4-18-4Z" fill="#ffac92" />
        <path d="M105 124l-8 17M109 124l9 16" stroke="#f59277" strokeWidth="4.2" strokeLinecap="round" />

        {/* Little hanging cream paper gift tag */}
        <g transform="translate(132 114) rotate(12)">
          <rect x="0" y="0" width="28" height="17" rx="3" fill="#fffdf7" />
          <circle cx="5" cy="8.5" r="1.8" fill="#e9c496" />
        </g>
      </g>

      {/* C2 Soft Hue-Matched Colored-Pencil Outlines */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
        {/* Bouquet paper contours */}
        <path d="M67.5 82.5L106 153.5l41.5-70.5" stroke="#a86747" strokeWidth="1.42" />
        <path d="M70 83l38 15 39-14.5" stroke="#b39982" strokeWidth="1.05" />
        <path d="M63 77.5l16-14.5M153 77l-16-14" stroke="#a86747" strokeWidth="1.2" />

        {/* Leaf contours & delicate veins */}
        <path d="M97 85c-20-7-31-22-28-39 14 3 23 14 26 32" stroke="#558255" strokeWidth="1.32" />
        <path d="M117 85c20-7 33-20 32-37-14 2-24 13-28 30" stroke="#558255" strokeWidth="1.32" />
        <path d="M76 55c7 7 13 15 19 25M142 56c-8 6-15 14-21 24" stroke="#7ba577" strokeWidth="0.95" />

        {/* Daisy center & rose swirl */}
        <circle cx="82" cy="54" r="6.3" stroke="#b88332" strokeWidth="1.15" />
        <path d="M100 39a16.5 16.5 0 0 1 28 2M126 55a16.5 16.5 0 0 1-24 1" stroke="#c06b57" strokeWidth="1.3" />
        <path d="M109 42c3-4 9-3 10 2s-4 8-9 6-5-6-2-8" stroke="#cf8470" strokeWidth="1.05" />

        {/* Tulip soft rose contour */}
        <g transform="translate(142 60) rotate(16)">
          <path d="M-11.5 2c0-12 4.8-19 11.5-19s11.5 7 11.5 19c0 7.5-4.8 11.5-11.5 11.5" stroke="#c46d86" strokeWidth="1.3" />
        </g>

        {/* Ribbon bow */}
        <path d="M92.5 121.5h28" stroke="#b8634d" strokeWidth="1.25" />
        <path d="M106 122c-11-6.5-18.5-2.8-16.8 3.6 1.8 5.4 10 3.6 16.8-3.6ZM107 122c11-6.5 18.5-2.8 16.8 3.6-1.8 5.4-10 3.6-16.8-3.6Z" stroke="#b8634d" strokeWidth="1.2" />

        {/* Gift tag */}
        <g transform="translate(132 114) rotate(12)">
          <rect x="0.4" y="0.4" width="27.2" height="16.2" rx="2.8" stroke="#a88c72" strokeWidth="1.05" />
          <path d="M10 6.8h12M10 11h8" stroke="#b39982" strokeWidth="0.95" />
        </g>

        {/* Floating warm sparkles */}
        <path d="M52 44v6m-3-3h6M172 34v5m-2.5-2.5h5M176 86v4.5m-2.25-2.25h4.5" stroke="#cf9e4c" strokeWidth="1.3" />
      </g>
    </svg>
  )
}

/**
 * L3 Empty Garden State Illustration in C2 Soft Colored-Pencil:
 * Terracotta pot with tiny sprout + kraft seed packet waiting for the first wish.
 */
export function C2EmptyGardenScene({ className = 'h-28 w-40' }: { className?: string }) {
  return (
    <svg viewBox="0 0 164 112" className={className} aria-hidden="true" focusable="false">
      <g filter="url(#cp-fill-tooth)">
        <ellipse cx="82" cy="64" rx="60" ry="38" fill="#fff4d5" opacity="0.72" />
        {/* Kraft seed packet leaning left */}
        <g transform="translate(36 38) rotate(-10)">
          <rect x="0" y="0" width="38" height="48" rx="4" fill="#f3d6aa" />
          <rect x="0" y="0" width="38" height="48" rx="4" fill="url(#cp-hatch-light)" />
          <rect x="7" y="10" width="24" height="22" rx="3" fill="#fffdf6" />
          <circle cx="19" cy="21" r="5" fill="#ffd55f" />
        </g>
        {/* Terracotta pot */}
        <path d="M76 58h48l-2 6H78l-2-6Z" fill="#eba77d" />
        <path d="M80 64h40l-4.5 28c-.6 3-2.5 4.5-5.5 4.5H90c-3 0-4.9-1.5-5.5-4.5L80 64Z" fill="#e0966b" />
        <path d="M80 64h40l-4.5 28c-.6 3-2.5 4.5-5.5 4.5H90c-3 0-4.9-1.5-5.5-4.5L80 64Z" fill="url(#cp-hatch-light)" />
        {/* Tiny tender sprout */}
        <path d="M100 58c-10-1-16-6.5-15-13.5 8.5 0 14 5 15 13.5Z" fill="#8cc97d" />
        <path d="M100 55c2-9 8-14.5 16-14-1 8.5-6.5 13.5-16 14Z" fill="#b4df9e" />
      </g>

      <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
        <path d="M26 97h112" stroke="#b39982" strokeWidth="1.15" opacity="0.75" />
        <g transform="translate(36 38) rotate(-10)">
          <rect x="0.5" y="0.5" width="37" height="47" rx="3.8" stroke="#a86747" strokeWidth="1.3" />
          <path d="M7 10h24v22H7z" stroke="#b39982" strokeWidth="0.95" />
          <path d="M10 38h18" stroke="#a86747" strokeWidth="1.0" />
        </g>
        <path d="M76.5 58.2h46.5l-1.8 5.4H78.5" stroke="#a86747" strokeWidth="1.32" />
        <path d="M80.5 64.5l4.2 27.2c.6 3 2.5 4.5 5.5 4.5h19.6c3 0 4.9-1.5 5.5-4.5l3.8-24.5" stroke="#a86747" strokeWidth="1.38" />
        <path d="M100 58V40" stroke="#558255" strokeWidth="1.35" />
        <path d="M99.5 57.5c-9-1-14.5-6-13.8-12.5 6 .2 10.6 3.5 12.6 8.8M100.5 54.8c2-8.2 7.5-13.4 14.8-13-1 7-5.2 11.6-12.4 12.8" stroke="#558255" strokeWidth="1.3" />
        <path d="M126 24v5m-2.5-2.5h5M72 26v4m-2-2h4" stroke="#cf9e4c" strokeWidth="1.25" />
      </g>
    </svg>
  )
}

/**
 * C2 Soft Colored-Pencil Rectangular Postmark Stamp for Redeemed Wish Tickets.
 */
export function C2PostmarkStamp({
  topText = 'WISH TICKET',
  bottomText = '待兑现 · 2026',
  className = 'h-12 w-24',
}: {
  topText?: string
  bottomText?: string
  className?: string
}) {
  return (
    <svg viewBox="0 0 116 62" className={className} aria-hidden="true" focusable="false">
      <g transform="rotate(-6 58 31)" filter="url(#cp-grain-soft)">
        <rect x="6" y="7" width="104" height="48" rx="9" fill="#fff4dd" opacity="0.82" />
        <rect
          x="6"
          y="7"
          width="104"
          height="48"
          rx="9"
          fill="none"
          stroke="#cf7e5c"
          strokeWidth="1.65"
          strokeDasharray="76 6 98 7 82 5"
          strokeLinecap="round"
        />
        <rect
          x="11"
          y="12"
          width="94"
          height="38"
          rx="6"
          fill="none"
          stroke="#d69c65"
          strokeWidth="0.95"
          strokeDasharray="4 3"
        />
        <text
          x="58"
          y="28"
          textAnchor="middle"
          fill="#a95e42"
          fontSize="9.5"
          fontWeight="800"
          letterSpacing="1.6"
        >
          {topText}
        </text>
        <line x1="22" y1="33.5" x2="94" y2="33.5" stroke="#d8a274" strokeWidth="0.9" />
        <text
          x="58"
          y="45"
          textAnchor="middle"
          fill="#9d643d"
          fontSize="9"
          fontWeight="700"
          letterSpacing="1"
        >
          {bottomText}
        </text>
      </g>
    </svg>
  )
}

/**
 * C2 Soft Colored-Pencil Flowers for the Harvest Flower Studio tab (keeps L3 studio 100% unified in C2 style).
 */
export function C2StudioFlower({
  flowerId,
  className = 'h-28 w-20',
}: {
  flowerId: 'flower-daisy' | 'flower-rose' | 'flower-tulip'
  className?: string
}) {
  return (
    <svg viewBox="0 0 80 108" className={className} aria-hidden="true" focusable="false">
      <g filter="url(#cp-fill-tooth)">
        {/* Stem & side leaf */}
        <path d="M40 42v58" stroke="#7fb974" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M40 72c-12-2-18-9-16-16 10 0 15 6 16 16Z" fill="#9bd38c" />
        <path d="M40 66c11-2 17-8 16-15-9 0-14 6-16 15Z" fill="#b7e2a0" />

        {flowerId === 'flower-daisy' && (
          <g transform="translate(40 30)">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-12"
                rx="5.4"
                ry="9.5"
                fill="#ffffff"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx="0" cy="0" r="8.2" fill="#ffd45e" />
          </g>
        )}

        {flowerId === 'flower-rose' && (
          <g transform="translate(40 29)">
            <circle cx="0" cy="0" r="18" fill="#f9afc0" />
            <circle cx="0" cy="0" r="18" fill="url(#cp-hatch-light)" />
            <circle cx="-2" cy="-2" r="11.5" fill="#ffc9d6" />
            <circle cx="1" cy="1" r="6.5" fill="#ea8da5" opacity="0.6" />
          </g>
        )}

        {flowerId === 'flower-tulip' && (
          <g transform="translate(40 31)">
            <path d="M-14 0c0-15 6-22 14-22s14 7 14 22c0 9-6 14-14 14S-14 9-14 0Z" fill="#ffad8d" />
            <path d="M-14 0c0-15 6-22 14-22s14 7 14 22c0 9-6 14-14 14S-14 9-14 0Z" fill="url(#cp-hatch-light)" />
            <path d="M-5 10c-2-10 0-24 5-28 5 4 7 18 5 28H-5Z" fill="#ffd6bc" opacity="0.65" />
          </g>
        )}
      </g>

      <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
        <path d="M40 44v55" stroke="#558255" strokeWidth="1.4" />
        <path d="M39.5 71.5c-11-2-16.5-8.5-15-15 7 .2 12 4 14 10" stroke="#558255" strokeWidth="1.2" />
        {flowerId === 'flower-daisy' && (
          <circle cx="40" cy="30" r="8" stroke="#b88332" strokeWidth="1.2" />
        )}
        {flowerId === 'flower-rose' && (
          <>
            <path d="M24 23a17.5 17.5 0 0 1 31 1M53 40a17.5 17.5 0 0 1-25 1" stroke="#c46d86" strokeWidth="1.35" />
            <path d="M34 27c3-4 10-3 11 2s-4 9-10 7-5-6-2-9" stroke="#d4899e" strokeWidth="1.1" />
          </>
        )}
        {flowerId === 'flower-tulip' && (
          <path d="M26.5 31c0-14 5.8-21 13.5-21s13.5 7 13.5 21c0 8.5-5.8 13.5-13.5 13.5" stroke="#b8634d" strokeWidth="1.35" />
        )}
      </g>
    </svg>
  )
}
