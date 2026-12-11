import type { Data } from '../core/store'
import type { AdvisorMessage, GoalCategory, GoalPeriod, MyCenter, StagePlan } from './my-center-store'
import type { AgentRequest } from './my-agent-context'
import { getLearningInsights } from './my-learning-insights-model'
import { getGoalCategory, getGoalPeriod, periodHorizon } from './my-goals-model'

export type GoalDraft = NonNullable<AdvisorMessage['draft']>
export type ReviewDraft = NonNullable<AdvisorMessage['reviewDraft']>
export type DirectionDraft = NonNullable<AdvisorMessage['directionDraft']>
type Reply = Omit<AdvisorMessage, 'id' | 'createdAt' | 'role'>
export const periodNames: Record<GoalPeriod, string> = { recent: '近期', week: '本周', month: '本月', term: '学期', year: '学年', future: '未来方向' }
export const categoryNames: Record<GoalCategory, string> = { academic: '学业', admissions: '升学探索', interest: '兴趣', growth: '成长', life: '生活', custom: '自定义' }
const clean = (text: string, limit = 100) => text.trim().replace(/\s+/g, ' ').replace(/[。！!]+$/, '').slice(0, limit)

function chineseInteger(value: string): number {
  if (/^\d+$/.test(value)) return Number(value)
  const digit: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  if (value === '十') return 10
  if (value.startsWith('十')) return 10 + (digit[value[1]] ?? 0)
  if (value.endsWith('十')) return (digit[value[0]] ?? 1) * 10
  if (value.includes('十')) return (digit[value[0]] ?? 1) * 10 + (digit[value[2]] ?? 0)
  return digit[value] ?? Number.NaN
}

function dateInText(text: string, today: string): string | undefined {
  const exact = /(\d{4}-\d{2}-\d{2})/.exec(text)?.[1]
  if (exact) return exact
  const base = new Date(`${today}T12:00:00Z`)
  const monthDay = /(\d{1,2})月(\d{1,2})日/.exec(text)
  if (monthDay) {
    const month = Number(monthDay[1]), day = Number(monthDay[2])
    let year = base.getUTCFullYear()
    let candidate = new Date(Date.UTC(year, month - 1, day, 12))
    if (candidate < base) { year += 1; candidate = new Date(Date.UTC(year, month - 1, day, 12)) }
    return Number.isNaN(candidate.getTime()) || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day ? undefined : candidate.toISOString().slice(0, 10)
  }
  const weekday = /(下|本|这)?(?:个)?(?:星期|周)([一二三四五六日天])/.exec(text)
  const relative = /(明天|后天)/.exec(text)?.[1]
  if (!weekday && !relative) return undefined
  const currentDay = base.getUTCDay()
  const offset = relative ? relative === '明天' ? 1 : 2 : ({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 } as Record<string, number>)[weekday![2]]
  let days = (offset - currentDay + 7) % 7
  if (weekday?.[1] === '下' || (days === 0 && !relative)) days += 7
  base.setUTCDate(base.getUTCDate() + days)
  return base.toISOString().slice(0, 10)
}

