import { useCallback, useEffect, useState } from 'react'
import { useLiveRefresh } from '../core/use-live-refresh'

type Api = <T>(path: string, body?: unknown) => Promise<T>
type Label = (zh: string, en: string) => string
type Props = { api: Api; label: Label; role: 'parent' | 'teacher' | 'student'; embedded?: boolean }
type Report = { from: string; to: string; assigned: number; submitted: number; hasAssignments: boolean; overdue: { id: string; title: string; classroomName: string; dueAt: string }[] }
type Contact = { relationshipId: string; classroomId: string; classroomName: string; studentName: string; parentName: string; teacherName: string }
type Message = { id: string; author: string; message: string; createdAt: string; report: (Pick<Report, 'from' | 'to' | 'assigned' | 'submitted'> & { overdueCount: number }) | null }
type Preferences = { reminder: number | null; growthSummary: string; shareFeedback: boolean }
type Trial = { status: 'available' | 'trial' | 'cancelled' | 'expired'; endsAt: string | null }
const date = (value: string) => new Date(value).toLocaleDateString()
const threadPath = (c: Contact) => '/family/messages/' + c.relationshipId + '/' + c.classroomId

export function FamilyCommunication({ api, label, role, embedded = false }: Props) {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [chosen, choose] = useState('')
  const [error, setError] = useState(false)
  const load = useCallback(async () => {
    try { setContacts(await api<Contact[]>('/family/contacts')); setError(false) }
    catch { setError(true) }
  }, [api])
  useEffect(() => { void load() }, [load])
  useLiveRefresh(load)
  const contact = contacts.find(c => threadPath(c) === chosen)
  return <details id="family-communication" className={'family-tools family-communication' + (embedded ? ' family-tools-embedded' : ' card collab-panel')}><summary>{label('联系老师', 'Contact the teacher')}</summary>
    <div className="family-communication-body">
    {error && <p role="alert">{label('暂时无法加载联系人。', 'Could not load contacts.')}</p>}
    {contacts.length ? <label>{label('班级会话', 'Class conversation')}<select value={contact ? chosen : ''} onChange={e => choose(e.target.value)}>
      <option value="">{label('请选择会话', 'Select a conversation')}</option>
      {contacts.map(c => <option key={threadPath(c)} value={threadPath(c)}>{c.studentName} · {c.classroomName} · {role === 'parent' ? c.teacherName : c.parentName}</option>)}
    </select></label> : !error && <p className="muted">{label('暂无可用的班级会话。', 'No class conversations available.')}</p>}
    {contact && <Conversation key={chosen} api={api} label={label} role={role} path={chosen} />}
    </div>
  </details>
}

function Conversation({ api, label, role, path }: Props & { path: string }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [includeReport, setIncludeReport] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const load = useCallback(async () => {
    try { setMessages(await api<Message[]>(path)); setError(false) }
    catch { setMessages([]); setError(true) }
  }, [api, path])
  useEffect(() => { void load() }, [load])
  useLiveRefresh(load, !busy)
  return <div className="family-thread">
    {error && <p role="alert">{label('无法同步会话，请重试。', 'Could not sync the conversation. Try again.')}</p>}
    {!messages.length && !error && <p className="muted">{label('暂无消息。', 'No messages yet.')}</p>}
    <ol>{messages.map(row => <li key={row.id}><strong>{row.author}</strong> · <time dateTime={row.createdAt}>{date(row.createdAt)}</time><p>{row.message}</p>
      {row.report && <p className="muted">{label('班级摘要', 'Class summary')} · {date(row.report.from)} – {date(row.report.to)} · {label('新发布', 'Assigned')} {row.report.assigned} · {label('已提交', 'Submitted')} {row.report.submitted} · {label('当前逾期', 'Currently overdue')} {row.report.overdueCount}</p>}</li>)}</ol>
    {role !== 'student' && <form onSubmit={e => { e.preventDefault(); setBusy(true); void api<Message[]>(path, { message: draft, includeReport }).then(rows => { setMessages(rows); setDraft(''); setIncludeReport(false); setError(false) }).catch(() => setError(true)).finally(() => setBusy(false)) }}>
      <label>{label('消息内容', 'Message')}<textarea required maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)} /></label>
      {role === 'parent' && <label className="guardian-check"><input type="checkbox" checked={includeReport} onChange={e => setIncludeReport(e.target.checked)} />{label('同意附上本班近 7 日发布数、提交数和当前逾期数', 'Share this class’s 7-day assignment and submission counts and current overdue count')}</label>}
      <button className="btn primary" disabled={busy || !draft.trim()}>{label('发送消息', 'Send message')}</button>
    </form>}
  </div>
}

