import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdvisorMessage, AdvisorSettings, GrowthDirection, MyCenter } from './my-center-store'

// These tests inspect the external store directly, without mounting a React tree.
vi.mock('react', () => ({
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
}))

const storageKey = 'ailo.my-center.v1'
const createdAt = '2026-12-08T08:00:00.000Z'

function legacyCenter(): MyCenter {
  return {
    version: 1,
    profile: {
      email: 'student@example.com',
      birthDate: '2010-06-18',
      schoolType: '普通高中',
      name: '小林',
      grade: '高一',
      school: '成长中学',
      region: '湖北',
      city: '武汉',
      curriculum: '普高课程',
      goal: '提高数学解题能力',
    },
    plans: [{
      id: 'plan-1',
      title: '整理函数错题',
      focus: '学科学习',
      startDate: '2026-12-07',
      endDate: '2026-12-13',
      successCriteria: '独立讲清三道典型题',
      review: '已找到容易忽略的条件',
      createdAt,
      status: 'active',
      steps: [{ id: 'step-1', title: '整理三道错题', done: true }],
    }],
    evidence: [{
      id: 'evidence-1',
      title: '数学阶段测验',
      kind: 'grade',
      academicYear: '2026-2027',
      date: '2026-12-06',
      organization: '成长中学',
      subject: '数学',
      score: '92',
      level: '',
      body: '函数题仍有进步空间',
      createdAt,
    }],
    documents: [{
      id: 'document-1',
      name: '阶段成绩单.pdf',
      category: 'transcript',
      academicYear: '2026-2027',
      blobId: 'stored-blob-1',
      mimeType: 'application/pdf',
      size: 2048,
      createdAt,
    }],
    dismissedProfileReminder: false,
  }
}

function advisorSettings(): AdvisorSettings {
  return {
    cadence: 'biweekly',
    weekday: 0,
    reminders: true,
    anchorDate: '2026-12-01',
    reviews: [{
      id: 'review-1',
      date: '2026-12-06',
      periodDueDate: '2026-12-06',
      planId: 'plan-1',
      win: '完成了三道错题的整理',
      challenge: '解释步骤还不够简洁',
      next: '练习向同学讲题',
    }],
  }
}

function conversation(): AdvisorMessage[] {
  return [
    { id: 'message-1', role: 'user', text: '我想安排下一步', createdAt },
    {
      id: 'message-2',
      role: 'advisor',
      text: '可以把讲题练习拆成一个阶段。',
      createdAt,
      action: 'draft',
      followUp: 'goal',
      draft: {
        title: '练习讲清函数题',
        focus: '学科学习',
        criteria: '能够独立讲清两道典型题',
        steps: ['挑选两道题', '向同学讲解并记录反馈'],
      },
    },
    { id: 'message-3', role: 'advisor', text: '也可以先探索方向。', createdAt, action: 'insights', followUp: 'pathway' },
  ]
}

function expandedCenter(): MyCenter {
  return {
    ...legacyCenter(),
    years: [{ academicYear: '2026-2027', grade: '高一', school: '成长中学', notes: '建立适合自己的学习节奏' }],
    advisor: advisorSettings(),
    advisorConversation: conversation(),
  }
}

