import { useSyncExternalStore } from 'react'

export interface MyProfile {
  email: string
  birthDate: string
  schoolType: string
  name?: string
  grade?: string
  school?: string
  region?: string
  city?: string
  curriculum?: string
  goal?: string
}

export interface Evidence {
  id: string
  title: string
  kind: 'grade' | 'competition' | 'honor' | 'experience' | 'activity' | 'milestone' | 'portfolio'
  academicYear: string
  date: string
  organization: string
  subject: string
  score: string
  level: string
  body: string
  createdAt: string
  planId?: string
}

export interface PersonalDocument {
  id: string
  name: string
  category: 'transcript' | 'certificate' | 'report' | 'photo' | 'other'
  academicYear: string
  blobId: string
  mimeType: string
  size: number
  createdAt: string
}

export interface StagePlan {
  id: string
  title: string
  focus: string
  startDate: string
  endDate: string
  successCriteria: string
  review: string
  createdAt: string
  status: 'active' | 'completed'
  steps: { id: string; title: string; done: boolean; date?: string; time?: string; duration?: number }[]
  horizon?: GoalHorizon
  why?: string
  relatedGoalId?: string
  period?: GoalPeriod
  category?: GoalCategory
  paused?: boolean
  directionId?: string
  priority?: GoalPriority
  progressNote?: string
  ended?: boolean
  customCategoryId?: string
}

export type GoalHorizon = 'long-term' | 'next-stage' | 'school-year' | 'near-term'
export type GoalPeriod = 'recent' | 'week' | 'month' | 'term' | 'year' | 'future'
export type GoalCategory = 'academic' | 'admissions' | 'interest' | 'growth' | 'life' | 'custom'
export type GoalPriority = 'first' | 'focus' | 'flexible' | 'later'
export type GoalCategoryColor = 'purple' | 'blue' | 'green' | 'amber' | 'rose'
export interface CustomGoalCategory {
  id: string
  name: string
  color: GoalCategoryColor
}
export interface GoalDream {
  id: string
  title: string
  note: string
  createdAt: string
  convertedGoalId?: string
}
export type DirectionKind = 'self' | 'university' | 'next-stage' | 'passion'
export interface GrowthDirection {
  id: string
  kind: DirectionKind
  title: string
  description: string
  updatedAt: string
  history?: { text: string; date: string }[]
}

export function getGoalHorizon(plan: Pick<StagePlan, 'horizon'>): GoalHorizon {
  return plan.horizon ?? 'school-year'
}

export interface AcademicArchiveYear {
  academicYear: string
  grade: string
  school: string
  notes: string
}

export interface AdvisorReview {
  id: string
  date: string
  planId?: string
  periodDueDate?: string
  win: string
  challenge: string
  next: string
}

export interface AdvisorSettings {
  cadence: 'weekly' | 'biweekly' | 'monthly'
  weekday: number
  reminders: boolean
  anchorDate: string
  reviews: AdvisorReview[]
  snoozedUntil?: string
  skippedDueDate?: string
}

export interface AdvisorMessage {
  id: string
  role: 'user' | 'advisor'
  text: string
  createdAt: string
  action?: 'goals' | 'insights' | 'review' | 'draft'
  followUp?: 'goal' | 'pathway'
  draft?: { title: string; focus: string; criteria: string; steps: string[]; period?: GoalPeriod; category?: GoalCategory; horizon?: GoalHorizon; why?: string; startDate?: string; endDate?: string; planId?: string; directionId?: string; priority?: GoalPriority; progressNote?: string; customCategoryId?: string; dreamId?: string; actionSchedule?: { date: string; time: string; duration: number }[] }
  topic?: 'chat' | 'goal' | 'review' | 'insights' | 'explore'
  planId?: string
  reviewDraft?: { win: string; challenge: string; next: string; planId?: string }
  acceptedId?: string
  supersededBy?: string
  proposalMessageId?: string
  idea?: string
  suggestions?: string[]
  directionKind?: DirectionKind
  directionId?: string
  directionDraft?: { kind: DirectionKind; title: string; description: string; directionId?: string }
  dreamId?: string
}

export interface MyCenter {
  version: 1
  profile: MyProfile
  plans: StagePlan[]
  evidence: Evidence[]
  documents: PersonalDocument[]
  dismissedProfileReminder: boolean
  years?: AcademicArchiveYear[]
  advisor?: AdvisorSettings
  advisorConversation?: AdvisorMessage[]
  directions?: GrowthDirection[]
  customCategories?: CustomGoalCategory[]
  dreams?: GoalDream[]
}

