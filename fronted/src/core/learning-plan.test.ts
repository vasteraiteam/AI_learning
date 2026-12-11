import { expect, it, vi } from 'vitest'
import { changePlanStatus, confirmPlan, createPlanDraft, offsetDate, syncPlanTasks, tasksForPlan, updateAction, visibleTask } from './learning-plan'
import { initialData, todayKey } from './store'
import type { Data } from './store'

let state: Data
vi.mock('./store', async importOriginal => {
  const store = await importOriginal<typeof import('./store')>()
  return { ...store, updateData: (update: (data: Data) => Data) => { state = update(state) } }
})

it('preserves completed work and adds each upcoming action only once as the window rolls forward', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date(2026, 11, 9, 12))
    state = initialData()
    state.courses = [{ id: 'math', title: '数学', description: '', category: '', goal: '', units: ['分数'] }]
    const course = state.courses[0]
    const draft = createPlanDraft(course, '完成练习')
    const first = draft.stages[0].units[0]
    const later = draft.stages[1].units[0]
    first.date = todayKey()
    later.date = offsetDate(first.date, 7)
    confirmPlan(course.id, 'plan', draft, 0, '确认')
    const [task] = tasksForPlan(state, 'plan')
    expect(task.source?.planId).toBe('plan')
    updateAction(task.id, { status: 'completed', feedback: '已完成练习' })
    vi.setSystemTime(new Date(2026, 11, 10, 12))
    syncPlanTasks()
    syncPlanTasks()
    expect(tasksForPlan(state, 'plan')).toHaveLength(2)
    changePlanStatus('plan', 1, 'paused')
    expect(tasksForPlan(state, 'plan').filter(visibleTask)).toMatchObject([{ done: true, action: { feedback: '已完成练习' } }])
    changePlanStatus('plan', 2, 'active')
    expect(tasksForPlan(state, 'plan').filter(visibleTask)).toHaveLength(2)
  } finally {
    vi.useRealTimers()
  }
})
