import { describe, expect, it } from 'vitest'
import { initialData } from '../core/store'
import type { MyCenter } from './my-center-store'
import { getLearningInsights } from './my-learning-insights-model'

const today = '2026-12-09'
const emptyCenter = (): MyCenter => ({
  version: 1, profile: { email: '', birthDate: '', schoolType: '' }, plans: [], evidence: [], documents: [], dismissedProfileReminder: false,
})

describe('学习线索的证据来源', () => {
  it('只计算课程内的独立单元，完成标记不生成能力评级', () => {
    const data = initialData()
    data.courses = [{ id: 'math', title: '数学', category: 'school', description: '', goal: '', units: ['函数', '函数', '几何'], completedUnits: ['函数', '函数', '已移除单元'] }]
    const insights = getLearningInsights(data, emptyCenter(), today)
    expect(insights.totalUnits).toBe(2)
    expect(insights.completedUnits).toBe(1)
    expect(insights.courses[0].pending).toEqual(['几何'])
    expect(insights).not.toHaveProperty('masteryScore')
  })

  it('待确认的成长记录不能成为表现证据，活动记录也不等同于成绩', () => {
    const data = initialData()
    data.records = [
      { id: 'unconfirmed', title: '待核对成绩', body: '', kind: 'grade', confirmed: false, createdAt: today },
      { id: 'confirmed', title: '已确认成绩', body: '', kind: 'grade', confirmed: true, createdAt: today },
      { id: 'activity', title: '一次活动', body: '', kind: 'activity', createdAt: today },
    ]
    const insights = getLearningInsights(data, emptyCenter(), today)
    expect(insights.pastPerformance.map(record => record.id)).toEqual(['confirmed'])
    expect(insights.performance).toEqual([])
  })

  it('已确认复盘可以成为反思线索，排序不改变已保存的顺序', () => {
    const center = emptyCenter()
    center.advisor = { cadence: 'weekly', weekday: 0, reminders: false, anchorDate: today, reviews: [
      { id: 'older', date: '2026-12-01', win: '完成一次尝试', challenge: '', next: '再练习一次' },
      { id: 'newer', date: '2026-12-08', win: '说清一个概念', challenge: '', next: '做一道练习' },
    ] }
    const original = JSON.stringify(center)
    const insights = getLearningInsights(initialData(), center, today)
    expect(insights.reviews.map(review => review.id)).toEqual(['newer', 'older'])
    expect(insights.draft.title).toBe('用一份学习记录做一次回顾')
    expect(JSON.stringify(center)).toBe(original)
  })

  it('空资料保持空证据，只给出可选的第一步', () => {
    const insights = getLearningInsights(initialData(), emptyCenter(), today)
    expect(insights.completedUnits).toBe(0)
    expect(insights.totalUnits).toBe(0)
    expect(insights.performance).toEqual([])
    expect(insights.pastPerformance).toEqual([])
    expect(insights.reviews).toEqual([])
    expect(insights.draft.title).toBe('开始一次学习记录')
  })

  it('待办按计划日期判断过期，未来任务不成为逾期提醒', () => {
    const data = initialData()
    data.tasks = [
      { id: 'future', title: '未来任务', body: '', done: false, date: '2027-01-01', time: '', priority: 'high', origin: 'student' },
      { id: 'past', title: '待收尾任务', body: '', done: false, date: '2026-12-01', time: '', priority: 'normal', origin: 'student' },
      { id: 'done', title: '已完成任务', body: '', done: true, date: '2026-11-01', time: '', priority: 'normal', origin: 'student' },
    ]
    const insights = getLearningInsights(data, emptyCenter(), today)
    expect(insights.overdueCount).toBe(1)
    expect(insights.openTasks[0].id).toBe('past')
    expect(insights.draft.reason).toContain('待收尾任务')
  })
})
