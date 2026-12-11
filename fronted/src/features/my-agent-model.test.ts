import { describe, expect, it } from 'vitest'
import { initialData } from '../core/store'
import type { AdvisorMessage, MyCenter, StagePlan } from './my-center-store'
import { acceptDirectionDraft, acceptGoalDraft, acceptReviewDraft, agentOpening, appendAgentReply, goalDraftFromPlan, inferGoalPeriod, normalizeGoalDraft, personalAgentReply, savedGoalHref, validateGoalDraft } from './my-agent-model'
import type { GoalDraft, ReviewDraft } from './my-agent-model'

const today = '2026-12-09'
const timestamp = today + 'T08:00:00Z'
const data = initialData()
const emptyCenter = (): MyCenter => ({ version: 1, profile: { email: '', birthDate: '', schoolType: '' }, plans: [], evidence: [], documents: [], dismissedProfileReminder: false })
const makePlan = (overrides: Partial<StagePlan> = {}): StagePlan => ({ id: 'plan-a', title: '让表达更自信', focus: '综合成长', horizon: 'school-year', startDate: '2026-12-01', endDate: '2027-06-30', successCriteria: '独立分享一次读书感受', review: '上次尝试能讲清楚第一段', createdAt: '2026-11-01T08:00:00Z', status: 'active', steps: [{ id: 'step-a', title: '练习一遍', done: true }, { id: 'step-b', title: '练习一遍', done: false }], why: '愿意分享自己的想法', relatedGoalId: 'future-a', ...overrides })
const makeMessage = (overrides: Partial<AdvisorMessage> = {}): AdvisorMessage => ({ id: 'message-a', role: 'advisor', text: '请确认草案', createdAt: timestamp, topic: 'goal', ...overrides })
const newDraft = (): GoalDraft => ({ title: '本月独立读完故事书', focus: '学科学习', criteria: '能复述故事', steps: ['试读一页', '复述要点'] })
function draftCenter(draft: GoalDraft, plans: StagePlan[] = []): MyCenter { return { ...emptyCenter(), plans, advisorConversation: [makeMessage({ draft })] } }

describe('Personal Agent proposal confirmation', () => {
  it('saves a proposal only once, records edited values, and does not mutate the original snapshot', () => {
    const original = draftCenter(newDraft())
    const snapshot = JSON.stringify(original)
    const edited = { ...newDraft(), title: '本月读完我选的英文故事书', criteria: '给朋友讲清楚故事' }
    const saved = acceptGoalDraft(original, 'message-a', edited, 'new-plan', timestamp)
    expect(saved.plans).toHaveLength(1)
    expect(saved.plans[0]).toMatchObject({ id: 'new-plan', title: edited.title, successCriteria: edited.criteria, period: 'month' })
    expect(saved.advisorConversation?.[0]).toMatchObject({ acceptedId: 'new-plan', planId: 'new-plan', topic: 'goal', draft: { title: edited.title, criteria: edited.criteria } })
    expect(() => acceptGoalDraft(saved, 'message-a', edited, 'another-id', timestamp)).toThrow('已处理')
    expect(JSON.stringify(original)).toBe(snapshot)
  })
  it('retains distinct existing step IDs and completion states even for identical action titles', () => {
    const original = makePlan()
    const draft = goalDraftFromPlan(original)
    draft.steps.push('练习一遍')
    const saved = acceptGoalDraft(draftCenter(draft, [original]), 'message-a', draft, 'update-id', timestamp).plans[0]
    expect(saved.steps).toEqual([
      { id: 'step-a', title: '练习一遍', done: true },
      { id: 'step-b', title: '练习一遍', done: false },
      { id: 'update-id-step-2', title: '练习一遍', done: false },
    ])
    expect(new Set(saved.steps.map(step => step.id)).size).toBe(saved.steps.length)
  })
  it('preserves legacy focus, horizon, dates, links, review, and pause state when adjusting a title', () => {
    const original = makePlan({ paused: true })
    const draft = goalDraftFromPlan(original)
    expect(draft).toMatchObject({ category: 'growth', period: 'year' })
    draft.title = '更从容地表达自己'
    const saved = acceptGoalDraft(draftCenter(draft, [original]), 'message-a', draft, 'update-id', timestamp).plans[0]
    expect(saved).toMatchObject({ title: draft.title, category: 'growth', period: 'year', focus: '综合成长', horizon: original.horizon, startDate: original.startDate, endDate: original.endDate, createdAt: original.createdAt, relatedGoalId: original.relatedGoalId, review: original.review, why: original.why, paused: true })
    expect(saved.steps).toEqual(original.steps)
  })
  it('uses the same defaults in legacy proposal controls and actual saved records', () => {
    const draft: GoalDraft = { title: '未来了解我喜欢的专业', focus: '升学探索', criteria: '', steps: [] }
    const normalized = normalizeGoalDraft(draft)
    const saved = acceptGoalDraft(draftCenter(draft), 'message-a', draft, 'new-plan', timestamp).plans[0]
    expect(normalized).toMatchObject({ period: 'future', category: 'admissions' })
    expect(saved.period).toBe(normalized.period)
    expect(saved.category).toBe(normalized.category)
  })
  it('keeps a confirmed goal as the context for the following adjustment and review', () => {
    const draft = newDraft()
    const saved = acceptGoalDraft(draftCenter(draft), 'message-a', draft, 'new-plan', timestamp)
    const reply = personalAgentReply('下一步改为每天阅读一页', saved.advisorConversation!, saved, data, today)
    expect(reply).toMatchObject({ planId: 'new-plan', draft: { planId: 'new-plan', steps: ['每天阅读一页'] } })
    const review = personalAgentReply('复盘', saved.advisorConversation!, saved, data, today)
    expect(review).toMatchObject({ topic: 'review', planId: 'new-plan' })
  })
  it('rejects an adjustment after its goal was deleted or completed', () => {
    const plan = makePlan()
    const draft = goalDraftFromPlan(plan)
    expect(() => acceptGoalDraft(draftCenter(draft), 'message-a', draft, 'id', timestamp)).toThrow('原目标已变化')
    expect(() => acceptGoalDraft(draftCenter(draft, [{ ...plan, status: 'completed' }]), 'message-a', draft, 'id', timestamp)).toThrow('原目标已变化')
  })
})

