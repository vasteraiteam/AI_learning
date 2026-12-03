import { ClassTextbooks } from './textbooks'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { getLocale } from '../core/i18n'
import './collaboration.css'
import { GuardianPanel } from './guardian'
import { Attachments } from './attachments'
import { TeacherOverview } from './teacher-overview'
import { useLiveRefresh } from '../core/use-live-refresh'
import { StudentInbox } from './student-inbox'
import { FamilyCommunication } from './family-workspace'
import { BookOpen, ClipboardCheck, Settings2, Sparkles, Target, UserRound, Users } from 'lucide-react'
import { Brand } from '../core/ui'

const workspaceSections = {
  parent: [
    ['', '学习情况', 'Learning', BookOpen],
    ['goals', '目标与沟通', 'Goals and communication', Target],
    ['settings', '授权与设置', 'Access and settings', Settings2],
  ],
  teacher: [
    ['', '我的班级', 'My classes', Users],
    ['assignments', '班级任务', 'Assignments', BookOpen],
    ['feedback', '作业反馈', 'Review work', ClipboardCheck],
  ],
} as const

type Account = { id: string; name: string; role: 'teacher' | 'student' | 'parent' }
type Classroom = { id: string; name: string }
type Assignment = { id: string; title: string; instructions: string; dueAt: string | null }
type Submission = { id: string; studentId: string; studentName: string; text: string; submittedAt: string; feedback: string | null }
function workspacePath(role: 'teacher' | 'parent', page: string) {
  return page ? '/' + role + '/' + page : '/' + role
}

const tokenKey = 'ailo.collaboration.token'

