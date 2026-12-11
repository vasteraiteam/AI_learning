import { useSyncExternalStore } from 'react'
import { gradeSixUnits } from '../features/grade-six-maths'
import type { LearningPlan, PlanAction, PlanContent } from './learning-plan'
import type { LearningEvidence } from './learning-memory'

export interface Source { courseId?: string; planId?: string; materialId?: string; page?: number; noteId?: string; artifactId?: string; taskId?: string }
export interface Profile { name: string; grade: string; school: string; region: string; city: string; curriculum: string; goal: string; miaStyle: string; miaLanguage: string; age: number }
export interface CourseReviewItem { id: string; title: string; href: string; dueDate?: string; interval?: number; usedHint?: boolean }
export interface Course { textbookId?: string; id: string; title: string; category: string; description: string; goal: string; units: string[]; matched?: boolean; completedUnits?: string[]; reviewItems?: CourseReviewItem[] }

export function setCourseReviewItems(courseId: string, items: CourseReviewItem[], resolved: string[] = []) {
  updateData(data => withCourseReviewItems(data, courseId, items, resolved))
}

export function withCourseReviewItems(data: Data, courseId: string, items: CourseReviewItem[], resolved: string[] = []): Data {
  return {
    ...data,
    courses: data.courses.map(course => {
      if (course.id !== courseId) return course
      const reviewItems = new Map((course.reviewItems ?? []).map(item => [item.id, item]))
      for (const id of resolved) reviewItems.delete(id)
      for (const item of items) reviewItems.set(item.id, item)
      return { ...course, reviewItems: [...reviewItems.values()] }
    }),
  }
}
export interface Material { id: string; title: string; courseId?: string; page: number; pageCount: number; size: number; createdAt: string; demoUrl?: string; kind?: 'pdf' | 'image' | 'text'; content?: string; version?: number }
export interface Note { id: string; title: string; body: string; courseId?: string; source?: Source; createdAt: string }
export interface Project { id: string; title: string; description: string; createdAt: string; courseId?: string }
export interface Artifact { id: string; title: string; body: string; toolId: string; courseId?: string; source?: Source; createdAt: string }
export interface Task { id: string; title: string; body: string; done: boolean; date: string; time: string; priority: 'normal' | 'high'; source?: Source; origin: 'student' | 'mia' | 'demo'; proposalId?: string; action?: PlanAction }
export interface GrowthRecord { id: string; title: string; body: string; kind: 'learning' | 'grade' | 'achievement' | 'activity' | 'portfolio' | 'goal' | 'reflection'; source?: Source; createdAt: string; recordDate?: string; origin?: 'manual' | 'ocr' | 'agent'; confirmed?: boolean; score?: string; term?: string; school?: string; curriculum?: string; year?: string; attachment?: { name: string; blobId: string } }
export interface Proposal { id: string; title: string; body: string; kind: 'review' | 'archive'; status: 'pending' | 'running' | 'done' | 'rejected'; source?: Source; record?: Omit<GrowthRecord,'id'|'createdAt'>; createdAt: string; threadId?: string; error?: string }
export interface Data {
  learningPlans?: LearningPlan[];
  learningPlanDrafts?: Record<string, { id: string; version: number; content: PlanContent }>;
  ketClassProgress?: Record<string, { unit: string; activity: 'explain' | 'example' | 'practice'; index: number; finished: boolean }>;
  ketCompletedUnits?: Record<string, string[]>;
  ketLevels?: Record<string, 'A1' | 'A2'>;
  ketMockAttempts?: Record<string, { answers: (number | null)[]; index: number; submitted: boolean }>;
  learningEvidence?: LearningEvidence[];
  courseLearningDays?: Record<string, string[]>;
  gradeSixDemoInstalled?: boolean;
  lastCourseUnits?: Record<string, string>;
  lastCourseId?: string;
  courseFilters?: { courseId: string; subject: string; grade: string; book?: string };
  vertexClass?: { step: number; sentence?: number; phase: 'lesson' | 'quiz' | 'done'; marked: number[]; wrong: number[]; answers?: Record<number, number> };
  onboarded: boolean; profile: Profile; courses: Course[]; materials: Material[]; notes: Note[];
  projects: Project[]; artifacts: Artifact[]; tasks: Task[]; records: GrowthRecord[]; proposals: Proposal[];
  lastMaterialId?: string; dismissedCourseSuggestions?: string[]; quickTools: string[]; favoriteTools: string[]; connections: Record<string, boolean>;
  privacy: { shareStudyData: boolean; notifications: boolean };
}

export const STORE_KEY = 'ailo.student.v1'
export const todayKey = (day = new Date()) => [day.getFullYear(), String(day.getMonth() + 1).padStart(2,'0'), String(day.getDate()).padStart(2,'0')].join('-')

export function recordCoursePractice(courseId: string) {
  updateData(data => withCoursePractice(data, courseId))
}

