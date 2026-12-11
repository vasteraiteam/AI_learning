import { describe, expect, it } from 'vitest'
import { initialData } from '../core/store'
import type { Data } from '../core/store'
import { getAdvisorReply, getCurrentPlan } from './my-advisor-dialogue'
import type { AdvisorMessage, MyCenter, StagePlan } from './my-center-store'

const today = '2026-12-08'

function emptyCenter(): MyCenter {
  return {
    version: 1, profile: { email: '', birthDate: '', schoolType: '' },
    plans: [], evidence: [], documents: [], dismissedProfileReminder: false,
  }
}

function historyOf(reply: ReturnType<typeof getAdvisorReply>): AdvisorMessage[] {
  return [{ id: 'previous-answer', role: 'advisor', createdAt: today + 'T08:00:00Z', ...reply }]
}

function start(prompt: string, center = emptyCenter(), data = initialData()) {
  return getAdvisorReply(prompt, [], center, data, today)
}

function continueWith(prompt: string, previous: ReturnType<typeof getAdvisorReply>, center = emptyCenter(), data = initialData()) {
  return getAdvisorReply(prompt, historyOf(previous), center, data, today)
}

function plan(input: Partial<StagePlan> = {}): StagePlan {
  return {
    id: 'active-plan', title: '写一份观察报告', focus: '学科学习',
    startDate: '2026-12-01', endDate: '2026-12-15', successCriteria: '完成一份观察报告',
    review: '', createdAt: '2026-12-01T08:00:00Z', status: 'active',
    steps: [{ id: 'first', title: '整理观察数据', done: true }, { id: 'second', title: '写出观察结论', done: false }],
    ...input,
  }
}

describe('本地顾问对话转目标', () => {
  it('用两轮对话把学生提出的目标保留为可编辑草案，不直接写入资料', () => {
    const center = emptyCenter()
    const data = initialData()
    const snapshot = JSON.stringify({ center, data })
    const first = start('和我定个目标', center, data)
    expect(first.followUp).toBe('goal')
    expect(first.draft).toBeUndefined()

    const second = continueWith('本月读完一本英文小说', first, center, data)
    expect(second.action).toBe('draft')
    expect(second.draft).toMatchObject({ title: '本月读完一本英文小说', focus: '学科学习' })
    expect(second.draft?.steps.length).toBeGreaterThan(0)
    expect(second.draft?.criteria.trim()).not.toBe('')
    expect(JSON.stringify({ center, data })).toBe(snapshot)
  })

  it('第二轮中的学习计划和能力关键词属于学生目标，不能覆盖为学情默认草案', () => {
    const first = start('和我定个目标')
    const topic = '完成英语学习计划，提高阅读能力'
    const second = continueWith(topic, first)
    expect(second.action).toBe('draft')
    expect(second.draft?.title).toBe(topic)
    expect(second.draft?.focus).toBe('学科学习')
  })

  it('升学两轮询问只生成核实方向的行动，不编造录取要求', () => {
    const center = emptyCenter()
    center.profile.grade = '高二'
    const first = start('聊聊升学方向', center)
    expect(first.followUp).toBe('pathway')
    expect(first.text).toContain('高二')

    const topic = '想了解计算机专业的能力要求和学习计划'
    const second = continueWith(topic, first, center)
    expect(second.action).toBe('draft')
    expect(second.draft?.title).toContain(topic)
    expect(second.draft?.focus).toBe('升学探索')
    expect(second.draft?.steps.join(' ')).toMatch(/学校|官方/)
    expect(second.text).not.toMatch(/录取率|录取分数|保证录取|排名前/)
    expect(second.followUp).toBeUndefined()
  })
})

describe('当前目标选择', () => {
  it('跳过已暂停或已结束的目标', () => {
    const ended = plan({ id: 'ended', ended: true })
    const paused = plan({ id: 'paused', paused: true })
    expect(getCurrentPlan({ ...emptyCenter(), plans: [ended, paused] }, today)).toBeUndefined()
    const active = plan({ id: 'active' })
    expect(getCurrentPlan({ ...emptyCenter(), plans: [ended, active] }, today)?.id).toBe('active')
  })
})

describe('明确快捷话题优先于未完成的追问', () => {
  it('等待升学方向时可以重新开启定目标话题', () => {
    const first = start('聊聊升学方向')
    const switched = continueWith('和我定个目标', first)
    expect(switched.followUp).toBe('goal')
    expect(switched.draft).toBeUndefined()
  })

  it('等待目标时可以重新开启升学探索', () => {
    const switched = continueWith('聊聊升学方向', start('和我定个目标'))
    expect(switched.followUp).toBe('pathway')
    expect(switched.draft).toBeUndefined()
  })

  it.each(['和我定个目标', '聊聊升学方向'])('等待「%s」的回答时仍可查看真实学情', opening => {
    const switched = continueWith('看看我的学情', start(opening))
    expect(switched.action).toBe('draft')
    expect(switched.followUp).toBeUndefined()
    expect(switched.text).toContain('目前还没有可统计的课程单元')
    expect(switched.draft?.title).not.toContain('看看我的学情')
  })

  it('等待目标时可以直接转入复盘', () => {
    const switched = continueWith('开始复盘', start('和我定个目标'))
    expect(switched.action).toBe('review')
    expect(switched.followUp).toBeUndefined()
    expect(switched.draft).toBeUndefined()
  })
})

