import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getTimelinePeriodLabel, getWeekStripModel } from './timelinePeriods.ts'

test('maps all 24 local hours to the 6 natural timeline periods', () => {
  const atHour = (h, m = 0) => new Date(2026, 11, 5, h, m, 0)
  assert.equal(getTimelinePeriodLabel(atHour(0, 0)), '凌晨')
  assert.equal(getTimelinePeriodLabel(atHour(4, 59)), '凌晨')
  assert.equal(getTimelinePeriodLabel(atHour(5, 0)), '清晨')
  assert.equal(getTimelinePeriodLabel(atHour(8, 59)), '清晨')
  assert.equal(getTimelinePeriodLabel(atHour(9, 0)), '上午')
  assert.equal(getTimelinePeriodLabel(atHour(11, 59)), '上午')
  assert.equal(getTimelinePeriodLabel(atHour(12, 0)), '午后')
  assert.equal(getTimelinePeriodLabel(atHour(17, 59)), '午后')
  assert.equal(getTimelinePeriodLabel(atHour(18, 0)), '傍晚')
  assert.equal(getTimelinePeriodLabel(atHour(20, 59)), '傍晚')
  assert.equal(getTimelinePeriodLabel(atHour(21, 0)), '夜晚')
  assert.equal(getTimelinePeriodLabel(atHour(23, 59)), '夜晚')
})

test('builds Monday through Sunday week strip across month boundary', () => {
  const model = getWeekStripModel('2026-12-05')
  assert.equal(model.monthLabel, '2026年12月')
  assert.equal(model.days.length, 7)
  assert.equal(model.days[0].dateKey, '2026-11-30')
  assert.equal(model.days[0].weekdayLabel, '一')
  assert.equal(model.days[5].dateKey, '2026-12-05')
  assert.equal(model.days[5].weekdayLabel, '六')
  assert.equal(model.days[6].dateKey, '2026-12-06')
  assert.equal(model.days[6].weekdayLabel, '日')
})
