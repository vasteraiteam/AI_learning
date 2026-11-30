import { useCallback, useEffect, useRef, useState } from 'react'
import { getLocale } from '../core/i18n'
import { useLiveRefresh } from '../core/use-live-refresh'
import { ParentTextbooks } from './textbooks'
import { FamilyCommunication, FamilyLearningReport, FamilyPreferences, FamilySubscription } from './family-workspace'

type Relationship = { id: string; studentId?: string; studentName?: string; parentName?: string; status: 'pending' | 'active'; shareFeedback: number }
type Progress = { id: string; title: string; classroomName: string; status: 'not_submitted' | 'submitted' | 'feedback_published'; feedback: string | null; dueAt: string | null; createdAt: string; feedbackAt: string | null }
type Goal = { id: string; studentId?: string; studentName?: string; parentName?: string; title: string; description: string; targetDate: string | null; status: 'proposed' | 'active' | 'declined' | 'completed' }
import { Link } from 'react-router-dom'

type Props = { page?: 'learning' | 'goals' | 'settings'; accountId: string; role: 'student' | 'parent'; label: (zh: string, en: string) => string; api: <T>(path: string, body?: unknown) => Promise<T> }

export function GuardianPanel({ accountId, role, label, api, page = 'learning' }: Props) {
  const [relationships, setRelationships] = useState<Relationship[]>([])
  const [email, setEmail] = useState('')
  const [shareFeedback, setShareFeedback] = useState(false)
  const [selected, setSelected] = useState('')
  const [snapshot, setSnapshot] = useState<{ studentId: string; rows: Progress[]; updatedAt: Date }>()
  const [goals, setGoals] = useState<Goal[]>([])
  const [goalTitle, setGoalTitle] = useState('')
  const [goalDescription, setGoalDescription] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef(0)
  const readKey = 'ailo.guardian.read.' + accountId
  const [readItems, setReadItems] = useState<string[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(readKey) || '[]')
      return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
    } catch { return [] }
  })

  const activeStudents = relationships.filter(row => row.status === 'active')
  const progress = snapshot?.studentId === selected ? snapshot.rows : []
  const load = useCallback(async () => {
    const version = ++request.current
    const [rows, goalRows] = await Promise.all([
      api<Relationship[]>('/guardian-relationships'),
      api<Goal[]>('/guardian-goals'),
    ])
    if (version !== request.current) return
    setRelationships(rows)
    setGoals(goalRows)
    if (role === 'parent') {
      const active = rows.filter(row => row.status === 'active' && row.studentId)
      const chosen = active.some(row => row.studentId === selected) ? selected : active[0]?.studentId || ''
      setSelected(chosen)
      if (!chosen) { setSnapshot(undefined); return }
      if (chosen !== selected) return
      const progressRows = await api<Progress[]>(`/students/${chosen}/assignment-progress`)
      if (version === request.current) setSnapshot({ studentId: chosen, rows: progressRows, updatedAt: new Date() })
    }
  }, [api, role, selected])

  useLiveRefresh(load, !busy)
  useEffect(() => {
    void load().catch(() => setError(label('无法加载家庭协作信息。', 'Could not load family workspace.')))
  }, [load, label])

  const run = async (fn: () => Promise<void>) => {
    setError('')
    setNotice('')
    setBusy(true)
    try { await fn() }
    catch { setError(label('操作未完成，请刷新后重试。', 'Could not complete the action. Refresh and try again.')) }
    finally { setBusy(false) }
  }
  const selectStudent = (id: string) => {
    if (id === selected) return
    request.current++
    setSelected(id)
    setGoalTitle('')
    setGoalDescription('')
    setTargetDate('')
    setError('')
    setNotice('')
  }
  const progressCounts = {
    total: progress.length,
    todo: progress.filter(row => row.status === 'not_submitted').length,
    done: progress.filter(row => row.status !== 'not_submitted').length,
  }
  const upcoming = progress.filter(item => item.dueAt && Date.parse(item.dueAt) >= Date.now()).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))
  const activityKey = (item: Progress) => JSON.stringify([selected, item.id, item.status, item.feedback ? item.feedbackAt : null])
  const markRead = (item: Progress) => {
    const next = [...readItems, activityKey(item)]
    setReadItems(next)
    try { localStorage.setItem(readKey, JSON.stringify(next)) } catch { /* Read state remains available for this visit. */ }
  }
  const studentGoals = role === 'parent' ? goals.filter(goal => goal.studentId === selected) : goals
  const selectedRelationship = activeStudents.find(row => row.studentId === selected)
  const dateLabel = (value: string) => new Intl.DateTimeFormat(getLocale(), { month: 'short', day: 'numeric', weekday: 'short' }).format(new Date(value))
  const statusLabel = (status: Progress['status']) => status === 'not_submitted' ? label('待完成', 'To do') : status === 'submitted' ? label('已提交', 'Submitted') : label('已反馈', 'Feedback')
  const goalStatus = (status: Goal['status']) => ({
    proposed: label('等待学生确认', 'Awaiting student approval'),
    active: label('进行中', 'In progress'),
    declined: label('学生暂不接受', 'Not accepted'),
    completed: label('已完成', 'Completed'),
  })[status]

  return <section id="workspace-family" className="card collab-panel guardian-panel">
    <div className="section-heading">
      <div>
        <h2>{role === 'parent' ? label('家庭学习概览', 'Family learning overview') : label('家庭协作', 'Family collaboration')}</h2>
        {role === 'parent' && <p className="muted">{label(`已授权 ${activeStudents.length} 位学生`, `${activeStudents.length} approved student${activeStudents.length === 1 ? '' : 's'}`)}</p>}
      </div>
      <button className="btn" disabled={busy} onClick={() => void run(load)}>{label('刷新数据', 'Refresh')}</button>
    </div>
    {role === 'parent' && <p className="muted">{label('这里只显示孩子授权共享的信息。', 'Only information your child approved is shown here.')}</p>}
    {error && <p className="collab-alert" role="alert">{error}</p>}
    {notice && <p className="collab-notice" role="status">{notice}</p>}

    {role === 'parent' && <>
      {page !== 'settings' && <section id="guardian-category-learning" className="guardian-category" aria-labelledby="guardian-learning-title">
        {page === 'learning' && <div className="guardian-category-heading">
          <div>
            <h3 id="guardian-learning-title">{label('学习进度', 'Learning progress')}</h3>
            <p className="muted">{label('查看任务进度、近期截止和已共享的学习资料。', 'Review assignment progress, upcoming deadlines, and shared learning materials.')}</p>
          </div>
        </div>}
        <section className="guardian-child-picker" aria-label={label('选择孩子', 'Choose a child')}>
          <h4>{label('当前查看', 'Currently viewing')}</h4>
          {activeStudents.length ? <div className="guardian-child-options">{activeStudents.map(r => <button key={r.id} className={'guardian-child-option' + (selected === r.studentId ? ' selected' : '')} aria-pressed={selected === r.studentId} onClick={() => selectStudent(r.studentId!)}><strong>{r.studentName}</strong><span>{selected === r.studentId ? label('正在查看', 'Viewing') : label('查看学习情况', 'View learning')}</span></button>)}</div>
            : <div className="guardian-empty-state"><p className="muted">{label('还没有已授权的孩子。请到“授权与设置”添加孩子，并等待对方确认。', 'No approved child yet. Add a child in “Access and settings” and wait for approval.')}</p><Link to="/parent/settings" className="btn soft">{label('前往授权与设置', 'Go to access and settings')}</Link></div>}
        </section>

        {page === 'learning' && selected && <div className="guardian-category-content">
          <div className="guardian-progress-heading">
            <div><h4>{label('任务进度', 'Assignment progress')}</h4><p className="muted">{snapshot?.studentId === selected ? <>{label('数据更新于', 'Updated')} {snapshot.updatedAt.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })}</> : label('正在同步班级任务…', 'Syncing classroom assignments…')}</p></div>
            <div className="guardian-metrics"><div><strong>{progressCounts.todo}</strong><span>{label('待完成', 'To do')}</span></div><div><strong>{progressCounts.done}</strong><span>{label('已提交', 'Submitted')}</span></div><div><strong>{progressCounts.total}</strong><span>{label('全部任务', 'All tasks')}</span></div></div>
          </div>
          <div className="guardian-schedule" aria-label={label('近期截止日', 'Upcoming deadlines')}>
            <div className="section-heading"><h4>{label('接下来要完成', 'Coming up')}</h4></div>
            {upcoming.length ? upcoming.slice(0, 3).map(item => <article key={item.id} className="guardian-calendar-row"><time dateTime={item.dueAt!}>{dateLabel(item.dueAt!)}</time><span><strong>{item.title}</strong><small>{item.classroomName}</small></span><span className={'guardian-task-status ' + item.status}>{statusLabel(item.status)}</span></article>) : <p className="muted">{label('目前没有近期截止的任务。', 'No upcoming assignments.')}</p>}
          </div>
          <details className="guardian-secondary"><summary>{label('查看已确认教材', 'View confirmed textbooks')}</summary><ParentTextbooks key={selected} studentId={selected} /></details>
          {selectedRelationship && <details className="guardian-secondary"><summary>{label('查看近 7 日周报', 'View 7-day report')}</summary><FamilyLearningReport key={selectedRelationship.id} relationshipId={selectedRelationship.id} api={api} label={label} /></details>}
          <details className="guardian-secondary">
            <summary>{label('查看全部任务和教师反馈', 'View all assignments and teacher feedback')}</summary>
            <section className="guardian-activity" aria-labelledby="guardian-activity-title"><h4 id="guardian-activity-title">{label('任务动态', 'Assignment activity')}</h4>
              {progress.length ? progress.map(item => <article key={item.id} className="guardian-task-row"><div><strong>{item.title}</strong><p className="muted">{item.classroomName}{item.dueAt ? ` · ${label('截止', 'Due')} ${dateLabel(item.dueAt)}` : ''}</p></div><span className={'guardian-task-status ' + item.status}>{statusLabel(item.status)}</span>{readItems.includes(activityKey(item)) ? <small>{label('已读', 'Read')}</small> : <button className="btn" onClick={() => markRead(item)}>{label('标为已读', 'Mark as read')}</button>}{item.feedback && <p className="guardian-feedback"><strong>{label('教师反馈', 'Teacher feedback')}：</strong>{item.feedback}</p>}</article>) : <p className="muted">{label('暂无班级任务。', 'No class assignments yet.')}</p>}
            </section>
          </details>
        </div>}
      </section>}

      {page === 'goals' && <section id="guardian-category-collaboration" className="guardian-category" aria-labelledby="guardian-collaboration-title">
        <div className="guardian-category-heading"><div><h3 id="guardian-collaboration-title">{label('共同学习目标', 'Shared learning goals')}</h3><p className="muted">{label('和孩子商量学习目标，或直接联系任课老师。', 'Agree on learning goals with your child or contact a teacher.')}</p></div></div>
        {selected ? <div className="guardian-category-content">
          <details className="guardian-secondary"><summary>{label('和孩子一起设定目标', 'Set a goal together')}</summary>
            <p className="muted">{label('孩子确认后，目标才会生效。', 'A goal becomes active only after your child approves it.')}</p>
            <form className="guardian-goal-form" onSubmit={e => { e.preventDefault(); void run(async () => { await api('/guardian-goals', { studentId: selected, title: goalTitle, description: goalDescription, targetDate: targetDate || null }); setGoalTitle(''); setGoalDescription(''); setTargetDate(''); await load(); setNotice(label('目标已发送给学生确认。', 'Goal sent to the student for approval.')) }) }}>
              <label>{label('本月挑战 / 学习目标', 'Monthly challenge / learning goal')}<input aria-label={label('目标名称', 'Goal title')} required maxLength={120} value={goalTitle} onChange={e => setGoalTitle(e.target.value)} placeholder={label('例如：完成 KET 阅读专项复习', 'e.g. Complete KET reading practice')} /></label>
              <label>{label('说明（选填）', 'Details (optional)')}<textarea aria-label={label('目标说明', 'Goal details')} maxLength={1000} value={goalDescription} onChange={e => setGoalDescription(e.target.value)} /></label>
              <label>{label('目标日期（选填）', 'Target date (optional)')}<input aria-label={label('目标日期', 'Target date')} type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} /></label>
              <button className="btn primary" disabled={busy}>{label('发送给学生确认', 'Send for student approval')}</button>
            </form>
            {studentGoals.length ? <div className="guardian-goal-list">{studentGoals.map(goal => <article key={goal.id} className="guardian-goal-row"><div><strong>{goal.title}</strong><p>{goal.description || label('暂无补充说明。', 'No extra details.')}</p><small>{goal.parentName || goal.studentName}{goal.targetDate ? ` · ${dateLabel(goal.targetDate)}` : ''}</small></div><span className={'guardian-task-status goal-' + goal.status}>{goalStatus(goal.status)}</span></article>)}</div> : <p className="muted">{label('还没有共同目标。发送后，学生可以在家庭协作中确认或拒绝。', 'No shared goals yet. The student can approve or decline a proposal in family collaboration.')}</p>}
          </details>
          <FamilyCommunication api={api} role="parent" label={label} embedded />
        </div> : <p className="muted">{label('授权孩子后，就可以设定共同目标或联系老师。', 'After approving a child, you can set shared goals or contact a teacher.')}</p>}
      </section>}

      {page === 'settings' && <section id="guardian-category-settings" className="guardian-category" aria-labelledby="guardian-settings-title">
        <div className="guardian-category-heading"><div><h3 id="guardian-settings-title">{label('家庭授权', 'Family access')}</h3><p className="muted">{label('添加孩子、管理共享范围和查看家庭方案。', 'Add a child, manage shared access, and view the family plan.')}</p></div></div>
        <div className="guardian-category-content">
          <details className="guardian-secondary"><summary>{label('添加孩子', 'Add a child')}</summary>
            <p className="muted">{label('输入孩子的协作账号邮箱。孩子确认后，你才能查看学习信息。', 'Enter your child’s collaboration account email. You can view learning information after they approve.')}</p>
            <form className="guardian-bind-form" onSubmit={e => { e.preventDefault(); void run(async () => { await api('/guardian-relationships', { studentEmail: email }); setEmail(''); await load(); setNotice(label('请求已发送，等待孩子确认。', 'Request sent. Waiting for your child to approve.')) }) }}>
              <label>{label('孩子账号邮箱', 'Child account email')}<input aria-label={label('学生账号邮箱', 'Student account email')} type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder={label('输入孩子的协作账号邮箱', 'Enter your child’s account email')} /></label>
              <button className="btn primary" disabled={busy}>{label('发送授权请求', 'Send approval request')}</button>
            </form>
          </details>
          {activeStudents.length > 0 && <details className="guardian-secondary"><summary>{label('管理授权和隐私', 'Manage access and privacy')}</summary>
            {activeStudents.map(r => <div key={r.id} className="guardian-access-card">
              <div className="guardian-access-row"><div><strong>{r.studentName}</strong><p className="muted">{r.shareFeedback ? label('已授权共享教师反馈', 'Teacher feedback sharing is approved') : label('只共享任务进度', 'Only assignment progress is shared')}</p></div><button className="btn" disabled={busy} onClick={() => void run(async () => { await api(`/guardian-relationships/${r.id}/revoke`, {}); request.current++; setSnapshot(undefined); await load(); setNotice(label('授权已撤销。', 'Access revoked.')) })}>{label('撤销授权', 'Revoke access')}</button></div>
              <FamilyPreferences key={r.id} relationshipId={r.id} role="parent" api={api} label={label} />
            </div>)}
          </details>}
          <FamilySubscription api={api} label={label} embedded />
        </div>
      </section>}
    </>}

    {role === 'student' && relationships.length === 0 && <p className="muted">{label('暂无家长授权请求。', 'No family permission requests.')}</p>}
    {role === 'student' && relationships.map(r => <div key={r.id} className="guardian-row"><div><strong>{r.parentName}</strong><p className="muted">{r.status === 'pending' ? label('等待你的确认', 'Awaiting your approval') : r.shareFeedback ? label('已共享任务进度和教师反馈', 'Progress and teacher feedback shared') : label('已共享任务进度', 'Assignment progress shared')}</p></div>
      {r.status === 'pending' && <><label className="guardian-check"><input type="checkbox" checked={shareFeedback} onChange={e => setShareFeedback(e.target.checked)} />{label('同时共享已发布的教师反馈', 'Also share published teacher feedback')}</label><button className="btn primary" disabled={busy} onClick={() => void run(async () => { await api(`/guardian-relationships/${r.id}/confirm`, { shareFeedback }); setShareFeedback(false); await load(); setNotice(label('已确认授权。', 'Permission approved.')) })}>{label('确认授权', 'Approve')}</button></>}
      <button className="btn" disabled={busy} onClick={() => void run(async () => { await api(`/guardian-relationships/${r.id}/revoke`, {}); request.current++; setSnapshot(undefined); await load(); setNotice(label(r.status === 'pending' ? '已拒绝授权请求。' : '绑定已撤销。', r.status === 'pending' ? 'Request declined.' : 'Connection revoked.')) })}>{r.status === 'pending' ? label('拒绝请求', 'Decline') : label('撤销绑定', 'Revoke connection')}</button>
      {r.status === 'active' && <FamilyPreferences relationshipId={r.id} role="student" api={api} label={label} />}
    </div>)}

    {role === 'student' && <div className="guardian-goal-section student-goal-review"><div className="section-heading"><div><h3>{label('家长提出的学习目标', 'Goals proposed by your parent')}</h3><p className="muted">{label('你可以确认或拒绝；确认后才会成为共同目标。', 'You choose whether to accept a proposal. Accepted goals become shared goals.')}</p></div></div>{studentGoals.length ? <div className="guardian-goal-list">{studentGoals.map(goal => <article key={goal.id} className="guardian-goal-row"><div><strong>{goal.title}</strong><p>{goal.description || label('暂无补充说明。', 'No extra details.')}</p><small>{goal.parentName}{goal.targetDate ? ` · ${dateLabel(goal.targetDate)}` : ''}</small></div><span className={'guardian-task-status goal-' + goal.status}>{goalStatus(goal.status)}</span>{goal.status === 'proposed' && <div className="guardian-goal-actions"><button className="btn primary" disabled={busy} onClick={() => void run(async () => { await api(`/guardian-goals/${goal.id}/decision`, { decision: 'accept' }); await load(); setNotice(label('已确认目标。', 'Goal accepted.')) })}>{label('确认目标', 'Accept goal')}</button><button className="btn" disabled={busy} onClick={() => void run(async () => { await api(`/guardian-goals/${goal.id}/decision`, { decision: 'decline' }); await load(); setNotice(label('已拒绝此目标。', 'Goal declined.')) })}>{label('暂不接受', 'Decline')}</button></div>}{goal.status === 'active' && <button className="btn soft" disabled={busy} onClick={() => void run(async () => { await api(`/guardian-goals/${goal.id}/decision`, { decision: 'complete' }); await load(); setNotice(label('目标已标记完成。', 'Goal marked complete.')) })}>{label('标记完成', 'Mark complete')}</button>}</article>)}</div> : <p className="muted">{label('目前没有家长提出的目标。', 'No goals from your parent yet.')}</p>}</div>}
  </section>
}