describe('Personal Agent goal context and navigation', () => {
  it('retains a goal when entering through a contextual chat button', () => {
    const plan = makePlan()
    const center = { ...emptyCenter(), plans: [plan] }
    const opening = agentOpening({ intent: 'chat', planId: plan.id }, center, data, today)
    expect(opening).toMatchObject({ topic: 'goal', planId: plan.id })
    expect(opening.text).toContain(plan.title)
    const reply = personalAgentReply('下一步改成给同学分享一页', [makeMessage(opening)], center, data, today)
    expect(reply.draft?.steps).toEqual(['练习一遍', '给同学分享一页'])
  })
  it('routes saved goal links into the goal’s current status filter', () => {
    const active = makePlan()
    const paused = makePlan({ id: 'paused', paused: true })
    const completed = makePlan({ id: 'done', status: 'completed', paused: true })
    const center = { ...emptyCenter(), plans: [active, paused, completed] }
    expect(savedGoalHref(center, active.id)).toBe('/me?view=goals&planId=plan-a')
    expect(savedGoalHref(center, paused.id)).toContain('status=paused')
    expect(savedGoalHref(center, completed.id)).toContain('status=completed')
  })
  it('does not allow invalid or reversed proposal dates', () => {
    expect(validateGoalDraft({ ...newDraft(), endDate: '2026-02-30' })).toContain('有效日期')
    expect(validateGoalDraft({ ...newDraft(), startDate: '2026-12-10', endDate: '2026-12-09' })).toContain('不能早于')
    expect(validateGoalDraft(newDraft())).toBe('')
  })
})

describe('Personal Agent review confirmation', () => {
  it('saves a goal-specific review once without changing goal records', () => {
    const plan = makePlan()
    const draft: ReviewDraft = { planId: plan.id, win: '讲清了主要内容', challenge: '', next: '再试着讲给同学听' }
    const center: MyCenter = { ...emptyCenter(), plans: [plan], advisorConversation: [makeMessage({ topic: 'review', planId: plan.id, reviewDraft: draft })] }
    const saved = acceptReviewDraft(center, 'message-a', draft, 'review-a', today, today)
    expect(saved.advisor?.reviews[0]).toMatchObject({ ...draft, id: 'review-a', date: today, periodDueDate: today })
    expect(saved.plans).toEqual(center.plans)
    expect(() => acceptReviewDraft(saved, 'message-a', draft, 'review-b', today)).toThrow('已经保存')
    expect(center.advisor).toBeUndefined()
  })
})