function timeInText(text: string): string | undefined {
  const numeric = /(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(text)
  if (numeric) return `${numeric[1].padStart(2, '0')}:${numeric[2]}`
  const match = /(早上|上午|中午|下午|晚上)?\s*(\d{1,2}|十一|十二|十|一|二|两|三|四|五|六|七|八|九)(?:点|时)(半|\d{1,2}分?)?/.exec(text)
  if (!match) return undefined
  let hour = chineseInteger(match[2])
  const minute = match[3] === '半' ? 30 : Number(match[3]?.replace('分', '') ?? 0)
  if (!Number.isFinite(hour) || minute > 59) return undefined
  if (['下午', '晚上'].includes(match[1] ?? '') && hour < 12) hour += 12
  if (match[1] === '中午' && hour < 11) hour += 12
  if (['上午', '早上'].includes(match[1] ?? '') && hour === 12) hour = 0
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function durationInText(text: string): number | undefined {
  if (/半个?小时/.test(text)) return 30
  const hours = /(\d+|一|两|二|三)小时/.exec(text)
  if (hours) return chineseInteger(hours[1]) * 60
  const minutes = /(\d+|十|二十|三十|四十|五十)分钟/.exec(text)
  if (minutes) return chineseInteger(minutes[1])
  return undefined
}

export function inferGoalPeriod(text: string): GoalPeriod {
  if (/本周|这周|本星期|这个星期|周末/.test(text)) return 'week'
  if (/未来[一1]个月|接下来[一1]个月|下个月/.test(text)) return 'month'
  if (/以后|未来|职业|长大|将来|梦想/.test(text)) return 'future'
  if (/学年|今年|明年|一年内/.test(text)) return 'year'
  if (/学期|期末/.test(text)) return 'term'
  if (/本月|这个月|下月|月底|月内|月度/.test(text)) return 'month'
  return 'recent'
}
export function inferGoalCategory(text: string): GoalCategory {
  if (/升学|中学|大学|专业|职业|择校|申请|留学/.test(text)) return 'admissions'
  if (/绘画|画画|音乐|钢琴|吉他|摄影|舞蹈|足球|篮球|兴趣/.test(text)) return 'interest'
  if (/整理|收纳|作息|生活|睡眠|睡觉|早起|家务/.test(text)) return 'life'
  if (/习惯|睡眠|睡觉|运动|跑步|表达|自信|社交|作息|早起|情绪/.test(text)) return 'growth'
  return 'academic'
}
/** Keep proposal controls and saved values on the same legacy-compatible defaults. */
export function normalizeGoalDraft(draft: GoalDraft, existing?: StagePlan): GoalDraft & { period: GoalPeriod; category: GoalCategory } {
  return {
    ...draft,
    steps: [...draft.steps],
    period: draft.period ?? (draft.horizon ? getGoalPeriod(draft) : existing ? getGoalPeriod(existing) : inferGoalPeriod(draft.title)),
    category: draft.category ?? (existing ? getGoalCategory(existing) : getGoalCategory({ focus: draft.focus })),
  }
}
export function goalDraftFromPlan(plan: StagePlan): GoalDraft {
  return { title: plan.title, focus: plan.focus, criteria: plan.successCriteria, steps: plan.steps.map(step => step.title), period: getGoalPeriod(plan), category: getGoalCategory(plan), horizon: plan.horizon, why: plan.why, startDate: plan.startDate, endDate: plan.endDate, planId: plan.id, directionId: plan.directionId, priority: plan.priority, progressNote: plan.progressNote, customCategoryId: plan.customCategoryId, actionSchedule: plan.steps.map(step => ({ date: step.date ?? '', time: step.time ?? '', duration: step.duration ?? 0 })) }
}

export function savedGoalHref(center: MyCenter, planId: string): string {
  const plan = center.plans.find(item => item.id === planId)
  const params = new URLSearchParams({ view: 'goals', planId })
  if (plan?.status === 'completed') params.set('status', 'completed')
  else if (plan?.paused) params.set('status', 'paused')
  return '/me?' + params.toString()
}

function ideaDraft(text: string, originalIdea?: string): GoalDraft {
  const combined = [originalIdea, text].filter(Boolean).join('；')
  const period = inferGoalPeriod(text) === 'recent' && originalIdea ? inferGoalPeriod(originalIdea) : inferGoalPeriod(text)
  const category = inferGoalCategory(combined)
  const title = clean(text.replace(/^(我想要?|我希望能?|希望能|帮我设定|帮我制定)[：:]?\s*/, ''))
  let steps = [`为「${title}」选一次容易开始的小尝试，结束后记下感受`]
  let criteria = `留下与「${title}」有关的一次实际尝试，说明做到了什么、还想调整什么。`
  if (/科学文章|科普文章|英文科普|英文科学/.test(combined)) {
    steps = ['选一篇自己感兴趣的英文科学短文，先浏览标题和配图', '尝试独立阅读，标出影响理解的词句，再有针对性地查阅', '合上文章，用自己的话说清研究的问题、主要发现和一个疑问']
    criteria = '能独立说清选定科学文章的主要问题与发现，并区分已理解的内容和仍需帮助的部分。'
  } else if (/读完|小说|故事书/.test(combined)) {
    steps = ['选定想读的书，先读一章，再按自己的节奏安排后面的阅读']
    criteria = '读完选定的书，能用自己的话讲清主要内容，并分享一个印象深的片段。'
  } else if (/阅读|读懂|教材|英文文章/.test(combined)) {
    const exam = /考试|试卷|题目|应试/.test(combined)
    steps = exam
      ? ['选一篇最近做过的阅读题，标出没有理解的句子和题目', '重新独立阅读，说明选择答案的原文依据，再记录仍不确定的地方']
      : ['选一段与自己兴趣或课堂内容有关的材料，尝试独立阅读', '合上材料复述要点，对照原文找出遗漏，再决定是否继续']
    criteria = exam ? '独立完成一篇相近难度的阅读题，并能指出答案对应的原文依据。' : '独立阅读选定材料，复述主要内容，并记录还需要帮助的地方。'
  } else if (/词汇|单词/.test(combined)) {
    steps = ['从最近的材料里选出不熟悉的词，用它们写自己的例句', '隔天换一个语境再使用这些词，记录仍会混淆的部分']
    criteria = '隔天能在新的语境中使用选定的词，并留下仍需巩固的词汇记录。'
  } else if (/数学|错题|物理|化学|练习|考试|成绩/.test(combined)) {
    steps = ['选一道与这次目标有关的代表题，先写下自己的解题思路', '独立尝试后核对过程，标出具体卡住的位置', '找一道同类新题再试，比较哪些步骤已经能独立完成']
    criteria = '不用参考答案完成一道同类新题，并能解释关键步骤和改进的地方。'
  } else if (category === 'admissions') {
    steps = ['带着一个最关心的问题，查看目标学校或项目的官方介绍并记录出处']
    criteria = '明确一项与自己有关的要求，记下信息来源和仍需核实的问题。'
  } else if (category === 'interest') {
    steps = [`围绕「${title}」做一次小作品或体验，记下喜欢的部分和一个新发现`]
    criteria = '留下一个作品或体验记录，说明自己是否愿意继续，以及下一次想尝试什么。'
  } else if (category === 'growth') {
    steps = [`在一个熟悉、压力较小的场景里试试「${title}」，之后记下自己的感受`]
    criteria = '记录一次真实尝试，找到一项对自己有帮助的做法；可以根据感受调整节奏。'
  }
  return { title, period, category, focus: categoryNames[category], criteria, steps, why: '', startDate: '', endDate: '' }
}

function hasConcreteOutcome(text: string): boolean {
  return /读完|完成.{1,30}(篇|本|份|次|项目|作品|比赛|报告|演讲)|写(完|出|一篇|一份)|做(出|一份|一个)|制作|跑完|独立.{1,25}(文章|短文|题|报告|演讲)|每天.{0,20}(分钟|页|个|词)|每周.{0,20}(次|篇|小时)|考(上|到|过)|通过.{0,12}(考试|测评)/.test(text)
}

function clarifyGoal(idea: string): Reply {
  if (/阅读|读懂|英语/.test(idea)) return {
    topic: 'goal', followUp: 'goal', idea,
    text: '想把阅读变得更轻松，是个很好的起点。你更在意读懂自己感兴趣的英文文章，还是课堂教材、阅读考试里的内容？',
    suggestions: ['我希望能独立阅读英文科学文章', '更想读懂课堂教材', '想更从容地完成阅读考试'],
  }
  if (/数学|物理|化学|成绩|考试/.test(idea)) return {
    topic: 'goal', followUp: 'goal', idea,
    text: '我们先找一个真正想解决的地方。最近最让你卡住的是哪类题，还是学过以后不太能独立做出来？',
    suggestions: ['理解了讲解，但独立做题会卡住', '想把最近的一类错题弄懂'],
  }
  if (/自信|表达|交流|社交/.test(idea)) return {
    topic: 'goal', followUp: 'goal', idea,
    text: '你希望在哪个场景里更自在一点？可以想想课堂发言、和同学聊天，或向别人分享自己喜欢的东西。',
    suggestions: ['想在课堂上分享一次自己的想法', '想向同学介绍一本喜欢的书'],
  }
  return {
    topic: 'goal', followUp: 'goal', idea,
    text: `先记住「${clean(idea, 90)}」。如果它有了一点进展，你最希望自己能做到哪一件具体的事？不必一次想得很完整。`,
  }
}

function inferDirectionKind(text: string): DirectionDraft['kind'] {
  if (/大学|本科|院校|专业|留学/.test(text)) return 'university'
  if (/中学|小学|高中|初中|下一阶段|择校|升学/.test(text)) return 'next-stage'
  if (/兴趣|爱好|喜欢|热爱|特长/.test(text) && !/职业|长大|成为/.test(text)) return 'passion'
  return 'self'
}

function directionReply(prompt: string, previous: AdvisorMessage | undefined, center: MyCenter): Reply {
  const directionId = previous?.directionId ?? previous?.directionDraft?.directionId
  const existing = center.directions?.find(item => item.id === directionId)
  const kind = previous?.directionKind ?? existing?.kind ?? inferDirectionKind(prompt)
  const base = previous?.directionDraft && !previous.acceptedId ? previous.directionDraft : existing ?? previous?.directionDraft
  const replacement = /^(?:方向)?(?:改成|改为|换成|重新)[：:]?\s*(.+)/.exec(prompt)?.[1]
  const description = replacement ? replacement.slice(0, 2000) : base
    ? `${base.description}\n新的想法：${prompt}`.slice(0, 2000)
    : prompt.slice(0, 2000)
  const title = replacement ? clean(replacement) : base?.title ?? clean(prompt.replace(/^(我想要?|我希望能?|希望能)[：:]?\s*/, ''))
  return {
    topic: 'explore', directionKind: kind, directionId, proposalMessageId: previous?.directionDraft && !previous.acceptedId ? previous.id : undefined,
    text: '我把你的想法留成一张方向卡。先保留好奇和期待，暂时不用决定怎么实现。确认后，它会进入你的成长旅程，也可以继续和我聊着调整。',
    directionDraft: { kind, title, description, ...(directionId ? { directionId } : {}) },
  }
}

export function agentOpening(request: AgentRequest, center: MyCenter, data: Data, today: string): Reply {
  const plan = center.plans.find(item => item.id === request.planId)
  const dream = center.dreams?.find(item => item.id === request.dreamId)
  if (dream && !dream.convertedGoalId && request.intent === 'goal') return {
    topic: 'goal', dreamId: dream.id, idea: dream.title, followUp: 'goal',
    text: `我记得你收藏了「${dream.title}」这个愿望。${dream.note ? `你当时还写下：${clean(dream.note, 120)}。` : ''}我们可以先看看，眼下最想迈出的那一小步是什么；愿望会一直留在清单里，等你确认后才会成为目标。`,
  }
  if (request.intent === 'review') {
    const last = [...(center.advisor?.reviews ?? [])].filter(item => !plan || item.planId === plan.id).sort((a, b) => b.date.localeCompare(a.date))[0]
    return { topic: 'review', planId: plan?.id, text: `${plan ? `一起回看「${plan.title}」。${plan.steps.length ? `你标记了 ${plan.steps.filter(step => step.done).length}/${plan.steps.length} 项行动完成。` : ''}` : '我们停一下，看看这段时间走到了哪里。'}${last ? `上次你想继续的是「${clean(last.next, 70)}」。` : ''}\n\n最近有什么让你觉得有进步，或者哪里不太顺利？想到什么就说什么。` }
  }
  if (request.intent === 'insights') {
    const insight = getLearningInsights(data, center, today)
    return { topic: 'insights', text: `${insight.totalUnits ? `学习记录${insight.hasExample ? '（含示例）' : ''}里，${insight.completedUnits}/${insight.totalUnits} 个课程单元标记了完成。这能说明学习进度，还不能说明已经掌握。` : '目前还没有足够的课程记录来判断学习情况。'}\n\n${insight.draft.reason}\n\n这只是一个候选方向。你想据此定个小目标，还是先说说自己的感受？` }
  }
  if ((request.intent === 'goal' || request.intent === 'chat') && plan) return { topic: 'goal', planId: plan.id, text: `我们继续聊「${plan.title}」。可以调整下一步、放慢节奏，或重新想想想看到的变化。你最想改哪一点？` }
  if (request.intent === 'explore') {
    const direction = center.directions?.find(item => item.id === request.directionId)
    const kind = request.directionKind ?? direction?.kind
    const questions = {
      self: '如果先不考虑标准答案，你希望未来的自己过着怎样的生活，或做着什么有意思的事？',
      university: '提到未来的大学或专业，最吸引你的是哪种学习内容或校园生活？',
      'next-stage': '到了下一所学校，你最期待拥有怎样的学习体验？可以先从一个在意的地方说起。',
      passion: '最近有没有一件事，让你愿意多花一点时间，做完还想继续？',
    }
    return { topic: 'explore', planId: plan?.id, directionKind: kind, directionId: direction?.id,
      text: direction ? `你之前留下的方向是「${direction.title}」。${clean(direction.description, 160)}\n\n现在回看它，有哪一点想继续了解或重新想一想？` : `${plan ? `「${plan.title}」可以先作为一个值得探索的方向。` : '未来不用一次选定。'}${kind ? questions[kind] : '你对哪种学习、工作或生活感到好奇？也可以从一件喜欢做的事聊起。'}`,
    }
  }
  if (request.intent === 'goal') return { topic: 'goal', directionId: request.directionId, suggestions: ['我想提高英语阅读', '本月读完一本小说', '还没想好，想先聊聊'], text: '最近有什么是你想试一试，或希望变得更好的？可以是一个小愿望，也可以是远一点的方向。我们聊清楚以后，再由你决定要不要成为目标。' }
  return { topic: 'chat', text: '我在这里。聊目标、看进展，或只是整理一下最近的想法，都可以从你在意的事开始。' }
}

export function personalAgentReply(text: string, history: AdvisorMessage[], center: MyCenter, data: Data, today: string): Reply {
  const prompt = text.trim()
  const lastAdvisor = [...history].reverse().find(item => item.role === 'advisor')
  const referenced = lastAdvisor?.proposalMessageId && !lastAdvisor.draft && !lastAdvisor.reviewDraft && !lastAdvisor.directionDraft
    ? history.find(item => item.id === lastAdvisor.proposalMessageId && item.role === 'advisor') : undefined
  const previous = referenced && !referenced.supersededBy ? referenced : lastAdvisor
  const pendingReference = previous && !previous.acceptedId && !previous.supersededBy && (previous.draft || previous.reviewDraft || previous.directionDraft) ? previous.id : undefined
  const contextualPlanId = previous?.planId ?? previous?.draft?.planId
  const plan = center.plans.find(item => item.id === contextualPlanId)
  if (/^(开始复盘|阶段复盘|复盘|回顾一下)[。！!？?]?$/.test(prompt)) return agentOpening({ intent: 'review', planId: plan?.id }, center, data, today)
  if (/^(看看我的学情|查看学情|学情分析)[。！!？?]?$/.test(prompt)) return agentOpening({ intent: 'insights' }, center, data, today)
  if (/^(和我定个目标|设定目标|新建目标|重新定个目标)[。！!？?]?$/.test(prompt)) return agentOpening({ intent: 'goal' }, center, data, today)
  if (/^(聊聊升学方向|探索未来)[。！!？?]?$/.test(prompt)) return agentOpening({ intent: 'explore' }, center, data, today)
  if (/^(先不|算了|取消|暂时不)|^(?:我)?(?:现在|暂时)?不想(?:设|定|创建|继续|聊)|^不想[。！!？?]?$|^(?:我想)?休息一下[。！!？?]?$|先保留这个想法/.test(prompt)) return { topic: 'chat', text: '可以，先留一点空间给自己。这次讨论还没有修改你的目标；准备好时，我们再接着聊。' }
  if (/^(不知道|还不确定|没有想好|还没想好|不确定|随便)([，,].*)?[。！!？?]?$/.test(prompt)) return { topic: previous?.topic ?? 'goal', planId: plan?.id, proposalMessageId: pendingReference, followUp: previous?.followUp, idea: previous?.idea, directionKind: previous?.directionKind, directionId: previous?.directionId, suggestions: previous?.suggestions, text: '没关系。想想最近哪件事让你有一点好奇，或者哪件小事总让你觉得可惜？我们先探索它，不急着定下目标。' }
  if (/^(你好|嗨|hi|hello|谢谢|好的|嗯)[。！!？?]?$/i.test(prompt)) return { topic: previous?.topic ?? 'chat', planId: plan?.id, proposalMessageId: pendingReference, followUp: previous?.followUp, idea: previous?.idea, directionKind: previous?.directionKind, directionId: previous?.directionId, suggestions: previous?.suggestions, text: previous?.followUp === 'goal' ? '不用急着给出完整计划。接着说说你最在意的场景，或想做到的那件事就好。' : '我在。你可以接着说自己的想法，或者选一个话题慢慢聊。' }
  if (/很累|压力大|想休息|没精神|不开心/.test(prompt) && previous?.topic !== 'review' && !plan && !/改为|改成|下一步/.test(prompt)) return { topic: 'chat', text: '听起来你现在需要缓一缓。今天可以先留一点休息的时间。愿意的话，和我说说是哪件事让你觉得累，不必马上变成一个目标。' }
  if ((!previous || previous.topic === 'chat') && !/想|希望|目标|打算|准备|要|计划/.test(prompt) && !hasConcreteOutcome(prompt) && inferGoalPeriod(prompt) !== 'future') return { topic: 'chat', text: `我记下了：「${clean(prompt, 160)}」。你想继续聊这件事，还是希望一起整理成一个下一步？` }
  if (previous?.topic === 'review') {
    const pending = previous.reviewDraft && !previous.acceptedId ? previous.reviewDraft : undefined
    const fieldEdit = /^(?:把)?(下一步|接下来|收获|进步|困难|难点|挑战)(?:改成|改为|换成|是|[：:])[：:]?\s*(.+)/.exec(prompt)
    if (pending && fieldEdit) {
      const field = /下一步|接下来/.test(fieldEdit[1]) ? 'next' : /困难|难点|挑战/.test(fieldEdit[1]) ? 'challenge' : 'win'
      return { topic: 'review', planId: pending.planId, proposalMessageId: previous.id, text: '只调整你刚刚提到的部分，其余收获和想法都留着。看看这次有没有表达准确。', reviewDraft: { ...pending, [field]: fieldEdit[2].trim() } }
    }
    const parts = prompt.split(/[。；\n]/).map(item => item.trim()).filter(Boolean)
    const next = parts.filter(item => /接下来|下次|下一步|准备|打算|明天|下周/.test(item))
    const challenges = parts.filter(item => !next.includes(item) && /难|卡|不会|没能|来不及|太多|累|没完成|不够|不懂|不顺利/.test(item))
    const wins = parts.filter(item => !challenges.includes(item) && !next.includes(item))
    const append = (existing: string | undefined, additions: string[]) => [existing, ...additions].filter(Boolean).join('；')
    return { topic: 'review', planId: pending?.planId ?? plan?.id, proposalMessageId: pending ? previous.id : undefined, text: pending ? '把你补充的想法接着记下来，之前的收获和困难也都保留着。确认后才会存进回顾。' : '先把你说的整理在这里，看看有没有准确表达你的意思。下一步是可调整的建议，确认后才会存进回顾。', reviewDraft: {
      planId: pending?.planId ?? plan?.id,
      win: append(pending?.win, wins), challenge: append(pending?.challenge, challenges),
      next: next.join('；') || pending?.next || plan?.steps.find(step => !step.done)?.title || '保留这次有帮助的做法，下次留意一个具体变化。',
    } }
  }
  if (previous?.topic === 'insights' && /试试|定个|就这个|据此|好|可以/.test(prompt)) {
    const insight = getLearningInsights(data, center, today)
    return { topic: 'goal', action: 'draft', text: '把这条建议作为起点。你可以修改目标、周期和行动，合适的话再确认。', draft: { ...insight.draft, period: 'recent', category: inferGoalCategory(insight.draft.focus) } }
  }
  if (previous?.topic === 'explore') return directionReply(prompt, previous, center)
  if (previous?.dreamId && !previous.draft && !previous.acceptedId) {
    const dream = center.dreams?.find(item => item.id === previous.dreamId)
    if (dream && !dream.convertedGoalId) {
      const draft = ideaDraft(`${dream.title} ${dream.note}`, dream.title)
      draft.title = dream.title
      draft.dreamId = dream.id
      return { topic: 'goal', dreamId: dream.id, action: 'draft', text: '我先把这个愿望整理成一份轻量草案，目标和行动都可以再一起改。确认前，它仍只是草案；确认后才会成为一个目标。', draft }
    }
  }
  if (previous?.draft && !previous.acceptedId) {
    const draft = { ...previous.draft, steps: [...previous.draft.steps] }
    const explicitTitle = /(?:目标改成|目标改为|目标换成)[：:]?\s*(.+)/.exec(prompt)?.[1]
    const explicitStep = /(?:下一步(?:改为|改成|是|[：:])|行动(?:改为|改成|换成))[：:]?\s*(.+)/.exec(prompt)?.[1]
    const explicitPeriod = /(?:周期|时间)(?:改为|改成|改到|换成)|^(?:改为|改成|改到|换成)(?:本月|这个月|下月|学期|学年|近期|未来)/.test(prompt)
    const lighten = /少一点|太多|太累|放慢|轻一点|减轻|减少|小一点/.test(prompt)
    const requestedDate = dateInText(prompt, today)
    const requestedTime = timeInText(prompt)
    const requestedDuration = durationInText(prompt)
    if (requestedDate || requestedTime || requestedDuration) {
      const pendingIndex = plan?.steps.findIndex(step => !step.done) ?? 0
      const index = pendingIndex >= 0 && pendingIndex < draft.steps.length ? pendingIndex : 0
      const actionSchedule = Array.from({ length: draft.steps.length }, (_, i) => ({ date: draft.actionSchedule?.[i]?.date ?? '', time: draft.actionSchedule?.[i]?.time ?? '', duration: draft.actionSchedule?.[i]?.duration ?? 0 }))
      actionSchedule[index] = { ...actionSchedule[index], ...(requestedDate ? { date: requestedDate } : {}), ...(requestedTime ? { time: requestedTime } : {}), ...(requestedDuration ? { duration: requestedDuration } : {}) }
      draft.actionSchedule = actionSchedule
      return { topic: 'goal', planId: contextualPlanId, directionId: previous.directionId ?? draft.directionId, proposalMessageId: previous.id, action: 'draft', text: '我按你说的更新了最近一步的安排，其他行动和目标都保留着。你确认前，这只是草案。', draft }
    }
    const completedTitles = plan?.steps.filter(step => step.done).map(step => step.title) ?? []
    const unmatchedCompleted = [...completedTitles]
    const pendingSteps = draft.steps.filter(step => {
      const index = unmatchedCompleted.indexOf(step)
      if (index < 0) return true
      unmatchedCompleted.splice(index, 1)
      return false
    })
    if (explicitTitle) draft.title = clean(explicitTitle)
    else if (explicitStep) draft.steps = draft.planId ? completedTitles.concat(clean(explicitStep, 160)) : [clean(explicitStep, 160), ...draft.steps.slice(1)]
    else if (explicitPeriod) draft.period = inferGoalPeriod(prompt)
    else if (lighten) draft.steps = draft.planId ? completedTitles.concat(pendingSteps.slice(0, 1)) : draft.steps.slice(0, 1)
    else if (/^(改为|改成|改到|换成)/.test(prompt)) draft.title = clean(prompt.replace(/^(改为|改成|改到|换成)[：:]?/, ''))
    else return { topic: 'goal', planId: previous.planId, directionId: previous.directionId, proposalMessageId: previous.id, text: '我记下了。想调整目标本身、下一步，还是时间？可以告诉我具体想改的部分，已有草案先保留着。' }
    return { topic: 'goal', planId: draft.planId, directionId: draft.directionId, proposalMessageId: previous.id, action: 'draft', text: lighten ? '先保留一个容易开始的行动，其他已讨论的安排不变。你确认后才会保存。' : '已调整你提到的部分，刚才讨论过的其他内容都保留着。请再看看是否符合你的想法。', draft }
  }
  if (plan && previous?.topic === 'goal') {
    const draft = goalDraftFromPlan(plan)
    const lighten = /少一点|太多|太累|放慢|轻一点|减轻|减少|小一点/.test(prompt)
    const explicitTitle = /(?:目标改成|目标改为|目标换成)[：:]?\s*(.+)/.exec(prompt)?.[1]
    const explicitStep = /(?:下一步(?:改为|改成|是|[：:])|先做[：:]?|先[：:]?)\s*(.+)/.exec(prompt)?.[1]
    if (lighten) draft.steps = plan.steps.filter(step => step.done).map(step => step.title).concat(plan.steps.find(step => !step.done)?.title ?? '先做一次小尝试，再看自己的状态')
    else if (explicitTitle) draft.title = clean(explicitTitle)
    else if (explicitStep) draft.steps = plan.steps.filter(step => step.done).map(step => step.title).concat(clean(explicitStep, 160))
    else return { topic: 'goal', planId: plan.id, text: `我记下了：「${clean(prompt, 180)}」。你希望把它作为“下一步”，还是修改目标本身？可以直接说“下一步改为……”或“目标改成……”，也可以在目标卡片里编辑。`, action: 'goals' }
    return { topic: 'goal', planId: plan.id, action: 'draft', text: lighten ? '我们先保留已做过的行动和一个下一步，让节奏轻一点。这是调整草案，你确认后才会替换原计划。' : '把你想调整的部分放进草案了。其余记录会保留，你可以再检查一遍。', draft }
  }
  if (inferGoalPeriod(prompt) === 'future') return directionReply(prompt, previous, center)
  const originalIdea = previous?.followUp === 'goal' ? previous.idea : undefined
  if (!originalIdea && !hasConcreteOutcome(prompt)) return { ...clarifyGoal(prompt), directionId: previous?.directionId }
  const draft = { ...ideaDraft(prompt, originalIdea), ...(previous?.directionId ? { directionId: previous.directionId } : {}) }
  return {
    topic: 'goal', action: 'draft',
    text: `我理解了，你想「${draft.title}」。${originalIdea ? '把刚才聊到的愿望收成这一步，' : ''}下面是一个可以调整的起点。看看是否符合你的想法，再由你决定要不要开始。`, draft,
  }

}

export function validateGoalDraft(draft: GoalDraft): string {
  if (!draft.title.trim()) return '给目标写一个名字吧。'
  if (draft.title.trim().length > 100) return '目标名称请控制在 100 字以内。'
  if (draft.steps.some(step => !step.trim())) return '行动内容不能为空，可以删除暂时不需要的一行。'
  const valid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && !Number.isNaN(Date.parse(value)) && new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value
  if ((draft.startDate && !valid(draft.startDate)) || (draft.endDate && !valid(draft.endDate))) return '请填写有效日期，也可以先留空。'
  if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) return '结束时间不能早于开始时间。'
  if (draft.actionSchedule?.some(item => (item.date && !valid(item.date)) || (item.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) || !Number.isFinite(item.duration) || item.duration < 0 || item.duration > 1440)) return '请检查行动日期、时间和时长。'
  return ''
}

/** A proposal only becomes a goal after the student's explicit confirmation. */
export function acceptGoalDraft(center: MyCenter, messageId: string, draft: GoalDraft, id: string, createdAt: string): MyCenter {
  const error = validateGoalDraft(draft)
  if (error) throw new Error(error)
  const message = center.advisorConversation?.find(item => item.id === messageId)
  if (!message?.draft || message.acceptedId || message.supersededBy) throw new Error('这份草案已处理，请到目标卡片查看。')
  const existing = draft.planId ? center.plans.find(item => item.id === draft.planId) : undefined
  if (draft.planId && (!existing || existing.status === 'completed')) throw new Error('原目标已变化，请重新打开目标后再调整。')
  const dream = draft.dreamId ? center.dreams?.find(item => item.id === draft.dreamId) : undefined
  if (draft.dreamId && (!dream || (dream.convertedGoalId && dream.convertedGoalId !== existing?.id))) throw new Error('这个愿望已变化，请重新打开梦想清单后再试。')
  const normalized = normalizeGoalDraft(draft, existing)
  const { period, category } = normalized
  const originalCategory = existing ? getGoalCategory(existing) : getGoalCategory({ focus: draft.focus })
  const retainedFocus = existing?.focus ?? draft.focus.trim()
  const usedStepIds = new Set<string>()
  const plan: StagePlan = {
    ...existing, id: existing?.id ?? id, createdAt: existing?.createdAt ?? createdAt,
    title: draft.title.trim(), focus: category === originalCategory && retainedFocus ? retainedFocus : categoryNames[category], successCriteria: draft.criteria.trim(),
    period, category, horizon: existing && period === getGoalPeriod(existing) ? existing.horizon : period === 'future' && (draft.horizon === 'long-term' || draft.horizon === 'next-stage') ? draft.horizon : periodHorizon(period),
    directionId: draft.directionId ?? existing?.directionId,
    priority: normalized.priority ?? existing?.priority ?? 'focus',
    progressNote: normalized.progressNote ?? existing?.progressNote,
    customCategoryId: normalized.customCategoryId ?? existing?.customCategoryId,
    why: draft.why ?? existing?.why ?? '', startDate: draft.startDate ?? existing?.startDate ?? '', endDate: draft.endDate ?? existing?.endDate ?? '',
    review: existing?.review ?? '', status: existing?.status ?? 'active',
    steps: draft.steps.map((title, index) => {
      const trimmed = title.trim()
      const old = existing?.steps.find(item => item.title.trim() === trimmed && !usedStepIds.has(item.id))
      const scheduled = normalized.actionSchedule?.[index]
      const schedule = scheduled ? { date: scheduled.date || undefined, time: scheduled.time || undefined, duration: scheduled.duration || undefined } : {}
      if (old) { usedStepIds.add(old.id); return { ...old, ...schedule, title: trimmed } }
      return { id: `${id}-step-${index}`, title: trimmed, done: false, ...schedule }
    }),
  }
  const dreams = dream ? center.dreams?.map(item => item.id === dream.id ? { ...item, convertedGoalId: plan.id } : item) : center.dreams
  const savedDraft = { ...normalized, title: plan.title, focus: plan.focus, criteria: plan.successCriteria, steps: plan.steps.map(step => step.title), planId: plan.id, priority: plan.priority, progressNote: plan.progressNote, customCategoryId: plan.customCategoryId, dreamId: draft.dreamId, actionSchedule: plan.steps.map(step => ({ date: step.date ?? '', time: step.time ?? '', duration: step.duration ?? 0 })) }
  return { ...center, plans: existing ? center.plans.map(item => item.id === plan.id ? plan : item) : [plan, ...center.plans], ...(dreams ? { dreams } : {}), advisorConversation: center.advisorConversation!.map(item => item.id === messageId ? { ...item, acceptedId: plan.id, planId: plan.id, topic: 'goal', draft: savedDraft } : item) }
}

export function acceptReviewDraft(center: MyCenter, messageId: string, draft: ReviewDraft, id: string, today: string, periodDueDate?: string): MyCenter {
  if (!draft.win.trim() && !draft.challenge.trim()) throw new Error('写下一点收获或遇到的难点，就可以留住这次回顾。')
  if (!draft.next.trim()) throw new Error('写下一步想试试什么，也可以是给自己一点休息。')
  const message = center.advisorConversation?.find(item => item.id === messageId)
  if (!message?.reviewDraft || message.acceptedId || message.supersededBy) throw new Error('这次回顾已经保存或已被新的草案替代。')
  if (draft.planId && !center.plans.some(item => item.id === draft.planId)) throw new Error('关联目标已移除，请重新开始一次整体复盘。')
  const settings = center.advisor ?? { cadence: 'weekly' as const, weekday: 0, reminders: false, anchorDate: '', reviews: [] }
  const normalized = { ...draft, win: draft.win.trim(), challenge: draft.challenge.trim(), next: draft.next.trim() }
  const advisor = { ...settings, reviews: [{ ...normalized, id, date: today, periodDueDate }, ...settings.reviews] }
  if (periodDueDate && settings.skippedDueDate === periodDueDate) delete advisor.skippedDueDate
  if (periodDueDate && settings.snoozedUntil) delete advisor.snoozedUntil
  return { ...center, advisor, advisorConversation: center.advisorConversation!.map(item => item.id === messageId ? { ...item, acceptedId: id, planId: normalized.planId, topic: 'review', reviewDraft: normalized } : item) }
}


/** Exploring a future direction stores a memory, without creating or duplicating an action goal. */
export function acceptDirectionDraft(center: MyCenter, messageId: string, draft: DirectionDraft, id: string, updatedAt: string): MyCenter {
  const title = draft.title.trim()
  const description = draft.description.trim()
  if (!title || title.length > 100) throw new Error('请用 1–100 字写下这个方向。')
  if (!description || description.length > 2000) throw new Error('请用 1–2000 字保留你对这个方向的想法。')
  if (!['self', 'university', 'next-stage', 'passion'].includes(draft.kind)) throw new Error('请选择一个有效的探索方向。')
  const message = center.advisorConversation?.find(item => item.id === messageId)
  if (!message?.directionDraft || message.acceptedId || message.supersededBy) throw new Error('这张方向卡已经处理或已有更新草案，请在成长旅程里继续聊。')
  const directions = center.directions ?? []
  const existing = draft.directionId ? directions.find(item => item.id === draft.directionId) : undefined
  if (draft.directionId && !existing) throw new Error('这个方向已变化，请从成长旅程重新打开。')
  if (!existing && (!id.trim() || directions.some(item => item.id === id))) throw new Error('方向编号重复，请重新保存。')
  const changed = existing && (existing.title !== title || existing.description !== description || existing.kind !== draft.kind)
  const direction = {
    ...existing, id: existing?.id ?? id, kind: draft.kind, title, description, updatedAt,
    history: changed ? [...(existing.history ?? []), { text: existing.description || existing.title, date: existing.updatedAt }] : [...(existing?.history ?? [])],
  }
  return {
    ...center,
    directions: existing ? directions.map(item => item.id === existing.id ? direction : item) : [direction, ...directions],
    advisorConversation: center.advisorConversation!.map(item => item.id === messageId ? { ...item, acceptedId: direction.id, directionId: direction.id, directionKind: direction.kind, topic: 'explore', directionDraft: { kind: direction.kind, title, description, directionId: direction.id } } : item),
  }
}


/** One actionable card per proposal version; independent topic openings do not supersede old proposals. */
export function appendAgentReply(history: AdvisorMessage[], user: AdvisorMessage, reply: AdvisorMessage): AdvisorMessage[] {
  const adjacent = history.at(-1)
  const source = adjacent?.proposalMessageId && !adjacent.draft && !adjacent.reviewDraft && !adjacent.directionDraft
    ? history.find(message => message.id === adjacent.proposalMessageId) : adjacent
  const sameProposalType = Boolean(source && ((source.draft && reply.draft) || (source.reviewDraft && reply.reviewDraft) || (source.directionDraft && reply.directionDraft)))
  const supersedes = source?.role === 'advisor' && !source.acceptedId && !source.supersededBy && sameProposalType
  return [...history.map(message => supersedes && message.id === source.id ? { ...message, supersededBy: reply.id } : message), user, reply]
}
