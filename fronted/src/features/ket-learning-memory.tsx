import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addLearningEvidence, knowledgeEvidence, knowledgeStatus, removeLearningEvidence, scheduleKnowledgeReview } from '../core/learning-memory'
import { materialHref, todayKey, useData } from '../core/store'

export const ketTenseKnowledge = '一般现在时与现在进行时'
const reviewQuestions = [
  { question: 'She usually ___ to school.', options: ['walks', 'is walking', 'walk'], answer: 0, explanation: 'usually 表示习惯；主语 she 对应 walks。' },
  { question: 'Look! They ___ football now.', options: ['play', 'are playing', 'plays'], answer: 1, explanation: 'Look 和 now 表示正在发生；they 对应 are playing。' },
]

export function KetLearningMemory({ courseId, level, grade }: { courseId: string; level: 'A1' | 'A2'; grade: string }) {
  const data = useData()
  const items = knowledgeEvidence(data, courseId, level, ketTenseKnowledge)
  const materials = data.materials.filter(item => item.courseId === courseId)
  const relevant = level === 'A2' ? items : []
  const otherTopics = [...new Set((data.learningEvidence ?? []).filter(item => item.courseId === courseId && item.level === level && item.knowledge !== ketTenseKnowledge).map(item => item.knowledge))]
  const detailsHref = '/courses/' + encodeURIComponent(courseId) + '?' + new URLSearchParams({ level, grade, tab: 'knowledge', unit: '2' })
  return <details className="card resource-card-pad" aria-label="学习记忆">
    <summary>学习记忆与课程资料</summary>
    <p className="muted">保存在当前浏览器，可查看或删除记录。课程与挑战不会自动分享这些信息。</p>
    <p><strong>学校档案：</strong>{[data.profile.school, data.profile.grade, data.profile.curriculum].filter(Boolean).join(' · ') || '尚未填写'} <Link to="/settings">修改档案</Link></p>
    {level === 'A2' && <><p><strong>{ketTenseKnowledge}：</strong>{knowledgeStatus(relevant)} · 已有 {relevant.length} 条练习记录 <Link to={detailsHref}>查看知识点</Link></p>
      {relevant.slice(-5).reverse().map(item => <div className="resource-list-row" key={item.id}><span>{item.source === 'mock' ? '模拟测试' : item.source === 'practice' ? '课堂练习' : '巩固练习'} · {item.question} · {item.correct ? '答对' : '答错'}</span><button type="button" className="btn" onClick={() => removeLearningEvidence(item.id)}>删除记录</button></div>)}</>}
    {otherTopics.map(topic => {
      const topicItems = knowledgeEvidence(data, courseId, level, topic)
      return <div key={topic}><p><strong>{topic}：</strong>{knowledgeStatus(topicItems)} · 已有 {topicItems.length} 条练习记录</p>{topicItems.slice(-5).reverse().map(item => <div className="resource-list-row" key={item.id}><span>{item.question} · {item.correct ? '答对' : '答错'}</span><button type="button" className="btn" onClick={() => removeLearningEvidence(item.id)}>删除记录</button></div>)}</div>
    })}
    <p><strong>关联课程资料：</strong>{materials.length ? materials.map((material, index) => <span key={material.id}>{index ? '、' : ''}<Link to={materialHref(material.id, material.page)}>{material.title}</Link></span>) : '暂无关联资料'}。</p>
    <p className="muted">当前课堂使用预设样课，关联资料可供查看，尚未自动用于生成讲解。</p>
  </details>
}

export function KetTenseReview({ courseId, grade }: { courseId: string; grade: string }) {
  const data = useData()
  const [answers, setAnswers] = useState<number[]>([])
  const [submitted, setSubmitted] = useState(false)
  const previous = data.courses.find(course => course.id === courseId)?.reviewItems?.find(item => item.id === 'knowledge:A2:' + ketTenseKnowledge)
  const unavailable = previous?.dueDate && previous.dueDate > todayKey()
  const correct = reviewQuestions.filter((q, i) => answers[i] === q.answer).length
  function submit() {
    if (answers.length !== reviewQuestions.length || reviewQuestions.some((_, i) => answers[i] === undefined)) return
    addLearningEvidence(reviewQuestions.map((q, i) => ({ courseId, level: 'A2', knowledge: ketTenseKnowledge, source: 'review', question: q.question, correct: answers[i] === q.answer })))
    scheduleKnowledgeReview(courseId, 'A2', grade, ketTenseKnowledge, correct === reviewQuestions.length, previous?.interval)
    setSubmitted(true)
  }
  if (unavailable && !submitted) return <section className="card resource-card-pad"><h2>{ketTenseKnowledge} · 巩固练习</h2><p>下次复习时间：{previous.dueDate}。</p></section>
  return <section className="card resource-card-pad" aria-label="知识点巩固练习"><h2>{ketTenseKnowledge} · 巩固练习</h2><p>做两道新题，检查是否理解。</p>
    {reviewQuestions.map((q, i) => <fieldset key={q.question} disabled={submitted}><legend className="mock-test-question" data-result={submitted ? answers[i] === q.answer ? 'correct' : 'incorrect' : undefined}>{i + 1}. {q.question}</legend><div className="mock-test-options">{q.options.map((option, n) => <label className="vertex-option" key={option}><input type="radio" name={'review-' + i} checked={answers[i] === n} onChange={() => setAnswers(current => { const next = [...current]; next[i] = n; return next })} /> {option}</label>)}</div>{submitted && <p>{answers[i] === q.answer ? '答对。' : '答错。'}{q.explanation}</p>}</fieldset>)}
    {submitted ? <p role="status">答对 {correct}/{reviewQuestions.length} 题。{correct === reviewQuestions.length ? '已安排下次复习。' : '已安排明天继续复习。'}</p> : <button type="button" className="btn primary" disabled={reviewQuestions.some((_, i) => answers[i] === undefined)} onClick={submit}>提交并安排复习</button>}
  </section>
}
