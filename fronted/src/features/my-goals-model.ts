import type { StagePlan } from './my-center-store'

export type GoalPeriod = 'week' | 'recent' | 'month' | 'term' | 'year' | 'future'
export type GoalCategory = 'academic' | 'admissions' | 'interest' | 'growth' | 'life' | 'custom'
export const goalPeriods: { id: Exclude<GoalPeriod, 'future' | 'recent'>; label: string }[] = [
  { id: 'week', label: '本周' }, { id: 'month', label: '本月' },
  { id: 'term', label: '本学期' }, { id: 'year', label: '本学年' },
]
export const goalCategories: { id: GoalCategory; label: string }[] = [
  { id: 'academic', label: '学科学习' }, { id: 'admissions', label: '升学探索' },
  { id: 'interest', label: '兴趣发展' }, { id: 'growth', label: '个人成长' },
  { id: 'life', label: '生活习惯' }, { id: 'custom', label: '自定义类别' },
]

export function getGoalPeriod(plan: Pick<StagePlan, 'period' | 'horizon'>): GoalPeriod {
  if (plan.period) return plan.period
  if (plan.horizon === 'near-term') return 'recent'
  if (plan.horizon === 'long-term' || plan.horizon === 'next-stage') return 'future'
  return 'year'
}

/** Keep old long-term records editable, while new goals use the four current perspectives. */
export function goalPeriodsForEditor(existing?: Pick<StagePlan, 'period' | 'horizon'>) {
  const current = getGoalPeriod(existing ?? { period: 'term' })
  return [
    ...goalPeriods,
    ...(existing && (current === 'future' || current === 'recent') ? [{ id: current, label: current === 'future' ? '长远方向（旧记录）' : '近期（旧记录）' }] : []),
  ]
}

export function getGoalCategory(plan: Pick<StagePlan, 'category' | 'focus'>): GoalCategory {
  if (plan.category) return plan.category
  if (/升学|学校|专业|职业/.test(plan.focus)) return 'admissions'
  if (/兴趣|艺术|运动|音乐|体育/.test(plan.focus)) return 'interest'
  if (/习惯|综合|成长|表达|社交/.test(plan.focus)) return 'growth'
  return 'academic'
}

export function periodHorizon(period: GoalPeriod): NonNullable<StagePlan['horizon']> {
  return period === 'future' ? 'long-term' : period === 'week' || period === 'recent' || period === 'month' ? 'near-term' : 'school-year'
}

export function canLinkGoal(plans: StagePlan[], childId: string, parentId: string): boolean {
  const visited = new Set([childId])
  let cursor: string | undefined = parentId
  while (cursor) {
    if (visited.has(cursor)) return false
    visited.add(cursor)
    cursor = plans.find(plan => plan.id === cursor)?.relatedGoalId
  }
  return true
}

export type GoalPerspective = 'all' | Exclude<GoalPeriod, 'recent'>
export type GoalStatusFilter = 'active' | 'paused' | 'completed' | 'ended'

/** A time tab selects records by their own period; “all” includes long-term goals and scheduled steps never duplicate a term goal into week. */
export function goalsForPerspective(plans: StagePlan[], perspective: GoalPerspective, status: GoalStatusFilter = 'active', category: GoalCategory | 'all' = 'all'): StagePlan[] {
  return plans.filter(plan => {
    const period = getGoalPeriod(plan)
    if (category !== 'all' && getGoalCategory(plan) !== category) return false
    if (status === 'completed' ? plan.status !== 'completed'
      : status === 'paused' ? plan.status === 'completed' || !plan.paused
        : status === 'ended' ? plan.status === 'completed' || Boolean(plan.paused) || !plan.ended
          : plan.status !== 'active' || Boolean(plan.paused) || Boolean(plan.ended)) return false
    if (perspective === 'future') return period === 'future'
    if (perspective === 'all') return true
    if (perspective === 'week') return period === 'week' || period === 'recent'
    return period === perspective
  }).sort((a, b) => (a.endDate || '9999').localeCompare(b.endDate || '9999') || b.createdAt.localeCompare(a.createdAt))
}
