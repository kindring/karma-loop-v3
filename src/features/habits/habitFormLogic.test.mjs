import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  countAfterPeriodChange,
  defaultTargetCount,
  modeFields,
  modeOf,
  normalizeKarmaInputText,
  parseHabitKarmaInput,
  parseHabitStreakInputs,
  targetValidationError,
  toggleKarmaSign,
} from './habitFormLogic.ts'

test('new habit defaults follow the selected period', () => {
  assert.equal(defaultTargetCount('day'), 1)
  assert.equal(defaultTargetCount('week'), 3)
  assert.equal(defaultTargetCount('month'), 12)
  assert.equal(defaultTargetCount('week'), 3) // independent habit
})

test('period changes adapt untouched defaults and retain manually entered values', () => {
  assert.equal(countAfterPeriodChange(3, 'month', false, false), 12)
  assert.equal(countAfterPeriodChange(5, 'day', false, true), 5)
  assert.equal(countAfterPeriodChange(8, 'day', true, false), 8)
})

test('old check-in combinations round-trip through the three display modes', () => {
  for (const timed of [false, true]) {
    for (const multiple of [false, true]) {
      const mode = modeOf({ timed, allowMultipleCheckInsPerDay: multiple })
      assert.deepEqual(modeFields(mode, multiple), {
        timed,
        allowMultipleCheckInsPerDay: multiple,
      })
    }
  }
})

test('changed targets validate while an untouched old target remains savable', () => {
  const oldHabit = {
    target: { type: 'completion-days', count: 3 },
    schedule: { period: 'day', interval: 1 },
  }
  assert.equal(
    targetValidationError(
      3,
      'completion-days',
      'day',
      'plan-1',
      'plan-1',
      oldHabit,
    ),
    '',
  )
  assert.equal(
    targetValidationError(
      3,
      'completion-days',
      'day',
      'plan-2',
      'plan-1',
      oldHabit,
    ),
    '每天最多可完成 1 天',
  )
  assert.equal(
    targetValidationError(
      5,
      'completion-days',
      'day',
      'plan-1',
      'plan-1',
      oldHabit,
    ),
    '每天最多可完成 1 天',
  )
  assert.equal(
    targetValidationError(
      5,
      'check-in-count',
      'day',
      'plan-1',
      'plan-1',
      oldHabit,
    ),
    '',
  )
  assert.equal(
    targetValidationError(
      12,
      'completion-days',
      'month',
      '',
      '',
      null,
      new Date(2026, 1, 1),
    ),
    '',
  )
})

test('habit karma input supports negative integers, full-width signs, and sign toggle', () => {
  assert.equal(normalizeKarmaInputText('－５'), '-5')
  assert.equal(normalizeKarmaInputText('−12'), '-12')
  assert.equal(normalizeKarmaInputText('＋3'), '+3')

  assert.equal(toggleKarmaSign('5'), '-5')
  assert.equal(toggleKarmaSign('-5'), '5')
  assert.equal(toggleKarmaSign('+5'), '-5')
  assert.equal(toggleKarmaSign(''), '-')
  assert.equal(toggleKarmaSign('-'), '')
  assert.equal(toggleKarmaSign('0'), '-')

  assert.deepEqual(parseHabitKarmaInput('-5'), { ok: true, value: -5 })
  assert.deepEqual(parseHabitKarmaInput('－5'), { ok: true, value: -5 })
  assert.deepEqual(parseHabitKarmaInput('0'), { ok: true, value: 0 })
  assert.equal(Object.is(parseHabitKarmaInput('-0').value, 0), true)
  assert.deepEqual(parseHabitKarmaInput('+8'), { ok: true, value: 8 })
  assert.equal(parseHabitKarmaInput('').ok, false)
  assert.equal(parseHabitKarmaInput('-').ok, false)
  assert.equal(parseHabitKarmaInput('1.5').ok, false)
})

test('habit streak inputs validate positive integers when enabled and clear when disabled', () => {
  assert.deepEqual(parseHabitStreakInputs(false, '0', ''), {
    ok: true,
    streakBonusPerPeriod: undefined,
    streakBonusCap: undefined,
  })
  assert.deepEqual(parseHabitStreakInputs(true, '１', '１０'), {
    ok: true,
    streakBonusPerPeriod: 1,
    streakBonusCap: 10,
  })
  assert.equal(parseHabitStreakInputs(true, '0', '5').ok, false)
  assert.equal(parseHabitStreakInputs(true, '1', '0').ok, false)
  assert.equal(parseHabitStreakInputs(true, '-1', '5').ok, false)
  assert.equal(parseHabitStreakInputs(true, '1.5', '5').ok, false)
  assert.equal(parseHabitStreakInputs(true, '1', '').ok, false)
})
