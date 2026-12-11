import { newId, todayKey, updateData } from './store'
import type { Course, Data, Task } from './store'

export interface PlanUnit { id: string; title: string; chapter?: string; date: string; time: string; minutes: number; reminder: boolean }
export interface PlanStage { id: string; title: string; outcome: string; units: PlanUnit[] }
export interface PlanContent { title: string; outcome: string; start: string; end: string; frequency: number; stages: PlanStage[] }
export interface LearningPlan extends PlanContent {
  id: string; courseId: string; status: 'active' | 'paused' | 'completed' | 'archived'; version: number
  history: { version: number; at: string; reason: string; content: PlanContent }[]
}
export interface PlanAction {
  planId: string; unitId: string; minutes: number; status: 'scheduled' | 'in_progress' | 'completed' | 'rescheduled' | 'skipped' | 'needs_review'; feedback?: string; completedAt?: string; remindAt?: string; remindedAt?: string; suspended?: boolean
}

export const planStatus = { active: '进行中', paused: '已暂停', completed: '已完成', archived: '已归档' }
export function offsetDate(date: string, days: number) {
  const local = new Date(date + 'T12:00:00')
  local.setDate(local.getDate() + days)
  return todayKey(local)
}
export function newPlanUnit(title = '', chapter?: string): PlanUnit {
  return { id: newId(), title, chapter, date: '', time: '16:30', minutes: 25, reminder: false }
}
export function createPlanDraft(course: Course, outcome: string): PlanContent {
  const start = todayKey()
  const chapters = course.units.filter(unit => !course.completedUnits?.includes(unit))
  const units = chapters.map(chapter => newPlanUnit(chapter, chapter))
  if (!units.length) units.push(newPlanUnit(course.title + ' · 学习与练习'))
  const split = Math.ceil(units.length / 2)
  return {
    title: course.title + '学习计划', outcome, start, end: offsetDate(start, 13), frequency: 3,
    stages: [
      { id: newId(), title: '学习与练习', outcome, units: units.slice(0, split) },
      { id: newId(), title: '回顾与巩固', outcome: '总结难点，用练习检验理解', units: [...units.slice(split), newPlanUnit('回顾笔记并练习难点')] },
    ],
  }
}

export function planReminder(date: string, time: string) {
  return new Date(date + 'T' + time).toISOString()
}
export function visibleTask(task: Task) {
  return !task.action?.suspended && task.action?.status !== 'skipped'
}
export function tasksForPlan(data: Data, planId: string) {
  return data.tasks.filter(task => task.action?.planId === planId)
}
export function planPreview(content: PlanContent, tasks: Task[]) {
  const end = offsetDate(todayKey(), 6)
  const units = content.stages.flatMap(stage => stage.units)
  return {
    add: units.filter(unit => unit.date && unit.date >= todayKey() && unit.date <= end && !tasks.some(task => task.action?.unitId === unit.id)),
    change: tasks.filter(task => !task.done && task.action?.status !== 'skipped' && units.some(unit => unit.id === task.action?.unitId && unit.date && (unit.date !== task.date || unit.time !== task.time || unit.title !== task.title || unit.minutes !== task.action?.minutes || unit.reminder !== Boolean(task.action?.remindAt)))),
    remove: tasks.filter(task => !task.done && task.action?.status !== 'skipped' && !units.some(unit => unit.id === task.action?.unitId && unit.date)),
  }
}

export function confirmPlan(courseId: string, id: string, content: PlanContent, version: number, reason: string) {
  updateData(data => {
    const current = data.learningPlans?.find(plan => plan.id === id)
    if (version !== (current?.version ?? 0)) throw new Error('计划已更新，请重新打开草稿。')
    if (!current && data.learningPlans?.some(plan => plan.courseId === courseId && plan.status !== 'archived')) throw new Error('本课程已有学习计划。')
    if (current && current.status !== 'active' && current.status !== 'paused') throw new Error('此计划已结束。')
    const units = content.stages.flatMap(stage => stage.units)
    const recent = units.filter(unit => unit.date && unit.date >= todayKey() && unit.date <= offsetDate(todayKey(), 6))
    if (!content.title.trim() || !content.outcome.trim() || content.end < content.start || !content.stages.length || content.stages.some(stage => !stage.title.trim() || !stage.outcome.trim() || !stage.units.length) || units.some(unit => !unit.title.trim() || unit.date && (!unit.time || unit.date < content.start || unit.date > content.end)) || recent.length > content.frequency) throw new Error('请检查计划内容、日期和近期行动数量。')
    const status = current?.status ?? 'active'
    const plan: LearningPlan = { ...content, id, courseId, status, version: version + 1,
      history: [...current?.history ?? [], { version: version + 1, at: new Date().toISOString(), reason, content }] }
    const existing = tasksForPlan(data, id)
    const preview = planPreview(content, existing)
    const tasks = data.tasks.map(task => {
      if (task.action?.planId !== id || task.done) return task
      const unit = units.find(item => item.id === task.action?.unitId)
      const previouslyScheduled = current?.stages.some(stage => stage.units.some(item => item.id === task.action?.unitId && item.date))
      if (task.action.status === 'skipped' && (previouslyScheduled || !unit?.date)) return task
      if (!unit?.date) return { ...task, action: { ...task.action, status: 'skipped' as const, remindAt: undefined } }
      const moved = task.date !== unit.date || task.time !== unit.time
      const remindAt = unit.reminder ? planReminder(unit.date, unit.time) : undefined
      return { ...task, title: unit.title, date: unit.date, time: unit.time, action: { ...task.action, minutes: unit.minutes,
        status: moved || task.action.status === 'skipped' ? 'rescheduled' as const : task.action.status, remindAt,
        remindedAt: remindAt !== task.action.remindAt ? undefined : task.action.remindedAt } }
    })
    for (const unit of preview.add) tasks.push({ id: id + ':' + unit.id, title: unit.title, body: content.stages.find(stage => stage.units.includes(unit))?.outcome ?? '', date: unit.date, time: unit.time,
      done: false, origin: 'student', priority: 'normal', source: { courseId, planId: id }, action: { planId: id, unitId: unit.id, minutes: unit.minutes,
        status: 'scheduled', suspended: status === 'paused', remindAt: unit.reminder ? planReminder(unit.date, unit.time) : undefined } })
    return { ...data, tasks, learningPlans: [...(data.learningPlans ?? []).filter(item => item.id !== id), plan],
      learningPlanDrafts: Object.fromEntries(Object.entries(data.learningPlanDrafts ?? {}).filter(([key]) => key !== courseId)) }
  })
}

