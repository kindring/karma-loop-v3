import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../src/styles/global.css'
import { RecordDetailDialog, type RecordDetailSelection } from '../../../src/features/records/components/RecordDetailDialog'
import { usePrototypeStore } from '../../../src/stores/usePrototypeStore'
import './stages.css'

type Kind = RecordDetailSelection['kind']
type Stage = 'wireframe' | 'type' | 'paper' | 'final'
type ExpenseScenario = 'reference' | 'breakfast-note' | 'lunch-empty' | 'long-category' | 'long-category-note' | 'very-long-amount' | 'amount-only' | 'category-only' | 'category-parent' | 'short' | 'long' | 'many-tags' | 'uncategorized' | 'same-text' | 'multiple-paths'
const sampleTime = '2026-11-23T12:07:00+08:00'
const referenceTime = '2026-11-24T08:59:00+08:00'
const themeIds = ['mist-blue', 'apricot-tea', 'celadon-vine', 'sunset-pine'] as const
const params = new URLSearchParams(location.search)
const initialKind = (['expense', 'timer', 'habit', 'event'] as const).find((value) => value === params.get('kind')) ?? 'expense'
const initialStage = (['wireframe', 'type', 'paper', 'final'] as const).find((value) => value === params.get('stage')) ?? 'final'
const expenseScenarios: Array<{ id: ExpenseScenario; label: string }> = [
  { id: 'reference', label: '参考图' },
  { id: 'breakfast-note', label: '示例 B · 早餐' },
  { id: 'lunch-empty', label: '示例 C · 无备注' },
  { id: 'long-category', label: '长分类' },
  { id: 'long-category-note', label: '长金额分类＋备注' },
  { id: 'very-long-amount', label: '极长金额' },
  { id: 'amount-only', label: '未分类无备注' },
  { id: 'category-only', label: '分类无备注' },
  { id: 'category-parent', label: '仅大类' },
  { id: 'short', label: '短备注' },
  { id: 'long', label: '长备注' },
  { id: 'many-tags', label: '多标签' },
  { id: 'uncategorized', label: '无分类' },
  { id: 'same-text', label: '备注分类同文' },
  { id: 'multiple-paths', label: '多个分类' },
]
const initialExpenseScenario = expenseScenarios.find((item) => item.id === params.get('expenseCase'))?.id ?? 'short'

