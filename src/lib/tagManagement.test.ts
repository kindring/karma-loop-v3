import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  CheckIn,
  EventRecord,
  HabitPlan,
  Tag,
  Transaction,
} from '../types/domain'
import {
  calculateTagUsage,
  cascadeDeleteTag,
  validateTagDraft,
} from './tagManagement'

describe('tagManagement module', () => {
  const existingTags: Tag[] = [
    { id: 'tag-1', name: '健康', color: '#5e7d68', karmaPoints: 2 },
    { id: 'tag-2', name: '专注', color: '#59758f', karmaPoints: 3 },
  ]

  describe('validateTagDraft', () => {
    it('TV-TM-001: rejects duplicate tag name ignoring whitespace and case', () => {
      const result = validateTagDraft(
        { name: '  健康  ', karmaPoints: 5 },
        existingTags,
      )
      assert.equal(result.ok, false)
      if (!result.ok) {
        assert.equal(result.error, '已存在同名标签')
      }
    })

    it('TV-TM-002: allows editing own tag with same name', () => {
      const result = validateTagDraft(
        { name: '健康', karmaPoints: 10, color: '#5e7d68' },
        existingTags,
        'tag-1',
      )
      assert.equal(result.ok, true)
      if (result.ok) {
        assert.equal(result.normalizedDraft.name, '健康')
        assert.equal(result.normalizedDraft.karmaPoints, 10)
      }
    })

    it('TV-TM-003: accepts valid name and integer karma', () => {
      const result = validateTagDraft(
        { name: '跑步', karmaPoints: 5 },
        existingTags,
      )
      assert.equal(result.ok, true)
      if (result.ok) {
        assert.equal(result.normalizedDraft.name, '跑步')
        assert.equal(result.normalizedDraft.karmaPoints, 5)
        assert.equal(result.normalizedDraft.color, '#5e7d68') // default color
      }
    })

    it('TV-TM-004: rejects float karma points', () => {
      const result = validateTagDraft(
        { name: '减脂', karmaPoints: 3.14 },
        existingTags,
      )
      assert.equal(result.ok, false)
      if (!result.ok) {
        assert.equal(result.error, 'Karma 分值必须为合法安全整数')
      }
    })

    it('rejects empty name', () => {
      const result = validateTagDraft(
        { name: '   ', karmaPoints: 1 },
        existingTags,
      )
      assert.equal(result.ok, false)
      if (!result.ok) {
        assert.equal(result.error, '标签名称不能为空')
      }
    })

    it('rejects name longer than 20 characters', () => {
      const result = validateTagDraft(
        { name: '一二三四五六七八九十一二三四五六七八九十一', karmaPoints: 1 },
        existingTags,
      )
      assert.equal(result.ok, false)
      if (!result.ok) {
        assert.equal(result.error, '标签名称长度不能超过 20 个字符')
      }
    })
  })

  describe('calculateTagUsage', () => {
    const habitPlans: HabitPlan[] = [
      {
        id: 'plan-1',
        name: '健康生活',
        habits: [
          {
            id: 'h-1',
            name: '晨跑',
            schedule: { period: 'week', interval: 1 },
            target: { type: 'completion-days', count: 3 },
            karmaPoints: 5,
            allowMultipleCheckInsPerDay: false,
            tagIds: ['tag-1'],
          },
          {
            id: 'h-2',
            name: '读书',
            schedule: { period: 'week', interval: 1 },
            target: { type: 'completion-days', count: 5 },
            karmaPoints: 3,
            allowMultipleCheckInsPerDay: false,
            tagIds: ['tag-2'],
          },
        ],
      },
    ]

    const transactions: Transaction[] = [
      {
        id: 'tx-1',
        type: 'expense',
        amount: 25,
        currency: 'CNY',
        category: '饮食',
        occurredAt: '2026-10-27T08:00:00.000Z',
        tagIds: ['tag-1', 'tag-2'],
      },
    ]

    const eventRecords: EventRecord[] = [
      {
        id: 'ev-1',
        title: '健康体检',
        occurredAt: '2026-10-27T09:00:00.000Z',
        tagIds: ['tag-1'],
      },
    ]

    const checkIns: CheckIn[] = [
      {
        id: 'ci-1',
        habitId: 'h-1',
        occurredAt: '2026-10-27T07:30:00.000Z',
        karmaPoints: 5,
        tagIds: ['tag-1'],
      },
    ]

    it('calculates correct usage counts across habits and records', () => {
      const usage1 = calculateTagUsage(
        'tag-1',
        habitPlans,
        transactions,
        eventRecords,
        checkIns,
      )
      assert.equal(usage1.habitCount, 1)
      assert.equal(usage1.referencedHabitNames.includes('晨跑'), true)
      assert.equal(usage1.recordCount, 3) // 1 tx + 1 ev + 1 ci
      assert.equal(usage1.totalCount, 4)

      const usage2 = calculateTagUsage(
        'tag-2',
        habitPlans,
        transactions,
        eventRecords,
        checkIns,
      )
      assert.equal(usage2.habitCount, 1)
      assert.equal(usage2.recordCount, 1) // 1 tx
      assert.equal(usage2.totalCount, 2)

      const usageEmpty = calculateTagUsage(
        'tag-unknown',
        habitPlans,
        transactions,
        eventRecords,
        checkIns,
      )
      assert.equal(usageEmpty.totalCount, 0)
    })
  })

  describe('cascadeDeleteTag', () => {
    it('TV-TM-005: removes tag and unbinds from habits and records', () => {
      const habitPlans: HabitPlan[] = [
        {
          id: 'plan-1',
          name: '健康生活',
          habits: [
            {
              id: 'h-1',
              name: '晨跑',
              schedule: { period: 'week', interval: 1 },
              target: { type: 'completion-days', count: 3 },
              karmaPoints: 5,
              allowMultipleCheckInsPerDay: false,
              tagIds: ['tag-1', 'tag-2'],
            },
          ],
        },
      ]

      const transactions: Transaction[] = [
        {
          id: 'tx-1',
          type: 'expense',
          amount: 25,
          currency: 'CNY',
          category: '饮食',
          occurredAt: '2026-10-27T08:00:00.000Z',
          tagIds: ['tag-1'],
        },
      ]

      const eventRecords: EventRecord[] = [
        {
          id: 'ev-1',
          title: '健康体检',
          occurredAt: '2026-10-27T09:00:00.000Z',
          tagIds: ['tag-1'],
        },
      ]

      const checkIns: CheckIn[] = [
        {
          id: 'ci-1',
          habitId: 'h-1',
          occurredAt: '2026-10-27T07:30:00.000Z',
          karmaPoints: 5,
          tagIds: ['tag-1', 'tag-2'],
        },
      ]

      const result = cascadeDeleteTag(
        'tag-1',
        existingTags,
        habitPlans,
        transactions,
        eventRecords,
        checkIns,
      )

      assert.equal(
        result.tags.some((t) => t.id === 'tag-1'),
        false,
      )
      assert.equal(result.tags.length, 1)
      assert.deepEqual(result.habitPlans[0]!.habits[0]!.tagIds, ['tag-2'])
      assert.deepEqual(result.transactions[0]!.tagIds, [])
      assert.deepEqual(result.eventRecords[0]!.tagIds, [])
      assert.deepEqual(result.checkIns[0]!.tagIds, ['tag-2'])
    })
  })
})
