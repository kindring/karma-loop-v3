import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Habit } from '../types/domain'
import { TimerHabitAction } from './TimerHabitAction'

const habit: Habit = {
  id: 'test-habit', name: '阅读', schedule: { period: 'day', interval: 1 },
  target: { type: 'completion-days', count: 1 }, karmaPoints: 2,
  allowMultipleCheckInsPerDay: false, tagIds: [], timed: true,
}

test('timed habit uses expected minutes and keeps 30/60 without duplicate options', () => {
  for (const minutes of [2, 5, 10]) {
    const html = renderToStaticMarkup(createElement(TimerHabitAction, { habit: { ...habit, expectedDurationMinutes: minutes }, disabled: false }))
    assert.match(html, new RegExp(`<option value="${minutes}" selected="">${minutes} 分钟<\\/option>`))
    assert.match(html, /<option value="30">30 分钟<\/option>/)
    assert.match(html, /<option value="60">1 小时<\/option>/)
    assert.match(html, /<option value="custom">自定义<\/option>/)
  }
})

test('old habit defaults to one 30 minute option', () => {
  const html = renderToStaticMarkup(createElement(TimerHabitAction, { habit, disabled: false }))
  assert.equal(html.match(/<option value="30"/g)?.length, 1)
  assert.match(html, /<option value="30" selected="">30 分钟<\/option>/)
})
