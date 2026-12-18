import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildExportRecords,
  escapeCsvField,
  formatFullBackupToJson,
  formatRecordsToCsv,
  generateExportFilename,
  type ExportRecordItem,
} from './exportData'
import type { CheckIn, EventRecord, Habit, KarmaEntry, Tag, Transaction } from '../types/domain'
import type { PersistentData } from './storage'

describe('exportData module', () => {
  describe('escapeCsvField', () => {
    it('returns empty string for null and undefined', () => {
      assert.equal(escapeCsvField(null), '')
      assert.equal(escapeCsvField(undefined), '')
    })

    it('returns original string if no special characters', () => {
      assert.equal(escapeCsvField('hello world'), 'hello world')
      assert.equal(escapeCsvField(123.45), '123.45')
    })

    it('wraps with quotes if containing comma', () => {
      assert.equal(escapeCsvField('a,b,c'), '"a,b,c"')
    })

    it('escapes inner quotes by doubling them', () => {
      assert.equal(escapeCsvField('say "hi"'), '"say ""hi"""')
    })

    it('wraps with quotes if containing newline', () => {
      assert.equal(escapeCsvField("line1\nline2"), '"line1\nline2"')
    })
  })

  describe('generateExportFilename', () => {
    it('formats filename with prefix, timestamp and extension', () => {
      const fixedDate = new Date(2026, 9, 26, 15, 30, 45) // Oct 26, 2026 15:30:45
      const filename = generateExportFilename('karma-loop-records', 'csv', fixedDate)
      assert.equal(filename, 'karma-loop-records-20261026-153045.csv')

      const jsonName = generateExportFilename('karma-loop-backup', 'json', fixedDate)
      assert.equal(jsonName, 'karma-loop-backup-20261026-153045.json')
    })
  })

  describe('buildExportRecords', () => {
    it('merges transactions, events and checkins sorted by occurredAt descending', () => {
      const transactions: Transaction[] = [
        {
          id: 'tx-1',
          type: 'expense',
          amount: 35.5,
          currency: 'CNY',
          category: '餐饮美食',
          occurredAt: '2026-10-26T12:00:00.000Z',
          tagIds: ['tag-food'],
          note: '午餐牛肉面',
        },
      ]
      const events: EventRecord[] = [
        {
          id: 'ev-1',
          title: '跑步 5 公里',
          occurredAt: '2026-10-26T07:30:00.000Z',
          tagIds: ['tag-sport'],
          note: '晨跑',
        },
      ]
      const checkIns: CheckIn[] = [
        {
          id: 'ci-1',
          habitId: 'habit-water',
          occurredAt: '2026-10-26T14:00:00.000Z',
          karmaPoints: 5,
          tagIds: ['tag-health'],
        },
      ]
      const habits: Habit[] = [
        {
          id: 'habit-water',
          name: '喝水打卡',
          karmaPoints: 5,
          schedule: { period: 'day', interval: 1 },
          target: { type: 'check-in-count', count: 1 },
          allowMultipleCheckInsPerDay: true,
          tagIds: ['tag-health'],
        },
      ]
      const karmaEntries: KarmaEntry[] = [
        {
          id: 'ke-1',
          points: -10,
          source: { type: 'transaction', recordId: 'tx-1', label: '餐饮美食' },
          detail: '餐饮消费',
          occurredAt: '2026-10-26T12:00:00.000Z',
        },
        {
          id: 'ke-2',
          points: 15,
          source: { type: 'event', recordId: 'ev-1', label: '跑步 5 公里' },
          detail: '晨跑打卡',
          occurredAt: '2026-10-26T07:30:00.000Z',
        },
      ]

      const records = buildExportRecords(
        transactions,
        events,
        checkIns,
        habits,
        karmaEntries,
      )

      assert.equal(records.length, 3)
      // Sorted desc: 14:00 (check-in) -> 12:00 (tx) -> 07:30 (event)
      assert.equal(records[0]?.type, 'check-in')
      assert.equal(records[0]?.name, '喝水打卡')
      assert.equal(records[0]?.karmaPoints, 5)

      assert.equal(records[1]?.type, 'transaction')
      assert.equal(records[1]?.name, '餐饮美食')
      assert.equal(records[1]?.amount, 35.5)
      assert.equal(records[1]?.karmaPoints, -10)

      assert.equal(records[2]?.type, 'event')
      assert.equal(records[2]?.name, '跑步 5 公里')
      assert.equal(records[2]?.karmaPoints, 15)
    })
  })

  describe('formatRecordsToCsv', () => {
    it('prepends UTF-8 BOM, formats columns and handles escaping', () => {
      const tags: Tag[] = [
        { id: 't1', name: '健康', color: '#10b981', karmaPoints: 5 },
        { id: 't2', name: '运动', color: '#6366f1', karmaPoints: 5 },
      ]

      const records: ExportRecordItem[] = [
        {
          id: 'rec-1',
          type: 'transaction',
          name: '餐饮,特别聚餐',
          occurredAt: '2026-10-26T12:30:00.000Z',
          amount: 99.8,
          karmaPoints: -20,
          tagIds: ['t1', 't2'],
          note: '聚餐"超棒"',
        },
        {
          id: 'rec-2',
          type: 'check-in',
          name: '喝水',
          occurredAt: '2026-10-26T08:00:00.000Z',
          amount: undefined,
          karmaPoints: 5,
          tagIds: ['t1'],
          note: undefined,
        },
      ]

      const csv = formatRecordsToCsv(records, tags)

      // Starts with UTF-8 BOM
      assert.ok(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM')

      const lines = csv.slice(1).split('\n')
      assert.equal(lines.length, 3) // 1 header + 2 rows

      assert.equal(
        lines[0],
        '发生时间,行为类型,名称或分类,金额(元),关联标签,Karma变动,备注,记录ID,开始时间,结束时间,结束方式,来源',
      )

      // Row 1: contains comma in name and quotes in note
      assert.ok(lines[1]?.includes('消费支出'))
      assert.ok(lines[1]?.includes('"餐饮,特别聚餐"'))
      assert.ok(lines[1]?.includes('99.80'))
      assert.ok(lines[1]?.includes('健康 运动'))
      assert.ok(lines[1]?.includes('-20'))
      assert.ok(lines[1]?.includes('"聚餐""超棒"""'))
      assert.ok(lines[1]?.includes('rec-1'))

      // Row 2: check-in with +5 Karma, amount '-'
      assert.ok(lines[2]?.includes('习惯打卡'))
      assert.ok(lines[2]?.includes('喝水'))
      assert.ok(lines[2]?.includes('-')) // amount is '-'
      assert.ok(lines[2]?.includes('+5'))
      assert.ok(lines[2]?.includes('rec-2'))
    })
  })

  describe('formatFullBackupToJson', () => {
    it('creates valid JSON with metadata, summary and data payload', () => {
      const fixedDate = new Date(2026, 9, 26, 20, 0, 0)
      const mockData: PersistentData = {
        themeId: 'sunset-pine',
        habitPlans: [
          {
            id: 'plan-1',
            name: '日常健康',
            habits: [
              {
                id: 'h-1',
                name: '晨跑',
                karmaPoints: 10,
                schedule: { period: 'day', interval: 1 },
                target: { type: 'check-in-count', count: 1 },
                allowMultipleCheckInsPerDay: false,
                tagIds: [],
              },
            ],
          },
        ],
        independentHabits: [
          {
            id: 'h-independent',
            name: '喝水',
            karmaPoints: 1,
            schedule: { period: 'day', interval: 1 },
            target: { type: 'check-in-count', count: 8 },
            allowMultipleCheckInsPerDay: true,
            tagIds: [],
          },
        ],
        activePlanId: 'plan-1',
        checkIns: [
          {
            id: 'ci-1',
            habitId: 'h-1',
            occurredAt: '2026-10-26T07:00:00.000Z',
            karmaPoints: 10,
            tagIds: [],
          },
        ],
        transactions: [],
        eventRecords: [],
        karmaEntries: [],
        tags: [{ id: 't-1', name: '晨练', color: '#10b981', karmaPoints: 10 }],
      }

      const jsonStr = formatFullBackupToJson(mockData, fixedDate)
      const parsed = JSON.parse(jsonStr)

      assert.equal(parsed.version, '1.0')
      assert.equal(parsed.schemaVersion, 1)
      assert.equal(parsed.appName, 'karma-loop')
      assert.equal(parsed.exportedAt, fixedDate.toISOString())
      assert.equal(parsed.summary.habitPlansCount, 1)
      assert.equal(parsed.summary.totalHabitsCount, 2)
      assert.equal(parsed.summary.checkInsCount, 1)
      assert.equal(parsed.summary.tagsCount, 1)
      assert.deepEqual(parsed.data.habitPlans, mockData.habitPlans)
      assert.deepEqual(parsed.data.independentHabits, mockData.independentHabits)
      assert.equal(parsed.data.themeId, 'sunset-pine')
    })
  })
})
