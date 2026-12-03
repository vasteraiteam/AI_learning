import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'

export async function challengeApi<T>(path: string, body?: unknown, kind: 'ket' | 'course' = 'ket'): Promise<T> {
  const token = sessionStorage.getItem('ailo.collaboration.token')
  if (!token) throw new Error('请先登录学生账号，才能记录挑战结果。')
  let response: Response
  try {
    response = await fetch('/api/v1/' + (kind === 'ket' ? 'ket-challenges' : 'course-challenges') + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  } catch { throw new Error('暂时无法连接挑战服务，请稍后重试。') }
  if (!response.ok) {
    if (response.status === 401) throw new Error('登录已过期，请重新登录学生账号。')
    if (response.status === 409) throw new Error('这个挑战已由同学完成。')
    if (response.status === 403) throw new Error('请使用学生账号发起挑战。')
    if (response.status === 400) throw new Error('题目或作答数据有误，请重新完成测试。')
    if (response.status === 404) throw new Error('挑战不存在或已由其他同学领取。')
    throw new Error('挑战操作失败，请稍后重试。')
  }
  return response.json() as Promise<T>
}

type Challenge = { id: string; level: string; ownerScore: number; recipientScore: number | null; recipientName: string | null; completedAt: string | null }
type CourseResult = { id: string; subject: string; ownerScore: number; recipientScore: number | null; recipientName: string | null; completedAt: string | null; total: number }

export function CourseChallengeList({ subject, supportsResults = false }: { subject: string; supportsResults?: boolean }) {
  const [items, setItems] = useState<Challenge[]>([])
  const [courseItems, setCourseItems] = useState<CourseResult[]>([])
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const refresh = useCallback(() => {
    void Promise.all([challengeApi<CourseResult[]>('', undefined, 'course'), supportsResults ? challengeApi<Challenge[]>('') : Promise.resolve([])]).then(([courses, ket]) => { setCourseItems(courses.filter(item => item.subject === subject)); setItems(ket); setError('') }).catch(err => setError((err as Error).message))
  }, [supportsResults, subject])
  useEffect(() => {
    if (!sessionStorage.getItem('ailo.collaboration.token')) return
    refresh()
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 30000)
    return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer) }
  }, [refresh, supportsResults])
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])
  return <section className="study-resume study-challenge" aria-label="我的挑战">
    <div><strong>我的挑战</strong><span>{items.length + courseItems.length ? `${items.length + courseItems.length} 项挑战 · ${[...items, ...courseItems].filter(item => item.completedAt).length} 项已完成` : '暂无挑战'}</span></div>
    <button className="btn primary" type="button" onClick={() => { setOpen(true); if (sessionStorage.getItem('ailo.collaboration.token')) refresh() }}>查看挑战</button>
    {open && <div className="study-challenge-modal" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}>
      <section className="study-challenge-dialog" role="dialog" aria-modal="true" aria-labelledby="challenge-dialog-title">
        <div className="title-row"><h2 id="challenge-dialog-title">{subject} · 我的挑战</h2><button className="icon-button" type="button" aria-label="关闭挑战弹窗" onClick={() => setOpen(false)}><X size={18} /></button></div>
        <button className="btn" type="button" onClick={refresh}>刷新</button>
        {error && <p role="status">{error}</p>}
        {!items.length && !courseItems.length && !error && <p>创建一道选择题，邀请同学一起答题。</p>}
        <CourseChallengeCreate subject={subject} onCreated={refresh} />
        {courseItems.map(item => <div className="resource-list-row" key={item.id}><div><strong>{item.subject} · 你 {item.ownerScore}/{item.total}</strong><p>{item.completedAt ? item.recipientName + ' 已完成 · ' + item.recipientScore + '/' + item.total : '等待同学完成'}</p>{!item.completedAt && <input aria-label="待完成挑战链接" readOnly value={new URL('/course-challenge/' + item.id, window.location.origin).href} onFocus={event => event.currentTarget.select()} />}</div></div>)}
        {items.map(item => <div className="resource-list-row" key={item.id}>
          <div><strong>KET {item.level} · 你 {item.ownerScore}/3</strong>
            <p>{item.completedAt ? item.recipientName + ' 已完成 · ' + item.recipientScore + '/3' : '等待同学完成'}</p>{!item.completedAt && <input aria-label="待完成 KET 挑战链接" readOnly value={new URL('/ket-challenge/' + item.id, window.location.origin).href} onFocus={event => event.currentTarget.select()} />}</div>
        </div>)}
      </section>
    </div>}
  </section>
}

export function KetChallengeCreate({ level, answers }: { level: 'A1' | 'A2'; answers: number[] }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  async function create() {
    if (!sessionStorage.getItem('ailo.collaboration.token')) {
      sessionStorage.setItem('ailo.pendingChallenge', JSON.stringify({ kind: 'ket', path: pathname + search, body: { level, answers } }))
      navigate('/login', { state: { workspace: pathname + search } })
      return
    }
    setBusy(true); setError('')
    try {
      const created = await challengeApi<{ id: string }>('', { level, answers })
      setUrl(new URL('/ket-challenge/' + created.id, window.location.origin).href)
    } catch (err) {
      if ((err as Error).message.includes('登录已过期')) sessionStorage.setItem('ailo.pendingChallenge', JSON.stringify({ kind: 'ket', path: pathname + search, body: { level, answers } }))
      setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <div>
    {!url && <button type="button" className="btn" disabled={busy} onClick={() => void create()}>挑战同学</button>}
    {error && <p role="alert">{error} <Link to="/login" state={{ workspace: pathname + search }}>登录</Link></p>}
    {url && <div><p>将邀请链接发给一位同学，完成后可在课程页查看双方得分。</p><LocalChallengeNotice />
      <input aria-label="挑战链接" readOnly value={url} onFocus={event => event.currentTarget.select()} />
      <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true)).catch(() => setCopied(false))}>{copied ? '已复制' : '复制链接'}</button>
    </div>}
  </div>
}