function directionCenter(): MyCenter {
  const directions: GrowthDirection[] = [
    { id: 'direction-self', kind: 'self', title: '成为敢于表达的人', description: '先在熟悉的小组里表达自己的想法', updatedAt: createdAt, history: [{ text: '我希望能够勇敢表达', date: '2026-12-01' }] },
    { id: 'direction-university', kind: 'university', title: '探索工程专业', description: '想了解工程师的学习和工作', updatedAt: createdAt },
    { id: 'direction-next', kind: 'next-stage', title: '了解下一阶段学校', description: '寻找适合自己的学习环境', updatedAt: createdAt, history: [] },
    { id: 'direction-passion', kind: 'passion', title: '继续画画', description: '记录让我有兴趣的日常', updatedAt: createdAt },
  ]
  return {
    ...expandedCenter(),
    directions,
    plans: legacyCenter().plans.map(plan => ({ ...plan, directionId: 'direction-self' })),
    advisorConversation: [
      ...conversation(),
      { id: 'explore-1', role: 'advisor', text: '你想在什么场景里更自在地表达？', createdAt, topic: 'explore', idea: '想更自信', suggestions: ['课堂发言', '小组讨论'], directionKind: 'self', directionId: 'direction-self' },
      { id: 'direction-proposal', role: 'advisor', text: '我们可以先记下这个方向。', createdAt, topic: 'explore', directionKind: 'self', directionId: 'direction-self', directionDraft: { kind: 'self', title: '成为敢于表达的人', description: '先在熟悉的小组里表达自己的想法', directionId: 'direction-self' }, acceptedId: 'direction-self' },
      { id: 'linked-goal-proposal', role: 'advisor', text: '从一次小组讲题开始。', createdAt, topic: 'goal', action: 'draft', planId: 'plan-1', directionId: 'direction-self', draft: { title: '整理函数错题', focus: '学科学习', criteria: '独立讲清三道典型题', steps: ['整理三道错题'], period: 'month', category: 'academic', horizon: 'near-term', why: '练习表达', startDate: '2026-12-07', endDate: '2026-12-13', planId: 'plan-1', directionId: 'direction-self' }, acceptedId: 'plan-1' },
      { id: 'review-proposal', role: 'advisor', text: '这是这次的回顾。', createdAt, topic: 'review', planId: 'plan-1', reviewDraft: { win: '整理了错题', challenge: '还不敢开口', next: '找同学试讲', planId: 'plan-1' } },
    ],
  }
}

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
  }
}

let storage: ReturnType<typeof memoryStorage>
let browser: EventTarget

function seed(value: unknown) {
  storage.values.set(storageKey, JSON.stringify(value))
}

function dispatchStorage(key: string | null = storageKey) {
  browser.dispatchEvent(Object.assign(new Event('storage'), { key }))
}

beforeEach(() => {
  vi.resetModules()
  storage = memoryStorage()
  browser = new EventTarget()
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', browser)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('“我的”本机资料兼容与持久化', () => {
  it('读取没有新增可选字段的旧 v1，更新资料时保留计划、成果和文档', async () => {
    const original = legacyCenter()
    seed(original)
    const store = await import('./my-center-store')

    expect(store.MY_CENTER_KEY).toBe(storageKey)
    expect(store.useMyCenter()).toEqual(original)
    expect(store.readMyCenterError()).toBe('')
    expect(storage.setItem).not.toHaveBeenCalled()

    store.updateMyCenter(current => ({ ...current, profile: { ...current.profile, email: 'new@example.com' } }))

    const expected = { ...original, profile: { ...original.profile, email: 'new@example.com' } }
    expect(store.useMyCenter()).toEqual(expected)
    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual(expected)
    expect(store.useMyCenter()).not.toHaveProperty('years')
    expect(store.useMyCenter()).not.toHaveProperty('advisor')
    expect(store.useMyCenter()).not.toHaveProperty('advisorConversation')
    expect(store.useMyCenter()).not.toHaveProperty('directions')
  })

  it('为旧 v1 添加学年、顾问设置、复盘和对话后，重新加载仍完整读取', async () => {
    seed(legacyCenter())
    const store = await import('./my-center-store')
    const expanded = expandedCenter()

    store.updateMyCenter(current => ({
      ...current,
      years: expanded.years,
      advisor: expanded.advisor,
      advisorConversation: expanded.advisorConversation,
    }))

    expect(store.useMyCenter()).toEqual(expanded)
    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual(expanded)
    vi.resetModules()
    const reloaded = await import('./my-center-store')
    expect(reloaded.useMyCenter()).toEqual(expanded)
    expect(reloaded.readMyCenterError()).toBe('')

    reloaded.updateMyCenter(current => ({ ...current, dismissedProfileReminder: true }))
    expect(reloaded.useMyCenter()).toEqual({ ...expanded, dismissedProfileReminder: true })
    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual({ ...expanded, dismissedProfileReminder: true })
  })

  it('允许先记录复盘，再设置复盘节奏', async () => {
    seed({ ...legacyCenter(), advisor: { ...advisorSettings(), anchorDate: '', reminders: false } })
    const store = await import('./my-center-store')

    expect(store.readMyCenterError()).toBe('')
    expect(store.useMyCenter().advisor?.reviews).toEqual(advisorSettings().reviews)
    store.updateMyCenter(current => ({
      ...current,
      advisor: { ...current.advisor!, anchorDate: '2026-12-08', reminders: true },
    }))
    expect(store.useMyCenter().advisor).toEqual({ ...advisorSettings(), anchorDate: '2026-12-08' })
  })

  it('更新时重读另一标签页的最新资料，保留新写入的学年和顾问记录', async () => {
    seed(legacyCenter())
    const store = await import('./my-center-store')
    const latest = expandedCenter()
    latest.profile.email = 'another-tab@example.com'
    seed(latest)

    store.updateMyCenter(current => ({ ...current, profile: { ...current.profile, city: '宜昌' } }))

    const expected = { ...latest, profile: { ...latest.profile, city: '宜昌' } }
    expect(store.useMyCenter()).toEqual(expected)
    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual(expected)
  })
})

