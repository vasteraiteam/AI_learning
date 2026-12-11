import { describe, expect, it } from 'vitest'
import type { StagePlan } from './my-center-store'
import { canLinkGoal, getGoalCategory, getGoalPeriod, goalPeriodsForEditor, goalsForPerspective } from './my-goals-model'

const plan = (id: string, relatedGoalId?: string): StagePlan => ({ id, title: id, focus: '学科学习', startDate: '', endDate: '', successCriteria: '', review: '', createdAt: '2026-12-09T00:00:00Z', status: 'active', steps: [], relatedGoalId })

describe('goal organization compatibility', () => {
  it('keeps legacy horizons visible without rewriting stored plans', () => {
    expect(getGoalPeriod({})).toBe('year')
    expect(getGoalPeriod({ horizon: 'near-term' })).toBe('recent')
    expect(getGoalPeriod({ horizon: 'school-year' })).toBe('year')
    expect(getGoalPeriod({ horizon: 'next-stage' })).toBe('future')
    expect(getGoalPeriod({ horizon: 'long-term' })).toBe('future')
    expect(getGoalPeriod({ horizon: 'near-term', period: 'month' })).toBe('month')
  })
  it('honors independently chosen category and period', () => {
    const item: StagePlan = { ...plan('test'), period: 'term', category: 'interest', focus: '升学探索' }
    expect(getGoalPeriod(item)).toBe('term')
    expect(getGoalCategory(item)).toBe('interest')
    expect(getGoalCategory({ focus: '升学探索' })).toBe('admissions')
    expect(getGoalCategory({ focus: '习惯养成' })).toBe('growth')
    expect(getGoalCategory({ focus: '生活规划', category: 'life' })).toBe('life')
    expect(getGoalCategory({ focus: '兴趣', category: 'custom' })).toBe('custom')
  })
  it('prevents direct and indirect parent cycles but permits unrelated goals', () => {
    const goals = [plan('year'), plan('term', 'year'), plan('month', 'term'), plan('interest')]
    expect(canLinkGoal(goals, 'year', 'year')).toBe(false)
    expect(canLinkGoal(goals, 'year', 'month')).toBe(false)
    expect(canLinkGoal(goals, 'term', 'month')).toBe(false)
    expect(canLinkGoal(goals, 'month', 'year')).toBe(true)
    expect(canLinkGoal(goals, 'interest', 'term')).toBe(true)
    expect(canLinkGoal([plan('a', 'b'), plan('b', 'a')], 'new', 'a')).toBe(false)
  })
  it('keeps new goals to four perspectives and preserves editing of legacy periods', () => {
    expect(goalPeriodsForEditor().map(period => period.id)).toEqual(['week', 'month', 'term', 'year'])
    expect(goalPeriodsForEditor({ period: 'term' }).some(period => period.id === 'future')).toBe(false)
    expect(goalPeriodsForEditor({ horizon: 'long-term' }).some(period => period.id === 'future')).toBe(true)
    expect(goalPeriodsForEditor({ horizon: 'near-term' }).some(period => period.id === 'recent')).toBe(true)
  })
})

describe('goal time perspectives', () => {
  it('filters by the goal record period, without duplicating a term goal scheduled this week', () => {
    const week: StagePlan = { ...plan('weekly'), period: 'week', steps: [{ id: 'weekly-action', title: '本周行动', done: false, date: '2026-12-10' }] }
    const term: StagePlan = { ...plan('term'), period: 'term', steps: [{ id: 'term-action', title: '学期目标行动', done: false, date: '2026-12-10' }] }
    const annual: StagePlan = { ...plan('annual'), period: 'year' }
    expect(goalsForPerspective([week, term, annual], 'week').map(item => item.id)).toEqual(['weekly'])
    expect(goalsForPerspective([week, term, annual], 'term').map(item => item.id)).toEqual(['term'])
  })
  it('maps old recent-period records to the week view for compatibility', () => {
    const legacy: StagePlan = { ...plan('legacy'), period: 'recent', steps: [{ id: 's', title: '先尝试', done: false }] }
    expect(goalsForPerspective([legacy], 'week')).toEqual([legacy])
  })
  it('filters period and category independently, and retains history only in matching filters', () => {
    const term: StagePlan = { ...plan('term'), period: 'term', category: 'academic' }
    const completed: StagePlan = { ...plan('complete'), period: 'week', status: 'completed' }
    const paused: StagePlan = { ...plan('paused'), period: 'week', paused: true }
    const ended: StagePlan = { ...plan('ended'), period: 'week', ended: true }
    expect(goalsForPerspective([term, completed, paused, ended], 'week').map(item => item.id)).toEqual([])
    expect(goalsForPerspective([term, completed, paused, ended], 'week', 'completed')).toEqual([completed])
    expect(goalsForPerspective([term, completed, paused, ended], 'week', 'paused')).toEqual([paused])
    expect(goalsForPerspective([term, completed, paused, ended], 'week', 'ended')).toEqual([ended])
    expect(goalsForPerspective([term, completed], 'term', 'active', 'academic')).toEqual([term])
  })
  it('keeps long-term goals visible in all while preserving filtered history', () => {
    const completed: StagePlan = { ...plan('completed-direction'), horizon: 'long-term', status: 'completed' }
    const paused: StagePlan = { ...plan('paused-direction'), period: 'future', paused: true }
    const active: StagePlan = { ...plan('active-direction'), horizon: 'next-stage' }
    expect(goalsForPerspective([completed, paused, active], 'all', 'completed')).toEqual([completed])
    expect(goalsForPerspective([completed, paused, active], 'all', 'paused')).toEqual([paused])
    expect(goalsForPerspective([completed, paused, active], 'all', 'active')).toEqual([active])
    expect(goalsForPerspective([active], 'future')).toEqual([active])
  })
})
