import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildVisionProgressLog,
  filterVisions,
  formatVisionCompletionTitle,
  formatVisionProgressTitle,
  sortVisions,
} from './visions'
import { emptyPersistentData, migratePersistentData } from './storage'
import { mergeAccountData } from './mergeAccountData'
import { selectKarmaTotal, usePrototypeStore } from '../stores/usePrototypeStore'
import type { Vision } from '../types/domain'

function resetStore() {
  usePrototypeStore.setState({
    habitPlans: [],
    independentHabits: [],
    activePlanId: '',
    checkIns: [],
    timedActivities: [],
    transactions: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [{ id: 'tag-write', name: '写作', color: '#2563eb', karmaPoints: 3 }],
    wishes: [],
    visions: [],
    baseTodayCounts: {},
    baseKarmaTotal: 0,
    baseTodayKarma: 0,
    notification: null,
  })
}

test('TV-LTV-001: vision validation, status priority sorting, and status/horizon filtering', () => {
  resetStore()
  assert.equal(usePrototypeStore.getState().addVision({ title: '   ' }), false)
  assert.equal(usePrototypeStore.getState().visions.length, 0)

  const sample: Vision[] = [
    {
      id: 'v-done',
      title: '已完成',
      horizon: 'week',
      status: 'done',
      tagIds: [],
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T12:00:00.000Z',
      completedAt: '2026-12-01T12:00:00.000Z',
    },
    {
      id: 'v-backlog',
      title: '待安排',
      horizon: 'month',
      status: 'backlog',
      tagIds: [],
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T11:00:00.000Z',
    },
    {
      id: 'v-active',
      title: '推进中',
      horizon: 'week',
      status: 'active',
      tagIds: [],
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ]

  assert.deepEqual(
    sortVisions(sample).map((item) => item.id),
    ['v-active', 'v-backlog', 'v-done'],
  )
  assert.deepEqual(
    filterVisions(sample, { status: 'active' }).map((item) => item.id),
    ['v-active'],
  )
  assert.deepEqual(
    filterVisions(sample, { horizon: 'week' }).map((item) => item.id),
    ['v-active', 'v-done'],
  )
})

test('TV-LTV-002: recordVisionProgress promotes backlog to active and creates event + tag karma', () => {
  resetStore()
  const t1 = new Date('2026-12-01T08:00:00.000Z')
  assert.equal(
    usePrototypeStore.getState().addVision(
      { title: '写一篇睡眠主题文章', horizon: 'week', status: 'backlog', tagIds: ['tag-write'] },
      t1,
    ),
    true,
  )
  const visionId = usePrototypeStore.getState().visions[0]!.id
  const t2 = new Date('2026-12-01T10:00:00.000Z')
  assert.equal(
    usePrototypeStore.getState().recordVisionProgress(visionId, '完成提纲', t2),
    true,
  )

  const state = usePrototypeStore.getState()
  assert.equal(state.visions[0]?.status, 'active')
  assert.equal(state.visions[0]?.progressCount, 1)
  assert.equal(state.visions[0]?.lastProgressedAt, t2.toISOString())
  assert.equal(state.eventRecords.length, 1)
  assert.equal(state.eventRecords[0]?.title, '推进 写一篇睡眠主题文章')
  assert.equal(state.eventRecords[0]?.visionId, visionId)
  assert.equal(state.eventRecords[0]?.note, '完成提纲')
  assert.deepEqual(state.eventRecords[0]?.tagIds, ['tag-write'])
  assert.equal(selectKarmaTotal(state), 3)
})

test('TV-LTV-003: startVisionTimer starts independent timed activity and promotes backlog to active', () => {
  resetStore()
  assert.equal(
    usePrototypeStore.getState().addVision({
      title: '写文章初稿',
      horizon: 'week',
      status: 'backlog',
      tagIds: ['tag-write'],
    }),
    true,
  )
  const visionId = usePrototypeStore.getState().visions[0]!.id
  const start = new Date('2026-12-01T14:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startVisionTimer(visionId, undefined, start), true)

  const state = usePrototypeStore.getState()
  assert.equal(state.visions[0]?.status, 'active')
  assert.equal(state.visions[0]?.lastProgressedAt, start.toISOString())
  assert.equal(state.timedActivities.length, 1)
  assert.equal(state.timedActivities[0]?.title, '推进 写文章初稿')
  assert.equal(state.timedActivities[0]?.visionId, visionId)
  assert.deepEqual(state.timedActivities[0]?.tagIds, ['tag-write'])
  assert.equal(state.timedActivities[0]?.endedAt, undefined)
})

test('TV-LTV-004: completing vision optionally creates completion event, reopening preserves past events', () => {
  resetStore()
  const store = usePrototypeStore.getState()
  store.addVision({ title: '愿景 A', note: '原备注', tagIds: ['tag-write'], status: 'active' })
  store.addVision({ title: '愿景 B', tagIds: ['tag-write'], status: 'active' })
  const [visionB, visionA] = usePrototypeStore.getState().visions

  // Complete A with event
  const doneAt = new Date('2026-12-01T16:00:00.000Z')
  usePrototypeStore.getState().setVisionStatus(visionA!.id, 'done', { recordCompletionEvent: true }, doneAt)
  let state = usePrototypeStore.getState()
  assert.equal(state.visions.find((item) => item.id === visionA!.id)?.completedAt, doneAt.toISOString())
  assert.equal(state.eventRecords.length, 1)
  assert.equal(state.eventRecords[0]?.note, '原备注')
  assert.equal(selectKarmaTotal(state), 3)

  // Complete B silently without event
  usePrototypeStore.getState().setVisionStatus(visionB!.id, 'done', { recordCompletionEvent: false }, doneAt)
  state = usePrototypeStore.getState()
  assert.equal(state.eventRecords.length, 1)
  assert.equal(selectKarmaTotal(state), 3)

  // Reopen A clears completedAt but keeps historical completion event and Karma
  usePrototypeStore.getState().setVisionStatus(visionA!.id, 'active')
  state = usePrototypeStore.getState()
  assert.equal(state.visions.find((item) => item.id === visionA!.id)?.completedAt, undefined)
  assert.equal(state.eventRecords.length, 1)
  assert.equal(selectKarmaTotal(state), 3)
})

test('TV-LTV-005: deleting vision keeps historical events/karma, deleting tag cleans vision tagIds', () => {
  resetStore()
  usePrototypeStore.getState().addVision({ title: '整理书单', tagIds: ['tag-write'], status: 'active' })
  const visionId = usePrototypeStore.getState().visions[0]!.id
  usePrototypeStore.getState().recordVisionProgress(visionId, '整理前半部分')

  // Deleting tag removes tagId from vision
  usePrototypeStore.getState().deleteTag('tag-write')
  assert.deepEqual(usePrototypeStore.getState().visions[0]?.tagIds, [])

  // Deleting vision keeps historical event and Karma
  usePrototypeStore.getState().deleteVision(visionId)
  const state = usePrototypeStore.getState()
  assert.equal(state.visions.length, 0)
  assert.equal(state.eventRecords.length, 1)
  assert.equal(selectKarmaTotal(state), 3)
})

test('TV-LTV-006: legacy PersistentData without visions migrates cleanly and three-way merge preserves both sides', () => {
  const legacy = {
    schemaVersion: 1,
    habitPlans: [],
    activePlanId: '',
    checkIns: [],
    transactions: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [],
  }
  const migrated = migratePersistentData(legacy)
  assert.deepEqual(migrated?.visions, [])

  const base = emptyPersistentData()
  const vLocal: Vision = {
    id: 'v-local',
    title: '本地想法',
    horizon: 'week',
    status: 'backlog',
    tagIds: [],
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  }
  const vRemote: Vision = {
    id: 'v-remote',
    title: '远端想法',
    horizon: 'long-term',
    status: 'active',
    tagIds: [],
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  }
  const merged = mergeAccountData(
    base,
    { ...base, visions: [vLocal] },
    { ...base, visions: [vRemote] },
  )
  assert.equal(merged?.visions?.length, 2)
  assert.deepEqual(
    merged?.visions?.map((item) => item.id).sort(),
    ['v-local', 'v-remote'],
  )
})

test('TV-LTV-007 & TV-LTV-008: vision titles prefix cleanly and buildVisionProgressLog tracks multi-segment progress in real time', () => {
  assert.equal(formatVisionProgressTitle('写文章'), '推进 写文章')
  assert.equal(formatVisionProgressTitle('推进 写文章'), '推进 写文章')
  assert.equal(formatVisionCompletionTitle('写文章'), '完成 写文章')
  assert.equal(formatVisionCompletionTitle('完成 写文章'), '完成 写文章')

  resetStore()
  usePrototypeStore.getState().addVision({
    title: '写文章',
    horizon: 'week',
    status: 'active',
    tagIds: ['tag-write'],
  })
  const visionId = usePrototypeStore.getState().visions[0]!.id

  // Segment 1: text progress
  usePrototypeStore.getState().recordVisionProgress(
    visionId,
    '整理提纲',
    new Date('2026-12-01T09:00:00.000Z'),
  )

  // Segment 2: timed session (45 min) -> finish -> edit note
  usePrototypeStore.getState().startVisionTimer(
    visionId,
    new Date('2026-12-01T11:30:00.000Z').toISOString(),
    new Date('2026-12-01T10:00:00.000Z'),
  )
  const finishedTimerId = usePrototypeStore.getState().timedActivities[0]!.id
  usePrototypeStore.getState().finishTimedActivity(
    finishedTimerId,
    new Date('2026-12-01T10:45:00.000Z'),
  )
  usePrototypeStore.getState().updateTimedActivity(
    finishedTimerId,
    '2026-12-01T10:00:00.000Z',
    '2026-12-01T10:45:00.000Z',
    '推进 写文章',
    '完成前两节初稿',
  )

  // Segment 3: second running timer
  usePrototypeStore.getState().startVisionTimer(
    visionId,
    null,
    new Date('2026-12-01T12:00:00.000Z'),
  )

  // Segment 4: completion event
  usePrototypeStore.getState().setVisionStatus(
    visionId,
    'done',
    { recordCompletionEvent: true, completionNote: '已校对发布' },
    new Date('2026-12-01T13:00:00.000Z'),
  )

  let state = usePrototypeStore.getState()
  let log = buildVisionProgressLog(visionId, state.eventRecords, state.timedActivities)
  assert.equal(log.runningTimers.length, 1)
  assert.equal(log.totalCount, 3)
  assert.equal(log.totalMinutes, 45)
  assert.deepEqual(
    log.segments.map((item) => [item.title, item.note, item.detailSelection.kind]),
    [
      ['完成 写文章', '已校对发布', 'event'],
      ['推进 写文章', '完成前两节初稿', 'timer'],
      ['推进 写文章', '整理提纲', 'event'],
    ],
  )

  // Deleting one segment updates the derived log immediately
  usePrototypeStore.getState().deleteEventRecord(log.segments[2]!.id)
  state = usePrototypeStore.getState()
  log = buildVisionProgressLog(visionId, state.eventRecords, state.timedActivities)
  assert.equal(log.totalCount, 2)
  assert.equal(log.totalMinutes, 45)
})