export function syncPlanTasks() {
  updateData(data => {
    const tasks = (data.learningPlans ?? []).filter(plan => plan.status === 'active').flatMap(plan =>
      planPreview(plan, tasksForPlan(data, plan.id)).add.map((unit): Task => ({
        id: plan.id + ':' + unit.id, title: unit.title, date: unit.date, time: unit.time,
        body: plan.stages.find(stage => stage.units.includes(unit))?.outcome ?? '',
        done: false, origin: 'student', priority: 'normal', source: { courseId: plan.courseId, planId: plan.id },
        action: { planId: plan.id, unitId: unit.id, minutes: unit.minutes, status: 'scheduled',
          remindAt: unit.reminder ? planReminder(unit.date, unit.time) : undefined },
      })))
    return tasks.length ? { ...data, tasks: [...data.tasks, ...tasks] } : data
  })
}

export function dismissPlanReminder(id: string) {
  updateData(data => ({ ...data, tasks: data.tasks.map(task =>
    task.id === id && task.action ? { ...task, action: { ...task.action, remindedAt: new Date().toISOString() } } : task) }))
}

export function changePlanStatus(id: string, expectedVersion: number, status: LearningPlan['status']) {
  updateData(data => {
    const plan = data.learningPlans?.find(item => item.id === id)
    if (!plan || plan.version !== expectedVersion) throw new Error('计划已更新，请刷新后重试。')
    const version = plan.version + 1
    const { stages, title, outcome, start, end, frequency } = plan
    return { ...data, learningPlans: data.learningPlans?.map(item => item.id === id ? { ...item, status, version,
      history: [...plan.history, { version, at: new Date().toISOString(), reason: planStatus[status], content: { stages, title, outcome, start, end, frequency } }] } : item),
      tasks: data.tasks.map(task => task.action?.planId !== id || task.done ? task : { ...task, action: { ...task.action, suspended: status !== 'active' } }) }
  })
}

export function updateAction(id: string, change: { status?: PlanAction['status']; feedback?: string; date?: string; time?: string; reminder?: boolean }) {
  updateData(data => {
    const task = data.tasks.find(item => item.id === id)
    if (!task?.action) return data
    const action = task.action
    const date = change.date ?? task.date
    const time = change.time ?? task.time
    const moved = task.date !== date || task.time !== time
    const plan = data.learningPlans?.find(item => item.id === action.planId)
    if (!plan) return data
    if (moved && (date < plan.start || date > plan.end)) throw new Error('行动日期须在计划周期内，可先在课程里调整周期。')
    const status = change.status ?? (moved && !task.done ? 'rescheduled' : action.status)
    const done = status === 'completed'
    const reminder = change.reminder ?? Boolean(action.remindAt)
    const remindAt = reminder ? planReminder(date, time) : undefined
    const revised = { ...task, date, time, done, action: { ...action, status, remindAt,
      remindedAt: remindAt !== action.remindAt ? undefined : action.remindedAt, feedback: change.feedback ?? action.feedback,
      completedAt: done ? action.completedAt ?? new Date().toISOString() : undefined } }
    const changedSchedule = moved || reminder !== Boolean(action.remindAt)
    const stages = changedSchedule ? plan.stages.map(stage => ({ ...stage, units: stage.units.map(unit => unit.id === action.unitId ? { ...unit, date, time, reminder } : unit) })) : plan.stages
    const version = plan.version + 1
    const { title, outcome, start, end, frequency } = plan
    return { ...data, tasks: data.tasks.map(item => item.id === id ? revised : item),
      learningPlans: changedSchedule ? data.learningPlans?.map(item => item.id === plan.id ? { ...plan, stages, version,
        history: [...plan.history, { version, at: new Date().toISOString(), reason: moved ? '行动改期' : '更新提醒', content: { title, outcome, start, end, frequency, stages } }] } : item) : data.learningPlans }
  })
}
