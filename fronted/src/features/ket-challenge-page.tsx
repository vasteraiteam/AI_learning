import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { challengeApi } from './ket-challenge'
import { ketQuestions } from './ket-mock'

type Invitation = { level: 'A1' | 'A2'; ownerName: string; ownerScore: number; completed: boolean; isOwner: boolean; recipientScore: number | null }

export function KetChallengePage() {
  const { id = '' } = useParams()
  const [invitation, setInvitation] = useState<Invitation>()
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState<number[]>([])
  const [index, setIndex] = useState(0)
  const [result, setResult] = useState<{ score: number; ownerScore: number }>()
  const [busy, setBusy] = useState(false)
  const token = sessionStorage.getItem('ailo.collaboration.token')
  useEffect(() => {
    if (!token) return
    let active = true
    void challengeApi<Invitation>('/' + encodeURIComponent(id)).then(value => { if (active) setInvitation(value) }).catch(err => { if (active) setError((err as Error).message) })
    return () => { active = false }
  }, [id, token])
  async function submit() {
    if (!invitation || answers[index] === undefined) return
    if (index < ketQuestions[invitation.level].length - 1) { setIndex(index + 1); return }
    setBusy(true); setError('')
    try { setResult(await challengeApi('/' + encodeURIComponent(id), { answers })) }
    catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }
  if (!token) return <main className="page"><h1>KET 同学挑战</h1><p>登录学生账号后可以参加挑战，提交得分会分享给邀请人。</p><Link className="btn primary" to="/login" state={{ workspace: '/ket-challenge/' + id }}>登录学生账号</Link></main>
  if (!invitation) return <main className="page"><p role="status">{error || '正在加载挑战…'}</p></main>
  const current = ketQuestions[invitation.level][index]
  return <main className="page">
    <section className="card resource-card-pad">
      <h1>KET {invitation.level} · 同学挑战</h1>
      <p>{invitation.ownerName} 邀请你完成这套 3 题样卷。提交后双方可看到得分。</p>
      {result ? <><p role="status">你答对 {result.score}/3 题 · {invitation.ownerName} 答对 {result.ownerScore}/3 题</p>
        {ketQuestions[invitation.level].map((item, i) => <div key={item.question}>
          <p className="mock-test-question" data-result={answers[i] === item.answer ? 'correct' : 'incorrect'}>{i + 1}. {item.question} · {answers[i] === item.answer ? '答对' : '答错'}</p>
          <p>{item.explanation}</p>
        </div>)}</>
        : invitation.isOwner ? <p>这是你发起的挑战，请把邀请链接发给同学。</p>
        : invitation.completed ? <p>挑战已完成。你答对 {invitation.recipientScore}/3 题 · {invitation.ownerName} 答对 {invitation.ownerScore}/3 题</p>
        : <>
          <p>第 {index + 1} 题 / 共 3 题</p>
          <fieldset><legend className="mock-test-question">{index + 1}. {current.question}</legend>
            <div className="mock-test-options">{current.options.map((option, i) => <label className="vertex-option" key={option}>
              <input type="radio" name="challenge-answer" checked={answers[index] === i} onChange={() => setAnswers(previous => { const next = [...previous]; next[index] = i; return next })} /> {option}
            </label>)}</div>
          </fieldset>
          <div className="resource-actions"><button className="btn" disabled={!index || busy} onClick={() => setIndex(index - 1)}>上一题</button>
            <button className="btn primary" disabled={answers[index] === undefined || busy} onClick={() => void submit()}>{index === 2 ? '交卷并分享得分' : '下一题'}</button></div>
        </>}
      {error && <p role="alert">{error}</p>}
      <Link to="/courses">返回课程</Link>
    </section>
  </main>
}
