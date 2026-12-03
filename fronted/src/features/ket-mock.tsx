import { useState } from 'react'
import { KetChallengeCreate } from './ket-challenge'
import { recordCoursePractice, setCourseReviewItems } from '../core/store'
import { addLearningEvidence, scheduleKnowledgeReview } from '../core/learning-memory'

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

export function KetMock({ level, courseId, grade }: { level: 'A1' | 'A2'; courseId: string; grade: string }) {
  const [answers, setAnswers] = useState<number[]>([])
  const [index, setIndex] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const items = ketQuestions[level]
  const current = items[index]
  const score = items.filter((item, i) => answers[i] === item.answer).length
  function submit() {
    if (answers[index] === undefined) return
    if (index < items.length - 1) { setIndex(index + 1); return }
    const wrong = items.filter((item, i) => answers[i] !== item.answer)
    addLearningEvidence(items.map((item, i) => ({ courseId, level, knowledge: level === 'A2' ? i < 2 ? '一般现在时与现在进行时' : '购物场景表达' : i === 1 ? '地点方位表达' : 'there is / there are', source: 'mock' as const, question: item.question, correct: answers[i] === item.answer })))
    if (level === 'A2') {
      if (answers[0] !== items[0].answer || answers[1] !== items[1].answer) scheduleKnowledgeReview(courseId, level, grade, '一般现在时与现在进行时', false)
    }
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    for (const item of level === 'A2' ? wrong.filter(item => item === items[2]) : wrong) {
      const dueDate = [tomorrow.getFullYear(), String(tomorrow.getMonth() + 1).padStart(2, '0'), String(tomorrow.getDate()).padStart(2, '0')].join('-')
      setCourseReviewItems(courseId, [{ id: 'ket:' + level + ':' + item.unit, title: 'Unit ' + item.unit + ' · ' + item.title, href: '/courses/' + encodeURIComponent(courseId) + '?' + new URLSearchParams({ level, grade, unit: item.unit, tab: 'review' }), dueDate, interval: 1 }])
    }
    recordCoursePractice(courseId)
    setSubmitted(true)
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
      <div className="resource-actions"><button className="btn" onClick={() => { setAnswers([]); setIndex(0); setSubmitted(false) }}>再做一次</button><KetChallengeCreate level={level} answers={answers} /></div>
    </> : <>
      <p>第 {index + 1} 题 / 共 {items.length} 题</p>
      <fieldset><legend className="mock-test-question">{index + 1}. {current.question}</legend>
        <div className="mock-test-options">{current.options.map((option, i) => <label className="vertex-option" key={option}><input type="radio" name="ket-answer" checked={answers[index] === i} onChange={() => setAnswers(previous => { const next = [...previous]; next[index] = i; return next })} /> {option}</label>)}</div>
      </fieldset>
      <div className="resource-actions"><button className="btn" disabled={!index} onClick={() => setIndex(index - 1)}>上一题</button><button className="btn primary" disabled={answers[index] === undefined} onClick={submit}>{index === items.length - 1 ? '交卷' : '下一题'}</button></div>
    </>}
  </section>
}
