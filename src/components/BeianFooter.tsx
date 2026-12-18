import { APP_LEGAL_INFO } from '../lib/legalInfo'

interface BeianFooterProps {
  className?: string
  compact?: boolean
}

export function BeianFooter({ className = '', compact = false }: BeianFooterProps) {
  const { appName, domain, icpWebNumber, icpAppNumber, miitUrl } = APP_LEGAL_INFO
  const hasWeb = Boolean(icpWebNumber)
  const hasApp = Boolean(icpAppNumber)

  return (
    <footer
      className={`text-center text-xs text-muted ${compact ? 'space-y-1' : 'space-y-1.5'} ${className}`}
    >
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <span>
          © {new Date().getFullYear()} {appName} ({domain})
        </span>
        {hasWeb ? (
          <a
            href={miitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-soft underline-offset-2 transition-colors hover:text-accent-strong"
          >
            {icpWebNumber}
          </a>
        ) : (
          <a
            href={miitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-soft underline-offset-2 transition-colors hover:text-accent-strong"
          >
            ICP 备案信息（工信部查询）
          </a>
        )}
        {hasApp ? (
          <a
            href={miitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-soft underline-offset-2 transition-colors hover:text-accent-strong"
          >
            APP备案：{icpAppNumber}
          </a>
        ) : null}
      </div>
    </footer>
  )
}
