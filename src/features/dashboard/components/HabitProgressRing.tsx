import type { DayDotRingResult } from '../../../lib/habitProgress'

interface HabitProgressRingProps {
  ringData: DayDotRingResult
  planName?: string
  onSelectDate: (dateKey: string) => void
}

export function HabitProgressRing({
  ringData,
  planName,
  onSelectDate,
}: HabitProgressRingProps) {
  const { dots, activeDaysCount, cycleDays, selectedDateKey } = ringData

  const radius = 68
  const center = { cx: 80, cy: 80 }

  return (
    <div className="flex flex-col items-center justify-center pb-1 sm:pt-2 sm:pb-2">
      <div className="relative flex w-full min-w-0 max-w-[11rem] flex-col items-center justify-center sm:max-w-[17.5rem]">
        {/* GAP-SEMI-001 & GAP-BASELINE-ALIGN: Semicircle Arc SVG Canvas */}
        <svg
          className="w-full overflow-visible"
          viewBox="0 0 160 96"
          aria-label="本周活跃天数点阵"
        >
          {/* Subtle semicircle background guide arc */}
          <path
            d={`M ${center.cx - radius} ${center.cy} A ${radius} ${radius} 0 0 1 ${center.cx + radius} ${center.cy}`}
            className="text-subtle stroke-current"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            fill="none"
          />

          {/* GAP-BASELINE-ALIGN: Plan name and summary aligned flat with semicircle baseline (y = 80) */}
          {planName && (
            <text
              x={center.cx}
              y={center.cy - 16}
              textAnchor="middle"
              dominantBaseline="central"
              className="select-none text-[13px] font-bold fill-primary tracking-tight"
            >
              {planName}
            </text>
          )}

          <text
            x={center.cx}
            y={center.cy}
            textAnchor="middle"
            dominantBaseline="central"
            className="select-none text-[10px] font-medium fill-muted"
          >
            本周活跃 {activeDaysCount} / {cycleDays} 天
          </text>

          {/* Interactive Semicircle Day Dots (HP-006, HP-007) */}
          {dots.map((dot) => {
            const isSelected = dot.dateKey === selectedDateKey

            // Distinct styling for past, today, and future
            let dotFillClass = 'fill-subtle stroke-soft text-muted'
            if (dot.isToday) {
              dotFillClass =
                'fill-accent-soft stroke-accent-strong stroke-[2px] text-accent-strong'
            } else if (dot.isPast && dot.hasCheckIn) {
              dotFillClass =
                'fill-accent-strong stroke-accent-strong text-white'
            } else if (dot.isPast && !dot.hasCheckIn) {
              dotFillClass = 'fill-subtle stroke-soft text-muted'
            } else if (dot.isFuture) {
              dotFillClass = 'fill-subtle/30 stroke-soft/40 text-muted/40'
            }

            // In-place center scaling (no position shift) and no hover for today
            const hoverClass = dot.isToday
              ? ''
              : 'transition-transform duration-200 hover:scale-115'

            return (
              <g
                key={dot.dateKey}
                onClick={() => onSelectDate(dot.dateKey)}
                style={{
                  transformOrigin: `${dot.cx}px ${dot.cy}px`,
                  outline: 'none',
                }}
                className={`cursor-pointer outline-none select-none focus:outline-none focus-visible:outline-none ${hoverClass}`}
                role="button"
                tabIndex={0}
                aria-label={`${dot.label} (${dot.dateKey}) - ${dot.hasCheckIn ? '已打卡' : '未打卡'}`}
              >
                <circle cx={dot.cx} cy={dot.cy} r={17} fill="transparent" />
                {/* Base Dot */}
                <circle
                  cx={dot.cx}
                  cy={dot.cy}
                  r={isSelected ? 11 : 9.5}
                  className={`${dotFillClass} transition-all`}
                />

                {/* Dot Inner Label */}
                <text
                  x={dot.cx}
                  y={dot.cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`pointer-events-none select-none text-[9px] font-bold ${
                    dot.isPast && dot.hasCheckIn
                      ? 'fill-white'
                      : dot.isToday
                        ? 'fill-accent-strong'
                        : dot.isFuture
                          ? 'fill-muted/50'
                          : 'fill-muted'
                  }`}
                >
                  {dot.label}
                </text>

                {/* Subtle active indicator dot below selected node (no outline) */}
                {isSelected && (
                  <circle
                    cx={dot.cx}
                    cy={dot.cy + 14}
                    r={2}
                    className="fill-accent-strong"
                  />
                )}
              </g>
            )
          })}
        </svg>
      </div>

      <p className="mt-2 hidden text-[0.7rem] text-muted sm:block">
        点击天数节点查看对应记录
      </p>
    </div>
  )
}
