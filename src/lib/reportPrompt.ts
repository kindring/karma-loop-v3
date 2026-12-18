import { getLocalDateKey } from './date'
import type { LifePeriodReport } from './lifeWeeklyReport'

export type ReportPromptPresetId = 'gentle-review' | 'habit-time' | 'expense-insight'

export interface ReportPromptPreset {
  id: ReportPromptPresetId
  name: string
  description: string
  template: string
}

export interface ReportPromptPreference {
  presetId: ReportPromptPresetId
  customByPreset: Partial<Record<ReportPromptPresetId, string>>
}

export const REPORT_PROMPT_STORAGE_KEY = 'karma_loop_report_prompt_v1'

export const REPORT_PROMPT_PRESETS: readonly ReportPromptPreset[] = [
  {
    id: 'gentle-review',
    name: '温和生活复盘',
    description: '肯定亮点、观察节奏、给出 1–2 个轻量微调建议',
    template: [
      '请作为温和、克制、富有洞察力的个人生活复盘伙伴，阅读下方我的生活周期报告，并按以下结构回复：',
      '1. 值得肯定的亮点：从真实记录中提炼 2–3 个具体做得好的地方，避免空泛夸奖；',
      '2. 生活节奏观察：结合习惯打卡、时间去向、消费与关键词，总结这段时间的状态特征；',
      '3. 轻量微调建议：提出 1–2 个低门槛、下一周期就能执行的小调整；',
      '4. 一句温和收尾：结合我的复盘感想（如有），写一句不施压的鼓励。',
    ].join('\n'),
  },
  {
    id: 'habit-time',
    name: '习惯与时间诊断',
    description: '分析习惯稳定性、时间分配与可执行优化',
    template: [
      '请作为习惯养成与时间管理教练，基于下方周期报告中的真实数据做一次简洁务实的诊断：',
      '1. 习惯稳定性：指出执行最稳与波动较大的习惯，分析可能原因；',
      '2. 时间投入结构：根据已记录活动时长组成，评估精力分配是否与习惯重点一致；',
      '3. 下一周期行动清单：给出最多 3 条具体、可衡量的节奏优化建议，避免过度理想化。',
    ].join('\n'),
  },
  {
    id: 'expense-insight',
    name: '消费结构分析',
    description: '梳理开销占比、识别主要来源与温和预算建议',
    template: [
      '请作为理性且不苛责的个人财务复盘助手，结合下方周期报告中的消费与生活片段进行分析：',
      '1. 开销结构概览：总结主要支出分类与占比特征；',
      '2. 场景与习惯关联：结合备注、标签与生活片段，区分刚性生活开销与弹性／情绪消费；',
      '3. 下一周期温和建议：给出 2–3 条不影响生活幸福感的实用消费优化思路。',
    ].join('\n'),
  },
] as const

const PRESET_IDS = new Set<string>(REPORT_PROMPT_PRESETS.map((item) => item.id))

export function getPromptPreset(id: ReportPromptPresetId): ReportPromptPreset {
  return REPORT_PROMPT_PRESETS.find((item) => item.id === id) ?? REPORT_PROMPT_PRESETS[0]!
}

export function defaultReportPromptPreference(): ReportPromptPreference {
  return { presetId: 'gentle-review', customByPreset: {} }
}

export function loadReportPromptPreference(
  storage?: Pick<Storage, 'getItem'> | null,
): ReportPromptPreference {
  const target = storage === undefined
    ? (typeof window !== 'undefined' ? window.localStorage : null)
    : storage
  if (!target) return defaultReportPromptPreference()
  try {
    const raw = target.getItem(REPORT_PROMPT_STORAGE_KEY)
    if (!raw) return defaultReportPromptPreference()
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaultReportPromptPreference()
    }
    const candidate = parsed as { presetId?: unknown; customByPreset?: unknown }
    const presetId: ReportPromptPresetId =
      typeof candidate.presetId === 'string' && PRESET_IDS.has(candidate.presetId)
        ? (candidate.presetId as ReportPromptPresetId)
        : 'gentle-review'
    const customByPreset: Partial<Record<ReportPromptPresetId, string>> = {}
    if (candidate.customByPreset && typeof candidate.customByPreset === 'object' && !Array.isArray(candidate.customByPreset)) {
      for (const [key, value] of Object.entries(candidate.customByPreset as Record<string, unknown>)) {
        if (PRESET_IDS.has(key) && typeof value === 'string') {
          customByPreset[key as ReportPromptPresetId] = value
        }
      }
    }
    return { presetId, customByPreset }
  } catch {
    return defaultReportPromptPreference()
  }
}

