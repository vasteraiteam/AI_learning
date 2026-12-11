import type { Data } from '../core/store'
import { getGoalHorizon, planProgress } from './my-center-store'
import type { AdvisorMessage, MyCenter } from './my-center-store'
import { getLearningInsights } from './my-learning-insights-model'

type Reply = Pick<AdvisorMessage, 'text' | 'action' | 'followUp' | 'draft'>

export function getCurrentPlan(center: MyCenter, today: string) {
  const active = center.plans.filter(plan => plan.status === 'active' && !plan.paused && !plan.ended)
  const rank = { 'near-term': 0, 'school-year': 1, 'next-stage': 2, 'long-term': 3 }
  return active.sort((a, b) => rank[getGoalHorizon(a)] - rank[getGoalHorizon(b)]
    || Number(Boolean(a.startDate && a.startDate > today)) - Number(Boolean(b.startDate && b.startDate > today))
    || (a.endDate || '9999-12-31').localeCompare(b.endDate || '9999-12-31'))[0]
}

function shortLabel(text: string) {
  return text.trim().replace(/\s+/g, ' ').replace(/[。！？!?]+$/g, '').slice(0, 54)
}

export function getAdvisorReply(
  prompt: string, conversation: AdvisorMessage[], center: MyCenter, data: Data, today: string,
): Reply {
  const pending = conversation.at(-1)?.followUp
  const currentPlan = getCurrentPlan(center, today)
  const insight = getLearningInsights(data, center, today)
  const lastReview = [...(center.advisor?.reviews ?? [])].sort((a, b) => b.date.localeCompare(a.date))[0]

  const goalQuestion: Reply = {
    text: '可以。下一阶段，你最想看到什么变化？可以是一门课更有把握了，也可以是坚持完成一个你想做的项目。写下一件具体的事，我帮你拆成几个行动。', followUp: 'goal',
  }
  const grade = center.profile.grade ?? data.profile.grade
  const pathwayQuestion: Reply = {
    text: `${grade ? `结合你档案里的${grade}，` : ''}我们可以先探索一个方向。你现在更想了解哪门学科、哪类专业，或者哪条升学路径？写下一个最想了解的方向，我帮你拆成这段时间可以做的调查。`,
    followUp: 'pathway',
  }
  // Only explicit topic commands interrupt a follow-up. Words such as “学习计划”
  // or “能力” in the student's answer remain part of their chosen goal.
  const command = prompt.trim().replace(/[。！？!?]+$/g, '')
  if (/^(和我定个目标|设定目标|设置目标|新建目标|重新定个目标|set a goal)$/i.test(command)) return goalQuestion
  if (/^(聊聊升学方向|聊聊升学|升学探索|admission|university)$/i.test(command)) return pathwayQuestion
  const changeToInsights = /^(看看我的学情|查看学情|学情分析|study progress)$/i.test(command)
  const changeToReview = /^(开始复盘|阶段复盘|复盘|回顾本周|check.in)$/i.test(command)
  if (pending && !changeToInsights && !changeToReview) {
    const topic = shortLabel(prompt)
    if (pending === 'pathway') return {
      text: `那就先围绕「${topic}」做一次小探索。找两条可以向学校或官方渠道核实的要求，再用一次体验或访谈看看它是否符合你的兴趣。我把这三步放进草案，保存前你可以调整。`,
      action: 'draft',
      draft: { title: `升学探索 · ${topic}`, focus: '升学探索', criteria: '整理两条有来源的要求，记录一次体验或访谈，并写下下一轮要验证的问题。', steps: ['通过学校或院校官方渠道核对要求，记下出处', '约老师聊一次，或尝试一个与方向相关的小活动', '总结最有兴趣的部分和一个仍需验证的问题'] },
    }
    return {
      text: `我们先围绕「${topic}」设一个近期目标。我把行动拆成了开始、练习和回看三步。打开草案后，可以调整完成标准和时间。`,
      action: 'draft',
      draft: { title: topic, focus: '学科学习', criteria: '完成一项与目标直接相关的练习、作品或检查，并记录结果与下一步。', steps: ['写下当前起点和这一阶段希望看见的具体变化', '安排一次专注练习，保存做出的成果', '对照起点检查成果，记下有效方法和下一步'] },
    }
  }

  if (/复盘|回顾本周|复习.*进度|check.in/i.test(prompt)) {
    const opening = currentPlan
      ? `我们来回看「${currentPlan.title}」。目前已完成 ${currentPlan.steps.filter(step => step.done).length}/${currentPlan.steps.length} 项行动。`
      : '我们来回看这段时间。先想一件你做成的小事，或者一次比上次更顺利的尝试。'
    const memory = lastReview ? `上次你想做的下一步是「${shortLabel(lastReview.next)}」。这次有推进吗？` : '有什么做法带来了进步？哪里卡住了？'
    return { text: `${opening}\n\n${memory} 可以把收获、难点和下一步写进复盘，之后接着看。`, action: 'review' }
  }
  if (/学情|能力|进度|学习总结|学习建议|学习计划|成绩分析|study progress/i.test(prompt)) {
    const summary = insight.totalUnits
      ? `${insight.hasExample ? '本机记录（含示例）' : '本机记录'}显示，你已标记完成 ${insight.completedUnits}/${insight.totalUnits} 个课程单元。`
      : '目前还没有可统计的课程单元。'
    return {
      text: `${summary}\n\n${insight.draft.reason} 我把下一步整理成了一份可以调整的草案。`,
      action: 'draft', draft: insight.draft,
    }
  }
  if (/升学|选科|选专业|大学|留学|择校|admission|university/i.test(prompt)) return pathwayQuestion
  if (/定.{0,3}目标|设.{0,3}目标|新.{0,3}目标|set a goal/i.test(prompt)) return goalQuestion
  if (currentPlan) {
    if (currentPlan.startDate && currentPlan.startDate > today) return {
      text: `「${currentPlan.title}」计划从 ${currentPlan.startDate} 开始。可以先确认清单里的第一步需要什么资料，或根据现在的时间调整安排。`,
      action: 'goals',
    }
    if (!currentPlan.steps.length) return {
      text: `「${currentPlan.title}」是一个值得保留的方向。接下来可以挑一个最想确认的问题，和 Mia 一起把它拆成学年或近期的小目标。`,
      action: 'goals',
    }
    const next = currentPlan.steps.find(step => !step.done)
    const progress = `我看到「${currentPlan.title}」的行动已完成 ${planProgress(currentPlan)}%。`
    return {
      text: next
        ? `${progress} 清单里还可以从「${next.title}」接着做。试着先花十分钟完成能动手的部分，并记下卡住的位置。如果原计划太大，可以把这一步拆小。`
        : `${progress} 试着回看哪一步最有帮助，把之后想继续做的事写进复盘。`,
      action: next ? 'goals' : 'review',
    }
  }
  return {
    text: '我们可以先把眼前的事说具体。接下来一到两周，你最想完成哪一件事？如果不确定，也可以先看学习记录，再选一件适合现在做的小事。',
    followUp: 'goal', action: 'insights',
  }
}
