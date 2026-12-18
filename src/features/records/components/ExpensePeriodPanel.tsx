import { useEffect, useRef, useState } from 'react'
import {
  periodRange,
  shiftPeriod,
  summarizeExpenses,
  summarizeTrendSelection,
  trendSelectionRange,
  validRange,
  type DateRange,
  type PeriodMode,
} from '../../../lib/expensePeriod'
import type { Transaction } from '../../../types/domain'

interface Props {
  transactions: Transaction[]
  mode: PeriodMode
  onMode: (mode: PeriodMode) => void
  anchor: Date
  onAnchor: (date: Date) => void
  custom: DateRange
  onCustom: (range: DateRange) => void
  onConfirmedRange: (range: DateRange | null) => void
}

const money = (cents: number) => `¥${(cents / 100).toFixed(2)}`
const categoryColors = [
  '#27b8c5',
  '#8b5cf6',
  '#f59e0b',
  '#ef6b86',
  '#3b82f6',
  '#14b8a6',
  '#f97316',
]
const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T12:00:00`)
  date.setDate(date.getDate() + count)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const weekday = (day: string) =>
  `周${'日一二三四五六'[new Date(`${day}T12:00:00`).getDay()]}`
const shortDate = (day: string, showYear: boolean) => {
  const [year, month, date] = day.split('-')
  return `${showYear ? `${year}/` : ''}${Number(month)}/${Number(date)}`
}
const bucketInfo = (key: string, range: DateRange, mode: PeriodMode) => {
  const days =
    Math.round(
      (Date.parse(`${range.end}T00:00:00Z`) -
        Date.parse(`${range.start}T00:00:00Z`)) /
        86_400_000,
    ) + 1
  const grain =
    mode === 'quarter' || (mode === 'custom' && days > 31 && days <= 120)
      ? 'week'
      : mode === 'custom' && days > 120
        ? 'month'
        : 'day'
  if (grain === 'day') return { grain, start: key, end: key }
  const bucketStart = grain === 'month' ? `${key}-01` : key
  const start = bucketStart < range.start ? range.start : bucketStart
  const bucketEnd =
    grain === 'week'
      ? addDays(key, 6)
      : addDays(`${key}-01`, 32).slice(0, 7) + '-01'
  const end =
    grain === 'week'
      ? bucketEnd > range.end
        ? range.end
        : bucketEnd
      : addDays(bucketEnd, -1) > range.end
        ? range.end
        : addDays(bucketEnd, -1)
  return { grain, start, end }
}
const bucketLabel = (key: string, range: DateRange, mode: PeriodMode) => {
  const { grain, start, end } = bucketInfo(key, range, mode)
  return grain === 'day'
    ? `${start} 当日金额`
    : `${start} 至 ${end} ${grain === 'week' ? '当周金额' : '当月金额'}`
}
const axisLabel = (key: string, range: DateRange, mode: PeriodMode) => {
  const { grain, start, end } = bucketInfo(key, range, mode)
  const showYear = range.start.slice(0, 4) !== range.end.slice(0, 4)
  if (grain === 'day') return [shortDate(start, showYear), weekday(start)]
  if (grain === 'week')
    return [
      `${shortDate(start, showYear)} ${weekday(start)}`,
      `– ${shortDate(end, showYear)} ${weekday(end)}`,
    ]
  return [
    key.replace('-', '/'),
    `始 ${shortDate(start, false)} ${weekday(start)}`,
  ]
}
const labelWidth = (lines: string[]) =>
  Math.max(
    ...lines.map((line) =>
      Array.from(line).reduce(
        (width, char) => width + (/[\u4e00-\u9fff]/.test(char) ? 12 : 7),
        0,
      ),
    ),
  ) + 8

export function ExpensePeriodPanel({
  transactions,
  mode,
  onMode,
  anchor,
  onAnchor,
  custom,
  onCustom,
  onConfirmedRange,
}: Props) {
  const [draft, setDraft] = useState(custom)
  const [selected, setSelected] = useState<string | null>(null)
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null)
  const [selectedPoint, setSelectedPoint] = useState<{
    scope: string
    index: number
  } | null>(null)
  const [hoveredPoint, setHoveredPoint] = useState<{
    scope: string
    index: number
  } | null>(null)
  const [tipVisible, setTipVisible] = useState(false)
  const [selection, setSelection] = useState<{
    scope: string
    start: number
    end: number
  } | null>(null)
  const [confirmedSelection, setConfirmedSelection] = useState<{
    scope: string
    start: number
    end: number
  } | null>(null)
  const [drag, setDrag] = useState<{
    scope: string
    start: number
    end: number
    clientX: number
  } | null>(null)
  const [chartWidth, setChartWidth] = useState(700)
  const chartRef = useRef<SVGSVGElement>(null)
  const suppressChartClick = useRef(false)
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const observer = new ResizeObserver(() =>
      setChartWidth(chart.getBoundingClientRect().width),
    )
    observer.observe(chart)
    return () => observer.disconnect()
  }, [])
  const range = periodRange(mode, anchor, custom)
  const scope = `${mode}|${range.start}|${range.end}`
  useEffect(() => {
    setSelection(null)
    setConfirmedSelection(null)
    setSelectedPoint(null)
    setHoveredPoint(null)
    setTipVisible(false)
    setDrag(null)
  }, [scope])
  const summary = summarizeExpenses(transactions, range, mode)
  const max = Math.max(0, ...summary.trend.map((point) => point.cents))
  const left = Math.min(100, Math.max(70, chartWidth * 0.25))
  const right = chartWidth - 16
  const coordinates = summary.trend.map((point, index) => ({
    ...point,
    x:
      left +
      (summary.trend.length < 2
        ? 0
        : (index * (right - left)) / (summary.trend.length - 1)),
    y: 150 - (point.cents / (max || 1)) * 120,
  }))
  const activeSelection =
    drag?.scope === scope ? drag : selection?.scope === scope ? selection : null
  const start = activeSelection
    ? Math.min(activeSelection.start, activeSelection.end)
    : 0
  const end = activeSelection
    ? Math.max(activeSelection.start, activeSelection.end)
    : coordinates.length - 1
  const selectedCoordinates = coordinates.slice(start, end + 1)
  const bucketWidth =
    coordinates.length > 1 ? coordinates[1]!.x - coordinates[0]!.x : 24
  const highlightLeft = Math.max(
    left,
    (selectedCoordinates[0]?.x ?? left) - bucketWidth / 2,
  )
  const highlightRight = Math.min(
    right,
    (selectedCoordinates[selectedCoordinates.length - 1]?.x ?? right) +
      bucketWidth / 2,
  )
  const selectedTotals = activeSelection
    ? summarizeTrendSelection(summary.trend, start, end)
    : summary
  const displayedCount = selectedTotals.count
  const displayedCents = selectedTotals.cents
  const peakIndex = coordinates.reduce(
    (peak, point, index) =>
      point.cents > (coordinates[peak]?.cents ?? -1) ? index : peak,
    0,
  )
  const rowEnds: number[] = []
  const axisLabels = coordinates.map((point) => {
    const lines = axisLabel(point.key, range, mode)
    const width = labelWidth(lines)
    const x = Math.max(
      width / 2 + 2,
      Math.min(chartWidth - width / 2 - 2, point.x),
    )
    let row = rowEnds.findIndex((lastRight) => lastRight + 4 <= x - width / 2)
    if (row < 0) row = rowEnds.length
    rowEnds[row] = x + width / 2
    return { lines, x, row }
  })
  const chartHeight = 200 + Math.max(0, rowEnds.length - 1) * 34
  const currentPoint =
    (hoveredPoint?.scope === scope
      ? summary.trend[hoveredPoint.index]
      : undefined) ??
    (selectedPoint?.scope === scope
      ? summary.trend[selectedPoint.index]
      : undefined) ??
    summary.trend[summary.trend.length - 1]
  const currentIndex = currentPoint ? summary.trend.indexOf(currentPoint) : -1
  const currentLabel = currentPoint
    ? bucketLabel(currentPoint.key, range, mode)
    : ''
  const tooltipWidth = Math.min(220, chartWidth - 8)
  const tooltipX =
    currentIndex >= 0 && coordinates[currentIndex]
      ? Math.max(
          4,
          Math.min(
            chartWidth - tooltipWidth - 4,
            coordinates[currentIndex]!.x - tooltipWidth / 2,
          ),
        )
      : 4
  const pointIndexAt = (clientX: number) => {
    const bounds = chartRef.current?.getBoundingClientRect()
    if (!bounds || coordinates.length < 2) return 0
    const x = ((clientX - bounds.left) * chartWidth) / bounds.width
    return Math.max(
      0,
      Math.min(
        coordinates.length - 1,
        Math.round(((x - left) / (right - left)) * (coordinates.length - 1)),
      ),
    )
  }
  const trendPointIndex = (target: EventTarget): number | null => {
    const hit = (target as Element).closest?.('[data-trend-index]')
    return hit ? Number(hit.getAttribute('data-trend-index')) : null
  }
  const clearTrendSelection = () => {
    setSelection(null)
    setConfirmedSelection(null)
    setSelectedPoint(null)
    setHoveredPoint(null)
    setTipVisible(false)
    onConfirmedRange(null)
  }
  const confirmTrendSelection = (first: number, last: number) => {
    const start = Math.min(first, last)
    const end = Math.max(first, last)
    if (
      start === end &&
      confirmedSelection?.scope === scope &&
      confirmedSelection.start === start &&
      confirmedSelection.end === end
    ) {
      clearTrendSelection()
      return false
    }
    const next = { scope, start, end }
    setSelection(next)
    setConfirmedSelection(next)
    setSelectedPoint({ scope, index: last })
    onConfirmedRange(trendSelectionRange(summary.trend, start, end, range, mode))
    return true
  }
  const circumference = 2 * Math.PI * 65
  let sectorOffset = 0
  const selectedCategory = summary.categories.find(
    (item) => item.category === selected,
  )
  const tooltipCategory =
    summary.categories.find((item) => item.category === hoveredCategory) ??
    selectedCategory
  const editCustom = (next: DateRange) => {
    setDraft(next)
    if (validRange(next)) onCustom(next)
  }
  return (
    <section
      className="space-y-4 rounded-[var(--radius-card)] border border-soft bg-card p-4 shadow-sm sm:p-5"
      aria-label="阶段消费"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold text-primary">
          阶段消费
        </h2>
        {(
          [
            ['week', '周'],
            ['month', '月'],
            ['quarter', '季度'],
            ['custom', '自选'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onMode(value)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${mode === value ? 'bg-accent text-white' : 'bg-subtle text-secondary'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'custom' ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-secondary">
          <label>
            开始{' '}
            <input
              type="date"
              value={draft.start}
              onChange={(event) =>
                editCustom({ ...draft, start: event.target.value })
              }
              className="ml-1 rounded-lg border border-soft bg-subtle px-2 py-1.5"
            />
          </label>
          <label>
            结束{' '}
            <input
              type="date"
              value={draft.end}
              onChange={(event) =>
                editCustom({ ...draft, end: event.target.value })
              }
              className="ml-1 rounded-lg border border-soft bg-subtle px-2 py-1.5"
            />
          </label>
          {!validRange(draft) ? (
            <span className="text-negative">请选择有效的起止日期</span>
          ) : null}
        </div>
      ) : (
        <div className="flex items-center justify-between text-xs text-secondary">
          <button
            type="button"
            onClick={() => onAnchor(shiftPeriod(anchor, mode, -1))}
            className="font-semibold text-accent"
          >
            上一期
          </button>
          <span>
            {range.start} 至 {range.end}
          </span>
          <button
            type="button"
            onClick={() => onAnchor(shiftPeriod(anchor, mode, 1))}
            className="font-semibold text-accent"
          >
            下一期
          </button>
        </div>
      )}
      {mode === 'custom' ? (
        <p className="text-xs text-secondary">
          {range.start} 至 {range.end}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-subtle p-3">
          <p className="text-xs text-secondary">消费次数</p>
          <p className="mt-1 text-xl font-bold text-primary">
            {displayedCount} 次
          </p>
        </div>
        <div className="rounded-xl bg-subtle p-3">
          <p className="text-xs text-secondary">消费金额</p>
          <p className="mt-1 text-xl font-bold text-primary">
            {money(displayedCents)}
          </p>
        </div>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-primary">金额趋势</h3>
        <p className="mt-1 text-xs text-secondary" aria-live="polite">
          {currentPoint
            ? `${bucketLabel(currentPoint.key, range, mode)} ${money(currentPoint.cents)}`
            : `金额 ${money(0)}`}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">悬浮预览；点击数据点或日期筛选列表，拖动选择区间</p>
          {(selection?.scope === scope || confirmedSelection?.scope === scope) && (
            <button type="button" onClick={clearTrendSelection} className="text-xs font-semibold text-accent hover:underline">查看整个周期</button>
          )}
        </div>
        <div>
          <svg
            ref={chartRef}
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            role="group"
            aria-label={`金额趋势，合计${money(summary.cents)}`}
            className="mt-2 w-full"
            style={{ touchAction: 'none' }}
            onPointerDown={(event) => {
              const index = trendPointIndex(event.target)
              if (index === null) return
              setDrag({ scope, start: index, end: index, clientX: event.clientX })
              setHoveredPoint({ scope, index })
              setTipVisible(true)
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              if (!drag || drag.scope !== scope) return
              const index = Math.abs(event.clientX - drag.clientX) < 5 ? drag.start : pointIndexAt(event.clientX)
              setDrag({ ...drag, end: index })
              setHoveredPoint({ scope, index })
            }}
            onPointerUp={(event) => {
              if (!drag || drag.scope !== scope) return
              const end = Math.abs(event.clientX - drag.clientX) < 5 ? drag.start : pointIndexAt(event.clientX)
              const confirmed = confirmTrendSelection(drag.start, end)
              const bounds = event.currentTarget.getBoundingClientRect()
              if (confirmed) setTipVisible(
                event.clientX >= bounds.left && event.clientX <= bounds.right &&
                event.clientY >= bounds.top && event.clientY <= bounds.bottom,
              )
              setDrag(null)
              suppressChartClick.current = true
              window.setTimeout(() => { suppressChartClick.current = false }, 0)
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId)
            }}
            onPointerCancel={() => setDrag(null)}
            onMouseLeave={() => {
              setHoveredPoint(null)
              setTipVisible(false)
            }}
            onClick={(event) => {
              if (suppressChartClick.current) {
                suppressChartClick.current = false
                return
              }
              if (trendPointIndex(event.target) !== null) return
              setHoveredPoint(null)
              setTipVisible(false)
            }}
          >
            <defs>
              <linearGradient
                id="expense-trend-area"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#86dbe9" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#d8f5fa" stopOpacity="0.18" />
              </linearGradient>
            </defs>
            {activeSelection ? (
              <rect
                x={highlightLeft}
                y="29"
                width={Math.max(1, highlightRight - highlightLeft)}
                height="121"
                fill="#27b8c5"
                opacity="0.1"
                pointerEvents="none"
              />
            ) : null}
            {[30, 70, 110, 150].map((y) => (
              <g key={y}>
                <line
                  x1={left}
                  x2={right}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-soft"
                />
                <text
                  x={left - 5}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="currentColor"
                >
                  {money(Math.round((max * (150 - y)) / 120))}
                </text>
              </g>
            ))}
            {selectedCoordinates.length ? (
              <polygon
                points={
                  selectedCoordinates.length === 1
                    ? `${selectedCoordinates[0]!.x - 6},150 ${selectedCoordinates[0]!.x - 6},${selectedCoordinates[0]!.y} ${selectedCoordinates[0]!.x + 6},${selectedCoordinates[0]!.y} ${selectedCoordinates[0]!.x + 6},150`
                    : `${selectedCoordinates[0]!.x},150 ${selectedCoordinates.map((point) => `${point.x},${point.y}`).join(' ')} ${selectedCoordinates[selectedCoordinates.length - 1]!.x},150`
                }
                fill="url(#expense-trend-area)"
              />
            ) : null}
            <polyline
              points={coordinates
                .map((point) => `${point.x},${point.y}`)
                .join(' ')}
              fill="none"
              stroke="#27b8c5"
              strokeWidth="2.5"
              opacity={activeSelection ? 0.28 : 1}
            />
            {activeSelection ? (
              <polyline
                points={selectedCoordinates
                  .map((point) => `${point.x},${point.y}`)
                  .join(' ')}
                fill="none"
                stroke="#17a9c4"
                strokeWidth="3.5"
              />
            ) : null}
            {coordinates.map((point, index) => (
              <g key={point.key}>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={index === peakIndex && point.cents > 0 ? 6 : 5}
                  fill={
                    index === peakIndex && point.cents > 0
                      ? '#0e7490'
                      : '#27b8c5'
                  }
                  opacity={
                    activeSelection && (index < start || index > end) ? 0.4 : 1
                  }
                />
                <circle
                  key={point.key}
                  cx={point.x}
                  cy={point.y}
                  r="15"
                  fill="transparent"
                  role="button"
                  tabIndex={0}
                  data-trend-index={index}
                  aria-label={`${bucketLabel(point.key, range, mode)} ${money(point.cents)}`}
                  onMouseEnter={() => {
                    if (drag?.scope === scope) return
                    setSelection({ scope, start: index, end: index })
                    setSelectedPoint({ scope, index })
                    setHoveredPoint({ scope, index })
                    setTipVisible(true)
                  }}
                  onFocus={() => {
                    setSelection({ scope, start: index, end: index })
                    setHoveredPoint({ scope, index })
                    setTipVisible(true)
                  }}
                  onBlur={() => setHoveredPoint(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      if (confirmTrendSelection(index, index)) setTipVisible(true)
                    }
                  }}
                >
                  <title>{`${point.key}: ${money(point.cents)}`}</title>
                </circle>
              </g>
            ))}
            {coordinates.map((point, index) => {
              const label = axisLabels[index]!
              const y = 176 + label.row * 34
              return (
                <g key={point.key}>
                  <line
                    x1={point.x}
                    y1="155"
                    x2={label.x}
                    y2={y - 13}
                    stroke="currentColor"
                    opacity="0.28"
                  />
                  <text
                    x={label.x}
                    y={y}
                    textAnchor="middle"
                    role="button"
                    tabIndex={0}
                    data-trend-index={index}
                    aria-label={`${bucketLabel(point.key, range, mode)} ${money(point.cents)}`}
                    className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                    onMouseEnter={() => {
                      if (drag?.scope === scope) return
                      setSelection({ scope, start: index, end: index })
                      setSelectedPoint({ scope, index })
                      setHoveredPoint({ scope, index })
                      setTipVisible(true)
                    }}
                    onFocus={() => {
                      setSelection({ scope, start: index, end: index })
                      setHoveredPoint({ scope, index })
                      setTipVisible(true)
                    }}
                    onBlur={() => setHoveredPoint(null)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        if (confirmTrendSelection(index, index)) setTipVisible(true)
                      }
                    }}
                    fontSize="12"
                    fontWeight={
                      index === 0 ||
                      index === coordinates.length - 1 ||
                      index === peakIndex
                        ? 700
                        : 400
                    }
                    fill="currentColor"
                  >
                    <tspan x={label.x}>{label.lines[0]}</tspan>
                    <tspan x={label.x} dy="14">
                      {label.lines[1]}
                    </tspan>
                  </text>
                </g>
              )
            })}
            {tipVisible && currentIndex >= 0 && coordinates[currentIndex] ? (
              <g pointerEvents="none">
                <rect
                  x={tooltipX}
                  y="2"
                  width={tooltipWidth}
                  height="42"
                  rx="6"
                  fill="#155e75"
                />
                <text x={tooltipX + 8} y="17" fontSize="12" fill="white">
                  {currentLabel.replace(/ 当[日周月]金额$/, '')}
                </text>
                <text x={tooltipX + 8} y="34" fontSize="12" fill="white">
                  {`${currentLabel.match(/当[日周月]金额$/)?.[0] ?? '金额'} ${money(currentPoint!.cents)}`}
                </text>
              </g>
            ) : null}
          </svg>
        </div>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-primary">类目消费额度</h3>
        {summary.categories.length === 0 ? (
          <p className="mt-2 text-xs text-secondary">此阶段暂无消费</p>
        ) : (
          <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
            <svg
              viewBox="0 0 180 180"
              role="group"
              aria-label="类目消费额度饼图"
              className="size-44 shrink-0"
            >
              <circle
                cx="90"
                cy="90"
                r="65"
                fill="none"
                stroke="currentColor"
                strokeWidth="34"
                className="text-subtle"
              />
              {summary.categories.map((item, index) => {
                const length = (item.cents / summary.cents) * circumference
                const offset = sectorOffset
                sectorOffset += length
                return (
                  <circle
                    key={item.category}
                    cx="90"
                    cy="90"
                    r="65"
                    fill="none"
                    stroke={categoryColors[index % categoryColors.length]}
                    strokeWidth="34"
                    strokeDasharray={`${length} ${circumference - length}`}
                    strokeDashoffset={-offset}
                    transform="rotate(-90 90 90)"
                    role="button"
                    tabIndex={0}
                    className="outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    aria-label={`${item.category} ${money(item.cents)} ${Math.round((item.cents / summary.cents) * 100)}%`}
                    onMouseEnter={() => setHoveredCategory(item.category)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    onFocus={() => setHoveredCategory(item.category)}
                    onBlur={() => setHoveredCategory(null)}
                    onClick={() => setSelected(item.category)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setSelected(item.category)
                      }
                    }}
                  />
                )
              })}
              {tooltipCategory ? (
                <g
                  pointerEvents="none"
                  aria-label={`${tooltipCategory.category} ${money(tooltipCategory.cents)}`}
                >
                  <rect
                    x="23"
                    y="68"
                    width="134"
                    height="44"
                    rx="7"
                    fill="#155e75"
                  />
                  <text
                    x="90"
                    y="86"
                    textAnchor="middle"
                    fontSize="12"
                    fill="white"
                  >
                    {tooltipCategory.category}
                  </text>
                  <text
                    x="90"
                    y="102"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="white"
                  >
                    {money(tooltipCategory.cents)}
                  </text>
                </g>
              ) : null}
            </svg>
            <div className="w-full space-y-2">
              {summary.categories.map((item, index) => (
                <button
                  key={item.category}
                  type="button"
                  onClick={() =>
                    setSelected(
                      selected === item.category ? null : item.category,
                    )
                  }
                  className="block w-full text-left text-xs"
                  aria-expanded={selected === item.category}
                >
                  <span className="flex justify-between gap-2">
                    <span className="font-medium text-primary">
                      <span
                        className="mr-2 inline-block size-2.5 rounded-full"
                        style={{
                          backgroundColor:
                            categoryColors[index % categoryColors.length],
                        }}
                        aria-hidden="true"
                      />
                      {item.category}
                    </span>
                    <span className="text-secondary">
                      {money(item.cents)} ·{' '}
                      {Math.round((item.cents / summary.cents) * 100)}%
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        {selectedCategory ? (
          <div className="mt-3 rounded-xl border border-soft bg-subtle p-3 text-xs text-secondary">
            <p className="mb-2 font-semibold text-primary">
              {selectedCategory.category}详情
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <span>{selectedCategory.count} 次</span>
              <span>平均 {money(selectedCategory.averageCents)}</span>
              <span>最高 {money(selectedCategory.maxCents)}</span>
              <span>最低 {money(selectedCategory.minCents)}</span>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
