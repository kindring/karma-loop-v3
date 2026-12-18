import assert from 'node:assert/strict'
import { test } from 'node:test'
import { usePrototypeStore } from './usePrototypeStore'
import type { Habit, HabitPlan } from '../types/domain'

const habit: Habit = {
  id: 'cycle-store-habit',
  name: '运动',
  schedule: { period: 'day', interval: 1 },
  target: { type: 'completion-days', count: 3 },
  karmaPoints: 5,
  allowMultipleCheckInsPerDay: true,
  tagIds: [],
}

const plan: HabitPlan = {
  id: 'cycle-store-plan',
  name: '周计划',
  schedule: { period: 'week', interval: 1 },
  habits: [habit],
}

test('moving a plan habit to independent keeps its ID and inherits the plan cycle', () => {
  usePrototypeStore.setState({ habitPlans: [plan], independentHabits: [], activePlanId: plan.id })
  usePrototypeStore.getState().updateHabit(habit.id, {}, '')
  const state = usePrototypeStore.getState()
  assert.deepEqual(state.habitPlans[0]?.habits, [])
  assert.equal(state.independentHabits[0]?.id, habit.id)
  assert.equal(state.independentHabits[0]?.schedule.period, 'week')
})

test('moving an independent habit into a plan keeps one copy', () => {
  usePrototypeStore.setState({ habitPlans: [{ ...plan, habits: [] }], independentHabits: [habit], activePlanId: '' })
  usePrototypeStore.getState().updateHabit(habit.id, {}, plan.id)
  const state = usePrototypeStore.getState()
  assert.equal(state.independentHabits.length, 0)
  assert.equal(state.habitPlans[0]?.habits.length, 1)
  assert.equal(state.habitPlans[0]?.habits[0]?.id, habit.id)
})