export function withCoursePractice(data: Data, courseId: string): Data {
  const days = data.courseLearningDays?.[courseId] ?? []
  const today = todayKey()
  if (days.includes(today)) return data
  return { ...data, courseLearningDays: { ...data.courseLearningDays, [courseId]: [...days, today] } }
}

export function completeCourseReview(courseId: string, id: string) {
  setCourseReviewItems(courseId, [], [id])
  recordCoursePractice(courseId)
}
export const newId = () => crypto.randomUUID()
export const materialHref = (id: string, page?: number) => '/space/materials/' + encodeURIComponent(id) + (page ? '?page=' + page : '')
export const noteHref = (id: string) => '/space/notes/' + encodeURIComponent(id)
export const sourceHref = (source?: Source): string | undefined => {
  if (source?.materialId) return materialHref(source.materialId, source.page)
  if (source?.noteId) return noteHref(source.noteId)
  if (source?.artifactId) return '/tools/artifacts/' + source.artifactId
  if (source?.courseId) return '/courses/' + source.courseId + (source.planId ? '?tab=plan' : '')
}

export function initialData(): Data {
  return {
    onboarded: false,
    profile: { name: '', grade: '九年级', school: '', region: '中国', city: '', curriculum: '校内课程', goal: '', miaStyle: '耐心引导', miaLanguage: '简体中文', age: 14 },
    courses: [], materials: [], notes: [], projects: [], artifacts: [], tasks: [], records: [], proposals: [],
    quickTools: ['photo', 'flashcards', 'quiz', 'focus'], favoriteTools: [],
    connections: {}, privacy: { shareStudyData: false, notifications: true },
  }
}

export function demoData(): Data {
  const createdAt = new Date().toISOString()
  const source = { courseId: 'biology', materialId: 'demo-photosynthesis', page: 3 }
  return {
    ...initialData(),
    onboarded: true, gradeSixDemoInstalled: true, lastCourseId: 'grade-six-maths', profile: { ...initialData().profile, name: '小林', grade: '六年级', age: 12, school: '示例学校', goal: '学习六年级数学' },
    courses: [
      { id: 'grade-six-maths', title: '六年级数学', category: '校内课程', description: '人教版 · 上下册示例', goal: '学习六年级数学', units: [...gradeSixUnits] },
      { id: 'maths', title: '九年级数学', category: '校内课程', description: '第 1 单元 · 二次函数', goal: '掌握图像与应用', units: ['二次函数的图像', '顶点与对称轴', '实际应用'] },
      { id: 'english', title: '英语', category: '校内课程', description: '阅读与写作', goal: '完成英语阅读练习', units: ['课堂词汇', '短文阅读'] },
    ],
    materials: [{ id: 'demo-photosynthesis', title: '02 光合作用.pdf', courseId: 'biology', page: 3, pageCount: 5, size: 8900, createdAt, demoUrl: '/sample.pdf' }],
    lastMaterialId: 'demo-photosynthesis',
    notes: [{ id: 'demo-note', title: '光合作用课堂笔记', body: '光反应将光能转为化学能。碳固定利用这些产物合成有机物。', courseId: 'biology', source, createdAt }],
    artifacts: [{ id: 'demo-flashcards', title: '光合作用 · 复习闪卡', body: '问题：光反应的主要产物是什么？\n答案：ATP、NADPH 和氧气。\n\n问题：植物如何固定碳？\n答案：利用 ATP 和 NADPH 将二氧化碳转化为有机物。', toolId: 'flashcards', courseId: 'biology', source, createdAt }],
    tasks: [
      { id: 'demo-read', title: '阅读生物讲义', body: '继续阅读第 3 页', done: false, date: todayKey(), time: '15:15', priority: 'normal', source, origin: 'demo' },
      { id: 'demo-math', title: '完成二次函数练习', body: '完成课堂练习', done: false, date: todayKey(), time: '19:00', priority: 'high', source: { courseId: 'maths' }, origin: 'demo' },
      { id: 'demo-english', title: '整理英语课堂笔记', body: '', done: true, date: todayKey(), time: '17:30', priority: 'normal', source: { courseId: 'english' }, origin: 'demo' },
    ],
    records: [
      { id: 'demo-learning', title: '完成光合作用复习', body: '生物 · 完成阶段即时练习', kind: 'learning', source, createdAt },
      { id: 'demo-project', title: '植物生长观察报告', body: '课题项目 · 观察、记录与结论', kind: 'portfolio', createdAt },
      { id: 'demo-goal', title: '复习完植物的营养与能量', body: '先阅读光合作用讲义，再完成本单元练习。', kind: 'goal', createdAt },
    ],
  }
}

export function applyDecision(data: Data, id: string, choice: 'approve' | 'reject'): Data {
  const proposal = data.proposals.find(item => item.id === id)
  if (!proposal || proposal.status !== 'pending') return data
  return { ...data, proposals: data.proposals.map(item => item.id === id ? { ...item, error: undefined, status: choice === 'approve' ? 'running' : 'rejected' } : item) }
}