describe('Natural goal conversation', () => {
  it('clarifies a broad reading wish once and uses the chosen material in a proposal', () => {
    const center = emptyCenter()
    const opening = makeMessage(agentOpening({ intent: 'goal' }, center, data, today))
    const first = personalAgentReply('我想提高英语阅读', [opening], center, data, today)
    expect(first.followUp).toBe('goal')
    expect(first.idea).toBe('我想提高英语阅读')
    expect(first.draft).toBeUndefined()
    expect(first.suggestions).toContain('我希望能独立阅读英文科学文章')
    const second = personalAgentReply('我希望能独立阅读英文科学文章', [opening, makeMessage(first)], center, data, today)
    expect(second.draft?.title).toBe('独立阅读英文科学文章')
    expect(second.draft?.steps).toHaveLength(3)
    expect(second.draft?.criteria).toContain('科学文章')
    expect(center.plans).toEqual([])
  })
  it('does not ask redundant questions when the student already gives a concrete outcome', () => {
    const center = emptyCenter()
    const opening = makeMessage(agentOpening({ intent: 'goal' }, center, data, today))
    const reply = personalAgentReply('本月读完一本小说', [opening], center, data, today)
    expect(reply.followUp).toBeUndefined()
    expect(reply.draft).toMatchObject({ title: '本月读完一本小说', period: 'month' })
    expect(reply.draft?.steps).toHaveLength(1)
    expect(personalAgentReply('本月读完一本小说', [], center, data, today).draft?.period).toBe('month')
  })
  it('retains a stated period and the wish through a brief acknowledgement', () => {
    const center = emptyCenter()
    const first = personalAgentReply('这个学期我想提高英语阅读', [makeMessage({ topic: 'goal' })], center, data, today)
    const acknowledgement = personalAgentReply('好的', [makeMessage(first)], center, data, today)
    expect(acknowledgement.idea).toBe(first.idea)
    expect(acknowledgement.followUp).toBe('goal')
    const next = personalAgentReply('我希望能独立阅读英文科学文章', [makeMessage(acknowledgement)], center, data, today)
    expect(next.draft?.period).toBe('term')
  })
  it('lets uncertainty and rest remain conversation, without turning them into goal titles', () => {
    const center = emptyCenter()
    const opening = makeMessage(agentOpening({ intent: 'goal' }, center, data, today))
    const reply = personalAgentReply('还没想好，想先聊聊', [opening], center, data, today)
    expect(reply.draft).toBeUndefined()
    const pause = personalAgentReply('我不想设目标，先休息一下', [opening], center, data, today)
    expect(pause.topic).toBe('chat')
    expect(pause.draft).toBeUndefined()
    expect(personalAgentReply('我不想总是拖延', [opening], center, data, today).followUp).toBe('goal')
  })
  it('keeps a related direction when a discussed next step becomes a goal', () => {
    const center = emptyCenter()
    const opening = makeMessage(agentOpening({ intent: 'goal', directionId: 'direction-a' }, center, data, today))
    const reply = personalAgentReply('本月读完一本小说', [opening], center, data, today)
    expect(reply.draft?.directionId).toBe('direction-a')
    const candidate = { ...center, advisorConversation: [makeMessage(reply)] }
    const saved = acceptGoalDraft(candidate, 'message-a', reply.draft!, 'new-plan', timestamp)
    expect(saved.plans[0].directionId).toBe('direction-a')
  })
})

