import type { PersistentData } from './storage'
import {
  ASSET_COLLECTIONS,
  ID_COLLECTIONS,
  SCALAR_FIELDS,
  stableStringify,
} from './dataDiff'

export type ConflictDiffKind = 'local_only' | 'server_only' | 'modified'
export type ConflictSideChoice = 'local' | 'server'

export interface ConflictDiffEntry {
  key: string
  collection?: string
  itemId?: string
  field?: string
  section: string
  kind: ConflictDiffKind
  title: string
  localSummary: string
  serverSummary: string
  localValue: unknown
  serverValue: unknown
}

const SECTION_LABELS: Record<string, string> = {
  transactions: '消费记录',
  eventRecords: '事件记录',
  checkIns: '习惯打卡',
  timedActivities: '计时活动',
  karmaEntries: 'Karma 点数',
  habitPlans: '习惯计划',
  independentHabits: '独立习惯',
  tags: '标签',
  wishes: '愿望',
  visions: '长期愿景',
  floristryUnlocks: '花艺解锁',
  meta: '应用配置',
}

const FIELD_LABELS: Record<string, string> = {
  themeId: '主题配色',
  activePlanId: '当前习惯计划',
  customSubcategories: '自定义子分类',
  customCategories: '自定义大类',
  shortcutRules: '快捷记账规则',
  categoryAllocationDefaults: '分类分摊默认值',
  bouquet: '花束搭配',
  weeklyReflections: '周报反思',
  transactionBaseKarma: '消费基础 Karma',
  tagGroups: '标签分组',
  expenseCategories: '消费大类',
}

function summarizeItem(collection: string, item: unknown): string {
  if (!item || typeof item !== 'object') return '（无）'
  const rec = item as Record<string, unknown>
  if (collection === 'transactions') {
    const amount = Number(rec.amount ?? 0).toFixed(2)
    const cat = String(rec.category ?? '未分类')
    const sub = rec.subcategory ? `/${String(rec.subcategory)}` : ''
    const note = rec.note ? ` · ${String(rec.note)}` : ''
    const time = String(rec.occurredAt ?? '').slice(0, 16).replace('T', ' ')
    return `¥${amount} · ${cat}${sub}${note}${time ? ` (${time})` : ''}`
  }
  if (collection === 'eventRecords') {
    const title = String(rec.title ?? '未命名事件')
    const note = rec.note ? ` · ${String(rec.note)}` : ''
    const time = String(rec.occurredAt ?? '').slice(0, 16).replace('T', ' ')
    return `${title}${note}${time ? ` (${time})` : ''}`
  }
  if (collection === 'checkIns') {
    const time = String(rec.occurredAt ?? rec.date ?? '')
      .slice(0, 19)
      .replace('T', ' ')
    const pts = Number(rec.karmaPoints ?? 0)
    return `${time ? `${time} · ` : ''}${pts >= 0 ? `+${pts}` : pts} Karma`
  }
  if (collection === 'timedActivities') {
    const title = String(rec.title ?? '计时活动')
    const state = rec.endedAt ? '已结束' : rec.pausedAt ? '已暂停' : '进行中'
    const start = String(rec.startedAt ?? '').slice(11, 19)
    const end = rec.endedAt ? String(rec.endedAt).slice(11, 19) : ''
    const range = start && end ? ` ${start}→${end}` : start ? ` ${start}` : ''
    return `${title} [${state}${range}]`
  }
  if (collection === 'karmaEntries') {
    const pts = Number(rec.points ?? 0)
    const detail = String(rec.detail ?? '')
    return `${pts >= 0 ? `+${pts}` : pts} Karma${detail ? ` · ${detail}` : ''}`
  }
  if (collection === 'tags' || collection === 'wishes' || collection === 'habitPlans' || collection === 'independentHabits') {
    const name = String(rec.name ?? rec.title ?? rec.id ?? '')
    return name || stableStringify(item).slice(0, 60)
  }
  if (collection === 'visions') {
    return String(rec.title ?? rec.id ?? '')
  }
  if (collection === 'floristryUnlocks') {
    return `素材 ${String(rec.assetId ?? '')}（${Number(rec.cost ?? 0)} Karma）`
  }
  return stableStringify(item).slice(0, 80)
}

function summarizeScalar(field: string, value: unknown): string {
  if (value === undefined || value === null) return '（未设置）'
  if (typeof value === 'string') return value || '（空）'
  if (Array.isArray(value)) {
    const preview = value
      .slice(0, 4)
      .map((item) => {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>
          return String(rec.name ?? rec.title ?? rec.id ?? stableStringify(item))
        }
        return String(item)
      })
      .join('、')
    return `共 ${value.length} 项：${preview}`
  }
  const text = stableStringify(value)
  return text.length > 72 ? `${text.slice(0, 72)}…` : `${FIELD_LABELS[field] ?? field}: ${text}`
}

function keyFieldFor(collection: string): string {
  return collection === 'floristryUnlocks' ? 'assetId' : 'id'
}

