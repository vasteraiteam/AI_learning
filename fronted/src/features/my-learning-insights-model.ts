import type { Data } from '../core/store'
import type { MyCenter } from './my-center-store'

export type LearningDraft = {
  title: string
  focus: '学科学习' | '习惯养成'
  reason: string
  criteria: string
  steps: string[]
}

const byLatest = <T extends { createdAt: string }>(left: T, right: T) => right.createdAt.localeCompare(left.createdAt)
const named = (value: string, fallback: string) => value.trim().replace(/\s+/g, ' ').slice(0, 42) || fallback

function buildDraft(courses: ReturnType<typeof collectCourses>, openTasks: Data['tasks'], overdueCount: number, hasStudySources: boolean, hasPerformance: boolean): LearningDraft {
  const priorityTask = openTasks[0]
  if (priorityTask && overdueCount) {
    const task = named(priorityTask.title, '待办任务')
    return {
      title: '本周收尾：' + task,
      focus: '习惯养成',
      reason: `有 ${overdueCount} 项任务已过计划日期。可以先处理「${task}」，给它留出一段明确的时间。`,
      criteria: '完成这项任务，并留下一条记录，写清最后完成了什么，以及还有什么需要确认。',
      steps: ['打开任务，确认要交付的内容和剩余工作', '安排一次 25 分钟专注时间，先完成最关键的一步', '核对交付要求，完成后标记任务，并记录未解决的问题'],
    }
  }

  const nextCourse = courses.find(course => course.completed.length > 0 && course.pending.length > 0)
    ?? courses.find(course => course.pending.length > 0)
  if (nextCourse) {
    const course = named(nextCourse.title, '这门课程')
    const unit = named(nextCourse.pending[0], '下一单元')
    return {
      title: '复习「' + unit + '」',
      focus: '学科学习',
      reason: `「${unit}」是${course}中首个尚未标记完成的单元，可以选它作为这周的练习重点。`,
      criteria: '合上资料后说清这个单元的一个要点，独立完成一道练习，并记下一个还需巩固的问题。',
      steps: [`打开「${unit}」并写下一个想弄懂的问题`, '阅读对应资料，然后不看资料复述一个要点', '独立做一道练习，对照答案并记录仍不确定的地方'],
    }
  }

  if (priorityTask) {
    const task = named(priorityTask.title, '待办任务')
    return {
      title: '完成「' + task + '」',
      focus: '习惯养成',
      reason: `「${task}」是当前排在最前的未完成任务，可以先安排它。`,
      criteria: '完成这项任务，核对交付要求，并记下一条可以复用的方法。',
      steps: ['确认任务内容并安排一段可执行的时间', '按要求完成任务，把卡住的问题单独记下', '核对成果后标记完成，留下一条复盘'],
    }
  }

  if (hasStudySources) return {
    title: '用一份学习记录做一次回顾',
    focus: '学科学习',
    reason: '本机已有课程或学习记录，可以选一个刚学过的主题，检查几天后还能想起多少。',
    criteria: '隔一天两次独立回忆同一主题，保留两次结果和一条改进记录。',
    steps: ['从课程、笔记、复盘或学习产物中选一个熟悉的主题', '关掉资料，写出两个要点，再核对遗漏', '隔一天再次回忆，记录这次少漏了什么'],
  }

  if (hasPerformance) return {
    title: '给一条表现记录做一次复盘',
    focus: '学科学习',
    reason: '本机已有表现记录。挑选其中的一项，用原来的要求核对做得好的地方，再定一个改进动作。',
    criteria: '留下一条复盘，包含原始要求、一项做得好的地方，以及一次改进或再次尝试的结果。',
    steps: ['选择一条成绩、成就或作品记录，找出原来的要求', '对照要求，写出一项已经做好的内容和一个可以改进的地方', '完成一次小改进或再练一次，把结果与原记录放在一起'],
  }

  return {
    title: '开始一次学习记录',
    focus: '习惯养成',
    reason: '目前没有可用的课程、待办或复习记录。先从近期学过的一个主题留下第一条记录。',
    criteria: '完成一次 20 分钟复习，留下一份带日期的笔记，其中有两个要点和一个待解决的问题。',
    steps: ['选一门最近上过的课，写下本次只复习的一个主题', '复习 20 分钟，合上资料写出两个要点', '保存笔记，记下明天想再核对的一个问题'],
  }
}

function collectCourses(courses: Data['courses']) {
  return courses.map(course => {
    const units = [...new Set(course.units)]
    const marked = new Set(course.completedUnits ?? [])
    return {
      id: course.id,
      title: course.title,
      completed: units.filter(unit => marked.has(unit)),
      pending: units.filter(unit => !marked.has(unit)),
      total: units.length,
    }
  })
}

export function getLearningInsights(data: Data, center: MyCenter, today: string) {
  const courses = collectCourses(data.courses)
  const completedUnits = courses.reduce((sum, course) => sum + course.completed.length, 0)
  const totalUnits = courses.reduce((sum, course) => sum + course.total, 0)
  const isOverdue = (task: Data['tasks'][number]) => Boolean(task.date && task.date < today)
  const openTasks = data.tasks.filter(task => !task.done).sort((left, right) => {
    return Number(isOverdue(right)) - Number(isOverdue(left))
      || Number(right.priority === 'high') - Number(left.priority === 'high')
      || (left.date || '9999').localeCompare(right.date || '9999')
      || left.time.localeCompare(right.time)
  })
  const completedTasks = data.tasks.filter(task => task.done).sort((left, right) => right.date.localeCompare(left.date))
  const overdueCount = openTasks.filter(isOverdue).length
  const notes = [...data.notes].sort(byLatest)
  const artifacts = [...data.artifacts].sort(byLatest)
  const reviews = [...(center.advisor?.reviews ?? [])].sort((left, right) => right.date.localeCompare(left.date))
  const performance = center.evidence
    .filter(entry => ['grade', 'competition', 'honor', 'portfolio'].includes(entry.kind))
    .sort((left, right) => right.date.localeCompare(left.date) || byLatest(left, right))
  const pastPerformance = data.records
    .filter(entry => entry.confirmed !== false && ['grade', 'achievement', 'portfolio'].includes(entry.kind))
    .sort((left, right) => (right.recordDate || right.createdAt).localeCompare(left.recordDate || left.createdAt))
  const hasExample = data.tasks.some(task => task.origin === 'demo')
    || [...notes, ...artifacts, ...pastPerformance].some(item => item.id.startsWith('demo-'))

  return {
    courses, completedUnits, totalUnits, openTasks, completedTasks, overdueCount, notes, artifacts, reviews,
    performance, pastPerformance, hasExample,
    draft: buildDraft(courses, openTasks, overdueCount, Boolean(totalUnits || notes.length || artifacts.length || reviews.length), Boolean(performance.length || pastPerformance.length)),
  }
}

export function learningDraftHref(draft: LearningDraft): string {
  const query = new URLSearchParams({ view: 'goals', action: 'new', horizon: 'near-term', focus: draft.focus, title: draft.title, criteria: draft.criteria })
  for (const step of draft.steps) query.append('step', step)
  return '/me?' + query.toString()
}