describe('Future directions are memories before action goals', () => {
  it('asks one contextual question and preserves a future wish without creating a goal', () => {
    const center = emptyCenter()
    const opening = agentOpening({ intent: 'explore', directionKind: 'self' }, center, data, today)
    expect(opening).toMatchObject({ topic: 'explore', directionKind: 'self' })
    expect(opening.text).toContain('生活')
    const phrase = '我希望未来成为研究海洋的科学家，也有时间照顾家人'
    const reply = personalAgentReply(phrase, [makeMessage(opening)], center, data, today)
    expect(reply.draft).toBeUndefined()
    expect(reply.directionDraft).toMatchObject({ kind: 'self', description: phrase })
    expect(center.plans).toEqual([])
    expect(center.directions).toBeUndefined()
  })
  it('saves a direction once and leaves all action goals untouched', () => {
    const existingPlan = makePlan()
    const draft = { kind: 'passion' as const, title: '探索摄影', description: '喜欢用照片记录自然，还不知道是否想深入学习。' }
    const center: MyCenter = { ...emptyCenter(), plans: [existingPlan], advisorConversation: [makeMessage({ topic: 'explore', directionDraft: draft })] }
    const snapshot = JSON.stringify(center)
    const saved = acceptDirectionDraft(center, 'message-a', draft, 'direction-a', timestamp)
    expect(saved.directions).toHaveLength(1)
    expect(saved.directions?.[0]).toMatchObject({ ...draft, id: 'direction-a', updatedAt: timestamp })
    expect(saved.plans).toEqual([existingPlan])
    expect(saved.advisorConversation?.[0]).toMatchObject({ acceptedId: 'direction-a', directionId: 'direction-a', directionKind: 'passion' })
    expect(() => acceptDirectionDraft(saved, 'message-a', draft, 'another', timestamp)).toThrow('已经处理')
    expect(JSON.stringify(center)).toBe(snapshot)
  })
  it('continues an existing direction and keeps its previous text as dated history', () => {
    const center: MyCenter = { ...emptyCenter(), directions: [{ id: 'direction-a', kind: 'university', title: '探索生物专业', description: '我想了解生物学专业', updatedAt: '2026-12-01T08:00:00Z' }] }
    const opening = agentOpening({ intent: 'explore', directionId: 'direction-a' }, center, data, today)
    expect(opening.directionKind).toBe('university')
    expect(opening.text).toContain('探索生物专业')
    const reply = personalAgentReply('现在更想看看海洋生物研究', [makeMessage(opening)], center, data, today)
    expect(reply.directionDraft?.description).toContain('我想了解生物学专业')
    expect(reply.directionDraft?.description).toContain('现在更想看看海洋生物研究')
    const candidate = { ...center, advisorConversation: [makeMessage(reply)] }
    const saved = acceptDirectionDraft(candidate, 'message-a', reply.directionDraft!, 'unused-new-id', timestamp)
    expect(saved.directions).toHaveLength(1)
    expect(saved.directions?.[0].history).toEqual([{ text: '我想了解生物学专业', date: '2026-12-01T08:00:00Z' }])
    expect(saved.plans).toEqual([])
  })
  it('keeps an unconfirmed direction when the student adds another thought', () => {
    const center = emptyCenter()
    const first = personalAgentReply('我喜欢摄影', [makeMessage({ topic: 'explore', directionKind: 'passion' })], center, data, today)
    const second = personalAgentReply('也想学习拍摄植物', [makeMessage(first)], center, data, today)
    expect(second.directionDraft?.description).toBe('我喜欢摄影\n新的想法：也想学习拍摄植物')
    expect(second.draft).toBeUndefined()
  })
  it('rejects saving a proposal for a direction that no longer exists', () => {
    const draft = { kind: 'self' as const, title: '未来的自己', description: '做有好奇心的人', directionId: 'removed' }
    const center = { ...emptyCenter(), advisorConversation: [makeMessage({ directionDraft: draft })] }
    expect(() => acceptDirectionDraft(center, 'message-a', draft, 'id', timestamp)).toThrow('这个方向已变化')
  })
})