export const MY_CENTER_KEY = 'ailo.my-center.v1'
const listeners = new Set<() => void>()
const evidenceKinds: Evidence['kind'][] = ['grade', 'competition', 'honor', 'experience', 'activity', 'milestone', 'portfolio']
const documentCategories: PersonalDocument['category'][] = ['transcript', 'certificate', 'report', 'photo', 'other']

function emptyCenter(): MyCenter {
  return {
    version: 1,
    profile: { email: '', birthDate: '', schoolType: '' },
    plans: [], evidence: [], documents: [], dismissedProfileReminder: false,
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function strings(value: Record<string, unknown>, fields: string[]): boolean {
  return fields.every(field => typeof value[field] === 'string')
}

function uniqueIds(items: { id: string }[]): boolean {
  return items.every(item => item.id.trim().length > 0) && new Set(items.map(item => item.id)).size === items.length
}

function isEvidence(value: unknown): value is Evidence {
  return object(value)
    && strings(value, ['id', 'title', 'academicYear', 'date', 'organization', 'subject', 'score', 'level', 'body', 'createdAt'])
    && evidenceKinds.includes(value.kind as Evidence['kind'])
    && (value.planId === undefined || typeof value.planId === 'string')
}

function isDocument(value: unknown): value is PersonalDocument {
  return object(value)
    && strings(value, ['id', 'name', 'academicYear', 'blobId', 'mimeType', 'createdAt'])
    && documentCategories.includes(value.category as PersonalDocument['category'])
    && typeof value.size === 'number' && Number.isSafeInteger(value.size) && value.size >= 0
}

function isPlan(value: unknown): value is StagePlan {
  if (!object(value) || !strings(value, ['id', 'title', 'focus', 'startDate', 'endDate', 'successCriteria', 'review', 'createdAt'])
    || (value.status !== 'active' && value.status !== 'completed') || !Array.isArray(value.steps)) return false
  if (value.horizon !== undefined && !['long-term', 'next-stage', 'school-year', 'near-term'].includes(value.horizon as string)) return false
  if (value.why !== undefined && typeof value.why !== 'string') return false
  if (value.relatedGoalId !== undefined && typeof value.relatedGoalId !== 'string') return false
  if (value.period !== undefined && !['recent', 'week', 'month', 'term', 'year', 'future'].includes(value.period as string)) return false
  if (value.category !== undefined && !['academic', 'admissions', 'interest', 'growth', 'life', 'custom'].includes(value.category as string)) return false
  if (value.paused !== undefined && typeof value.paused !== 'boolean') return false
  if (value.directionId !== undefined && typeof value.directionId !== 'string') return false
  if (value.priority !== undefined && !['first', 'focus', 'flexible', 'later'].includes(value.priority as string)) return false
  if (value.progressNote !== undefined && typeof value.progressNote !== 'string') return false
  if (value.ended !== undefined && typeof value.ended !== 'boolean') return false
  if (value.customCategoryId !== undefined && typeof value.customCategoryId !== 'string') return false
  const steps = value.steps
  return steps.every((step): step is StagePlan['steps'][number] => object(step)
    && strings(step, ['id', 'title']) && typeof step.done === 'boolean'
    && ['date', 'time'].every(key => step[key] === undefined || typeof step[key] === 'string')
    && (step.duration === undefined || (typeof step.duration === 'number' && Number.isFinite(step.duration) && step.duration >= 0 && step.duration <= 1440))) && uniqueIds(steps)
}

function isArchiveYear(value: unknown): value is AcademicArchiveYear {
  return object(value) && strings(value, ['academicYear', 'grade', 'school', 'notes'])
}

function isAdvisorReview(value: unknown): value is AdvisorReview {
  return object(value) && strings(value, ['id', 'date', 'win', 'challenge', 'next'])
    && (value.planId === undefined || typeof value.planId === 'string')
    && (value.periodDueDate === undefined || typeof value.periodDueDate === 'string')
}

function isAdvisorSettings(value: unknown): value is AdvisorSettings {
  return object(value) && (value.cadence === 'weekly' || value.cadence === 'biweekly' || value.cadence === 'monthly')
    && typeof value.weekday === 'number' && Number.isInteger(value.weekday) && value.weekday >= 0 && value.weekday <= 6
    && typeof value.reminders === 'boolean' && typeof value.anchorDate === 'string'
    && ['snoozedUntil', 'skippedDueDate'].every(key => value[key] === undefined || typeof value[key] === 'string')
    && Array.isArray(value.reviews) && value.reviews.every(isAdvisorReview) && uniqueIds(value.reviews)
}

function isAdvisorMessage(value: unknown): value is AdvisorMessage {
  if (!object(value) || !strings(value, ['id', 'text', 'createdAt']) || (value.role !== 'user' && value.role !== 'advisor')) return false
  if (value.action !== undefined && !['goals', 'insights', 'review', 'draft'].includes(value.action as string)) return false
  if (value.followUp !== undefined && value.followUp !== 'goal' && value.followUp !== 'pathway') return false
  if (value.topic !== undefined && !['chat', 'goal', 'review', 'insights', 'explore'].includes(value.topic as string)) return false
  if (!['planId', 'acceptedId', 'supersededBy', 'proposalMessageId', 'idea', 'directionId', 'dreamId'].every(key => value[key] === undefined || typeof value[key] === 'string')) return false
  if (value.suggestions !== undefined && (!Array.isArray(value.suggestions) || !value.suggestions.every(item => typeof item === 'string'))) return false
  if (value.directionKind !== undefined && !['self', 'university', 'next-stage', 'passion'].includes(value.directionKind as string)) return false
  if (value.directionDraft !== undefined && (!object(value.directionDraft) || !strings(value.directionDraft, ['title', 'description']) || !['self', 'university', 'next-stage', 'passion'].includes(value.directionDraft.kind as string) || (value.directionDraft.directionId !== undefined && typeof value.directionDraft.directionId !== 'string'))) return false
  if (value.reviewDraft !== undefined && (!object(value.reviewDraft) || !strings(value.reviewDraft, ['win', 'challenge', 'next']) || (value.reviewDraft.planId !== undefined && typeof value.reviewDraft.planId !== 'string'))) return false
  if (value.draft === undefined) return value.action !== 'draft'
  const draft = value.draft
  return object(draft) && strings(draft, ['title', 'focus', 'criteria'])
    && Array.isArray(draft.steps) && draft.steps.every(step => typeof step === 'string')
    && (draft.period === undefined || ['recent', 'week', 'month', 'term', 'year', 'future'].includes(draft.period as string))
    && (draft.category === undefined || ['academic', 'admissions', 'interest', 'growth', 'life', 'custom'].includes(draft.category as string))
    && (draft.horizon === undefined || ['long-term', 'next-stage', 'school-year', 'near-term'].includes(draft.horizon as string))
    && (draft.priority === undefined || ['first', 'focus', 'flexible', 'later'].includes(draft.priority as string))
    && ['why', 'startDate', 'endDate', 'planId', 'directionId', 'progressNote', 'customCategoryId', 'dreamId'].every(key => draft[key] === undefined || typeof draft[key] === 'string')
    && (draft.actionSchedule === undefined || (Array.isArray(draft.actionSchedule) && draft.actionSchedule.every(item => object(item)
      && strings(item, ['date', 'time']) && typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration >= 0 && item.duration <= 1440)))
}

function isCustomGoalCategory(value: unknown): value is CustomGoalCategory {
  return object(value) && strings(value, ['id', 'name']) && typeof value.color === 'string'
    && ['purple', 'blue', 'green', 'amber', 'rose'].includes(value.color)
}

function isGoalDream(value: unknown): value is GoalDream {
  return object(value) && strings(value, ['id', 'title', 'note', 'createdAt'])
    && (value.convertedGoalId === undefined || typeof value.convertedGoalId === 'string')
}

function isGrowthDirection(value: unknown): value is GrowthDirection {
  return object(value) && strings(value, ['id', 'title', 'description', 'updatedAt'])
    && ['self', 'university', 'next-stage', 'passion'].includes(value.kind as string)
    && (value.history === undefined || (Array.isArray(value.history) && value.history.every(item => object(item) && strings(item, ['text', 'date']))))
}

function isCenter(value: unknown): value is MyCenter {
  if (!object(value) || value.version !== 1 || !object(value.profile)
    || typeof value.dismissedProfileReminder !== 'boolean') return false
  const profile = value.profile
  if (!strings(profile, ['email', 'birthDate', 'schoolType'])
    || !['name', 'grade', 'school', 'region', 'city', 'curriculum', 'goal'].every(field => profile[field] === undefined || typeof profile[field] === 'string')) return false
  return Array.isArray(value.plans) && value.plans.every(isPlan) && uniqueIds(value.plans)
    && Array.isArray(value.evidence) && value.evidence.every(isEvidence) && uniqueIds(value.evidence)
    && Array.isArray(value.documents) && value.documents.every(isDocument) && uniqueIds(value.documents)
    && (value.years === undefined || (Array.isArray(value.years) && value.years.every(isArchiveYear)
      && new Set(value.years.map(year => year.academicYear)).size === value.years.length))
    && (value.advisor === undefined || isAdvisorSettings(value.advisor))
    && (value.directions === undefined || (Array.isArray(value.directions) && value.directions.every(isGrowthDirection) && uniqueIds(value.directions)))
    && (value.customCategories === undefined || (Array.isArray(value.customCategories) && value.customCategories.every(isCustomGoalCategory) && uniqueIds(value.customCategories)))
    && (value.dreams === undefined || (Array.isArray(value.dreams) && value.dreams.every(isGoalDream) && uniqueIds(value.dreams)))
    && (value.advisorConversation === undefined || (Array.isArray(value.advisorConversation)
      && value.advisorConversation.every(isAdvisorMessage) && uniqueIds(value.advisorConversation)))
}

type ReadResult = { data: MyCenter; error: string }

function readCenter(): ReadResult {
  try {
    if (typeof localStorage === 'undefined') return { data: emptyCenter(), error: '' }
    const storage = localStorage
    const raw = storage.getItem(MY_CENTER_KEY)
    if (raw === null) return { data: emptyCenter(), error: '' }
    const value: unknown = JSON.parse(raw)
    if (!isCenter(value)) throw new Error('invalid_format')
    return { data: value, error: '' }
  } catch {
    return {
      data: emptyCenter(),
      error: '无法读取“我的”本机资料，原始数据已保留。请检查浏览器存储或备份原始数据后再重试，当前不能覆盖保存。',
    }
  }
}

const initial = readCenter()
let cache = initial.data
let loadError = initial.error

function notify() {
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key !== MY_CENTER_KEY && event.key !== null) return
  const result = readCenter()
  // Retain the last readable snapshot when another tab writes invalid data.
  cache = result.error ? { ...cache } : result.data
  loadError = result.error
  notify()
})