export function saveReportPromptPreference(
  preference: ReportPromptPreference,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const target = storage === undefined
    ? (typeof window !== 'undefined' ? window.localStorage : null)
    : storage
  if (!target) return
  try {
    target.setItem(REPORT_PROMPT_STORAGE_KEY, JSON.stringify(preference))
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function resolvePromptText(preference: ReportPromptPreference): string {
  const custom = preference.customByPreset[preference.presetId]
  return custom !== undefined ? custom : getPromptPreset(preference.presetId).template
}

export function isPresetCustomized(
  preference: ReportPromptPreference,
  presetId: ReportPromptPresetId = preference.presetId,
): boolean {
  const custom = preference.customByPreset[presetId]
  return custom !== undefined && custom !== getPromptPreset(presetId).template
}

export function updatePresetPromptText(
  preference: ReportPromptPreference,
  text: string,
): ReportPromptPreference {
  const preset = getPromptPreset(preference.presetId)
  const customByPreset = { ...preference.customByPreset }
  if (text === preset.template) {
    delete customByPreset[preference.presetId]
  } else {
    customByPreset[preference.presetId] = text
  }
  return { ...preference, customByPreset }
}

export function resetPresetPromptText(
  preference: ReportPromptPreference,
  presetId: ReportPromptPresetId = preference.presetId,
): ReportPromptPreference {
  const customByPreset = { ...preference.customByPreset }
  delete customByPreset[presetId]
  return { ...preference, customByPreset }
}

function formatMinutes(minutes: number): string {
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return `${hours} 小时${rest ? ` ${rest} 分钟` : ''}`
  }
  return `${minutes} 分钟`
}

function formatMoney(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`
}

function formatSigned(value: number): string {
  return value === 0 ? '0' : value > 0 ? `+${value}` : String(value)
}

export interface FormatReportPromptOptions {
  mode: 'week' | 'month'
  periodTitle: string
  isCurrentPeriod?: boolean
  reflection?: string
}

/**
 * RPE-003: Formats a weekly or monthly LifePeriodReport into clean structured Markdown
 * containing only real facts from the period.
 */
export function formatReportForPrompt(
  report: LifePeriodReport,
  options: FormatReportPromptOptions,
): string {
  const modeLabel = options.mode === 'week' ? '周报' : '月报'
  const lines: string[] = [
    `# Karma Loop 生活${modeLabel} · ${options.periodTitle}`,
    `周期范围：${report.start} 至 ${report.end}${options.isCurrentPeriod ? '（截至今日）' : ''}`,
  ]

  const hasKarma = report.karma.earned !== 0 || report.karma.spent !== 0
  const hasFacts = report.recordCount > 0 || report.timedMinutes > 0 || hasKarma

  if (!hasFacts) {
    lines.push('', '本周期暂无生活记录。')
  } else {
    const overview: string[] = [
      `- 生活记录：${report.recordCount} 条（分布在 ${report.activeDays}/${report.days.length} 天）`,
      `- 习惯打卡：${report.checkInCount} 次`,
    ]
    if (report.timedMinutes > 0) {
      overview.push(`- 已记录活动时长：${formatMinutes(report.timedMinutes)}`)
    }
    if (report.expenseCents > 0) {
      overview.push(`- 生活消费：${formatMoney(report.expenseCents)}（共 ${report.expenseCount} 笔）`)
    }
    if (hasKarma) {
      overview.push(
        `- Karma 变动：获得 ${report.karma.earned}，消耗 ${report.karma.spent}，净变化 ${formatSigned(report.karma.net)}`,
      )
    }
    lines.push('', '## 整体概览', ...overview)
  }

  if (report.habits.length > 0) {
    lines.push('', '## 习惯打卡')
    for (const habit of report.habits) {
      const details = [`${habit.count} 次`, `${habit.activeDays} 天`]
      if (habit.timedMinutes > 0) details.push(`计时 ${formatMinutes(habit.timedMinutes)}`)
      if (habit.goal) {
        const achieved = habit.goal.progress >= habit.goal.target ? '（已达成）' : ''
        details.push(`当前周期目标 ${habit.goal.progress}/${habit.goal.target} ${habit.goal.unit}${achieved}`)
      }
      lines.push(`- ${habit.name}：${details.join('，')}`)
    }
  }

  if (report.activityComposition.length > 0) {
    lines.push('', '## 时间去向')
    for (const item of report.activityComposition) {
      lines.push(`- ${item.title}：${formatMinutes(item.minutes)}`)
    }
  }

  if (report.expenseCents > 0) {
    const positiveCategories = report.categories.filter((item) => item.cents > 0)
    lines.push('', `## 生活开销（共 ${formatMoney(report.expenseCents)} / ${report.expenseCount} 笔）`)
    for (const item of positiveCategories) {
      lines.push(`- ${item.category}：${formatMoney(item.cents)}（${item.percent}%）`)
    }
  }

  if (report.karma.redemptions.length > 0) {
    lines.push('', '## Karma 兑换记录')
    for (const item of report.karma.redemptions) {
      lines.push(`- ${item.label}：-${item.points} Karma`)
    }
  }

  if (report.themes.length > 0) {
    lines.push('', '## 高频主题标签')
    lines.push(report.themes.map((theme) => `#${theme.name}（${theme.count}）`).join('、'))
  }

  if (report.moments.length > 0) {
    lines.push('', '## 生活片段与备注')
    for (const moment of report.moments) {
      const dateKey = getLocalDateKey(moment.occurredAt)
      lines.push(`- [${dateKey} · ${moment.source}] ${moment.title}`)
      if (moment.note?.trim()) {
        const indented = moment.note
          .trim()
          .split('\n')
          .map((line) => `  ${line}`)
          .join('\n')
        lines.push(indented)
      }
    }
  }

  if (options.reflection?.trim()) {
    lines.push('', '## 我的复盘感想', options.reflection.trim())
  }

  return lines.join('\n')
}

export function composeFullReportPrompt(promptText: string, reportMarkdown: string): string {
  const cleanPrompt = promptText.trim()
  const cleanReport = reportMarkdown.trim()
  if (!cleanPrompt) return cleanReport
  if (!cleanReport) return cleanPrompt
  return `${cleanPrompt}\n\n---\n\n${cleanReport}`
}
