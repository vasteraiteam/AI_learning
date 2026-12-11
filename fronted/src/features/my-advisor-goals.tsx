import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowRight, Bell, CalendarClock, Check, ChevronDown, ClipboardList, MessageCircle, NotebookPen, Plus, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { newId, todayKey } from '../core/store'
import type { Data } from '../core/store'
import { updateMyCenter } from './my-center-store'
import type { AdvisorReview, AdvisorSettings, MyCenter } from './my-center-store'
import { useMyAgent } from './my-agent-context'
import { MyAdvisorAvatar } from './my-advisor-avatar'
import { MyStagePlans } from './my-stage-plans'
import { getGoalPeriod } from './my-goals-model'
import './my-advisor-goals.css'

const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const cadenceLabels: Record<AdvisorSettings['cadence'], string> = {
  weekly: '每周',
  biweekly: '每两周',
  monthly: '每月',
}
const defaultSettings: AdvisorSettings = { cadence: 'weekly', weekday: 0, reminders: false, anchorDate: '', reviews: [] }

const dayMs = 86_400_000
const dateKey = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10)
const monthEnd = (year: number, month: number) => Date.UTC(year, month + 1, 0) / dayMs
const isDateKey = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function getAdvisorSchedule(center: MyCenter, now = new Date()) {
  const settings = center.advisor
  if (!settings || !/^\d{4}-\d{2}-\d{2}$/.test(settings.anchorDate)) return
  const anchor = Date.parse(settings.anchorDate) / dayMs
  if (!Number.isFinite(anchor) || dateKey(anchor) !== settings.anchorDate) return
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / dayMs
  if (!Number.isFinite(today)) return
  let latest: number
  let next: number
  let first: number

  if (settings.cadence === 'monthly') {
    const anchorDate = new Date(anchor * dayMs)
    const year = now.getFullYear()
    const month = now.getMonth()
    first = monthEnd(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth())
    const endOfThisMonth = monthEnd(year, month)
    latest = today === endOfThisMonth ? endOfThisMonth : monthEnd(year, month - 1)
    next = today === endOfThisMonth ? monthEnd(year, month + 1) : endOfThisMonth
  } else {
    const anchorWeekday = new Date(anchor * dayMs).getUTCDay()
    first = anchor + (settings.weekday - anchorWeekday + 7) % 7
    const period = settings.cadence === 'weekly' ? 7 : 14
    latest = first + Math.floor((today - first) / period) * period
    next = latest + period
  }

  // Keep the latest unfinished cycle visible until the next due date.
  const latestDate = dateKey(latest)
  const due = latest >= first && !settings.reviews.some(review => review.periodDueDate === latestDate)
  const todayDate = dateKey(today)
  const skipped = due && settings.skippedDueDate === latestDate
  const snoozed = due && !skipped && isDateKey(settings.snoozedUntil ?? '') && todayDate <= settings.snoozedUntil!
  return { due, dueDate: due ? latestDate : dateKey(Math.max(first, next)), enabled: settings.reminders, snoozed, skipped }
}

