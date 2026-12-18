import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLifeMonthlyReport, buildLifeWeeklyReport, type LifeWeeklyFacts } from './lifeWeeklyReport'
import {
  composeFullReportPrompt,
  formatReportForPrompt,
  isPresetCustomized,
  loadReportPromptPreference,
  REPORT_PROMPT_PRESETS,
  REPORT_PROMPT_STORAGE_KEY,
  resetPresetPromptText,
  resolvePromptText,
  saveReportPromptPreference,
  updatePresetPromptText,
} from './reportPrompt'
import { usePrototypeStore } from '../stores/usePrototypeStore'

const emptyFacts = (): LifeWeeklyFacts => ({
  habitPlans: [],
  independentHabits: [],
  checkIns: [],
  timedActivities: [],
  transactions: [],
  eventRecords: [],
  karmaEntries: [],
  tags: [],
})

test('TV-RPE-003: formats full weekly report facts into structured Markdown', () => {
  const facts = emptyFacts()
  facts.independentHabits = [{
    id: 'h1',
    name: '晨读',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'completion-days', count: 3 },
    karmaPoints: 5,
    allowMultipleCheckInsPerDay: false,
    tagIds: ['t1'],
  }]
  facts.tags = [{ id: 't1', name: '成长', color: '#123456', karmaPoints: 2 }]
  facts.checkIns = [
    { id: 'c1', habitId: 'h1', occurredAt: new Date(2026, 10, 23, 8, 30).toISOString(), karmaPoints: 5, note: '读完第一章', tagIds: ['t1'] },
    { id: 'c2', habitId: 'h1', occurredAt: new Date(2026, 10, 25, 8, 30).toISOString(), karmaPoints: 5, tagIds: ['t1'] },
  ]
  facts.timedActivities = [{
    id: 'ta1',
    title: '晨读',
    habitId: 'h1',
    startedAt: new Date(2026, 10, 23, 8, 0).toISOString(),
    endedAt: new Date(2026, 10, 23, 8, 30).toISOString(),
    checkInId: 'c1',
    tagIds: ['t1'],
  }]
  facts.transactions = [{
    id: 'tx1',
    type: 'expense',
    amount: 28.5,
    currency: 'CNY',
    category: '餐饮',
    subcategory: '咖啡',
    occurredAt: new Date(2026, 10, 24, 14, 0).toISOString(),
    note: '和朋友聊新想法',
    tagIds: ['t1'],
  }]
  facts.eventRecords = [{
    id: 'ev1',
    title: '完成项目复盘',
    note: '第一行\n第二行',
    occurredAt: new Date(2026, 10, 26, 19, 0).toISOString(),
    tagIds: ['t1'],
  }]
  facts.karmaEntries = [{
    id: 'k1',
    points: -8,
    occurredAt: new Date(2026, 10, 26, 20, 0).toISOString(),
    source: { type: 'shop', recordId: 'wish:w1', label: '看一场电影' },
    detail: '兑换愿望',
  }]

  const report = buildLifeWeeklyReport(facts, '2026-11-23', new Date(2026, 10, 27, 12))
  const markdown = formatReportForPrompt(report, {
    mode: 'week',
    periodTitle: '2026 年 · 第 48 周',
    isCurrentPeriod: true,
    reflection: '这一周节奏比上周更从容。',
  })

  assert.match(markdown, /# Karma Loop 生活周报 · 2026 年 · 第 48 周/)
  assert.match(markdown, /2026-11-23 至 2026-11-29（截至今日）/)
  assert.match(markdown, /## 整体概览/)
  assert.match(markdown, /## 习惯打卡/)
  assert.match(markdown, /晨读：2 次，2 天，计时 30 分钟，当前周期目标 2\/3 天/)
  assert.match(markdown, /## 时间去向/)
  assert.match(markdown, /## 生活开销（共 ¥28\.50 \/ 1 笔）/)
  assert.match(markdown, /餐饮：¥28\.50（100%）/)
  assert.match(markdown, /## Karma 兑换记录/)
  assert.match(markdown, /看一场电影：-8 Karma/)
  assert.match(markdown, /## 高频主题标签/)
  assert.match(markdown, /#成长（4）/)
  assert.match(markdown, /## 生活片段与备注/)
  assert.match(markdown, /完成项目复盘/)
  assert.equal(markdown.includes('  第一行\n  第二行'), true)
  assert.match(markdown, /## 我的复盘感想/)
  assert.match(markdown, /这一周节奏比上周更从容。/)
})

test('TV-RPE-004: empty monthly report omits empty sections and never fabricates data', () => {
  const report = buildLifeMonthlyReport(emptyFacts(), '2026-11', new Date(2026, 11, 1, 12))
  const markdown = formatReportForPrompt(report, {
    mode: 'month',
    periodTitle: '2026 年 11 月',
    isCurrentPeriod: false,
    reflection: '   ',
  })

  assert.match(markdown, /# Karma Loop 生活月报 · 2026 年 11 月/)
  assert.match(markdown, /2026-11-01 至 2026-11-30/)
  assert.match(markdown, /本周期暂无生活记录。/)
  assert.doesNotMatch(markdown, /## 习惯打卡/)
  assert.doesNotMatch(markdown, /## 生活开销/)
  assert.doesNotMatch(markdown, /## 我的复盘感想/)
})

test('TV-RPE-005: prompt composition and local custom preference save, load, fallback, and reset', () => {
  assert.equal(composeFullReportPrompt('请帮我复盘', '# 报告'), '请帮我复盘\n\n---\n\n# 报告')
  assert.equal(composeFullReportPrompt('   ', '# 报告'), '# 报告')

  const store = new Map<string, string>()
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
  }

  let pref = loadReportPromptPreference(mockStorage)
  assert.equal(pref.presetId, 'gentle-review')
  assert.equal(resolvePromptText(pref), REPORT_PROMPT_PRESETS[0]!.template)
  assert.equal(isPresetCustomized(pref), false)

  pref = { ...pref, presetId: 'habit-time' }
  pref = updatePresetPromptText(pref, '我的自定义诊断提示词')
  saveReportPromptPreference(pref, mockStorage)

  const reloaded = loadReportPromptPreference(mockStorage)
  assert.equal(reloaded.presetId, 'habit-time')
  assert.equal(resolvePromptText(reloaded), '我的自定义诊断提示词')
  assert.equal(isPresetCustomized(reloaded), true)

  const reset = resetPresetPromptText(reloaded)
  assert.equal(isPresetCustomized(reset), false)
  assert.equal(resolvePromptText(reset), REPORT_PROMPT_PRESETS[1]!.template)

  // Corrupt storage safely falls back to default
  store.set(REPORT_PROMPT_STORAGE_KEY, '{broken json')
  const recovered = loadReportPromptPreference(mockStorage)
  assert.equal(recovered.presetId, 'gentle-review')
})

test('TV-RPE-006: weekly and monthly reflection keys coexist cleanly without overwriting', () => {
  usePrototypeStore.setState({ weeklyReflections: {} })
  usePrototypeStore.getState().saveWeeklyReflection('2026-11-30', '周记内容')
  usePrototypeStore.getState().saveWeeklyReflection('2026-11', '月记内容')
  let reflections = usePrototypeStore.getState().weeklyReflections
  assert.equal(reflections['2026-11-30'], '周记内容')
  assert.equal(reflections['2026-11'], '月记内容')

  usePrototypeStore.getState().saveWeeklyReflection('2026-11', '   ')
  reflections = usePrototypeStore.getState().weeklyReflections
  assert.equal(reflections['2026-11-30'], '周记内容')
  assert.equal('2026-11' in reflections, false)
})