describe('学情回答与现有记录一致', () => {
  it('只统计课程仍存在的去重单元，并指出示例来源', () => {
    const data: Data = {
      ...initialData(),
      courses: [{ id: 'math', title: '数学', category: '校内课程', description: '', goal: '', units: ['图像', '函数', '图像'], completedUnits: ['图像', '已删除的单元'] }],
      tasks: [{ id: 'sample-task', title: '示例任务', body: '', done: false, date: today, time: '16:00', priority: 'normal', origin: 'demo' }],
    }
    const reply = start('看看我的学情', emptyCenter(), data)
    expect(reply.text).toContain('1/2')
    expect(reply.text).toContain('含示例')
    expect(reply.draft?.title).toContain('函数')
    expect(reply.text).not.toMatch(/掌握度.*\d|能力分.*\d|XP.*\d|连续学习.*\d/)
  })

  it('没有课程与评估数据时明确说明缺失，提供第一步而不编造表现', () => {
    const reply = start('看看我的学情')
    expect(reply.text).toContain('目前还没有可统计的课程单元')
    expect(reply.draft?.title).toBe('开始一次学习记录')
    expect(reply.draft?.steps.length).toBeGreaterThan(0)
    expect(reply.text).not.toMatch(/\d+\s*%|\d+\s*\/\s*\d+|掌握了|超过.*同学|XP|连续学习\s*\d/)
  })

  it('按当前目标的真实行动状态给出下一步，不重新创建目标', () => {
    const center = { ...emptyCenter(), plans: [plan()] }
    const reply = start('接下来做什么', center)
    expect(reply.action).toBe('goals')
    expect(reply.text).toContain('50%')
    expect(reply.text).toContain('写出观察结论')
    expect(reply.draft).toBeUndefined()
  })

  it('跟进目标忽略已完成阶段，优先已开始的阶段并保持原顺序', () => {
    const center = {
      ...emptyCenter(),
      plans: [
        plan({ id: 'future', startDate: '2027-01-01', endDate: '2027-02-01' }),
        plan({ id: 'finished', status: 'completed', endDate: '2026-11-30' }),
        plan({ id: 'started', endDate: '2026-12-20' }),
      ],
    }
    const order = center.plans.map(item => item.id)
    expect(getCurrentPlan(center, today)?.id).toBe('started')
    expect(center.plans.map(item => item.id)).toEqual(order)
  })

  it('暂放的近期目标不会被首页与下一步建议继续催办，恢复后才重新参与排序', () => {
    const paused = plan({ id: 'paused', horizon: 'near-term', title: '暂放的阅读任务', paused: true })
    const active = plan({ id: 'active', horizon: 'school-year', title: '正在写观察报告' })
    const center = { ...emptyCenter(), plans: [paused, active] }

    expect(getCurrentPlan(center, today)?.id).toBe('active')
    const reply = start('接下来做什么', center)
    expect(reply.text).toContain(active.title)
    expect(reply.text).not.toContain(paused.title)
    expect(paused.paused).toBe(true)

    const resumed = { ...center, plans: [{ ...paused, paused: false }, active] }
    expect(getCurrentPlan(resumed, today)?.id).toBe('paused')
  })

  it('所有目标都暂放时，不会回退到任意一个暂放目标', () => {
    const center = { ...emptyCenter(), plans: [plan({ paused: true }), plan({ id: 'finished', status: 'completed' })] }
    expect(getCurrentPlan(center, today)).toBeUndefined()
    expect(start('接下来做什么', center).text).not.toContain('写一份观察报告')
  })

  it('优先展示较近时间范围的目标，并为尚无行动的远期方向给出拆解建议', () => {
    const center = {
      ...emptyCenter(),
      plans: [
        plan({ id: 'long', horizon: 'long-term', title: '探索环境科学', startDate: '', endDate: '', steps: [], successCriteria: '' }),
        plan({ id: 'annual', horizon: 'school-year', title: '提升英语阅读', steps: [] }),
        plan({ id: 'near', horizon: 'near-term', title: '整理本周错题' }),
      ],
    }
    expect(getCurrentPlan(center, today)?.id).toBe('near')

    const longOnly = { ...center, plans: [center.plans[0]] }
    const reply = getAdvisorReply('接下来做什么', [], longOnly, initialData(), today)
    expect(reply.text).toContain('拆成学年或近期的小目标')
    expect(reply.text).not.toContain('0%')
  })
})
