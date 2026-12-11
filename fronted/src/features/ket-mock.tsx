import { Link } from 'react-router-dom'
import { KetChallengeCreate } from './ket-challenge'
import { todayKey, updateData, useData, withCoursePractice, withCourseReviewItems } from '../core/store'
import type { CourseReviewItem } from '../core/store'
import { knowledgeReviewItem, withLearningEvidence } from '../core/learning-memory'

export const ketQuestions = {
  A1: [
    { question: 'There ___ a library near my school.', options: ['is', 'are', 'am'], answer: 0, explanation: 'library 是单数，用 there is。', unit: '4', title: 'In the City' },
    { question: 'The park is ___ to the library.', options: ['next', 'between', 'under'], answer: 0, explanation: 'next to 表示“在……旁边”。', unit: '4', title: 'In the City' },
    { question: 'There ___ two cafés in this street.', options: ['is', 'are', 'am'], answer: 1, explanation: 'two cafés 是复数，用 there are。', unit: '4', title: 'In the City' },
  ],
  A2: [
    { question: 'I usually ___ online.', options: ['shop', 'am shopping', 'shops'], answer: 0, explanation: 'usually 表示习惯，这里用一般现在时。', unit: '2', title: 'Money and How to Spend It' },
    { question: 'Look! She ___ on a jacket now.', options: ['tries', 'is trying', 'try'], answer: 1, explanation: 'now 表示正在发生，用现在进行时。', unit: '2', title: 'Money and How to Spend It' },
    { question: '“I’m looking for a jacket.” 最适合用于什么场景？', options: ['向店员说明需求', '询问时间', '介绍天气'], answer: 0, explanation: 'looking for 可以用来向店员说明正在寻找的商品。', unit: '2', title: 'Money and How to Spend It' },
  ],
}

const emptyAttempt = { answers: [] as (number | null)[], index: 0, submitted: false }

export function KetMock({ level, courseId, grade }: { level: 'A1' | 'A2'; courseId: string; grade: string }) {
  const key = courseId + ':ket:' + level
  const { answers, index, submitted } = useData().ketMockAttempts?.[key] ?? emptyAttempt
  const items = ketQuestions[level]
  const current = items[index]
  const reviewLink = '?' + new URLSearchParams({ level, grade, tab: 'review' })
  const score = items.filter((item, i) => answers[i] === item.answer).length
  function changeAttempt(change: (attempt: typeof emptyAttempt) => typeof emptyAttempt) {
    updateData(data => ({
      ...data,
      ketMockAttempts: { ...data.ketMockAttempts, [key]: change(data.ketMockAttempts?.[key] ?? emptyAttempt) },
    }))
  }
  function submit() {
    updateData(data => {
      const attempt = data.ketMockAttempts?.[key] ?? emptyAttempt
      if (attempt.submitted || attempt.answers[attempt.index] == null) return data
      if (attempt.index < items.length - 1) {
        return { ...data, ketMockAttempts: { ...data.ketMockAttempts, [key]: { ...attempt, index: attempt.index + 1 } } }
      }
      if (items.some((_, i) => attempt.answers[i] == null)) return data
      const evidence = items.map((item, i) => ({
        courseId, level, knowledge: level === 'A2' ? i < 2 ? '一般现在时与现在进行时' : '购物场景表达' : i === 1 ? '地点方位表达' : 'there is / there are',
        source: 'mock' as const, question: item.question, correct: attempt.answers[i] === item.answer,
      }))
      const reviews: CourseReviewItem[] = []
      if (level === 'A2' && evidence.slice(0, 2).some(item => !item.correct)) {
        reviews.push(knowledgeReviewItem(courseId, level, grade, '一般现在时与现在进行时', false))
      }
      const unit = items[0]
      if ((level === 'A2' ? evidence.slice(2) : evidence).some(item => !item.correct)) {
        const tomorrow = new Date()
        tomorrow.setDate(tomorrow.getDate() + 1)
        const query = new URLSearchParams({ level, grade, unit: unit.unit, tab: 'review' })
        reviews.push({
          id: 'ket:' + level + ':' + unit.unit, title: 'Unit ' + unit.unit + ' · ' + unit.title,
          href: '/courses/' + encodeURIComponent(courseId) + '?' + query, dueDate: todayKey(tomorrow), interval: 1,
        })
      }
      const updated = withCoursePractice(withCourseReviewItems(withLearningEvidence(data, evidence), courseId, reviews), courseId)
      return { ...updated, ketMockAttempts: { ...updated.ketMockAttempts, [key]: { ...attempt, submitted: true } } }
    })
  }
  return <section className="card resource-card-pad">
    <h2>{level} 单元模拟测试</h2>
    <p className="muted">样卷覆盖已接入课堂的{level === 'A1' ? '城市生活' : '购物'}单元。</p>
    {submitted ? <>
      <p role="status">答对 {score}/{items.length} 题</p>
      {items.map((item, i) => <div key={item.question}>
        <p className="mock-test-question" data-result={answers[i] === item.answer ? 'correct' : 'incorrect'}>{i + 1}. {item.question} · {answers[i] === item.answer ? '答对' : '答错'}</p>
        <p>{item.explanation}</p>
      </div>)}
      <div className="resource-actions">
        <Link className="btn primary" to={reviewLink}>查看待复习</Link>
        <button className="btn" onClick={() => changeAttempt(() => emptyAttempt)}>再做一次</button>
        <KetChallengeCreate level={level} answers={answers.filter(answer => answer !== null)} />
      </div>
    </> : <>
      <p>第 {index + 1} 题 / 共 {items.length} 题</p>
      <fieldset><legend className="mock-test-question">{index + 1}. {current.question}</legend>
        <div className="mock-test-options">{current.options.map((option, i) => <label className="vertex-option" key={option}>
          <input type="radio" name="ket-answer" checked={answers[index] === i} onChange={() => changeAttempt(attempt => {
            if (attempt.submitted) return attempt
            const next = [...attempt.answers]
            next[attempt.index] = i
            return { ...attempt, answers: next }
          })} /> {option}
        </label>)}</div>
      </fieldset>
      <div className="resource-actions"><button className="btn" disabled={!index} onClick={() => changeAttempt(attempt => ({ ...attempt, index: Math.max(0, attempt.index - 1) }))}>上一题</button><button className="btn primary" disabled={answers[index] == null} onClick={submit}>{index === items.length - 1 ? '交卷' : '下一题'}</button></div>
    </>}
  </section>
}