export function Collaboration() {
  const en = getLocale().startsWith('en')
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate(), location = useLocation()
  const label = useCallback((zh: string, english: string) => en ? english : zh, [en])
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey) || '')
  const [user, setUser] = useState<Account | null>(null)
  const [restoring, setRestoring] = useState(() => Boolean(sessionStorage.getItem(tokenKey)))
  const [register, setRegister] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [name, setName] = useState('')
  const [role, setRole] = useState<'student' | 'teacher' | 'parent'>('student')
  const [classes, setClasses] = useState<Classroom[]>([]), [classId, setClassId] = useState('')
  const [assignments, setAssignments] = useState<Assignment[]>([]), [assignmentId, setAssignmentId] = useState('')
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [className, setClassName] = useState(''), [invite, setInvite] = useState(''), [newInvite, setNewInvite] = useState('')
  const [title, setTitle] = useState(''), [instructions, setInstructions] = useState(''), [answer, setAnswer] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [overviewRefresh, setOverviewRefresh] = useState(0)
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false)
  const api = useCallback(async <T,>(path: string, body?: unknown, auth = token, method = body === undefined ? 'GET' : 'POST'): Promise<T> => {
    let response: Response
    try { response = await fetch('/api/v1' + path, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }) }
    catch { throw new Error('unavailable') }
    let data: T & { error?: string }
    try { data = await response.json() as T & { error?: string } } catch { throw new Error('unavailable') }
    if (response.status === 401 && auth) { setError(getLocale().startsWith('en') ? 'Your session has expired. Please sign in again.' : '登录已过期，请重新登录。'); sessionStorage.removeItem(tokenKey); setUser(null); setToken(''); setClasses([]); setAssignments([]); setSubmissions([]); setClassId(''); setAssignmentId(''); setPassword('') }
    if (!response.ok) throw new Error(data.error || 'unknown')
    return data
  }, [token])
  const message = (code: string) => ({ unavailable: label('无法连接协作服务，请先启动本地协作服务。', 'Cannot connect to the collaboration service. Start the local service first.'), invalid_credentials: label('邮箱或密码不正确。', 'Incorrect email or password.'), account_exists: label('该邮箱已注册。', 'This email is already registered.'), invalid_input: label('请检查填写内容；密码至少需要 10 个字符。', 'Check your input; passwords must contain at least 10 characters.'), not_found: label('内容不存在或你没有访问权限。', 'The item was not found or you do not have access.'), already_submitted: label('你已经提交过这项任务。', 'You have already submitted this assignment.'), unauthorized: label('登录已过期，请重新登录。', 'Your session has expired. Please sign in again.') }[code] || label('操作未完成，请重试。', 'Something went wrong. Please try again.'))
  const run = async (operation: () => Promise<void>) => {
    setError(''); setNotice(''); setBusy(true)
    try { await operation() } catch (err) { const code = err instanceof Error ? err.message : 'unknown'; setError(code === 'classroom_in_use' ? label('这个班级已有成员、任务、教材推荐或家校消息，暂不能删除。', 'This class has members, assignments, textbook recommendations, or messages and cannot be deleted.') : message(code)); if (code === 'unauthorized') { sessionStorage.removeItem(tokenKey); setToken(''); setUser(null) } } finally { setBusy(false) }
  }
  useEffect(() => {
    if (!token) { setRestoring(false); setFeedback({}); setAnswer(''); setInvite(''); setNewInvite(''); setTitle(''); setInstructions(''); setDueAt(''); setClassName(''); return }
    let active = true
    setRestoring(true)
    api<Account>('/me').then(value => { if (active) setUser(value) }).catch((err: Error) => { if (!active) return; if (err.message === 'unauthorized') { sessionStorage.removeItem(tokenKey); setToken('') }; setError(message(err.message)) }).finally(() => { if (active) setRestoring(false) })
    return () => { active = false }
    // Locale changes remount this page through normal navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, api])
  useEffect(() => {
    if (restoring) return
    if (user) {
      const challengeDestination = location.state?.workspace
      if (user.role === 'student' && location.pathname === '/login' && typeof challengeDestination === 'string' && /^\/(?:ket|course)-challenge\/[a-f0-9]{48}$/.test(challengeDestination)) {
        navigate(challengeDestination, { replace: true })
        return
      }
      if (user.role === 'student' && location.pathname === '/login' && typeof challengeDestination === 'string' && /^\/courses\/[^/?]+(?:\?[^#]*)?$/.test(challengeDestination)) {
        navigate(challengeDestination, { replace: true })
        return
      }
      const target = user.role === 'student' ? (location.pathname === '/classroom' ? '/classroom' : '/today') : '/' + user.role
      const destination = location.pathname === '/login' ? location.state?.workspace : location.pathname
      const page = user.role !== 'student' && workspaceSections[user.role].some(([id]) => workspacePath(user.role as 'teacher' | 'parent', id) === destination) ? destination : target
      if (location.pathname !== page) navigate(page + location.search, { replace: true })
    } else if (!token && location.pathname !== '/login') navigate('/login' + location.search, { replace: true, state: { workspace: location.pathname } })
  }, [user, token, restoring, location.pathname, location.search, location.state, navigate])
  const loadClasses = useCallback(async () => setClasses(await api<Classroom[]>('/classrooms')), [api])
  const loadAssignments = useCallback(async (id: string) => setAssignments(await api<Assignment[]>(`/classrooms/${id}/assignments`)), [api])
  const loadSubmissions = useCallback(async (id: string) => setSubmissions(await api<Submission[]>(`/assignments/${id}/submissions`)), [api])
  const refreshWorkspace = useCallback(async () => {
    await loadClasses()
    if (classId) await loadAssignments(classId)
    if (assignmentId) await loadSubmissions(assignmentId)
    setOverviewRefresh(value => value + 1)
  }, [loadClasses, loadAssignments, loadSubmissions, classId, assignmentId])
  useLiveRefresh(refreshWorkspace, Boolean(user) && !busy)
  useEffect(() => { if (user) void loadClasses().catch(() => setError(label('无法加载班级。', 'Could not load classes.'))) }, [user, loadClasses, label])
  useEffect(() => { setAssignments([]); setAssignmentId(''); setNewInvite(''); if (classId) void loadAssignments(classId).catch(() => setError(label('无法加载任务。', 'Could not load assignments.'))) }, [classId, loadAssignments, label])
  useEffect(() => { setSubmissions([]); if (assignmentId) void loadSubmissions(assignmentId).catch(() => setError(label('无法加载提交记录。', 'Could not load submissions.'))) }, [assignmentId, loadSubmissions, label])
  useEffect(() => {
    const requestedClass = searchParams.get('class'), requestedAssignment = searchParams.get('assignment')
    if (user && requestedClass && classes.some(item => item.id === requestedClass) && classId !== requestedClass) setClassId(requestedClass)
    if (classId === requestedClass && requestedAssignment && assignments.some(item => item.id === requestedAssignment)) {
      setAssignmentId(requestedAssignment)
      if (user?.role !== 'teacher') setSearchParams({}, { replace: true })
    }
  }, [user, classes, classId, assignments, searchParams, setSearchParams])
  const authenticate = (event: FormEvent) => { event.preventDefault(); void run(async () => {
    if (register) await api('/register', { name, email, password, role }, '')
    const result = await api<{ token: string; account: Account }>('/login', { email, password }, '')
    sessionStorage.setItem(tokenKey, result.token); setToken(result.token); setUser(result.account); setPassword('')
  }) }
  const logout = () => { void run(async () => { await api('/logout', {}); sessionStorage.removeItem(tokenKey); setToken(''); setUser(null); setClassId(''); setClasses([]); setAssignments([]); setSubmissions([]); setAssignmentId(''); setFeedback({}); setAnswer(''); setInvite(''); setNewInvite(''); setTitle(''); setInstructions(''); setDueAt(''); setClassName(''); setEmail(''); setName(''); setRegister(false); setAccountOpen(false); navigate('/login', { replace: true, state: { workspace: location.pathname } }) }) }
  const selected = assignments.find(item => item.id === assignmentId)
  const workspaceRole = user?.role === 'parent' || user?.role === 'teacher' ? user.role : undefined
  const guestPath = location.pathname === '/login' ? location.state?.workspace : location.pathname
  const sidebarRole = workspaceRole ?? (!user && guestPath?.split('/')[1] === 'parent' ? 'parent' : !user && guestPath?.split('/')[1] === 'teacher' ? 'teacher' : undefined)
  const workspaceTitle = sidebarRole === 'parent' ? label('家长工作台', 'Parent workspace') : label('教师工作台', 'Teacher workspace')
  const accountRole = sidebarRole === 'parent' ? label('家长账号', 'Parent account') : label('教师账号', 'Teacher account')
  const currentSection = workspaceRole && (workspaceSections[workspaceRole].find(([id]) => workspacePath(workspaceRole, id) === location.pathname) ?? workspaceSections[workspaceRole][0])
  const page = currentSection?.[0]
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  const activeClass = classes.find(item => item.id === classId)
  const selectTeacherClass = (id: string) => {
    setClassId(id)
    setSearchParams(id ? { class: id } : {}, { replace: true })
  }
  const selectReview = (id: string) => {
    setAssignmentId(id)
    setSearchParams(id ? { class: classId, assignment: id } : { class: classId }, { replace: true })
  }
  const deleteClass = (classroom: Classroom) => {
    if (!window.confirm(label(`确定删除「${classroom.name}」吗？已生成的邀请码将失效。`, `Delete “${classroom.name}”? Its invitation codes will expire.`))) return
    void run(async () => {
      await api('/classrooms/' + classroom.id, undefined, token, 'DELETE')
      setClasses(items => items.filter(item => item.id !== classroom.id))
      selectTeacherClass('')
      setNotice(label('班级已删除。', 'Class deleted.'))
    })
  }
  if (restoring) return <main className="collab-page"><p role="status">{label('正在恢复登录状态…', 'Restoring your session…')}</p></main>
  return <div className={sidebarRole ? 'app-frame role-workspace' : undefined}>
    {sidebarRole && <>
      <a className="skip-link" href="#role-main">{label('跳到主要内容', 'Skip to main content')}</a>
      <aside className="sidebar role-sidebar">
        <Link to={'/' + sidebarRole} aria-label={workspaceTitle}><Brand /></Link>
        <div className="nav-caption">{workspaceTitle}</div>
        {workspaceRole && <nav aria-label={label('工作台导航', 'Workspace navigation')}>
          {workspaceSections[workspaceRole].map(([id, zh, english, Icon]) => {
            const active = page === id
            return <Link key={id} to={{ pathname: workspacePath(workspaceRole, id), search: workspaceRole === 'teacher' && classId ? new URLSearchParams({ class: classId, ...(id === 'feedback' && assignmentId ? { assignment: assignmentId } : {}) }).toString() : '' }} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
              <span>{label(zh, english)}</span>
            </Link>
          })}
        </nav>}
        <div className="local-mode account-area" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setAccountOpen(false)
        }} onKeyDown={event => {
          if (event.key === 'Escape' && accountOpen) {
            setAccountOpen(false)
            event.currentTarget.querySelector<HTMLButtonElement>('.account-trigger')?.focus()
          }
        }}>
          <button type="button" className="account-trigger" aria-label={label('账号菜单', 'Account menu')} aria-expanded={accountOpen} aria-controls={accountOpen ? 'role-account-menu' : undefined} onClick={() => setAccountOpen(!accountOpen)}>
            <span className="icon-box lilac">{user ? <UserRound size={16} /> : <Sparkles size={16} />}</span>
            <span className="account-copy"><strong>{user?.name ?? accountRole}</strong><small>{user ? accountRole : label('点击登录账号', 'Click to sign in')}</small></span>
          </button>
          {accountOpen && <div id="role-account-menu" className="card account-menu">
            <strong>{user?.name ?? accountRole}</strong>
            {user ? <button type="button" className="btn" onClick={logout} disabled={busy}>{label('退出登录', 'Sign out')}</button>
              : <button type="button" className="btn primary" onClick={() => {
                setRegister(false)
                setAccountOpen(false)
                document.getElementById('collab-login-email')?.focus()
              }}>{label('登录账号', 'Sign in')}</button>}
          </div>}
        </div>
      </aside>
    </>}
    <div className={sidebarRole ? 'app-body' : undefined}>
      {sidebarRole && <header className="topbar">
        <Link className="mobile-brand" to={'/' + sidebarRole} aria-label={workspaceTitle}><Brand /></Link>
        <div className="crumb">{label('协作空间 / ', 'Collaboration / ')}<strong>{workspaceTitle}</strong></div>
      </header>}
      <main id={sidebarRole ? 'role-main' : undefined} className={(sidebarRole ? 'page ' : '') + 'collab-page collab-role-' + (user?.role || 'guest')} tabIndex={sidebarRole ? -1 : undefined}>
        {currentSection ? <div className="title-row"><h1>{label(currentSection[1], currentSection[2])}</h1></div>
          : <header className="collab-header"><div><span className="eyebrow">VASTER AI</span><h1>{user?.role === 'student' ? label('班级作业与授权', 'Class assignments and permissions') : label('欢迎登录', 'Welcome back')}</h1><p className="muted">{label('教师发布任务，学生提交并查看反馈。', 'Teachers share assignments and students submit their work.')}</p></div>{user?.role === 'student' && <Link className="btn" to="/today">{label('打开爱学纪学生端', 'Open student experience')}</Link>}</header>}
    {user?.role === 'student' && <nav className={'collab-role-nav nav-' + user.role} aria-label={label('工作台导航', 'Workspace navigation')}>
      <button className="btn" disabled={busy} onClick={() => void run(refreshWorkspace)}>{label('同步最新数据', 'Sync latest data')}</button>
      <a className="btn" href="#workspace-classes">{label('我的班级', 'My classes')}</a><a className="btn" href="#workspace-assignments">{label('班级任务', 'Assignments')}</a><a className="btn" href="#workspace-details">{label('我的作业', 'My work')}</a>
      <a className="btn" href="#workspace-family">{label('家庭授权与进度', 'Family permissions and progress')}</a>
    </nav>}
    <p className="collab-demo">{label('本地开发体验 · 请勿输入真实学生资料', 'Local development preview · Do not enter real student information')}</p>
    {error && <p className="collab-alert" role="alert">{error}</p>}{notice && <p className="collab-notice" role="status">{notice}</p>}
    {!user ? <section className="card collab-panel collab-auth"><h2>{register ? label('创建协作账号', 'Create an account') : label('登录协作账号', 'Sign in')}</h2><p className="muted">{label('协作账号与当前本地学习空间暂时分开。', 'This account is separate from your local learning space.')}</p><form onSubmit={authenticate}>
      {register && <><label>{label('名称', 'Name')}<input required maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label><label>{label('身份', 'Role')}<select value={role} onChange={e => setRole(e.target.value as 'student' | 'teacher' | 'parent')}><option value="student">{label('学生', 'Student')}</option><option value="teacher">{label('教师', 'Teacher')}</option><option value="parent">{label('家长', 'Parent')}</option></select></label></>}
      <label>{label('邮箱', 'Email')}<input id="collab-login-email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label><label>{label('密码', 'Password')}<input type="password" minLength={10} maxLength={256} required autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <button className="btn primary" disabled={busy}>{register ? label('注册并登录', 'Create account') : label('登录', 'Sign in')}</button><button type="button" className="btn plain" onClick={() => { setRegister(!register); setError('') }}>{register ? label('已有账号？登录', 'Already have an account? Sign in') : label('创建账号', 'Create an account')}</button></form></section> : <>
      {user.role === 'student' && <div className="collab-user"><span>{label('当前账号', 'Signed in as')}：{user.name} · {label('学生', 'Student')}</span></div>}
      {user.role === 'student' && <StudentInbox api={api} label={label} open={(id, taskId) => setSearchParams({ class: id, assignment: taskId })} />}
      {user.role !== 'teacher' && <GuardianPanel page={page === 'goals' || page === 'settings' ? page : 'learning'} key={user.id} accountId={user.id} api={api} role={user.role} label={label} />}
      {user.role === 'student' && <FamilyCommunication key={'communication-' + user.id} api={api} role={user.role} label={label} />}
      {user.role === 'teacher' && <div className="role-class-context"><p><strong>{label('当前班级', 'Current class')}：</strong>{activeClass?.name ?? label('请选择或创建班级', 'Choose or create a class')}</p>{page !== '' && <select aria-label={label('切换班级', 'Switch class')} value={classId} onChange={event => selectTeacherClass(event.target.value)}><option value="">{label('请选择班级', 'Select a class')}</option>{classes.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>}<button className="btn" disabled={busy} onClick={() => void run(refreshWorkspace)}>{label('同步最新数据', 'Sync latest data')}</button></div>}
      {user.role !== 'parent' && <div className={user.role === 'teacher' ? 'role-page-content' : 'collab-layout'}>
      {(user.role === 'student' || page === '') && <section id="workspace-classes" className="card collab-panel"><h2>{label('班级列表', 'Class list')}</h2>
        <div className="collab-list">{classes.length ? classes.map(item => <button key={item.id} className={'collab-item' + (item.id === classId ? ' selected' : '')} onClick={() => user.role === 'teacher' ? selectTeacherClass(item.id) : setClassId(item.id)}>{item.name}</button>) : <p className="muted">{label('还没有班级。', 'No classes yet.')}</p>}</div>
        {user.role === 'teacher' ? <form onSubmit={e => { e.preventDefault(); void run(async () => { const created = await api<Classroom>('/classrooms', { name: className }); setClassName(''); await loadClasses(); selectTeacherClass(created.id) }) }}><label>{label('班级名称', 'Class name')}<input required maxLength={100} value={className} onChange={e => setClassName(e.target.value)} /></label><button className="btn primary" disabled={busy}>{label('创建班级', 'Create class')}</button></form> : <form onSubmit={e => { e.preventDefault(); void run(async () => { await api('/class-invitations/accept', { token: invite.trim() }); setInvite(''); await loadClasses(); setNotice(label('已加入班级。', 'You joined the class.')) }) }}><label>{label('班级邀请码', 'Invitation code')}<input required value={invite} onChange={e => setInvite(e.target.value)} /></label><button className="btn primary" disabled={busy}>{label('加入班级', 'Join class')}</button></form>}
        {user.role === 'teacher' && classId && <><button className="btn soft" disabled={busy} onClick={() => void run(async () => { const result = await api<{ token: string }>('/classrooms/' + classId + '/invitations', {}); setNewInvite(result.token) })}>{label('生成学生邀请码', 'Create student invitation')}</button>{newInvite && <label>{label('一次性邀请码，有效期 24 小时', 'Single-use invitation, valid for 24 hours')}<input readOnly value={newInvite} onFocus={e => e.currentTarget.select()} /></label>}</>}
        {user.role === 'teacher' && activeClass && <button type="button" className="btn" disabled={busy} onClick={() => deleteClass(activeClass)}>{label('删除班级', 'Delete class')}</button>}
      </section>}
      {(user.role === 'student' || page === 'assignments') && <section id="workspace-assignments" className="card collab-panel"><h2>{label('任务列表与发布', 'Assignments and publishing')}</h2>{!classId ? <p className="muted">{label('请选择班级。', 'Select a class.')}</p> : <>
        {user.role === 'teacher' && <><form onSubmit={e => { e.preventDefault(); void run(async () => { await api(`/classrooms/${classId}/assignments`, { title, instructions, dueAt: dueAt ? new Date(dueAt).toISOString() : null }); setDueAt(''); setTitle(''); setInstructions(''); await loadAssignments(classId); setOverviewRefresh(value => value + 1); setNotice(label('任务已发布。', 'Assignment published.')) }) }}><label>{label('任务标题', 'Assignment title')}<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label><label>{label('任务要求', 'Instructions')}<textarea required maxLength={10000} value={instructions} onChange={e => setInstructions(e.target.value)} /></label><label>{label('截止时间（选填）', 'Deadline (optional)')}<input type="datetime-local" value={dueAt} onChange={e => setDueAt(e.target.value)} /></label><button className="btn primary" disabled={busy}>{label('发布任务', 'Publish assignment')}</button></form></>}
        <div className="collab-list">{assignments.length ? assignments.map(item => <button key={item.id} className={'collab-item' + (item.id === assignmentId ? ' selected' : '')} onClick={() => { setAssignmentId(item.id); if (user.role === 'teacher') navigate({ pathname: '/teacher/feedback', search: new URLSearchParams({ class: classId, assignment: item.id }).toString() }) }}>{item.title}</button>) : <p className="muted">{label('暂无任务。', 'No assignments yet.')}</p>}</div></>}</section>}
      {(user.role === 'student' || page === 'feedback') && <section id="workspace-details" className="card collab-panel">
        <h2>{label('任务详情', 'Assignment details')}</h2>
        {user.role === 'teacher' && <label>{label('选择要批阅的任务', 'Choose an assignment to review')}<select value={assignmentId} onChange={event => selectReview(event.target.value)}><option value="">{label('请选择任务', 'Select an assignment')}</option>{assignments.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>}
        {!selected ? <p className="muted">{label('选择任务查看详情。', 'Select an assignment.')}</p> : <><h3>{selected.title}</h3>{selected.dueAt && <p className="muted">{label('截止时间', 'Deadline')}：{new Date(selected.dueAt).toLocaleString(getLocale())} · {label('截止后仍可提交', 'Late submissions accepted')}</p>}<p className="collab-text">{selected.instructions}</p><Attachments key={selected.id} kind="assignments" id={selected.id} writable={user.role === 'teacher'} label={label} />
        {user.role === 'student' && !submissions.length && <form onSubmit={e => { e.preventDefault(); void run(async () => { await api(`/assignments/${assignmentId}/submissions`, { text: answer }); setAnswer(''); await loadSubmissions(assignmentId); setOverviewRefresh(value => value + 1); setNotice(label('作业已提交。', 'Work submitted.')) }) }}><label>{label('你的作业', 'Your work')}<textarea required maxLength={10000} value={answer} onChange={e => setAnswer(e.target.value)} /></label><button className="btn primary" disabled={busy}>{label('提交作业', 'Submit work')}</button></form>}
        <h3>{user.role === 'teacher' ? label('学生提交', 'Student submissions') : label('我的提交', 'My submission')}</h3>{submissions.length ? submissions.map(item => <div key={item.id} className="collab-submission">{user.role === 'teacher' && <strong>{item.studentName}</strong>}<p className="muted"><time dateTime={item.submittedAt}>{new Date(item.submittedAt).toLocaleString(getLocale())}</time>{selected.dueAt && Date.parse(item.submittedAt) > Date.parse(selected.dueAt) && <> · <strong>{label('迟交', 'Late')}</strong></>}</p><p className="collab-text">{item.text}</p><Attachments kind="submissions" id={item.id} writable={user.role === 'student'} label={label} />{item.feedback && <p><strong>{label('教师反馈', 'Teacher feedback')}：</strong>{item.feedback}</p>}{user.role === 'teacher' && <form onSubmit={e => { e.preventDefault(); void run(async () => { await api(`/submissions/${item.id}/feedback`, { text: feedback[item.id] || '' }); setFeedback({ ...feedback, [item.id]: '' }); await loadSubmissions(assignmentId); setOverviewRefresh(value => value + 1); setNotice(label('反馈已发布。', 'Feedback published.')) }) }}><label>{label('反馈内容', 'Feedback')}<textarea required maxLength={10000} value={feedback[item.id] || ''} onChange={e => setFeedback({ ...feedback, [item.id]: e.target.value })} /></label><button className="btn soft" disabled={busy}>{label('发布反馈', 'Publish feedback')}</button></form>}</div>) : <p className="muted">{label('暂无提交。', 'No submissions yet.')}</p>}</>}</section>}</div>}
      {user.role === 'teacher' && page !== 'assignments' && <section className="role-teacher-tools" aria-labelledby="teacher-tools-title">
        <h2 id="teacher-tools-title">{page === 'feedback' ? label('反馈进度', 'Review progress') : label('班级工具', 'Class tools')}</h2>
        {classId && page === 'feedback' && <TeacherOverview key={classId} classId={classId} refresh={overviewRefresh} api={api} label={label} select={id => { selectReview(id); document.getElementById('workspace-details')?.scrollIntoView() }} />}
        {classId && page === '' && <details className="card role-textbooks"><summary>{label('管理班级教材', 'Manage class textbooks')}</summary><ClassTextbooks key={'textbooks-'+classId} classId={classId} /></details>}
        {page === '' && <FamilyCommunication key={'communication-' + user.id} api={api} role="teacher" label={label} />}
      </section>}
    </>}
      </main>
    </div>
  </div>
}