export function buildConflictDiffEntries(
  localData: PersistentData,
  serverData: PersistentData,
): ConflictDiffEntry[] {
  const localRec = localData as unknown as Record<string, unknown>
  const serverRec = serverData as unknown as Record<string, unknown>
  const entries: ConflictDiffEntry[] = []

  for (const collection of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    const keyField = keyFieldFor(collection)
    const localList = Array.isArray(localRec[collection])
      ? (localRec[collection] as Record<string, unknown>[])
      : []
    const serverList = Array.isArray(serverRec[collection])
      ? (serverRec[collection] as Record<string, unknown>[])
      : []

    const localMap = new Map<string, Record<string, unknown>>()
    for (const item of localList) {
      const id = typeof item?.[keyField] === 'string' ? item[keyField] : ''
      if (id) localMap.set(id, item)
    }
    const serverMap = new Map<string, Record<string, unknown>>()
    for (const item of serverList) {
      const id = typeof item?.[keyField] === 'string' ? item[keyField] : ''
      if (id) serverMap.set(id, item)
    }

    const allIds = new Set([...localMap.keys(), ...serverMap.keys()])
    for (const id of allIds) {
      const l = localMap.get(id)
      const s = serverMap.get(id)
      if (l && !s) {
        entries.push({
          key: `${collection}:${id}`,
          collection,
          itemId: id,
          section: SECTION_LABELS[collection] ?? collection,
          kind: 'local_only',
          title: summarizeItem(collection, l),
          localSummary: summarizeItem(collection, l),
          serverSummary: '（服务端无此记录）',
          localValue: l,
          serverValue: undefined,
        })
      } else if (!l && s) {
        entries.push({
          key: `${collection}:${id}`,
          collection,
          itemId: id,
          section: SECTION_LABELS[collection] ?? collection,
          kind: 'server_only',
          title: summarizeItem(collection, s),
          localSummary: '（本地已删除或未加载）',
          serverSummary: summarizeItem(collection, s),
          localValue: undefined,
          serverValue: s,
        })
      } else if (l && s && stableStringify(l) !== stableStringify(s)) {
        entries.push({
          key: `${collection}:${id}`,
          collection,
          itemId: id,
          section: SECTION_LABELS[collection] ?? collection,
          kind: 'modified',
          title: summarizeItem(collection, l),
          localSummary: summarizeItem(collection, l),
          serverSummary: summarizeItem(collection, s),
          localValue: l,
          serverValue: s,
        })
      }
    }
  }

  for (const field of SCALAR_FIELDS) {
    const l = localRec[field]
    const s = serverRec[field]
    if (stableStringify(l) !== stableStringify(s)) {
      entries.push({
        key: `field:${field}`,
        field,
        section: SECTION_LABELS.meta ?? '应用配置',
        kind: 'modified',
        title: FIELD_LABELS[field] ?? field,
        localSummary: summarizeScalar(field, l),
        serverSummary: summarizeScalar(field, s),
        localValue: l,
        serverValue: s,
      })
    }
  }

  return entries
}

export function buildResolvedDataFromChoices(
  localData: PersistentData,
  serverData: PersistentData,
  entries: ConflictDiffEntry[],
  choices: Record<string, ConflictSideChoice>,
): PersistentData {
  // Start from serverData so all untouched server records remain intact
  const next: Record<string, unknown> = {
    ...(serverData as unknown as Record<string, unknown>),
  }
  const localRec = localData as unknown as Record<string, unknown>

  const byCollection = new Map<string, ConflictDiffEntry[]>()
  for (const entry of entries) {
    if (entry.collection && entry.itemId) {
      const list = byCollection.get(entry.collection) ?? []
      list.push(entry)
      byCollection.set(entry.collection, list)
    } else if (entry.field) {
      const choice = choices[entry.key] ?? 'server'
      if (choice === 'local') {
        const val = localRec[entry.field]
        if (val === undefined && entry.field === 'themeId') {
          delete next.themeId
        } else {
          next[entry.field] = val
        }
      }
    }
  }

  for (const [collection, colEntries] of byCollection.entries()) {
    const keyField = keyFieldFor(collection)
    const serverList = Array.isArray(next[collection])
      ? [...(next[collection] as Record<string, unknown>[])]
      : []
    const deleteIds = new Set<string>()
    const replaceMap = new Map<string, Record<string, unknown>>()
    const addItems: Record<string, unknown>[] = []

    for (const entry of colEntries) {
      const choice = choices[entry.key] ?? 'server'
      if (choice !== 'local' || !entry.itemId) continue
      if (entry.kind === 'server_only') {
        deleteIds.add(entry.itemId)
      } else if (entry.kind === 'local_only' && entry.localValue) {
        addItems.push(entry.localValue as Record<string, unknown>)
      } else if (entry.kind === 'modified' && entry.localValue) {
        replaceMap.set(entry.itemId, entry.localValue as Record<string, unknown>)
      }
    }

    const updated = serverList
      .filter((item) => {
        const id = typeof item?.[keyField] === 'string' ? item[keyField] : ''
        return !deleteIds.has(id)
      })
      .map((item) => {
        const id = typeof item?.[keyField] === 'string' ? item[keyField] : ''
        return replaceMap.get(id) ?? item
      })

    next[collection] = [...addItems, ...updated]
  }

  return next as unknown as PersistentData
}