describe('Proposal revisions preserve previously discussed fields', () => {
  it('edits one review field without losing its win or challenge, and saves the actual edited message', () => {
    const plan = makePlan()
    const original: ReviewDraft = { planId: plan.id, win: '第一次讲清了观点', challenge: '声音还有点小', next: '再练习一次' }
    const center = { ...emptyCenter(), plans: [plan] }
    const reply = personalAgentReply('把下一步改成先休息一下', [makeMessage({ topic: 'review', planId: plan.id, reviewDraft: original })], center, data, today)
    expect(reply.reviewDraft).toEqual({ ...original, next: '先休息一下' })
    const edited = { ...reply.reviewDraft!, win: '  表单中改过的收获  ' }
    const candidate = { ...center, advisorConversation: [makeMessage(reply)] }
    const saved = acceptReviewDraft(candidate, 'message-a', edited, 'review-a', today)
    expect(saved.advisor?.reviews[0].win).toBe('表单中改过的收获')
    expect(saved.advisorConversation?.[0].reviewDraft).toEqual({ ...edited, win: '表单中改过的收获' })
  })
  it('adds review detail without discarding earlier contributions or counting a next step as a challenge', () => {
    const original: ReviewDraft = { win: '读完一章', challenge: '有些词不懂', next: '再读一页' }
    const reply = personalAgentReply('还讲给朋友听了。下次先练习难词', [makeMessage({ topic: 'review', reviewDraft: original })], emptyCenter(), data, today)
    expect(reply.reviewDraft).toEqual({ win: '读完一章；还讲给朋友听了', challenge: '有些词不懂', next: '下次先练习难词' })
  })
  it('uses an unconfirmed goal revision when making a second change to an existing plan', () => {
    const plan = makePlan()
    const center = { ...emptyCenter(), plans: [plan] }
    const first = personalAgentReply('目标改成更从容地表达自己', [makeMessage({ topic: 'goal', planId: plan.id })], center, data, today)
    const second = personalAgentReply('下一步改为和朋友分享一段话', [makeMessage(first)], center, data, today)
    expect(second.draft?.title).toBe('更从容地表达自己')
    expect(second.draft?.steps).toEqual(['练习一遍', '和朋友分享一段话'])
    expect(second.planId).toBe(plan.id)
  })
  it('treats a title containing a month as a title edit, not merely a period change', () => {
    const draft = newDraft()
    const reply = personalAgentReply('目标改成本月读完一本科普书', [makeMessage({ draft })], emptyCenter(), data, today)
    expect(reply.draft?.title).toBe('本月读完一本科普书')
    expect(reply.draft?.criteria).toBe(draft.criteria)
  })
  it('keeps consecutive direction additions before confirmation', () => {
    const center: MyCenter = { ...emptyCenter(), directions: [{ id: 'direction-a', kind: 'passion', title: '摄影', description: '喜欢拍植物', updatedAt: timestamp }] }
    const opening = agentOpening({ intent: 'explore', directionId: 'direction-a' }, center, data, today)
    const first = personalAgentReply('也想拍鸟类', [makeMessage(opening)], center, data, today)
    const second = personalAgentReply('尤其想拍候鸟', [makeMessage(first)], center, data, today)
    expect(second.directionDraft?.description).toBe('喜欢拍植物\n新的想法：也想拍鸟类\n新的想法：尤其想拍候鸟')
  })
})


describe('Proposal references and version confirmation', () => {
  it('a greeting references an unconfirmed proposal without rendering a second actionable card', () => {
    const center = emptyCenter()
    const first = makeMessage({ id: 'original', draft: newDraft() })
    const greeting = makeMessage({ ...personalAgentReply('好的', [first], center, data, today), id: 'greeting' })
    expect(greeting.proposalMessageId).toBe('original')
    expect(greeting.draft).toBeUndefined()
    const revision = makeMessage({ ...personalAgentReply('下一步改为先读第一章', [first, greeting], center, data, today), id: 'revision' })
    expect(revision.draft?.title).toBe(first.draft?.title)
    expect(revision.draft?.steps[0]).toBe('先读第一章')
    const history = appendAgentReply([first, greeting], makeMessage({ id: 'student', role: 'user', text: '下一步改为先读第一章' }), revision)
    expect(history[0].supersededBy).toBe('revision')
    expect(first.supersededBy).toBeUndefined()
    const candidate = { ...center, advisorConversation: history }
    expect(() => acceptGoalDraft(candidate, 'original', first.draft!, 'goal-old', timestamp)).toThrow('已处理')
    expect(acceptGoalDraft(candidate, 'revision', revision.draft!, 'goal-new', timestamp).plans).toHaveLength(1)
  })
  it('does not replace an independent pending proposal across a new topic opening', () => {
    const first = makeMessage({ id: 'original', draft: newDraft() })
    const opening = makeMessage({ id: 'opening', topic: 'goal', text: '新的讨论' })
    const latest = makeMessage({ id: 'latest', draft: { ...newDraft(), title: '写一份观察报告' } })
    const history = appendAgentReply([first, opening], makeMessage({ id: 'user', role: 'user' }), latest)
    expect(history[0].supersededBy).toBeUndefined()
    expect(history[1].supersededBy).toBeUndefined()
  })
  it('superseded review and direction cards cannot save duplicate older versions', () => {
    const reviewDraft: ReviewDraft = { win: '完成阅读', challenge: '', next: '分享感受' }
    const review = makeMessage({ id: 'review-old', topic: 'review', reviewDraft })
    const newReview = makeMessage({ id: 'review-new', topic: 'review', reviewDraft: { ...reviewDraft, next: '先休息' } })
    const reviewCenter = { ...emptyCenter(), advisorConversation: appendAgentReply([review], makeMessage({ role: 'user' }), newReview) }
    expect(() => acceptReviewDraft(reviewCenter, 'review-old', reviewDraft, 'saved', today)).toThrow('新的草案替代')
    const directionDraft = { kind: 'self' as const, title: '未来的自己', description: '保持好奇心' }
    const direction = makeMessage({ id: 'direction-old', topic: 'explore', directionDraft })
    const newDirection = makeMessage({ id: 'direction-new', topic: 'explore', directionDraft: { ...directionDraft, description: '保持好奇心，也愿意分享' } })
    const directionCenter = { ...emptyCenter(), advisorConversation: appendAgentReply([direction], makeMessage({ role: 'user' }), newDirection) }
    expect(() => acceptDirectionDraft(directionCenter, 'direction-old', directionDraft, 'saved', timestamp)).toThrow('更新草案')
    const accepted = { ...direction, acceptedId: 'existing-direction' }
    expect(appendAgentReply([accepted], makeMessage({ role: 'user' }), newDirection)[0].supersededBy).toBeUndefined()
    expect(personalAgentReply('好的', [accepted], emptyCenter(), data, today).directionDraft).toBeUndefined()
  })
})