export function useMyCenter(): MyCenter {
  return useSyncExternalStore(subscribe, () => cache, () => cache)
}

export function readMyCenterError(): string {
  return loadError
}

export function updateMyCenter(updater: (current: MyCenter) => MyCenter): void {
  // Re-read so an unreadable or newer value is never overwritten by an old snapshot.
  const current = readCenter()
  if (current.error) {
    loadError = current.error
    cache = { ...cache }
    notify()
    throw new Error(current.error)
  }
  const next = updater(current.data)
  if (!isCenter(next)) throw new Error('“我的”资料格式无效，未写入本机存储。')
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage
  if (!storage) throw new Error('当前环境无法访问本机存储。')
  storage.setItem(MY_CENTER_KEY, JSON.stringify(next))
  cache = next
  loadError = ''
  notify()
}

function calendarDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const [, yearText, monthText, dayText] = match
  const year = Number(yearText), month = Number(monthText), day = Number(dayText)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return undefined
  const date = new Date(0)
  date.setHours(12, 0, 0, 0)
  date.setFullYear(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined
}

/** School years start in September. Invalid input has no inferred school year. */
export function academicYearFor(value: string | Date): string {
  const date = typeof value === 'string'
    ? /^\d{4}-\d{2}-\d{2}$/.test(value) ? calendarDate(value) : value.trim() ? new Date(value) : undefined
    : value
  if (!date || Number.isNaN(date.getTime())) return ''
  const start = date.getFullYear() - (date.getMonth() < 8 ? 1 : 0)
  return `${start}-${start + 1}`
}

export function ageFromBirthDate(value: string): number | undefined {
  const birth = calendarDate(value)
  if (!birth) return undefined
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age -= 1
  return age < 0 ? undefined : age
}

/** Progress represents completed checklist items, independent of the manual plan status. */
export function planProgress(plan: StagePlan): number {
  return plan.steps.length ? Math.round(plan.steps.filter(step => step.done).length / plan.steps.length * 100) : 0
}

export function goalHorizon(plan: StagePlan): GoalHorizon {
  return plan.horizon ?? 'school-year'
}
