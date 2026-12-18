import type {
  CheckIn,
  EventRecord,
  Habit,
  KarmaEntry,
  Tag,
  Transaction,
  TimedActivity,
} from '../types/domain'
import { DATA_SCHEMA_VERSION, type PersistentData } from './storage'
import { formatDateTime } from './date'
import { formatTransactionCategory } from './transactionSubcategories'

export interface ExportRecordItem {
  id: string
  type: 'transaction' | 'event' | 'check-in'
  name: string
  occurredAt: string
  amount?: number
  karmaPoints: number
  tagIds: string[]
  note?: string
  startedAt?: string
  endedAt?: string
  endReason?: 'manual' | 'auto'
  sourceName?: string
}

export interface ExportSummary {
  habitPlansCount: number
  totalHabitsCount: number
  checkInsCount: number
  transactionsCount: number
  eventRecordsCount: number
  timedActivitiesCount?: number
  karmaEntriesCount: number
  tagsCount: number
}

export interface FullBackupPayload {
  version: string
  schemaVersion: number
  appName: string
  exportedAt: string
  summary: ExportSummary
  data: PersistentData
}

/**
 * CSV 单个字段转义规则：
 * 若包含逗号、双引号、回车或换行，用双引号包裹，并将内部双引号转义为两个双引号
 */
export function escapeCsvField(
  val: string | number | undefined | null,
): string {
  if (val === undefined || val === null) return ''
  const str = String(val)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * 将系统多实体列表整合成扁平的统一导出项列表
 */
export function buildExportRecords(
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[],
  habits: Habit[],
  karmaEntries: KarmaEntry[],
  timedActivities: TimedActivity[] = [],
): ExportRecordItem[] {
  const timerByRecordId = new Map(
    timedActivities.flatMap((timer) =>
      [timer.checkInId, timer.eventRecordId]
        .filter((id): id is string => Boolean(id))
        .map((id) => [id, timer] as const),
    ),
  )
  const karmaMap = new Map<string, number>()
  for (const entry of karmaEntries) {
    if (entry.source.recordId) {
      karmaMap.set(
        `${entry.source.type}:${entry.source.recordId}`,
        entry.points,
      )
    }
  }

  const items: ExportRecordItem[] = [
    ...transactions.map((tx): ExportRecordItem => ({
      id: tx.id,
      type: 'transaction',
      name: formatTransactionCategory(tx),
      occurredAt: tx.occurredAt,
      amount: tx.amount,
      karmaPoints: karmaMap.get(`transaction:${tx.id}`) ?? 0,
      tagIds: tx.tagIds ?? [],
      note: tx.note,
    })),
    ...eventRecords.map((ev): ExportRecordItem => ({
      id: ev.id,
      type: 'event',
      name: ev.title,
      occurredAt: ev.occurredAt,
      karmaPoints: karmaMap.get(`event:${ev.id}`) ?? 0,
      tagIds: ev.tagIds ?? [],
      note: ev.note,
      startedAt: timerByRecordId.get(ev.id)?.startedAt ?? ev.startedAt,
      endedAt: timerByRecordId.get(ev.id)?.endedAt ?? (ev.startedAt ? ev.occurredAt : undefined),
      endReason: timerByRecordId.get(ev.id)?.endReason,
      sourceName: timerByRecordId.has(ev.id) ? '独立计时事件' : undefined,
    })),
    ...checkIns.map((ci): ExportRecordItem => {
      const habit = habits.find((h) => h.id === ci.habitId)
      const timer = timerByRecordId.get(ci.id)
      return {
        id: ci.id,
        type: 'check-in',
        name: habit?.name ?? '习惯打卡',
        occurredAt: ci.occurredAt,
        karmaPoints:
          ci.karmaPoints +
          (timer?.rewardTiming === 'start'
            ? (karmaMap.get(`check-in:${timer.id}`) ?? 0)
            : 0),
        tagIds: ci.tagIds ?? [],
        note: ci.note,
        startedAt: timer?.startedAt,
        endedAt: timer?.endedAt,
        endReason: timer?.endReason,
        sourceName: timer ? '计时习惯' : undefined,
      }
    }),
  ]

  // 按发生时间倒序排列（最新的在最前）
  items.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )

  return items
}

/**
 * 将行为记录列表格式化为带 UTF-8 BOM 的 CSV 文本
 */