function setPreviewRecords(long: boolean, expenseScenario: ExpenseScenario) {
  const expense = {
    id: 'expense', type: 'expense' as const, amount: expenseScenario === 'reference' ? 1.9 : expenseScenario === 'breakfast-note' ? 5 : expenseScenario === 'long-category' || expenseScenario === 'long-category-note' ? 1234.56 : expenseScenario === 'very-long-amount' ? 1234567890.12 : 20, currency: 'CNY',
    category: expenseScenario === 'amount-only' || expenseScenario === 'uncategorized' ? '未分类' : expenseScenario === 'reference' ? '交通' : expenseScenario === 'long-category' || expenseScenario === 'long-category-note' ? '交通工具与城市出行' : '餐饮',
    subcategory: expenseScenario === 'reference' ? '地铁' : expenseScenario === 'long-category' || expenseScenario === 'long-category-note' ? '跨城通勤与地铁换乘' : expenseScenario === 'lunch-empty' ? '午餐' : expenseScenario === 'category-parent' || expenseScenario === 'amount-only' || expenseScenario === 'uncategorized' ? undefined : '早餐',
    categoryPaths: expenseScenario === 'multiple-paths' ? [{ category: '餐饮', subcategory: '早餐' }, { category: '日用' }] : undefined,
    occurredAt: expenseScenario === 'reference' ? referenceTime : sampleTime,
    note: expenseScenario === 'reference' ? '下雨只能坐地铁了' : expenseScenario === 'breakfast-note' ? '豆沙包、豆浆' : expenseScenario === 'long-category-note' ? '赶上最后一班车，记下这段很长的路。' : expenseScenario === 'short' || expenseScenario === 'many-tags' || expenseScenario === 'uncategorized' || expenseScenario === 'multiple-paths' ? '豆沙包'
      : expenseScenario === 'same-text' ? '餐饮／早餐'
      : expenseScenario === 'long' ? '在街角的小店买了一只热乎乎的豆沙包，走到树荫下慢慢吃完。' : '',
    tagIds: expenseScenario === 'many-tags' ? ['healthy', 'daily', 'favorite'] : [],
  }
  usePrototypeStore.setState({
    transactions: [expense],
    eventRecords: [{ id: 'event', title: long ? '傍晚沿着河边慢慢走到公园，再看天色一点点暗下来' : '傍晚去公园散步', occurredAt: sampleTime, note: long ? '风从树影间穿过。走了很久，想起今天遇见的人和一件小小的好事。' : '吹了一会儿风。', tagIds: long ? ['daily', 'favorite'] : [] }],
    checkIns: [{ id: 'habit', habitId: 'water', occurredAt: sampleTime, karmaPoints: 1, tagIds: long ? ['healthy', 'daily'] : [] }],
    timedActivities: [{ id: 'timer', title: long ? '把今天读到的内容整理成一份完整的学习笔记' : '写作业', startedAt: long ? '2026-11-23T23:50:00+08:00' : '2026-11-23T16:00:00+08:00', endedAt: long ? '2026-11-24T00:20:00+08:00' : '2026-11-23T17:20:00+08:00', endReason: 'auto', tagIds: long ? ['daily', 'favorite'] : [] }],
    independentHabits: [{ id: 'water', name: long ? '每天记得按时喝水并照顾好自己' : '喝水', schedule: { period: 'day', interval: 1 }, target: { type: 'completion-days', count: 1 }, karmaPoints: 1, allowMultipleCheckInsPerDay: false, tagIds: [] }],
    habitPlans: [],
    tags: [
      { id: 'healthy', name: '健康', color: '#888', karmaPoints: 0 },
      { id: 'daily', name: '日常', color: '#888', karmaPoints: 0 },
      { id: 'favorite', name: '值得记住', color: '#888', karmaPoints: 0 },
    ],
  })
}
setPreviewRecords(false, initialExpenseScenario)

export function Preview() {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [stage, setStage] = useState<Stage>(initialStage)
  const [theme, setTheme] = useState<(typeof themeIds)[number]>('mist-blue')
  const [long, setLong] = useState(false)
  const [narrow, setNarrow] = useState(params.get('width') === '320')
  const [expenseScenario, setExpenseScenario] = useState<ExpenseScenario>(initialExpenseScenario)
  useEffect(() => { setPreviewRecords(long, expenseScenario) }, [long, expenseScenario])
  document.documentElement.dataset.theme = theme
  document.documentElement.dataset.previewStage = stage
  document.documentElement.dataset.previewNarrow = narrow ? 'true' : 'false'
  return <>
    <div className="preview-toolbar" aria-label="预览控制">
      <div>{(['wireframe', 'type', 'paper', 'final'] as const).map((value, index) => <button key={value} type="button" aria-pressed={stage === value} onClick={() => setStage(value)}>{index + 1} {['纯线框', '结构文字', '轻纸感', '最终版'][index]}</button>)}</div>
      <div>{(['expense', 'timer', 'habit', 'event'] as const).map((value) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{ { expense: '记账', timer: '时间段', habit: '习惯', event: '普通事件' }[value]}</button>)}</div>
      <div><select aria-label="主题" value={theme} onChange={(event) => setTheme(event.target.value as typeof theme)}>{themeIds.map((value) => <option key={value} value={value}>{value}</option>)}</select><button type="button" aria-pressed={long} onClick={() => setLong((value) => !value)}>{long ? '长内容' : '普通内容'}</button><button type="button" aria-pressed={narrow} onClick={() => setNarrow((value) => !value)}>320px</button>{kind === 'expense' ? <select aria-label="记账场景" value={expenseScenario} onChange={(event) => setExpenseScenario(event.target.value as ExpenseScenario)}>{expenseScenarios.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select> : null}</div>
    </div>
    <RecordDetailDialog key={kind} target={{ kind, id: kind, trigger: document.body, actions: [{ label: '编辑记录', onSelect: () => {} }] }} onClose={() => {}} />
  </>
}

createRoot(document.getElementById('root')!).render(<Preview />)