describe('Goal scheduling and dreams', () => {
  it('keeps the selected planning period separate from its action dates', () => {
    expect(inferGoalPeriod('本周完成一次错题整理')).toBe('week')
    expect(inferGoalPeriod('下个月做一个小游戏')).toBe('month')
    const plan = makePlan({ period: 'term', steps: [{ id: 'one', title: '准备提纲', done: false, date: '2026-12-12', time: '15:00', duration: 20 }] })
    expect(goalDraftFromPlan(plan)).toMatchObject({ period: 'term', actionSchedule: [{ date: '2026-12-12', time: '15:00', duration: 20 }] })
  })

  it('updates only the next unfinished action from a natural date, time, and duration request', () => {
    const plan = makePlan({ period: 'term' })
    const original = makeMessage({ id: 'goal-draft', draft: goalDraftFromPlan(plan) })
    const center = { ...emptyCenter(), plans: [plan] }
    const reply = personalAgentReply('周日改到下午四点，30分钟', [original], center, data, today)
    expect(reply.draft?.actionSchedule?.[1]).toEqual({ date: '2026-12-13', time: '16:00', duration: 30 })
    expect(reply.draft?.period).toBe('term')
    expect(reply.draft?.actionSchedule?.[0]).toEqual({ date: '', time: '', duration: 0 })

    const revision = makeMessage({ ...reply, id: 'goal-revision' })
    const history = appendAgentReply([original], makeMessage({ role: 'user', text: '周日改到下午四点，30分钟' }), revision)
    const saved = acceptGoalDraft({ ...center, advisorConversation: history }, revision.id, revision.draft!, 'goal-id', timestamp)
    expect(saved.plans[0].steps[1]).toMatchObject({ date: '2026-12-13', time: '16:00', duration: 30 })
  })

  it('keeps a dream as a note until the student confirms its goal draft', () => {
    const dream = { id: 'dream-a', title: '有一天去海边看星星', note: '喜欢夜空和露营', createdAt: timestamp }
    const center: MyCenter = { ...emptyCenter(), dreams: [dream] }
    const opening = agentOpening({ intent: 'goal', dreamId: dream.id }, center, data, today)
    expect(opening).toMatchObject({ topic: 'goal', dreamId: dream.id, followUp: 'goal' })
    const reply = personalAgentReply('我想先从这个愿望试一小步', [makeMessage(opening)], center, data, today)
    expect(reply.draft).toMatchObject({ title: dream.title, dreamId: dream.id })
    expect(center.dreams?.[0].convertedGoalId).toBeUndefined()

    const proposal = makeMessage({ ...reply, id: 'dream-proposal' })
    const saved = acceptGoalDraft({ ...center, advisorConversation: [proposal] }, proposal.id, proposal.draft!, 'goal-from-dream', timestamp)
    expect(saved.dreams?.[0].convertedGoalId).toBe('goal-from-dream')
    expect(saved.plans[0].title).toBe(dream.title)
  })
})
