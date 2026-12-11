import { recordCoursePractice, setCourseReviewItems, todayKey, updateData, type Data } from './store'

export type LearningEvidence = {
  id: string; courseId: string; level: string; knowledge: string; source: 'mock' | 'review' | 'practice';
  question: string; correct: boolean; createdAt: string
}

export function knowledgeEvidence(data: Data, courseId: string, level: string, knowledge: string) {
  return (data.learningEvidence ?? []).filter(item => item.courseId === courseId && item.level === level && item.knowledge === knowledge)
}

export function knowledgeStatus(evidence: LearningEvidence[]) {
  const recent = evidence.slice(-3)
  if (recent.length < 2) return '练习较少'
  return recent.filter(item => item.correct).length >= 2 ? '最近表现良好' : '建议巩固'
}

export function addLearningEvidence(items: Omit<LearningEvidence, 'id' | 'createdAt'>[]) {
  updateData(data => withLearningEvidence(data, items))
}

export function withLearningEvidence(data: Data, items: Omit<LearningEvidence, 'id' | 'createdAt'>[]): Data {
  const createdAt = new Date().toISOString()
  return { ...data, learningEvidence: [...(data.learningEvidence ?? []), ...items.map(item => ({ ...item, id: crypto.randomUUID(), createdAt }))].slice(-1000) }
}

export function removeLearningEvidence(id: string) {
  updateData(data => ({ ...data, learningEvidence: (data.learningEvidence ?? []).filter(item => item.id !== id) }))
}

export function scheduleKnowledgeReview(courseId: string, level: 'A1' | 'A2', grade: string, knowledge: string, passed: boolean, previousInterval = 0) {
  setCourseReviewItems(courseId, [knowledgeReviewItem(courseId, level, grade, knowledge, passed, previousInterval)])
  recordCoursePractice(courseId)
}

export function knowledgeReviewItem(courseId: string, level: 'A1' | 'A2', grade: string, knowledge: string, passed: boolean, previousInterval = 0) {
  const interval = passed ? Math.min(14, Math.max(3, previousInterval * 2)) : 1
  const date = new Date(); date.setDate(date.getDate() + interval)
  const id = `knowledge:${level}:${knowledge}`
  const query = new URLSearchParams({ level, grade, tab: 'review', knowledge })
  return { id, title: knowledge, href: '/courses/' + encodeURIComponent(courseId) + '?' + query, dueDate: todayKey(date), interval }
}