export function FamilyLearningReport({ api, label, relationshipId }: Pick<Props, 'api' | 'label'> & { relationshipId: string }) {
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState(false)
  const load = useCallback(async () => {
    try { setReport(await api<Report>('/family/relationships/' + relationshipId + '/report')); setError(false) }
    catch { setReport(undefined); setError(true) }
  }, [api, relationshipId])
  useEffect(() => { void load() }, [load])
  useLiveRefresh(load)
  return <section className="family-tools"><h3>{label('近 7 日学习周报', '7-day learning report')}</h3>
    {error ? <p role="alert">{label('暂时无法加载周报。', 'Could not load the report.')}</p> : report ? <>
      <p className="muted">{date(report.from)} – {date(report.to)} · {label('授权班级任务', 'Approved class assignments')}</p>
      {report.hasAssignments ? <p>{label('新发布', 'Assigned')} {report.assigned} · {label('已提交', 'Submitted')} {report.submitted}</p> : <p className="muted">{label('暂无班级任务数据。', 'No class assignment data yet.')}</p>}
      {report.hasAssignments && <><h4>{label('待关注：已过截止时间且尚未提交', 'Needs attention: past deadline and unsubmitted')}</h4>
        {report.overdue.length ? <ul>{report.overdue.map(row => <li key={row.id}>{row.title} · {row.classroomName} · <time dateTime={row.dueAt}>{date(row.dueAt)}</time></li>)}</ul> : <p className="muted">{label('当前无逾期未提交任务。', 'No overdue unsubmitted assignments.')}</p>}</>}
    </> : <p role="status">{label('正在加载…', 'Loading…')}</p>}
  </section>
}

export function FamilyPreferences({ api, label, role, relationshipId }: Omit<Props, 'role'> & { role: 'parent' | 'student'; relationshipId: string }) {
  const path = '/family/relationships/' + relationshipId + '/preferences'
  const [saved, setSaved] = useState<Preferences>()
  const [minutes, setMinutes] = useState('')
  const [summary, setSummary] = useState('')
  const [feedback, setFeedback] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const load = useCallback(async () => {
    try { setSaved(await api<Preferences>(path)) }
    catch { setSaved(undefined); setStatus('error') }
  }, [api, path])
  useEffect(() => { void load() }, [load])
  useLiveRefresh(load, !busy)
  return <details className="family-tools" onToggle={e => { if (e.currentTarget.open && saved) { setMinutes(saved.reminder?.toString() ?? ''); setSummary(saved.growthSummary); setFeedback(saved.shareFeedback) } }}>
    <summary>{label('家庭权限与提醒', 'Family permissions and reminders')}</summary>
    {status && <p role={status === 'error' ? 'alert' : 'status'}>{status === 'error' ? label('设置未能同步。', 'Could not sync settings.') : label('设置已保存。', 'Settings saved.')}</p>}
    {saved && <form onSubmit={e => {
      e.preventDefault(); setBusy(true); setStatus('')
      void api<Preferences>(path, role === 'parent' ? { reminder: minutes ? Number(minutes) : null } : { shareFeedback: feedback, growthSummary: summary })
        .then(value => { setSaved(value); setStatus('ok') }).catch(() => setStatus('error')).finally(() => setBusy(false))
    }}>
      {role === 'parent' ? <>
        <label>{label('本次使用时长提醒（分钟，留空关闭）', 'Session reminder in minutes (blank to disable)')}<input type="number" min={5} max={180} value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
        <p>{label('教师反馈', 'Teacher feedback')}：{saved.shareFeedback ? label('学生已授权', 'Approved by student') : label('未授权', 'Not approved')}</p>
        <p>{label('学生共享的成长摘要', 'Growth summary shared by student')}：{saved.growthSummary || label('暂无', 'None')}</p>
      </> : <>
        <p>{label('家长设置的使用提醒', 'Session reminder requested by your parent')}：{saved.reminder ?? label('未启用', 'Off')}{saved.reminder && label(' 分钟', ' min')}</p>
        <label className="guardian-check"><input type="checkbox" checked={feedback} onChange={e => setFeedback(e.target.checked)} />{label('共享教师反馈', 'Share teacher feedback')}</label>
        <label>{label('向此家长共享的成长摘要（留空撤回）', 'Growth summary for this parent (blank to withdraw)')}<textarea maxLength={1000} value={summary} onChange={e => setSummary(e.target.value)} /></label>
      </>}
      <button className="btn" disabled={busy}>{label('保存设置', 'Save settings')}</button>
    </form>}
  </details>
}

export function FamilySubscription({ api, label, embedded = false }: Pick<Props, 'api' | 'label'> & { embedded?: boolean }) {
  const [trial, setTrial] = useState<Trial>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const path = '/family/subscription'
  useEffect(() => { void api<Trial>(path).then(setTrial).catch(() => setError(true)) }, [api])
  const update = (action: 'start' | 'cancel') => {
    setBusy(true); setError(false)
    void api<Trial>(path, { action }).then(setTrial).catch(() => setError(true)).finally(() => setBusy(false))
  }
  return <details id="family-subscription" className={'family-tools family-subscription' + (embedded ? ' family-tools-embedded' : ' card collab-panel')}><summary>{label('家庭方案与试用', 'Family plan and trial')}</summary>
    <div className="family-subscription-body">
    <p>{label('家庭功能开放预览 · 14 天免费试用 · 无自动续费', 'Family features preview · 14-day free trial · no automatic renewal')}</p>
    {error && <p role="alert">{label('暂时无法同步试用状态。', 'Could not sync trial status.')}</p>}
    {trial?.status === 'available' && <button className="btn primary" disabled={busy} onClick={() => update('start')}>{label('开启免费试用', 'Start free trial')}</button>}
    {trial?.status === 'trial' && <><p role="status">{label('试用中，截止于', 'Trial ends')} {date(trial.endsAt!)}</p><button className="btn" disabled={busy} onClick={() => update('cancel')}>{label('取消试用', 'Cancel trial')}</button></>}
    {trial?.status === 'cancelled' && <p role="status">{label('试用已取消', 'Trial cancelled')}</p>}
    {trial?.status === 'expired' && <p role="status">{label('试用已结束', 'Trial ended')}</p>}
    </div>
  </details>
}