export function completeProposal(data: Data, id: string, time = new Date()): Data {
  const proposal = data.proposals.find(item => item.id === id)
  if (!proposal || proposal.status !== 'running') return data
  const next: Data = { ...data, proposals: data.proposals.map(item => item.id === id ? { ...item, status: 'done' } : item) }
  if (proposal.kind === 'review' && !data.tasks.some(task => task.proposalId === id)) {
    next.tasks = [...data.tasks, {
      id: 'task-' + id, title: proposal.title, body: proposal.body, source: proposal.source, date: todayKey(time),
      time: '16:30', priority: 'normal', done: false, origin: 'mia', proposalId: id,
    }]
  }
  if (proposal.kind === 'archive' && !data.records.some(record => record.id === 'record-' + id)) {
    next.records = [...data.records, {
      kind: 'learning', origin: 'agent', confirmed: true, title: proposal.title, body: proposal.body, source: proposal.source, ...proposal.record,
      id: 'record-' + id, createdAt: time.toISOString(),
    }]
  }
  return next
}

function readStored(): Data {
  try {
    const stored = localStorage.getItem(STORE_KEY)
    if (!stored) return initialData()
    let value = JSON.parse(stored) as Data
    // Upgrade only the untouched built-in biology example; retain user-created courses and data.
    const biology = value.courses.find(course => course.id === 'biology')
    if (!value.gradeSixDemoInstalled && value.profile.school === '示例学校' && biology
      && biology.title === '生物' && biology.description === '第 2 单元 · 植物的营养与能量'
      && biology.units.join('|') === '2.1 叶片的结构|2.2 光合作用|2.3 影响光合作用的因素') {
      value = { ...value, gradeSixDemoInstalled: true, lastCourseId: 'grade-six-maths',
        courses: [
          ...value.courses.filter(course => course.id !== 'biology' && course.id !== 'grade-six-maths'),
          { id: 'grade-six-maths', title: '六年级数学', category: '校内课程', description: '人教版 · 上下册示例', goal: '学习六年级数学', units: [...gradeSixUnits] },
        ],
      }
      localStorage.setItem(STORE_KEY, JSON.stringify(value))
    }
    const recovered = value.proposals.filter(item => item.status === 'running').reduce((acc, item) => completeProposal(acc, item.id), value)
    if (recovered !== value) localStorage.setItem(STORE_KEY, JSON.stringify(recovered))
    return recovered
  } catch {
    return initialData()
  }
}
let cache = readStored()
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === STORE_KEY || event.key === null) {
    cache = readStored()
    listeners.forEach(listener => listener())
  }
})
export function useData(): Data {
  return useSyncExternalStore(subscribe, () => cache, () => cache)
}
export function updateData(update: (data: Data) => Data): void {
  const next = update(cache)
  if (next === cache) return
  localStorage.setItem(STORE_KEY, JSON.stringify(next))
  cache = next
  listeners.forEach(listener => listener())
}
export function addProposal(input: Omit<Proposal,'id'|'status'|'createdAt'>): Proposal {
  const proposal: Proposal = { ...input, id: newId(), status: 'pending', createdAt: new Date().toISOString() }
  updateData(data => ({ ...data, proposals: [...data.proposals, proposal] }))
  return proposal
}
export function resolveProposal(id: string, choice: 'approve' | 'reject'): void {
  if (cache.proposals.find(item => item.id === id)?.status !== 'pending') return
  updateData(data => applyDecision(data, id, choice))
  if (choice === 'approve') window.setTimeout(() => {
    try {
      updateData(data => completeProposal(data, id))
    } catch {
      updateData(data => ({ ...data, proposals: data.proposals.map(item => item.id === id ? { ...item, status: 'pending', error: '无法保存，请检查浏览器可用空间后重试。' } : item) }))
    }
  }, 480)
}

function openPdfs(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ailo-pdf-library', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('pdfs')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('无法访问本地资料库'))
    request.onblocked = () => reject(new Error('资料库正在被其他标签页使用'))
  })
}
export async function savePdf(id: string, file: Blob): Promise<void> {
  const db = await openPdfs()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdfs', 'readwrite')
      tx.objectStore('pdfs').put(file, id)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('无法保存 PDF'))
      tx.onerror = () => reject(tx.error ?? new Error('无法保存 PDF'))
    })
  } finally { db.close() }
}
export async function loadPdf(id: string): Promise<Blob | undefined> {
  const db = await openPdfs()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('pdfs').objectStore('pdfs').get(id)
      request.onsuccess = () => resolve(request.result as Blob | undefined)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}
export async function deleteMaterialFile(id: string): Promise<void> {
  const db = await openPdfs()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdfs', 'readwrite')
      tx.objectStore('pdfs').delete(id)
      tx.oncomplete = () => resolve()
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('无法删除本地文件'))
    })
  } finally { db.close() }
}
