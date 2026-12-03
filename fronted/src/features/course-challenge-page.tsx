import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { challengeApi } from './ket-challenge'

type Invitation = { subject: string; ownerName: string; ownerScore: number; recipientScore: number | null; completed: boolean; isOwner: boolean; questions: { question: string; options: string[] }[] }
type Result = { score: number; ownerScore: number; correctAnswers: number[] }

export function CourseChallengePage() {
  const { id = '' } = useParams()
  const token = sessionStorage.getItem('ailo.collaboration.token')
  const [invitation, setInvitation] = useState<Invitation>()
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState<number[]>([])
  const [index, setIndex] = useState(0)
  const [result, setResult] = useState<Result>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!token) return
    let active = true
    void challengeApi<Invitation>('/' + encodeURIComponent(id), undefined, 'course').then(value => { if (active) setInvitation(value) }).catch(err => { if (active) setError((err as Error).message) })
    return () => { active = false }
  }, [id, token])
  async function submit() {
    if (!invitation || answers[index] === undefined) return
    if (index < invitation.questions.length - 1) { setIndex(index + 1); return }
    setBusy(true); setError('')
    try { setResult(await challengeApi<Result>('/' + encodeURIComponent(id), { answers }, 'course')) }
    catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  if (!token) return <main className="page"><h1>同学挑战</h1><p>登录学生账号后参加挑战，提交得分会分享给邀请人。</p><Link className="btn primary" to="/login" state={{ workspace: '/course-challenge/' + id }}>登录学生账号</Link></main>
  if (!invitation) return <main className="page"><p role="status">{error || '正在加载挑战…'}</p></main>
  const total = invitation.questions.length, current = invitation.questions[index]
  return <main className="page"><section className="card resource-card-pad"><h1>{invitation.subject} · 同学挑战</h1><p>{invitation.ownerName} 邀请你答题，提交后双方可看到得分。</p>
    {result ? <><p role="status">你答对 {result.score}/{total} 题 · {invitation.ownerName} 答对 {result.ownerScore}/{total} 题</p>{invitation.questions.map((item, i) => <p key={i} className="mock-test-question" data-result={answers[i] === result.correctAnswers[i] ? 'correct' : 'incorrect'}>{i + 1}. {item.question} · {answers[i] === result.correctAnswers[i] ? '答对' : '答错'}（正确答案：{item.options[result.correctAnswers[i]]}）</p>)}</>
      : invitation.isOwner ? <p>这是你发起的挑战，请把邀请链接发给同学。</p>
      : invitation.completed ? <p>挑战已完成。你答对 {invitation.recipientScore}/{total} 题 · {invitation.ownerName} 答对 {invitation.ownerScore}/{total} 题</p>
      : <><p>第 {index + 1} 题 / 共 {total} 题</p><fieldset><legend className="mock-test-question">{current.question}</legend><div className="mock-test-options">{current.options.map((option, i) => <label className="vertex-option" key={i}><input type="radio" name="course-challenge-answer" checked={answers[index] === i} onChange={() => setAnswers(previous => { const next = [...previous]; next[index] = i; return next })} /> {option}</label>)}</div></fieldset><div className="resource-actions"><button type="button" className="btn" disabled={!index || busy} onClick={() => setIndex(index - 1)}>上一题</button><button type="button" className="btn primary" disabled={answers[index] === undefined || busy} onClick={() => void submit()}>{index === total - 1 ? '交卷并分享得分' : '下一题'}</button></div></>}
    {error && <p role="alert">{error}</p>}<Link to="/courses">返回课程</Link></section></main>
}