function displayDate(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}年${month}月${day}日`
}

function scheduleLabel(settings: AdvisorSettings) {
  if (settings.cadence === 'monthly') return '每月最后一天'
  return `${cadenceLabels[settings.cadence]} · ${weekdays[settings.weekday]}`
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '保存失败，请稍后重试。'
}

function AdvisorDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog ref={ref} className="my-advisor-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}>
      <div className="my-advisor-dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="btn btn-square plain" aria-label="关闭" onClick={close}><X size={18} /></button>
      </div>
      {children}
    </dialog>
  )
}

function AdvisorSettingsEditor({ settings, close, onSaved }: { settings: AdvisorSettings; close: () => void; onSaved: () => void }) {
  const [cadence, setCadence] = useState(settings.cadence)
  const [weekday, setWeekday] = useState(settings.weekday)
  const [reminders, setReminders] = useState(settings.reminders)
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      updateMyCenter(current => {
        const existing = current.advisor ?? defaultSettings
        const scheduleChanged = !getAdvisorSchedule(current) || existing.cadence !== cadence || (cadence !== 'monthly' && existing.weekday !== weekday)
        const anchorDate = scheduleChanged ? todayKey() : existing.anchorDate
        return { ...current, advisor: { ...existing, cadence, weekday, reminders, anchorDate } }
      })
      onSaved()
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <AdvisorDialog title="设置复盘节奏" close={close}>
      <form className="my-advisor-form" onSubmit={submit}>
        <label>复盘频率
          <select autoFocus value={cadence} onChange={event => setCadence(event.target.value as AdvisorSettings['cadence'])}>
            <option value="weekly">每周</option>
            <option value="biweekly">每两周</option>
            <option value="monthly">每月（月末）</option>
          </select>
        </label>
        {cadence !== 'monthly' && <label>复盘日
          <select value={weekday} onChange={event => setWeekday(Number(event.target.value))}>
            {[1, 2, 3, 4, 5, 6, 0].map(index => <option value={index} key={index}>{weekdays[index]}</option>)}
          </select>
        </label>}
        <div className="my-advisor-reminder-option">
          <label><input type="checkbox" checked={reminders} onChange={event => setReminders(event.target.checked)} />开启站内复盘提醒</label>
          <p>到期时，进入「我的」即可看到提醒。</p>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="my-advisor-form-actions">
          <button type="button" className="btn" onClick={close}>取消</button>
          <button type="submit" className="btn primary">保存设置</button>
        </div>
      </form>
    </AdvisorDialog>
  )
}

function AdvisorReviewEditor({ center, initialPlanId, close, onSaved }: { center: MyCenter; initialPlanId?: string; close: () => void; onSaved: () => void }) {
  const [schedule] = useState(() => getAdvisorSchedule(center))
  const [countsTowardCycle, setCountsTowardCycle] = useState(schedule?.due ?? false)
  const [planId, setPlanId] = useState(initialPlanId ?? '')
  const [win, setWin] = useState('')
  const [challenge, setChallenge] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!win.trim() || !challenge.trim() || !next.trim()) {
      setError('请填写收获、难点和下一步。')
      return
    }
    const date = new Date()
    const review: AdvisorReview = { id: newId(), date: todayKey(date), win: win.trim(), challenge: challenge.trim(), next: next.trim() }
    try {
      updateMyCenter(current => {
        const advisor = current.advisor ?? defaultSettings
        if (planId && !current.plans.some(plan => plan.id === planId)) throw new Error('关联的目标已移除，请重新选择。')
        if (planId) review.planId = planId
        if (countsTowardCycle && schedule?.due) {
          const latest = getAdvisorSchedule(current, date)
          if (!latest?.due || latest.dueDate !== schedule.dueDate) throw new Error('复盘周期已更新。可以取消勾选并保存这条记录，或重开表单查看新的周期。')
          review.periodDueDate = schedule.dueDate
        }
        const nextAdvisor = { ...advisor, reviews: [review, ...advisor.reviews] }
        if (review.periodDueDate && review.periodDueDate === advisor.skippedDueDate) delete nextAdvisor.skippedDueDate
        if (review.periodDueDate && advisor.snoozedUntil) delete nextAdvisor.snoozedUntil
        return { ...current, advisor: nextAdvisor }
      })
      onSaved()
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <AdvisorDialog title="写复盘" close={close}>
      <form className="my-advisor-form" onSubmit={submit}>
        <label>收获<textarea autoFocus required rows={2} maxLength={2000} value={win} onChange={event => setWin(event.target.value)} placeholder="做成了什么？哪些方法有效？" /></label>
        <label>难点<textarea required rows={2} maxLength={2000} value={challenge} onChange={event => setChallenge(event.target.value)} placeholder="在哪里卡住了？" /></label>
        <label>下一步<textarea required rows={2} maxLength={2000} value={next} onChange={event => setNext(event.target.value)} placeholder="接下来准备做哪件具体的事？" /></label>
        <label>关联目标（选填）
          <select value={planId} onChange={event => setPlanId(event.target.value)}>
            <option value="">暂不关联</option>
            {planId && !center.plans.some(plan => plan.id === planId) && <option value={planId}>目标已移除</option>}
            {center.plans.map(plan => <option key={plan.id} value={plan.id}>{plan.title}</option>)}
          </select>
        </label>
        {schedule?.due && <div className="my-advisor-reminder-option">
          <label><input type="checkbox" checked={countsTowardCycle} onChange={event => setCountsTowardCycle(event.target.checked)} />计入 {displayDate(schedule.dueDate)} 的复盘</label>
        </div>}
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="my-advisor-form-actions">
          <button type="button" className="btn" onClick={close}>取消</button>
          <button type="submit" className="btn primary">保存复盘</button>
        </div>
      </form>
    </AdvisorDialog>
  )
}

function AdvisorRescheduleEditor({ dueDate, close, onSaved }: { dueDate: string; close: () => void; onSaved: (date: string) => void }) {
  const [date, setDate] = useState('')
  const [error, setError] = useState('')
  const today = todayKey()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const until = date || today
    if (!isDateKey(until) || until < today) {
      setError('请选择今天或之后的日期。')
      return
    }
    try {
      updateMyCenter(current => {
        const latest = getAdvisorSchedule(current)
        if (!latest?.due || latest.dueDate !== dueDate) throw new Error('复盘周期已更新，请重新查看邀请。')
        const advisor = current.advisor ?? defaultSettings
        return { ...current, advisor: { ...advisor, snoozedUntil: until, skippedDueDate: undefined } }
      })
      onSaved(until)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return <AdvisorDialog title="另约复盘时间" close={close}>
    <form className="my-advisor-form" onSubmit={submit}>
      <p className="my-advisor-reschedule-copy">选一个日期，在那之前先收起这次邀请。不选日期，则今天不再显示，明天再打开时可以继续。</p>
      <label>下次再聊（选填）<input autoFocus type="date" min={today} value={date} onChange={event => setDate(event.target.value)} /></label>
      <small className="my-advisor-local-note">日期只保存在当前浏览器；这是页面内的轻提示，不会发送系统通知。</small>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="my-advisor-form-actions">
        <button type="button" className="btn" onClick={close}>再想想</button>
        <button type="submit" className="btn primary"><Check size={15} />保存安排</button>
      </div>
    </form>
  </AdvisorDialog>
}

export function MyAdvisorGoals({ center, onNotice }: { center: MyCenter; data: Data; onNotice: (message: string) => void }) {
  const { openAgent } = useMyAgent()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<'settings' | 'review' | 'reschedule'>()
  const [reviewPlanId, setReviewPlanId] = useState<string>()
  const linkedReview = params.get('action') === 'review'
  const showHistory = params.get('history') === '1'
  const selectedReviewId = params.get('reviewId')
  const historyRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!showHistory) return
    const frame = window.requestAnimationFrame(() => {
      const history = historyRef.current
      if (!history) return
      history.open = true
      const entry = [...history.querySelectorAll<HTMLDetailsElement>('[data-review-id]')].find(item => item.dataset.reviewId === selectedReviewId)
      if (entry) entry.open = true
      const target = entry ?? history
      target.scrollIntoView({ behavior: 'instant', block: 'start' })
      target.querySelector('summary')?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [showHistory, selectedReviewId])
  const schedule = getAdvisorSchedule(center)
  const reviewTitle = useId()
  const settings = center.advisor ?? defaultSettings
  const reviews = settings.reviews
  const showReminder = schedule?.due && !schedule.snoozed && !schedule.skipped
  const active = center.plans.filter(plan => plan.status === 'active' && !plan.paused && !plan.ended && getGoalPeriod(plan) !== 'future')
  const completed = center.plans.filter(plan => plan.status === 'completed' && getGoalPeriod(plan) !== 'future')
  const overdue = active.filter(plan => plan.endDate && plan.endDate < todayKey())
  const readyToReview = active.filter(plan => plan.steps.length > 0 && plan.steps.every(step => step.done))
  const observation = overdue.length
    ? `「${overdue[0].title}」超过了原定时间。我们可以重新看看节奏，把下一步调整得更适合现在的你。`
    : readyToReview.length
      ? `「${readyToReview[0].title}」的行动已经完成了。一起聊聊实际收获，再看看这个目标是否已经实现。`
      : active.length
        ? `想想「${active[0].title}」最近的进展。有什么做得顺利，或者哪里需要一点帮助？`
        : completed.length
          ? '已经完成的目标里，藏着这段时间的收获。先回看一下，再决定是否开启下一段。'
          : reviews.length
            ? `你已经留下 ${reviews.length} 次复盘。上次想做的是「${reviews[0].next}」，现在也可以回头看看。`
            : '还没有目标也没关系。从一个兴趣，或一件最近想做的事开始，我们慢慢理清。'
  const hasReviewMaterial = active.length > 0 || completed.length > 0 || reviews.length > 0

  function skipCurrentCycle() {
    if (!schedule?.due) return
    try {
      updateMyCenter(current => {
        const latest = getAdvisorSchedule(current)
        if (!latest?.due || latest.dueDate !== schedule.dueDate) throw new Error('复盘周期已更新，请重新查看邀请。')
        return { ...current, advisor: { ...(current.advisor ?? defaultSettings), skippedDueDate: latest.dueDate, snoozedUntil: undefined } }
      })
      onNotice('本次复盘邀请已收起；你仍然可以随时和 Mia 回顾。')
    } catch (failure) {
      onNotice(errorMessage(failure))
    }
  }

  function close() {
    setDialog(undefined)
    if (linkedReview) {
      setParams(current => {
        const next = new URLSearchParams(current)
        next.delete('action')
        next.delete('planId')
        return next
      }, { replace: true, preventScrollReset: true })
    }
  }

  return (
    <div className="my-advisor-goals">
      <header className="my-goals-intro">
        <div><span className="my-goals-byline">MY GOALS</span><h2>我的目标</h2><p>让在意的事，慢慢成为真实的成长。</p></div>
        <button type="button" className="btn primary my-goals-new" onClick={() => openAgent({ intent: 'goal' })}><Plus size={16} />和 Mia 一起设目标</button>
      </header>
      <section className="my-goals-weekly" aria-labelledby="my-goals-overview-title">
        <div className="my-goals-weekly-avatar"><MyAdvisorAvatar /></div>
        <div className="my-goals-weekly-main">
          <div className="my-goals-weekly-topline"><span>和 Mia 的轻回顾</span>{schedule?.due && showReminder && <span className="my-goals-weekly-due"><Bell size={12} />本次可以回顾</span>}</div>
          <h3 id="my-goals-overview-title">每一步，都有意义</h3>
          <p>{observation}</p>
          <div className="my-goals-weekly-stats" aria-label="目标记录统计"><span><strong>{active.length}</strong> 个正在推进</span><i aria-hidden="true" /><span><strong>{completed.length}</strong> 个已达成</span></div>
          <div className="my-goals-weekly-actions">
            {hasReviewMaterial ? <button type="button" className="btn primary" onClick={() => openAgent({ intent: 'review' })}><MessageCircle size={15} />和 Mia 回顾（约 5 分钟）<ArrowRight size={14} /></button> : <p>有一些目标或收获后，再一起回顾也不迟。</p>}
            {schedule?.due && !schedule.skipped && !schedule.snoozed && <><button type="button" className="my-goals-subtle-action" onClick={() => setDialog('reschedule')}>另约时间</button><button type="button" className="my-goals-subtle-action" onClick={skipCurrentCycle}>这次跳过</button></>}
            {schedule?.snoozed && <span className="my-goals-snoozed">已约 {center.advisor?.snoozedUntil} 再聊 <button type="button" onClick={() => setDialog('reschedule')}>更改</button></span>}
            {schedule?.skipped && <span className="my-goals-skipped">本次已跳过；你仍可随时主动回顾。</span>}
          </div>
          <small className="my-goals-local-note">Mia 目前是本地文字引导原型，尚未连接真实 AI；复盘邀请只在打开本页时显示，不会推送。</small>
        </div>
      </section>
      <MyStagePlans center={center} onNotice={onNotice} />
      <details ref={historyRef} className="card my-advisor-panel my-advisor-review-section" open={showHistory}>
        <summary className="my-advisor-review-summary">
          <span className="my-advisor-icon"><CalendarClock size={20} /></span>
          <span className="my-advisor-review-heading"><strong id={reviewTitle}>复盘设置与历史</strong><small>{schedule ? `${scheduleLabel(settings)} · ${schedule.due && schedule.snoozed ? '已另约' : schedule.due && schedule.skipped ? '本次已跳过' : schedule.due ? '可以回顾' : '下次 ' + displayDate(schedule.dueDate)}` : '设置复盘节奏，查看之前的回顾'}</small></span>
          {showReminder && <span className="my-advisor-due-tag"><Bell size={13} />待复盘</span>}
          <ChevronDown className="my-advisor-review-chevron" size={18} aria-hidden="true" />
        </summary>
        <div className="my-advisor-review-content">
          <div className="my-advisor-schedule">
            <div><span>复盘节奏</span><strong>{schedule ? scheduleLabel(settings) : '尚未设置'}</strong></div>
            {schedule && <div><span>{schedule.due ? '本次复盘日期' : '下次复盘日期'}</span><strong><time dateTime={schedule.dueDate}>{displayDate(schedule.dueDate)}</time></strong></div>}
            <button type="button" className="btn" onClick={() => setDialog('settings')}>{schedule ? '调整节奏' : '设置节奏'}</button>
          </div>
          {schedule && <div className={showReminder ? 'my-advisor-reminder is-due' : 'my-advisor-reminder'}><Bell size={15} /><span>{showReminder ? '复盘邀请只在打开「我的」时显示。' : settings.reminders ? '进入「我的」时显示到期提醒。' : '站内复盘提醒已关闭；仍可随时主动回顾。'}</span></div>}
          <div className="my-advisor-log">
            <div className="my-advisor-log-head"><h3><ClipboardList size={17} />复盘记录</h3><button type="button" className="btn soft" onClick={() => openAgent({ intent: 'review' })}><MessageCircle size={15} />和 Mia 复盘</button><button type="button" className="btn plain" onClick={() => { setReviewPlanId(undefined); setDialog('review') }}><NotebookPen size={14} />手动记录</button></div>
            {!reviews.length && <p>把最近的感受告诉 Mia，一起整理收获和下一步。你确认后，复盘会保存在这里。</p>}
            {reviews.map(review => {
              const plan = review.planId ? center.plans.find(item => item.id === review.planId) : undefined
              return <details className="my-advisor-entry" key={review.id} data-review-id={review.id} open={showHistory && selectedReviewId === review.id}><summary><time dateTime={review.date}>{displayDate(review.date)}</time>{review.planId && <span>{plan?.title ?? '目标已移除'}</span>}</summary><dl>
                {review.periodDueDate && <div><dt>复盘周期</dt><dd><time dateTime={review.periodDueDate}>{displayDate(review.periodDueDate)}</time></dd></div>}
                <div><dt>收获</dt><dd>{review.win}</dd></div><div><dt>难点</dt><dd>{review.challenge}</dd></div><div><dt>下一步</dt><dd>{review.next}</dd></div>
              </dl></details>
            })}
          </div>
        </div>
      </details>
      {dialog === 'settings' && !linkedReview && <AdvisorSettingsEditor settings={settings} close={close} onSaved={() => { close(); onNotice('复盘设置已保存。') }} />}
      {dialog === 'reschedule' && schedule?.due && !schedule.skipped && <AdvisorRescheduleEditor dueDate={schedule.dueDate} close={close} onSaved={date => { close(); onNotice(date === todayKey() ? '今天先收起复盘邀请，明天再打开时可以继续。' : `已安排在 ${displayDate(date)} 再聊。`) }} />}
      {(dialog === 'review' || linkedReview) && <AdvisorReviewEditor center={center} initialPlanId={linkedReview ? params.get('planId') ?? undefined : reviewPlanId} close={close} onSaved={() => { close(); onNotice('复盘已保存，可在复盘记录中回看。') }} />}
    </div>
  )
}
