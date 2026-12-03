import { useLocation } from 'react-router-dom'
import { todayKey, useData } from '../core/store'
import { CourseChallengeCreate } from './ket-challenge'

export function CourseLearningStatus({ courseId }: { courseId: string }) {
  const days = new Set(useData().courseLearningDays?.[courseId])
  const date = new Date()
  const doneToday = days.has(todayKey(date))
  if (!doneToday) date.setDate(date.getDate() - 1)
  let streak = 0
  while (days.has(todayKey(date))) {
    streak++
    date.setDate(date.getDate() - 1)
  }
  return <section className="study-resume" aria-label="连续学习">
    <div>
      <strong>连续学习 {streak} 天</strong>
      <span>{doneToday ? '今日目标已达成' : '今日目标 · 完成一次练习或复习'}</span>
    </div>
  </section>
}

export function CourseChallenge({ preset }: { preset: { questions: { question: string; options: readonly string[]; answer: number }[]; answers: number[] } }) {
  const { search } = useLocation()
  return <CourseChallengeCreate subject={new URLSearchParams(search).get('subject') || '数学'} preset={preset} />
}