function LocalChallengeNotice() {
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
    ? <p role="status">当前是本机预览链接，只能在这台电脑上打开；要邀请其他设备上的同学，需要将项目部署到同学可访问的地址。</p>
    : null
}

export function PendingChallenge() {
  const { pathname, search } = useLocation()
  const started = useRef(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const pending = useRef(sessionStorage.getItem('ailo.pendingChallenge'))
  useEffect(() => {
    if (started.current || !pending.current || !sessionStorage.getItem('ailo.collaboration.token')) return
    let draft: { kind: 'ket' | 'course'; path: string; body: unknown }
    try { draft = JSON.parse(pending.current) } catch { sessionStorage.removeItem('ailo.pendingChallenge'); return }
    if (draft.path !== pathname + search || !['ket', 'course'].includes(draft.kind)) return
    started.current = true
    setLoading(true)
    void challengeApi<{ id: string }>('', draft.body, draft.kind).then(created => {
      sessionStorage.removeItem('ailo.pendingChallenge')
      setUrl(new URL('/' + draft.kind + '-challenge/' + created.id, window.location.origin).href)
    }).catch(err => setError((err as Error).message)).finally(() => setLoading(false))
  }, [pathname, search])
  if (!url && !error && !loading) return null
  return <section className="card resource-card-pad" aria-label="继续发起挑战"><h2>挑战同学</h2>
    {loading && <p role="status">正在生成挑战链接…</p>}
    {error && <p role="alert">{error} 请返回测试结果重试。</p>}
    {url && <><p>挑战已创建，请复制链接发送给同学。</p><LocalChallengeNotice /><input aria-label="挑战链接" readOnly value={url} onFocus={event => event.currentTarget.select()} /><button className="btn" type="button" onClick={() => void navigator.clipboard.writeText(url).catch(() => undefined)}>复制链接</button></>}
  </section>
}

type CourseQuestion = { question: string; options: readonly string[]; answer: number }
export function CourseChallengeCreate({ subject, onCreated, preset }: { subject: string; onCreated?: () => void; preset?: { questions: CourseQuestion[]; answers: number[] } }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', '', ''])
  const [answer, setAnswer] = useState<number>()
  const [ownAnswer, setOwnAnswer] = useState<number>()
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  async function create() {
    if (!preset && (answer === undefined || ownAnswer === undefined)) return
    const body = { subject, questions: preset?.questions ?? [{ question, options, answer }], answers: preset?.answers ?? [ownAnswer] }
    if (!sessionStorage.getItem('ailo.collaboration.token')) {
      sessionStorage.setItem('ailo.pendingChallenge', JSON.stringify({ kind: 'course', path: pathname + search, body }))
      navigate('/login', { state: { workspace: pathname + search } })
      return
    }
    setBusy(true); setError('')
    try {
      const result = await challengeApi<{ id: string }>('', body, 'course')
      setUrl(new URL('/course-challenge/' + result.id, window.location.origin).href)
      onCreated?.()
    } catch (err) {
      if ((err as Error).message.includes('登录已过期')) sessionStorage.setItem('ailo.pendingChallenge', JSON.stringify({ kind: 'course', path: pathname + search, body }))
      setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <div className="course-challenge-create">
    {!editing && !url && <button className="btn" type="button" disabled={busy} onClick={() => preset ? void create() : setEditing(true)}>{preset ? '挑战同学' : '发起挑战'}</button>}
    {editing && !url && <div>
      <p>填写一道选择题，并选出正确答案和你的答案。</p>
      <label>题目<input aria-label="挑战题目" maxLength={500} value={question} onChange={event => setQuestion(event.target.value)} /></label>
      {options.map((option, index) => <label key={index}>选项 {index + 1}<input aria-label={'挑战选项 ' + (index + 1)} maxLength={200} value={option} onChange={event => setOptions(current => current.map((value, i) => i === index ? event.target.value : value))} /></label>)}
      <label>正确答案<select aria-label="正确答案" value={answer ?? ''} onChange={event => setAnswer(event.target.value === '' ? undefined : Number(event.target.value))}><option value="">请选择</option>{options.map((_, i) => <option key={i} value={i}>选项 {i + 1}</option>)}</select></label>
      <label>我的答案<select aria-label="我的答案" value={ownAnswer ?? ''} onChange={event => setOwnAnswer(event.target.value === '' ? undefined : Number(event.target.value))}><option value="">请选择</option>{options.map((_, i) => <option key={i} value={i}>选项 {i + 1}</option>)}</select></label>
      <div className="resource-actions"><button type="button" className="btn primary" disabled={busy || !question.trim() || options.some(option => !option.trim()) || answer === undefined || ownAnswer === undefined} onClick={() => void create()}>生成邀请</button><button type="button" className="btn" onClick={() => setEditing(false)}>取消</button></div>
    </div>}
    {error && <p role="alert">{error} <Link to="/login" state={{ workspace: pathname + search }}>登录</Link></p>}
    {url && <div><p>发给一位同学，完成后可在我的挑战中查看成绩。</p><LocalChallengeNotice /><input aria-label="挑战链接" readOnly value={url} onFocus={event => event.currentTarget.select()} /><button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true)).catch(() => setCopied(false))}>{copied ? '已复制' : '复制链接'}</button></div>}
  </div>
}
