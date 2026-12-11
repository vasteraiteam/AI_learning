import { t, getLocale, formatDate, weekdayShort } from '../core/i18n'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, CalendarDays, Clock3, FileUp, Image, Plus, Sparkles } from 'lucide-react'
import { addProposal, newId, sourceHref, todayKey, updateData, useData } from '../core/store'
import type { Task } from '../core/store'
import { Empty, MiaOrb, Problem } from '../core/ui'
import { ProposalCard, useMia } from './mia'
import { useLiveRefresh } from '../core/use-live-refresh'
import { dismissPlanReminder, syncPlanTasks, updateAction, visibleTask } from '../core/learning-plan'
import { PlanActionForm } from './learning-plan'

const viewModes = ['清单', '时间线', '日历'] as const
type ClassTask = { id: string; classroomId: string; classroomName: string; title: string; dueAt: string | null; status: 'not_submitted' | 'submitted' | 'feedback_published' }
type SharedGoal = { id: string; title: string; status: string; targetDate: string | null }

export function Today() {
  const data = useData()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const refresh = () => {
      setNow(Date.now())
      try { syncPlanTasks() } catch { setError('无法同步学习计划，请检查浏览器存储后重试。') }
    }
    refresh()
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const dayLabel = new Intl.DateTimeFormat(getLocale(), { month: 'long', day: 'numeric', weekday: 'short' })
  const mia = useMia()
  const [welcomeMessage, setWelcomeMessage] = useState('')
  const [showWeeklySchedule, setShowWeeklySchedule] = useState(false)
  const [mode, setMode] = useState<(typeof viewModes)[number]>('清单')
  const [date, setDate] = useState(todayKey())
  const [editing, setEditing] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string>()
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDate, setTaskDate] = useState(todayKey())
  const [taskBody, setTaskBody] = useState('')
  const [taskCourse, setTaskCourse] = useState('')
  const [time, setTime] = useState('16:30')
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string>()
  const [classTasks, setClassTasks] = useState<ClassTask[]>([])
  const [classTaskError, setClassTaskError] = useState('')
  const [sharedGoals, setSharedGoals] = useState<SharedGoal[]>([])
  const [reminder, setReminder] = useState<number | null>(null)
  const [reminderDue, setReminderDue] = useState(false)
  const loadReminder = useCallback(async () => {
    const token = sessionStorage.getItem('ailo.collaboration.token')
    if (!token) return
    const response = await fetch('/api/v1/family/reminder', { headers: { Authorization: `Bearer ${token}` } })
    setReminder(response.ok ? (await response.json() as { minutes: number | null }).minutes : null)
  }, [])
  useEffect(() => { void loadReminder().catch(() => {}) }, [loadReminder])
  useLiveRefresh(loadReminder)
  useEffect(() => {
    if (!reminder) return
    let elapsed = 0
    const timer = window.setInterval(() => {
      if (!document.hidden && ++elapsed >= reminder * 60) { window.clearInterval(timer); setReminderDue(true) }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [reminder])
  useEffect(() => {
    const token = sessionStorage.getItem('ailo.collaboration.token')
    if (!token) return
    const controller = new AbortController()
    fetch('/api/v1/guardian-goals', { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async response => setSharedGoals(response.ok ? (await response.json() as SharedGoal[]).filter(goal => goal.status === 'active') : []))
      .catch(() => {})
    fetch('/api/v1/my-assignments', { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }).then(async response => {
      if (response.status === 403) return []
      if (!response.ok) throw new Error('request failed')
      return await response.json() as ClassTask[]
    }).then(setClassTasks).catch(error => { if (error.name !== 'AbortError') setClassTaskError(t('暂时无法加载班级任务，请前往班级协作重试。')) })
    return () => controller.abort()
  }, [])
  const visibleTasks = data.tasks.filter(visibleTask)
  const duePlanReminders = visibleTasks.filter(task => !task.done && task.action?.remindAt && !task.action.remindedAt && Date.parse(task.action.remindAt) <= now)
  const sameDay = visibleTasks.filter(item => item.date === date)
  const tasks = mode === '时间线' ? [...sameDay].sort((a,b) => a.time.localeCompare(b.time)) : sameDay
  const todayCount = visibleTasks.filter(item => item.date === todayKey() && !item.done).length
  const pendingArchives = data.proposals.filter(item => item.kind === 'archive' && item.source?.taskId && item.status !== 'rejected')
  const currentDay = new Date()
  const monday = new Date(currentDay)
  monday.setDate(currentDay.getDate() - (currentDay.getDay() + 6) % 7)
  const week = Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(),monday.getMonth(),monday.getDate() + index))

  function safe(change: () => void) {
    setError('')
    try { change() } catch (error) { setError(error instanceof Error ? error.message : '无法将更改保存到浏览器，请检查存储后重试。') }
  }
  function closeTaskForm() {
    setEditing(false); setEditingTaskId(undefined); setTaskTitle(''); setTaskCourse(''); setTaskBody(''); setTaskDate(todayKey()); setTime('16:30')
  }
  function editTask(task: Task) {
    setEditingTaskId(task.id); setTaskTitle(task.title); setTaskCourse(task.source?.courseId ?? ''); setTaskBody(task.body); setTaskDate(task.date); setTime(task.time); setEditing(true)
  }
  function patchTask(id: string, patch: Partial<Task>) {
    safe(() => updateData(state => ({ ...state, tasks: state.tasks.map(item => item.id === id ? { ...item, ...patch } : item) })))
  }
  function archive(task: Task) {
    safe(() => addProposal({
      kind: 'archive', title: '完成' + task.title, body: task.body || '已完成今日复习。',
      source: { ...task.source, taskId: task.id },
    }))
  }
  function calendar(className = '') {
    return <div className={'calendar-week ' + className} aria-label={t("本周日期")}>{week.map((day,index) =>
      <button type="button" key={todayKey(day)} className={todayKey(day) === date ? 'selected' : ''} aria-pressed={todayKey(day) === date}
        aria-label={dayLabel.format(day)} onClick={() => setDate(todayKey(day))}><span>{weekdayShort(index)}</span><strong>{t(day.getDate())}</strong>{visibleTasks.some(item => item.date === todayKey(day)) && <i />}</button>)}</div>
  }

  return <div className="page today-page">
    <section className="welcome-hero"><div className="welcome-copy"><div className="welcome-date-container"><button type="button" className="btn date-chip welcome-date welcome-date-link" aria-label={t("查看本周日程")} aria-expanded={showWeeklySchedule} aria-controls="weekly-schedule" onClick={() => setShowWeeklySchedule(value => !value)}><CalendarDays size={15} />{dayLabel.format(currentDay)}</button>{showWeeklySchedule && <div className="welcome-schedule-popover"><section id="weekly-schedule" tabIndex={-1} className="card aside-card"><div className="section-heading"><h2>{t("本周日程")}</h2><small className="muted">{formatDate(monday, { month: 'short', day: 'numeric' })}–{formatDate(week[6], { month: 'short', day: 'numeric' })}</small></div>{t(calendar())}
          <div className="aside-event"><Clock3 size={17}/><div><strong>{sameDay.find(task=>!task.done)?.title ?? t('当天没有待办')}</strong><small className="muted">{sameDay.find(task=>!task.done)?.time ?? t('安排一段自由学习时间')}</small></div></div>
        </section></div>}</div><h1>{t("嗨，我是 Mia！")}<br/>{t("今天想学什么？")}</h1><details className="welcome-plan"><summary><span className="welcome-plan-icon" aria-hidden="true">📋</span><span className="welcome-plan-copy"><strong>{visibleTasks.find(task => task.date === todayKey() && !task.done)?.title || (todayCount ? t("继续今天的学习") : t("今天的学习，由你安排"))}</strong><span>{t("今日计划 · ")}{t(todayCount ? `${todayCount} 项待完成` : "添加一项学习任务")}</span></span><ArrowRight size={20} className="welcome-plan-arrow" /></summary><div className="welcome-plan-content">        <section className="today-section" aria-label={t("今日计划区")}>
          <div className="section-heading"><h2>{t("今日计划")}</h2><div className="today-plan-actions"><button aria-label={t("添加任务")} className="btn btn-square" onClick={() => { if (editing) closeTaskForm(); else { setTaskDate(date); setEditing(true) } }}><Plus size={17}/></button>
            <div className="view-switch" aria-label={t("计划视图")}>{viewModes.map(item => <button key={item} aria-pressed={mode === item} onClick={() => setMode(item)}>{t(item)}</button>)}</div></div></div>
          {error && <Problem>{t(error)}</Problem>}
          {duePlanReminders.map(task => <p key={task.id} role="status">
            {t('学习提醒')} · {task.title}{' '}
            <button className="btn" onClick={() => safe(() => { dismissPlanReminder(task.id); setDate(task.date); setExpanded(task.id) })}>{t('查看任务')}</button>
            <button className="btn" onClick={() => safe(() => dismissPlanReminder(task.id))}>{t('知道了')}</button>
          </p>)}
          {editing && <form className="card plan-form" onSubmit={event => {
            event.preventDefault()
            if (!taskTitle.trim()) return
            safe(() => {
              updateData(state => ({ ...state, tasks: editingTaskId
                ? state.tasks.map(task => task.id === editingTaskId ? { ...task, title: taskTitle.trim(), body: taskBody.trim(), date: taskDate, time, source: { ...task.source, courseId: taskCourse || undefined } } : task)
                : [...state.tasks, { id: newId(), title: taskTitle.trim(), body: taskBody.trim(), time, date: taskDate, done: false, origin: 'student', priority: 'normal', source: taskCourse ? { courseId: taskCourse } : undefined }],
              }))
              closeTaskForm()
            })
          }}>
            <label>{t("任务名称")}<input required value={taskTitle} onChange={event => setTaskTitle(event.target.value)} /></label>
            <label>{t("任务日期")}<input type="date" required value={taskDate} onChange={event => setTaskDate(event.target.value)} /></label>
            <label>{t("时间")}<input type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
            <label>{t("关联课程")}<select value={taskCourse} onChange={event => setTaskCourse(event.target.value)}><option value="">{t("无")}</option>{data.courses.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
            <label>{t("任务备注")}<input value={taskBody} onChange={event => setTaskBody(event.target.value)} placeholder={t("选填")} /></label>
            <button className="btn primary">{t("保存任务")}</button><button className="btn" type="button" onClick={closeTaskForm}>{t("取消")}</button>
          </form>}
          {mode === '日历' && <div className="card calendar-plan">{t(calendar())}<label>{t("选择日期")}<input type="date" value={date} onChange={event => setDate(event.target.value || todayKey())}/></label></div>}
          {date !== todayKey() && <button className="btn plain" onClick={() => setDate(todayKey())}>{t("返回今天")}</button>}
          {reminder && reminderDue && <p role="status">{t('已到家庭约定的使用提醒时间，可以休息一下。')} <button className="btn" onClick={() => setReminderDue(false)}>{t('知道了')}</button></p>}
          {date === todayKey() && sharedGoals.length > 0 && <section className="class-task-section" aria-label={t('共同目标')}><h3>{t('共同目标')}</h3>{sharedGoals.map(goal => <Link className="class-task-row" key={goal.id} to="/classroom#workspace-family"><strong>{goal.title}</strong>{goal.targetDate && <time dateTime={goal.targetDate}>{goal.targetDate}</time>}</Link>)}</section>}
          {date === todayKey() && (classTasks.length > 0 || classTaskError) && <section className="card class-task-section" aria-label={t('班级任务')}><h3>{t('班级任务')}</h3>{classTaskError && <p className="muted">{classTaskError}</p>}{classTasks.map(task => <Link className="class-task-row" key={task.id} to={'/classroom?class=' + encodeURIComponent(task.classroomId) + '&assignment=' + encodeURIComponent(task.id)}><span><strong>{task.title}</strong><small>{task.classroomName}{task.dueAt && ' · ' + formatDate(new Date(task.dueAt), { month: 'short', day: 'numeric' })}</small></span><span className="badge">{t(task.status === 'not_submitted' ? '未提交' : task.status === 'submitted' ? '已提交' : '已反馈')}</span></Link>)}</section>}
          <div className={'card task-list ' + (mode === '时间线' ? 'timeline-list' : '')} data-testid="today-tasks">
            {tasks.length === 0 && <Empty>{t(date === todayKey() ? '今天还没有学习任务。' : '这一天还没有学习任务。')}<button className="btn soft" onClick={() => { setTaskDate(date); setEditing(true) }}>{t("添加任务")}</button></Empty>}
            {tasks.map(task => {
              const name = data.courses.find(item => item.id === task.source?.courseId)?.title
              const href = sourceHref(task.source)
              const proposal = pendingArchives.find(item => item.source?.taskId === task.id)
              return <div key={task.id} className="task-entry" data-testid="today-task">
                <div className="task-line">
                  {mode === '时间线' && <time>{t(task.time)}</time>}
                  <input type="checkbox" aria-label={t('完成任务：') + task.title} checked={task.done} disabled={Boolean(task.action && data.learningPlans?.find(plan => plan.id === task.action?.planId)?.status !== 'active')} onChange={event => {
                    const done = event.target.checked
                    if (task.action) safe(() => updateAction(task.id, { status: done ? 'completed' : 'scheduled' }))
                    else patchTask(task.id, { done })
                  }} />
                  <button className="task-title" onClick={() => setExpanded(expanded === task.id ? undefined : task.id)} aria-expanded={expanded === task.id}><strong>{task.title}</strong><small>{t([name, task.done ? '已完成' : task.time].filter(Boolean).join(' · '))}</small></button>
                  <div className="task-end">{task.done && !proposal && <button className="btn soft" onClick={() => archive(task)}>{t("提议归入 Growth")}</button>}<span className={'badge ' + (task.done ? '' : task.priority === 'high' ? 'peach' : 'mint')}>{t(task.done ? '已完成' : task.priority === 'high' ? '优先' : '学习')}</span></div>
                </div>
                {expanded === task.id && <div className="task-details">
                  <p>{task.body || t('暂无任务备注。')} <span className="muted">{t("来源 · ")}{t(task.action ? '学习计划' : task.origin === 'mia' ? 'Mia 确认建议' : task.origin === 'demo' ? '示例任务' : '手动添加')}</span></p>
                  {task.action ? <PlanActionForm key={task.date + task.time} task={task} plan={data.learningPlans?.find(plan => plan.id === task.action?.planId)} run={safe} /> : <>
                  <button className="btn" onClick={() => editTask(task)}>{t("编辑任务")}</button>
                  <button className="btn" onClick={() => {const day = new Date(task.date + 'T12:00'); day.setDate(day.getDate()+1); patchTask(task.id,{ date: todayKey(day) })}}>{t("延期一天")}</button>
                  <button className="btn" onClick={() => patchTask(task.id,{priority: task.priority === 'high' ? 'normal' : 'high'})}>{t("切换优先级")}</button>
                  </>}
                  <button className="btn" onClick={() => mia.open(task.source)}>{t("找 Mia 协助")}</button>
                  {task.source?.artifactId && <Link className="btn soft" to={'/tools/artifacts/' + task.source.artifactId}>{t("打开复习练习")}</Link>}
                  {href && <Link className="btn" to={href}>{t("查看任务来源")}</Link>}
                </div>}
                {proposal && proposal.status !== 'done' && <div className="task-proposal"><ProposalCard proposal={proposal}/></div>}
                {proposal?.status === 'done' && <div className="task-proposal"><Link to="/me/growth" className="btn plain">{t("在成长记录查看归档 ")}<ArrowRight size={14}/></Link></div>}
              </div>
            })}
          </div>
        </section></div></details><div className="welcome-prompt"><textarea className="welcome-prompt-entry" aria-label={t("向 Mia 提问")} placeholder={t("想学什么？告诉 Mia...")} rows={2} value={welcomeMessage} onChange={event => setWelcomeMessage(event.target.value)} /><div className="welcome-prompt-toolbar"><nav id="welcome-tools" className="welcome-tools-menu" aria-label={t("快捷功能")}><Link to="/tools/photo"><Image size={17}/><span>{t("拍题")}</span></Link><Link to="/courses"><BookOpen size={17}/><span>{t("看课程")}</span></Link><Link to="/space"><FileUp size={17}/><span>{t("找资料")}</span></Link></nav><button type="button" className="welcome-send" aria-label={t("发送消息")} disabled={!welcomeMessage.trim()} onClick={() => { const message = welcomeMessage.trim(); if (!message) return; mia.open(); void mia.send(message); setWelcomeMessage("") }}><Sparkles size={20}/></button></div></div></div><div className="welcome-illustration" aria-hidden="true"><span className="welcome-sparkle one">✦</span><MiaOrb/><span className="welcome-sparkle two">✧</span><span className="welcome-caption">YOUR STUDY COMPANION</span></div></section>
  </div>
}