export function formatRecordsToCsv(
  records: ExportRecordItem[],
  tags: Tag[],
): string {
  const tagMap = new Map(tags.map((t) => [t.id, t.name]))
  const BOM = '\uFEFF'
  const header = [
    '发生时间',
    '行为类型',
    '名称或分类',
    '金额(元)',
    '关联标签',
    'Karma变动',
    '备注',
    '记录ID',
    '开始时间',
    '结束时间',
    '结束方式',
    '来源',
  ]
    .map(escapeCsvField)
    .join(',')

  const rows = records.map((record) => {
    const typeLabel =
      record.type === 'transaction'
        ? '消费支出'
        : record.type === 'event'
          ? '生活事件'
          : '习惯打卡'

    const timeStr = formatDateTime(record.occurredAt)
    const amountStr =
      typeof record.amount === 'number' ? record.amount.toFixed(2) : '-'
    const tagNames = record.tagIds
      .map((id) => tagMap.get(id))
      .filter((name): name is string => Boolean(name))
    const tagsStr = tagNames.length > 0 ? tagNames.join(' ') : '-'
    const karmaStr =
      record.karmaPoints > 0
        ? `+${record.karmaPoints}`
        : `${record.karmaPoints}`
    const noteStr = record.note?.trim() || '-'

    return [
      escapeCsvField(timeStr),
      escapeCsvField(typeLabel),
      escapeCsvField(record.name),
      escapeCsvField(amountStr),
      escapeCsvField(tagsStr),
      escapeCsvField(karmaStr),
      escapeCsvField(noteStr),
      escapeCsvField(record.id),
      escapeCsvField(record.startedAt ? formatDateTime(record.startedAt) : ''),
      escapeCsvField(record.endedAt ? formatDateTime(record.endedAt) : ''),
      escapeCsvField(
        record.endReason === 'auto'
          ? '自动结束'
          : record.endReason === 'manual'
            ? '手动结束'
            : '',
      ),
      escapeCsvField(record.sourceName),
    ].join(',')
  })

  return BOM + [header, ...rows].join('\n')
}

/**
 * 将持久化数据封装为带版本和汇总信息的全量 JSON 备份
 */
export function formatFullBackupToJson(
  data: PersistentData,
  now = new Date(),
): string {
  const allHabits = [
    ...(data.habitPlans ?? []).flatMap((p) => p.habits ?? []),
    ...(data.independentHabits ?? []),
  ]
  const payload: FullBackupPayload = {
    version: '1.0',
    schemaVersion: DATA_SCHEMA_VERSION,
    appName: 'karma-loop',
    exportedAt: now.toISOString(),
    summary: {
      habitPlansCount: data.habitPlans?.length ?? 0,
      totalHabitsCount: allHabits.length,
      checkInsCount: data.checkIns?.length ?? 0,
      transactionsCount: data.transactions?.length ?? 0,
      eventRecordsCount: data.eventRecords?.length ?? 0,
      timedActivitiesCount: data.timedActivities?.length ?? 0,
      karmaEntriesCount: data.karmaEntries?.length ?? 0,
      tagsCount: data.tags?.length ?? 0,
    },
    data: {
      themeId: data.themeId,
      habitPlans: data.habitPlans ?? [],
      independentHabits: data.independentHabits ?? [],
      activePlanId: data.activePlanId ?? '',
      checkIns: data.checkIns ?? [],
      timedActivities: data.timedActivities ?? [],
      transactions: data.transactions ?? [],
      eventRecords: data.eventRecords ?? [],
      karmaEntries: data.karmaEntries ?? [],
      tags: data.tags ?? [],
      customSubcategories: data.customSubcategories ?? {},
      customCategories: data.customCategories ?? [],
      shortcutRules: data.shortcutRules ?? {},
      categoryAllocationDefaults: data.categoryAllocationDefaults ?? {},
      wishes: data.wishes ?? [],
      floristryUnlocks: data.floristryUnlocks ?? [],
      bouquet: data.bouquet,
    },
  }

  return JSON.stringify(payload, null, 2)
}

/**
 * 生成规范化的导出文件名
 */
export function generateExportFilename(
  prefix: string,
  extension: 'csv' | 'json',
  date = new Date(),
): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const y = date.getFullYear()
  const m = pad(date.getMonth() + 1)
  const d = pad(date.getDate())
  const hh = pad(date.getHours())
  const mm = pad(date.getMinutes())
  const ss = pad(date.getSeconds())
  return `${prefix}-${y}${m}${d}-${hh}${mm}${ss}.${extension}`
}

/**
 * 触发浏览器 Blob 文件下载
 */
export function downloadBlobFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return
  }
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