describe('方向档案与提案消息的兼容和存储', () => {
  it('为旧资料新增四类方向及提案，刷新后保留历史、关联目标和确认状态', async () => {
    const original = expandedCenter()
    seed(original)
    const store = await import('./my-center-store')
    const upgraded = directionCenter()

    store.updateMyCenter(current => ({ ...current, directions: upgraded.directions, plans: upgraded.plans, advisorConversation: upgraded.advisorConversation }))

    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual(upgraded)
    vi.resetModules()
    const reloaded = await import('./my-center-store')
    expect(reloaded.readMyCenterError()).toBe('')
    expect(reloaded.useMyCenter()).toEqual(upgraded)

    reloaded.updateMyCenter(current => ({ ...current, profile: { ...current.profile, city: '宜昌' } }))
    expect(reloaded.useMyCenter()).toEqual({ ...upgraded, profile: { ...original.profile, city: '宜昌' } })
    expect(reloaded.useMyCenter().advisorConversation?.find(message => message.id === 'direction-proposal')?.acceptedId).toBe('direction-self')
    expect(reloaded.useMyCenter().directions?.[0].history).toEqual(upgraded.directions?.[0].history)
  })

  it('继续读取没有方向结构的旧远期目标与旧草案，不在保存时改写历史', async () => {
    const original = expandedCenter()
    original.plans[0] = { ...original.plans[0], horizon: 'long-term', why: '想探索未来适合自己的专业' }
    seed(original)
    const store = await import('./my-center-store')

    expect(store.readMyCenterError()).toBe('')
    expect(store.useMyCenter()).toEqual(original)
    store.updateMyCenter(current => ({ ...current, dismissedProfileReminder: true }))

    const saved = JSON.parse(storage.values.get(storageKey)!) as MyCenter
    expect(saved.plans).toEqual(original.plans)
    expect(saved.advisorConversation).toEqual(original.advisorConversation)
    expect(saved).not.toHaveProperty('directions')
    expect(saved.plans[0]).not.toHaveProperty('period')
    expect(saved.plans[0]).not.toHaveProperty('directionId')
  })

  it('另一个标签页更新方向历史后，保存目标进展不会丢失最新方向和提案', async () => {
    seed(expandedCenter())
    const store = await import('./my-center-store')
    const latest = directionCenter()
    latest.directions![0].history!.push({ text: '这周敢在小组里主动分享了', date: '2026-12-08' })
    seed(latest)

    store.updateMyCenter(current => ({ ...current, plans: current.plans.map(plan => ({ ...plan, review: '第一次试讲完成' })) }))

    const expected = { ...latest, plans: latest.plans.map(plan => ({ ...plan, review: '第一次试讲完成' })) }
    expect(store.useMyCenter()).toEqual(expected)
    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual(expected)
  })

  const direction = directionCenter().directions![0]
  const message = directionCenter().advisorConversation!.find(item => item.id === 'direction-proposal')!
  const invalidStructures = [
    { name: '非数组方向档案', patch: { directions: {} } },
    { name: '重复的方向标识', patch: { directions: [direction, direction] } },
    { name: '空白方向标识', patch: { directions: [{ ...direction, id: '  ' }] } },
    { name: '未知方向种类', patch: { directions: [{ ...direction, kind: 'career' }] } },
    { name: '方向历史缺失日期', patch: { directions: [{ ...direction, history: [{ text: '新的想法' }] }] } },
    { name: '方向提案缺失描述', patch: { advisorConversation: [{ ...message, directionDraft: { kind: 'self', title: '新的方向' } }] } },
    { name: '方向提案使用未知种类', patch: { advisorConversation: [{ ...message, directionDraft: { ...message.directionDraft, kind: 'career' } }] } },
    { name: '建议中混入对象', patch: { advisorConversation: [{ ...message, suggestions: ['课堂发言', { text: '小组讨论' }] }] } },
    { name: '消息想法类型错误', patch: { advisorConversation: [{ ...message, idea: ['新的想法'] }] } },
    { name: '目标方向关联不是字符串', patch: { plans: [{ ...legacyCenter().plans[0], directionId: { id: direction.id } }] } },
    { name: '目标草案方向关联不是字符串', patch: { advisorConversation: [{ ...conversation()[1], draft: { ...conversation()[1].draft, directionId: 1 } }] } },
  ]

  it.each(invalidStructures)('拒绝读取或写入$name，原始资料和缓存均不被覆盖', async ({ patch }) => {
    const invalid = { ...directionCenter(), ...patch }
    seed(invalid)
    const invalidRaw = storage.values.get(storageKey)
    const unreadable = await import('./my-center-store')

    expect(unreadable.readMyCenterError()).toContain('原始数据已保留')
    expect(() => unreadable.updateMyCenter(current => ({ ...current, dismissedProfileReminder: true }))).toThrow('当前不能覆盖保存')
    expect(storage.values.get(storageKey)).toBe(invalidRaw)
    expect(storage.setItem).not.toHaveBeenCalled()

    const original = directionCenter()
    seed(original)
    vi.resetModules()
    const store = await import('./my-center-store')
    const snapshot = store.useMyCenter()
    const originalRaw = storage.values.get(storageKey)

    expect(() => store.updateMyCenter(current => ({ ...current, ...patch }) as unknown as MyCenter)).toThrow('未写入本机存储')
    expect(store.useMyCenter()).toBe(snapshot)
    expect(store.useMyCenter()).toEqual(original)
    expect(storage.values.get(storageKey)).toBe(originalRaw)
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})

describe('“我的”本机资料保护', () => {
  const unreadable = [
    { name: '损坏的 JSON', raw: '{"version":1,' },
    { name: '不兼容的版本', raw: JSON.stringify({ ...legacyCenter(), version: 2 }) },
    { name: '缺失的原有字段', raw: JSON.stringify({ ...legacyCenter(), documents: undefined }) },
    { name: '重复的学年', raw: JSON.stringify({ ...legacyCenter(), years: [expandedCenter().years![0], expandedCenter().years![0]] }) },
    { name: '无效的顾问设置', raw: JSON.stringify({ ...legacyCenter(), advisor: { ...advisorSettings(), weekday: 7 } }) },
    { name: '缺失内容的对话草案', raw: JSON.stringify({ ...legacyCenter(), advisorConversation: [{ id: 'message-invalid', role: 'advisor', text: '草案', createdAt, action: 'draft' }] }) },
    { name: '重复的对话记录', raw: JSON.stringify({ ...legacyCenter(), advisorConversation: [conversation()[0], conversation()[0]] }) },
  ]

  it.each(unreadable)('拒绝覆盖$name，保留原始存储并向调用方报告错误', async ({ raw }) => {
    storage.values.set(storageKey, raw)
    const store = await import('./my-center-store')
    const updater = vi.fn((current: MyCenter) => ({ ...current, dismissedProfileReminder: true }))

    expect(store.readMyCenterError()).toContain('原始数据已保留')
    expect(store.useMyCenter().plans).toEqual([])
    expect(() => store.updateMyCenter(updater)).toThrow('当前不能覆盖保存')
    expect(updater).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.values.get(storageKey)).toBe(raw)
  })

  it('另一标签页将存储损坏但尚未触发事件时，更新仍被阻止且保留上次可读缓存', async () => {
    const original = expandedCenter()
    seed(original)
    const store = await import('./my-center-store')
    const raw = '{"version":2}'
    storage.values.set(storageKey, raw)
    const updater = vi.fn((current: MyCenter) => ({ ...current, dismissedProfileReminder: true }))

    expect(() => store.updateMyCenter(updater)).toThrow('当前不能覆盖保存')
    expect(updater).not.toHaveBeenCalled()
    expect(store.useMyCenter()).toEqual(original)
    expect(store.readMyCenterError()).toContain('原始数据已保留')
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.values.get(storageKey)).toBe(raw)
  })

  it('收到损坏数据的 storage 事件保留可读缓存，恢复有效数据后同步新快照', async () => {
    const original = expandedCenter()
    seed(original)
    const store = await import('./my-center-store')
    storage.values.set(storageKey, 'broken')
    dispatchStorage()

    expect(store.useMyCenter()).toEqual(original)
    expect(store.readMyCenterError()).toContain('原始数据已保留')
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.values.get(storageKey)).toBe('broken')

    const recovered = { ...original, profile: { ...original.profile, school: '新的学校' } }
    seed(recovered)
    dispatchStorage('unrelated.storage.key')
    expect(store.useMyCenter()).toEqual(original)

    dispatchStorage()
    expect(store.useMyCenter()).toEqual(recovered)
    expect(store.readMyCenterError()).toBe('')
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('浏览器存储不可读时阻止写入，并保留缓存与原始数据', async () => {
    const original = expandedCenter()
    seed(original)
    const store = await import('./my-center-store')
    const raw = storage.values.get(storageKey)
    storage.getItem.mockImplementation(() => { throw new Error('storage access denied') })

    expect(() => store.updateMyCenter(current => ({ ...current, dismissedProfileReminder: true }))).toThrow('当前不能覆盖保存')
    expect(store.useMyCenter()).toEqual(original)
    expect(storage.values.get(storageKey)).toBe(raw)
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('localStorage 写入失败不会提前更新缓存或覆盖原始资料，重试成功后才同步', async () => {
    const original = expandedCenter()
    seed(original)
    const store = await import('./my-center-store')
    const snapshot = store.useMyCenter()
    const raw = storage.values.get(storageKey)
    storage.setItem.mockImplementationOnce(() => { throw new Error('storage full') })

    expect(() => store.updateMyCenter(current => ({ ...current, dismissedProfileReminder: true }))).toThrow('storage full')
    expect(store.useMyCenter()).toBe(snapshot)
    expect(store.useMyCenter()).toEqual(original)
    expect(store.readMyCenterError()).toBe('')
    expect(storage.values.get(storageKey)).toBe(raw)

    store.updateMyCenter(current => ({ ...current, dismissedProfileReminder: true }))
    expect(store.useMyCenter()).toEqual({ ...original, dismissedProfileReminder: true })
    expect(JSON.parse(storage.values.get(storageKey)!)).toEqual({ ...original, dismissedProfileReminder: true })
  })

  it('拒绝保存格式无效的更新结果，保持原始缓存与持久化资料', async () => {
    seed(expandedCenter())
    const store = await import('./my-center-store')
    const snapshot = store.useMyCenter()
    const raw = storage.values.get(storageKey)

    expect(() => store.updateMyCenter(current => ({ ...current, version: 2 } as unknown as MyCenter))).toThrow('未写入本机存储')
    expect(store.useMyCenter()).toBe(snapshot)
    expect(storage.values.get(storageKey)).toBe(raw)
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})
