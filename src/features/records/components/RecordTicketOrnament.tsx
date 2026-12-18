type OrnamentKind = 'primary' | 'secondary' | 'double' | 'dashed' | 'diamond' | 'ruler' | 'travelArrow'

// Adapted from literary-ticket-kit/react/TicketPrimitives.tsx. Ink comes from the card's theme.
export function RecordTicketOrnament({ kind, className = '' }: { kind: OrnamentKind; className?: string }) {
  const arrow = kind === 'travelArrow'
  const ruler = kind === 'ruler'
  return <svg
    aria-hidden="true"
    focusable="false"
    className={`record-ticket-ornament ${className}`}
    viewBox={arrow ? '0 0 240 24' : ruler ? '0 0 320 20' : kind === 'diamond' ? '0 0 320 16' : '0 0 320 14'}
    preserveAspectRatio="none"
    fill="none"
  >
    {kind === 'primary' ? <>
      <path d="M8 7H312" stroke="currentColor" strokeWidth="1.25" />
      <path d="M8 4V10M312 4V10" stroke="currentColor" strokeWidth="1.25" />
    </> : null}
    {kind === 'secondary' ? <path d="M8 7H312" stroke="currentColor" strokeWidth=".8" opacity=".55" /> : null}
    {kind === 'double' ? <>
      <path d="M8 4H312" stroke="currentColor" strokeWidth="1.25" />
      <path d="M8 10H312" stroke="currentColor" strokeWidth=".8" opacity=".45" />
    </> : null}
    {kind === 'dashed' ? <path d="M8 7H312" stroke="currentColor" strokeWidth="1" strokeDasharray="6 5" /> : null}
    {kind === 'diamond' ? <>
      <path d="M8 8H148M172 8H312" stroke="currentColor" strokeWidth=".9" />
      <path d="M160 3L165 8L160 13L155 8Z" stroke="currentColor" strokeWidth=".9" />
      <circle cx="150" cy="8" r="1" fill="currentColor" />
      <circle cx="170" cy="8" r="1" fill="currentColor" />
    </> : null}
    {kind === 'ruler' ? <>
      <path d="M8 15H312" stroke="currentColor" strokeWidth=".8" />
      <path d="M8 5V15M46 11V15M84 8V15M122 11V15M160 5V15M198 11V15M236 8V15M274 11V15M312 5V15" stroke="currentColor" strokeWidth=".8" />
    </> : null}
    {arrow ? <>
      <path d="M8 12H220" stroke="currentColor" strokeWidth="1.4" />
      <path d="M208 5L220 12L208 19" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="8" cy="12" r="2" fill="currentColor" />
    </> : null}
  </svg>
}
