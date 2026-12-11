import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowRight, CalendarDays, Check, CheckCheck, ChevronDown, Flag, MessageCircle, Pause, Pencil, Play, Plus, RotateCcw, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { newId, todayKey } from '../core/store'
import { updateMyCenter } from './my-center-store'
import type { Evidence, GrowthDirection, MyCenter, StagePlan } from './my-center-store'
import { useMyAgent } from './my-agent-context'
import { canLinkGoal, getGoalCategory, getGoalPeriod, goalCategories, goalPeriods, goalPeriodsForEditor, goalsForPerspective, periodHorizon } from './my-goals-model'
import type { GoalCategory, GoalPeriod, GoalPerspective, GoalStatusFilter } from './my-goals-model'
import './my-stage-plans.css'

const errorMessage = (error: unknown) => error instanceof Error ? error.message : '暂时无法保存，请稍后再试。'
const categoryColors = ['blue', 'green', 'amber', 'rose'] as const
const categoryColorNames: Record<typeof categoryColors[number], string> = { blue: '天空蓝', green: '鼠尾草绿', amber: '暖杏色', rose: '柔和粉' }
const priorityLabels = { first: '优先推进', focus: '重点关注', flexible: '灵活安排', later: '稍后再议' } as const

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(value + 'T12:00:00')
  return year >= 1900 && year <= 9999 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}
function schoolYear(date = new Date()) {
  const start = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1
  return `${start}-${start + 1}`
}
function createDraft(period: GoalPeriod = 'term'): StagePlan {
  if (period === 'future' || period === 'recent') period = 'term'
  return { id: newId(), title: '', focus: '学科学习', period, category: 'academic', priority: 'focus', progressNote: '', horizon: periodHorizon(period), startDate: '', endDate: '', successCriteria: '', review: '', createdAt: new Date().toISOString(), status: 'active', steps: [], why: '', relatedGoalId: '', ended: false }
}
function periodLabel(period: GoalPeriod) {
  return goalPeriods.find(item => item.id === period)?.label ?? (period === 'recent' ? '近期（旧目标）' : '长期方向（历史）')
}
function PlanDialog({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const trigger = document.activeElement
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close(); if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={ref} className={`my-planning-dialog${wide ? ' is-wide' : ''}`} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}>
    <div className="my-planning-dialog-head"><h2 id={titleId}>{title}</h2><button type="button" className="btn btn-square plain" aria-label="关闭目标窗口" onClick={close}><X size={18} /></button></div>{children}
  </dialog>
}

function PlanEditor({ initial, editing, center, close, onSave }: { initial: StagePlan; editing: boolean; center: MyCenter; close: () => void; onSave: () => void }) {
  const [draft, setDraft] = useState(() => ({ ...initial, period: getGoalPeriod(initial), category: getGoalCategory(initial) }))
  const periodOptions = goalPeriodsForEditor(editing ? initial : undefined)
  const [error, setError] = useState('')
  const errorRef = useRef<HTMLParagraphElement>(null)
  const customCategories = center.customCategories ?? []
  const categoryLabel = goalCategories.find(item => item.id === draft.category)?.label ?? '学科学习'

  function submit(event: FormEvent) {
    event.preventDefault()
    const next = { ...draft, title: draft.title.trim(), successCriteria: draft.successCriteria.trim(), why: draft.why?.trim() ?? '', progressNote: draft.progressNote?.trim() ?? '', steps: draft.steps.map(step => ({ ...step, title: step.title.trim() })) }
    let validation = ''
    if (!next.title) validation = '给这个目标取一个名字吧。'
    else if (!periodOptions.some(period => period.id === next.period)) validation = '请选择本周、本月、学期或学年。长远方向可以先放在梦想清单里。'
    else if ((next.startDate && !validDate(next.startDate)) || (next.endDate && !validDate(next.endDate))) validation = '请填写有效日期，或先留空。'
    else if (next.startDate && next.endDate && next.endDate < next.startDate) validation = '希望完成时间不能早于开始日期。'
    else if (next.steps.some(step => !step.title)) validation = '请填写行动内容，或移除空白项。'
    else if (next.steps.some(step => step.date && !validDate(step.date))) validation = '行动日期无效，请检查后再保存。'
    else if (next.steps.some(step => step.duration !== undefined && (!Number.isInteger(step.duration) || step.duration < 5 || step.duration > 480))) validation = '行动时长请填写 5–480 分钟的整数。'
    else if (next.category === 'custom' && !customCategories.some(item => item.id === next.customCategoryId)) validation = '请先选择一个自定义类别。'
    else if (next.relatedGoalId && !canLinkGoal(center.plans, next.id, next.relatedGoalId)) validation = '这些目标已经互相关联，请选择另一个方向。'
    if (validation) { setError(validation); window.requestAnimationFrame(() => errorRef.current?.focus()); return }
    try {
      updateMyCenter(current => {
        const existing = current.plans.find(plan => plan.id === next.id)
        if (editing && !existing) throw new Error('目标已被移除，请关闭窗口后重新查看。')
        if (existing?.status === 'completed') throw new Error('请先重新开启这个目标，再编辑内容。')
        if (next.relatedGoalId && (!current.plans.some(plan => plan.id === next.relatedGoalId) || !canLinkGoal(current.plans, next.id, next.relatedGoalId))) throw new Error('关联方向已变化，请重新选择。')
        if (next.category === 'custom' && !current.customCategories?.some(item => item.id === next.customCategoryId)) throw new Error('这个自定义类别已被移除，请重新选择。')
        const saved: StagePlan = { ...existing, ...next, focus: next.category === getGoalCategory(initial) ? initial.focus : next.category === 'custom' ? current.customCategories?.find(item => item.id === next.customCategoryId)?.name ?? '自定义类别' : categoryLabel, horizon: next.period === getGoalPeriod(initial) ? initial.horizon : periodHorizon(next.period), steps: next.steps.map(step => ({ ...step, done: existing?.steps.find(item => item.id === step.id)?.done ?? false })), review: existing?.review ?? next.review }
        return { ...current, plans: existing ? current.plans.map(plan => plan.id === next.id ? saved : plan) : [saved, ...current.plans] }
      })
      onSave()
    } catch (failure) { setError(errorMessage(failure)) }
  }

  const relatedOptions = center.plans.filter(plan => plan.id !== draft.id && canLinkGoal(center.plans, draft.id, plan.id))
  return <PlanDialog title={editing ? '调整目标内容' : '设定一个目标'} close={close} wide>
    <form className="my-planning-form" onSubmit={submit}>
      <p className="my-planning-form-intro">先说清楚你想实现什么；行动计划是之后要做的具体小事。两者可以分别调整。</p>
      <label>目标：我想实现什么？<input autoFocus required maxLength={100} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} placeholder="例如：能独立读懂一本英文故事书" /></label>
      <div className="my-planning-fields"><label>目标周期<select value={draft.period} onChange={event => setDraft({ ...draft, period: event.target.value as GoalPeriod })}>{periodOptions.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}</select><small className="my-planning-help">决定它显示在本周、本月、学期或学年的视角里。</small></label><label>目标类别<select value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as GoalCategory })}>{goalCategories.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label></div>
      {draft.category === 'custom' && <label>选择自定义类别<select value={draft.customCategoryId ?? ''} onChange={event => setDraft({ ...draft, customCategoryId: event.target.value })}><option value="">请选择</option>{customCategories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{customCategories.length === 0 && <small>先在筛选菜单里的“类别管理”添加一个类别。</small>}</label>}
      <details className="my-planning-more"><summary>补充目标信息（选填） <ChevronDown size={14} /></summary><div className="my-planning-fields"><label>推进优先级<select value={draft.priority ?? 'focus'} onChange={event => setDraft({ ...draft, priority: event.target.value as StagePlan['priority'] })}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>希望完成日期<input type="date" min={draft.startDate || '1900-01-01'} value={draft.endDate} onChange={event => setDraft({ ...draft, endDate: event.target.value })} /><small className="my-planning-help">这是你预期实现目标的日期，和目标周期不同。</small></label></div><label>最近的真实进展<textarea maxLength={1200} rows={2} value={draft.progressNote ?? ''} onChange={event => setDraft({ ...draft, progressNote: event.target.value })} placeholder="写下最近发生了什么、试过什么，或遇到的困难。没有进展时也可以留空。" /></label><label>为什么这对我重要<textarea maxLength={1000} rows={2} value={draft.why ?? ''} onChange={event => setDraft({ ...draft, why: event.target.value })} placeholder="从自己真正感兴趣的事情出发…" /></label><label>看到什么变化，就说明有进步<textarea maxLength={1500} rows={2} value={draft.successCriteria} onChange={event => setDraft({ ...draft, successCriteria: event.target.value })} placeholder="例如：合上书，能用自己的话说清楚故事的主要内容" /></label><div className="my-planning-fields"><label>开始日期<input type="date" min="1900-01-01" value={draft.startDate} onChange={event => setDraft({ ...draft, startDate: event.target.value })} /></label><label>关联一个更大的方向<select value={draft.relatedGoalId ?? ''} onChange={event => setDraft({ ...draft, relatedGoalId: event.target.value })}><option value="">暂不关联</option>{relatedOptions.map(plan => <option value={plan.id} key={plan.id}>{plan.title}</option>)}</select></label></div></details>
      <fieldset className="my-planning-steps-editor"><legend>行动计划：下一步具体做什么？</legend><p>目标描述你想实现的变化；行动是你准备尝试的具体小事。可以先保存目标，再随时补行动。</p>{draft.steps.map((step, index) => <div className="my-planning-step-editor" key={step.id}><div className="my-planning-step-input"><span>{String(index + 1).padStart(2, '0')}</span><input aria-label={`第 ${index + 1} 项行动`} maxLength={160} value={step.title} onChange={event => setDraft({ ...draft, steps: draft.steps.map(item => item.id === step.id ? { ...item, title: event.target.value } : item) })} placeholder="例如：找一篇短文，先读十分钟" /><button type="button" className="btn btn-square plain" aria-label={`移除第 ${index + 1} 项行动`} onClick={() => setDraft({ ...draft, steps: draft.steps.filter(item => item.id !== step.id) })}><X size={16} /></button></div><details className="my-planning-step-schedule-disclosure"><summary>{step.date || step.time || step.duration ? '已安排时间 · 修改' : '安排时间（选填）'}<ChevronDown size={13} /></summary><div className="my-planning-step-schedule"><label>日期<input type="date" value={step.date ?? ''} onChange={event => setDraft({ ...draft, steps: draft.steps.map(item => item.id === step.id ? { ...item, date: event.target.value } : item) })} /></label><label>时间<input type="time" value={step.time ?? ''} onChange={event => setDraft({ ...draft, steps: draft.steps.map(item => item.id === step.id ? { ...item, time: event.target.value } : item) })} /></label><label>时长（分钟）<input type="number" min={5} max={480} step={5} value={step.duration ?? ''} onChange={event => setDraft({ ...draft, steps: draft.steps.map(item => item.id === step.id ? { ...item, duration: event.target.value ? Number(event.target.value) : undefined } : item) })} /></label></div></details></div>)}<button type="button" className="btn plain" disabled={draft.steps.length >= 30} onClick={() => setDraft({ ...draft, steps: [...draft.steps, { id: newId(), title: '', done: false }] })}><Plus size={15} />添加行动</button></fieldset>
      {error && <p ref={errorRef} tabIndex={-1} className="error-message" role="alert">{error}</p>}
      <div className="my-planning-form-actions"><button type="button" className="btn" onClick={close}>取消</button><button type="submit" className="btn primary"><Check size={16} />保存目标</button></div>
    </form>
  </PlanDialog>
}

function ActionPlanEditor({ plan, close, onSaved }: { plan: StagePlan; close: () => void; onSaved: () => void }) {
  const [steps, setSteps] = useState(() => plan.steps.map(step => ({ ...step })))
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const next = steps.map(step => ({ ...step, title: step.title.trim() }))
    let validation = ''
    if (next.some(step => !step.title)) validation = '请填写行动内容，或移除空白项。'
    else if (next.some(step => step.date && !validDate(step.date))) validation = '行动日期无效，请检查后再保存。'
    else if (next.some(step => step.duration !== undefined && (!Number.isInteger(step.duration) || step.duration < 5 || step.duration > 480))) validation = '行动时长请填写 5–480 分钟的整数。'
    if (validation) { setError(validation); return }

    try {
      updateMyCenter(current => {
        const latest = current.plans.find(item => item.id === plan.id)
        if (!latest) throw new Error('这个目标已被移除，请重新查看。')
        return { ...current, plans: current.plans.map(item => item.id === plan.id ? { ...latest, steps: next } : item) }
      })
      onSaved()
    } catch (failure) { setError(errorMessage(failure)) }
  }

  return <PlanDialog title="调整行动计划" close={close} wide>
    <form className="my-planning-form my-action-plan-form" onSubmit={submit}>
      <div className="my-action-plan-context"><small>对应目标</small><strong>{plan.title}</strong></div>
      <p className="my-planning-form-intro">目标是你想实现的变化；行动计划是接下来准备做的具体小事。勾选行动只记录进度，是否达成目标由你在回顾后决定。</p>
      {steps.length === 0 && <p className="my-action-plan-empty">还没有行动安排。可以从一件 10 分钟内能开始的小事写起；暂时没想好也可以先保存。</p>}
      {steps.map((step, index) => <div className="my-planning-step-editor" key={step.id}>
        <div className="my-planning-step-input"><span>{String(index + 1).padStart(2, '0')}</span><input aria-label={`第 ${index + 1} 项行动`} autoFocus={index === 0 && steps.length === 1 && !steps[0].title} maxLength={160} value={step.title} onChange={event => setSteps(current => current.map(item => item.id === step.id ? { ...item, title: event.target.value } : item))} placeholder="例如：找一篇短文，先读十分钟" /><button type="button" className="btn btn-square plain" aria-label={`移除第 ${index + 1} 项行动`} onClick={() => setSteps(current => current.filter(item => item.id !== step.id))}><X size={16} /></button></div>
        <details className="my-planning-step-schedule-disclosure"><summary>{step.date || step.time || step.duration ? '已安排时间 · 修改' : '安排时间（选填）'}<ChevronDown size={13} /></summary><div className="my-planning-step-schedule"><label>日期<input type="date" value={step.date ?? ''} onChange={event => setSteps(current => current.map(item => item.id === step.id ? { ...item, date: event.target.value } : item))} /></label><label>时间<input type="time" value={step.time ?? ''} onChange={event => setSteps(current => current.map(item => item.id === step.id ? { ...item, time: event.target.value } : item))} /></label><label>时长（分钟）<input type="number" min={5} max={480} step={5} value={step.duration ?? ''} onChange={event => setSteps(current => current.map(item => item.id === step.id ? { ...item, duration: event.target.value ? Number(event.target.value) : undefined } : item))} /></label></div></details>
      </div>)}
      <button type="button" className="btn plain my-action-plan-add" disabled={steps.length >= 30} onClick={() => setSteps(current => [...current, { id: newId(), title: '', done: false }])}><Plus size={15} />添加一项行动</button>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="my-planning-form-actions"><button type="button" className="btn" onClick={close}>取消</button><button type="submit" className="btn primary"><Check size={16} />保存行动计划</button></div>
    </form>
  </PlanDialog>
}

function CompletionDialog({ plan, close, onSaved }: { plan: StagePlan; close: () => void; onSaved: () => void }) {
  const [reflection, setReflection] = useState(plan.review)
  const [saveToArchive, setSaveToArchive] = useState(false)
  const [error, setError] = useState('')
  return <PlanDialog title="为这次成长留个记录" close={close}><form className="my-planning-form" onSubmit={event => {
    event.preventDefault()
    if (!reflection.trim()) { setError('写下一点具体变化，再确认达成吧。'); return }
    try {
      updateMyCenter(current => {
        const latest = current.plans.find(item => item.id === plan.id)
        if (!latest) throw new Error('这个目标已被移除。')
        const evidence = [...current.evidence]
        if (saveToArchive && !evidence.some(item => item.planId === plan.id)) {
          const date = todayKey()
          const record: Evidence = { id: newId(), planId: plan.id, title: latest.title, kind: 'milestone', academicYear: schoolYear(), date, organization: current.profile.school ?? '', subject: '', score: '', level: '', body: reflection.trim(), createdAt: new Date().toISOString() }
          evidence.unshift(record)
        }
        return { ...current, evidence, plans: current.plans.map(item => item.id === plan.id ? { ...item, status: 'completed', paused: false, ended: false, review: reflection.trim() } : item) }
      }); onSaved()
    } catch (failure) { setError(errorMessage(failure)) }
  }}><p className="my-planning-form-intro">「{plan.title}」{plan.successCriteria ? `期待的变化是：${plan.successCriteria}` : '带给你哪些实际变化？'}。行动清单仅供回顾，由你判断目标是否达成。</p><label>我做到了什么，有什么具体例子？<textarea autoFocus required rows={4} maxLength={1500} value={reflection} onChange={event => setReflection(event.target.value)} placeholder="例如：不用查词就读完了这一章，还能给朋友讲出故事…" /></label><label className="my-planning-archive-check"><input type="checkbox" checked={saveToArchive} onChange={event => setSaveToArchive(event.target.checked)} />同时把这次达成和回顾保存到成长档案</label>{error && <p className="error-message" role="alert">{error}</p>}<div className="my-planning-form-actions"><button type="button" className="btn" onClick={close}>再想想</button><button type="submit" className="btn primary"><CheckCheck size={16} />确认达成并保存</button></div></form></PlanDialog>
}

function CustomCategoryManager({ center, onNotice }: { center: MyCenter; onNotice: (message: string) => void }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<typeof categoryColors[number]>('blue')
  const [error, setError] = useState('')
  function addCategory(event: FormEvent) {
    event.preventDefault()
    const value = name.trim()
    if (!value || value.length > 24) { setError('类别名称请控制在 1–24 个字。'); return }
    try {
      updateMyCenter(current => {
        const categories = current.customCategories ?? []
        if (categories.some(item => item.name.toLocaleLowerCase() === value.toLocaleLowerCase())) throw new Error('这个类别已经存在。')
        return { ...current, customCategories: [...categories, { id: newId(), name: value, color }] }
      })
      setName(''); setError(''); onNotice('自定义类别已添加。')
    } catch (failure) { setError(errorMessage(failure)) }
  }
  function remove(id: string) {
    try {
      updateMyCenter(current => {
        if (current.plans.some(plan => plan.customCategoryId === id)) throw new Error('还有目标正在使用这个类别，请先为这些目标更换类别。')
        return { ...current, customCategories: (current.customCategories ?? []).filter(item => item.id !== id) }
      })
      setError(''); onNotice('自定义类别已移除。')
    } catch (failure) { setError(errorMessage(failure)) }
  }
  return <div className="my-goal-category-manager"><form onSubmit={addCategory}><label>新类别<input value={name} maxLength={24} onChange={event => setName(event.target.value)} placeholder="例如：身心健康" /></label><label>颜色<select value={color} onChange={event => setColor(event.target.value as typeof color)}>{categoryColors.map(item => <option key={item} value={item}>{categoryColorNames[item]}</option>)}</select></label><button className="btn soft" type="submit"><Plus size={14} />添加</button></form>{(center.customCategories ?? []).length > 0 && <ul>{center.customCategories?.map(item => <li key={item.id}><span className={`my-goal-category category-color-${item.color}`}>{item.name}</span><button type="button" className="btn plain" onClick={() => remove(item.id)}>移除</button></li>)}</ul>}{error && <p className="error-message" role="alert">{error}</p>}</div>
}

function PlanCard({ plan, center, highlighted, onOpen, onNotice }: { plan: StagePlan; center: MyCenter; highlighted?: boolean; onOpen: () => void; onNotice: (message: string) => void }) {
  const { openAgent } = useMyAgent()
  const [error, setError] = useState('')
  const complete = plan.status === 'completed'
  const paused = !complete && plan.paused
  const ended = !complete && plan.ended
  const overdue = !complete && !paused && !ended && Boolean(plan.endDate && plan.endDate < todayKey())
  const nextStep = plan.steps.find(step => !step.done)
  const done = plan.steps.filter(step => step.done).length
  const category = getGoalCategory(plan)
  const period = getGoalPeriod(plan)
  const customCategory = plan.customCategoryId ? center.customCategories?.find(item => item.id === plan.customCategoryId) : undefined
  const categoryName = category === 'custom' ? customCategory?.name ?? '自定义类别' : goalCategories.find(item => item.id === category)?.label
  const colorClass = customCategory ? `category-color-${customCategory.color}` : ''
  const id = useId()
  function toggleStep(stepId: string, checked: boolean) {
    try {
      updateMyCenter(current => {
        const latest = current.plans.find(item => item.id === plan.id)
        if (!latest) throw new Error('目标已被移除，请刷新后重试。')
        if (latest.status === 'completed' || latest.paused || latest.ended) throw new Error('请先重新开启这个目标，再调整行动。')
        return { ...current, plans: current.plans.map(item => item.id === plan.id ? { ...latest, steps: latest.steps.map(step => step.id === stepId ? { ...step, done: checked } : step) } : item) }
      })
      setError(''); if (checked) onNotice('行动已更新，目标进展也同步了。')
    } catch (failure) { setError(errorMessage(failure)) }
  }
  const stateLabel = complete ? '已达成' : paused ? '已暂停' : ended ? '已停止推进' : overdue ? '待调整' : plan.startDate > todayKey() ? '待开始' : '进行中'
  return <article className={`my-goal-card category-${category}${complete ? ' is-complete' : ''}${paused ? ' is-paused' : ''}${highlighted ? ' is-highlighted' : ''}`} data-plan-id={plan.id}>
    <div className="my-goal-card-meta"><span className={`my-goal-category ${colorClass}`}>{categoryName}</span><span>{periodLabel(period)}</span>{plan.priority && <span className="my-goal-priority">{priorityLabels[plan.priority]}</span>}<span className={`my-goal-state${overdue ? ' is-attention' : ''}`}>{stateLabel}</span></div>
    <button type="button" className="my-goal-title-button" aria-labelledby={id} onClick={onOpen}><h3 id={id}>{plan.title}</h3><span>查看详情 <ArrowRight size={14} /></span></button>
    {plan.progressNote && <p className="my-goal-progress-note">{plan.progressNote}</p>}
    {nextStep && <div className="my-goal-next"><label><input type="checkbox" checked={false} disabled={complete || Boolean(paused) || Boolean(ended)} aria-label={`完成行动：${nextStep.title}`} onChange={event => toggleStep(nextStep.id, event.target.checked)} /><span><strong>{nextStep.title}</strong><small>{[nextStep.date, nextStep.time, nextStep.duration ? `${nextStep.duration} 分钟` : ''].filter(Boolean).join(' · ') || '尚未安排时间'}</small></span></label></div>}
    {!nextStep && plan.steps.length === 0 && !complete && !paused && !ended && <div className="my-goal-next"><span>下一步行动</span><button type="button" onClick={onOpen}>还没安排，打开目标并添加第一步 <ArrowRight size={14} /></button></div>}
    <div className="my-goal-card-footnote">{plan.steps.length > 0 && <span>{done} / {plan.steps.length} 项行动完成</span>}{plan.endDate && <span><CalendarDays size={13} />希望在 {plan.endDate.replaceAll('-', '.')} 前</span>}</div>
    <div className="my-goal-card-actions"><button type="button" onClick={() => openAgent({ intent: complete ? 'review' : 'chat', planId: plan.id })}><MessageCircle size={14} />{complete ? '和 Mia 复盘' : '和 Mia 讨论下一步'}</button></div>
    {error && <p className="error-message" role="alert">{error}</p>}
  </article>
}

function PlanDetails({ plan, center, relatedGoal, direction, close, onEdit, onEditActions, onDelete, onComplete, onNotice }: { plan: StagePlan; center: MyCenter; relatedGoal?: StagePlan; direction?: GrowthDirection; close: () => void; onEdit: () => void; onEditActions: () => void; onDelete: () => void; onComplete: () => void; onNotice: (message: string) => void }) {
  const { openAgent } = useMyAgent()
  const [error, setError] = useState('')
  const complete = plan.status === 'completed'
  const paused = !complete && plan.paused
  const ended = !complete && plan.ended
  const customCategory = plan.customCategoryId ? center.customCategories?.find(item => item.id === plan.customCategoryId) : undefined
  const categoryName = getGoalCategory(plan) === 'custom' ? customCategory?.name ?? '自定义类别' : goalCategories.find(item => item.id === getGoalCategory(plan))?.label
  function changePlan(change: (current: StagePlan) => StagePlan, message: string) {
    try {
      updateMyCenter(current => {
        const latest = current.plans.find(item => item.id === plan.id)
        if (!latest) throw new Error('目标已被移除，请重新查看。')
        return { ...current, plans: current.plans.map(item => item.id === plan.id ? change(latest) : item) }
      })
      setError(''); onNotice(message)
    } catch (failure) { setError(errorMessage(failure)) }
  }
  function toggleAction(stepId: string, done: boolean) {
    changePlan(current => {
      if (current.status === 'completed' || current.paused || current.ended) throw new Error('请先重新开启目标，再调整行动。')
      return { ...current, steps: current.steps.map(step => step.id === stepId ? { ...step, done } : step) }
    }, '行动进展已保存。')
  }
  const statusText = complete ? '已达成' : paused ? '已暂停' : ended ? '已停止推进（未达成）' : '进行中'
  return <PlanDialog title="目标详情" close={close} wide>
    <div className="my-goal-detail">
      <div className="my-goal-detail-overview"><div><span className={`my-goal-category${customCategory ? ` category-color-${customCategory.color}` : ''}`}>{categoryName}</span><span>{periodLabel(getGoalPeriod(plan))}</span>{plan.priority && <span>{priorityLabels[plan.priority]}</span>}</div><h3>{plan.title}</h3><p>{statusText}{plan.endDate ? ` · 计划完成于 ${plan.endDate}` : ''}</p></div>
      {plan.why && <section><h4>为什么重要</h4><p>{plan.why}</p></section>}
      {plan.successCriteria && <section><h4><Flag size={15} />我期待看到的变化</h4><p>{plan.successCriteria}</p></section>}
      <section><h4>最近的真实进展</h4><p className="my-goal-detail-progress">{plan.progressNote || '还没有记录进展。可以在编辑目标时记下最近发生的事。'}</p></section>
      <section className="my-goal-action-section"><div className="my-goal-action-heading"><h4>行动计划 <small>{plan.steps.length > 0 ? `${plan.steps.filter(step => step.done).length}/${plan.steps.length} 项已完成` : '还没有行动'}</small></h4>{!complete && <button type="button" className="btn plain" onClick={onEditActions}><Pencil size={13} />{plan.steps.length > 0 ? '调整行动安排' : '安排第一步'}</button>}</div><p className="my-goal-action-explainer">目标说的是想实现什么；行动计划写接下来准备做的具体小事。完成一项行动不等于目标已经达成。</p>{plan.steps.length > 0 ? <ul className="my-goal-detail-steps">{plan.steps.map(step => <li key={step.id}><label><input type="checkbox" checked={step.done} disabled={complete || Boolean(paused) || Boolean(ended)} onChange={event => toggleAction(step.id, event.target.checked)} /><span className={step.done ? 'is-done' : ''}>{step.title}<small>{[step.date, step.time, step.duration ? `${step.duration} 分钟` : ''].filter(Boolean).join(' · ') || '尚未安排时间'}</small></span></label></li>)}</ul> : <div className="my-goal-action-empty"><span>这个目标已经保存。准备好时，可以从一件容易开始的小事行动。</span>{!complete && <button type="button" className="btn soft" onClick={onEditActions}><Plus size={14} />安排第一步</button>}</div>}</section>
      {relatedGoal && <section><h4>关联目标</h4><p>{relatedGoal.title}</p></section>}
      {direction && <section><h4>关联成长方向</h4><Link className="my-goal-direction-link" to={'/me?view=journey&map=blueprint&direction=' + encodeURIComponent(direction.kind)}>{direction.title}<ArrowRight size={14} /></Link></section>}
      {plan.review && <section><h4>我的回顾</h4><p>{plan.review}</p></section>}
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="my-goal-detail-actions">
        {!complete && <button className="btn" type="button" onClick={onEdit}><Pencil size={14} />编辑目标</button>}
        {complete ? <button className="btn" type="button" onClick={() => changePlan(current => ({ ...current, status: 'active', paused: false, ended: false }), '目标已重新开启。')}><RotateCcw size={14} />重新开启</button>
          : <><button className="btn" type="button" onClick={() => changePlan(current => ({ ...current, paused: !current.paused, ended: false }), paused ? '目标已继续。' : '目标已暂停，记录会保留。')}>{paused ? <Play size={14} /> : <Pause size={14} />}{paused ? '继续目标' : '暂时暂停'}</button><button className="btn" type="button" onClick={() => changePlan(current => ({ ...current, ended: !current.ended, paused: false }), ended ? '目标已恢复推进。' : '目标已停止推进（未达成），仍会保留在历史记录。')}>{ended ? <RotateCcw size={14} /> : <Pause size={14} />}{ended ? '恢复推进' : '停止推进（未达成）'}</button><button className="btn soft" type="button" onClick={onComplete}><Check size={14} />记录达成</button></>}
        <button className="btn plain" type="button" onClick={() => openAgent({ intent: 'review', planId: plan.id })}><MessageCircle size={14} />和 Mia 复盘</button><button className="btn plain my-planning-danger" type="button" onClick={onDelete}><Trash2 size={14} />移除</button>
      </div>
    </div>
  </PlanDialog>
}

export function MyStagePlans({ center, onNotice }: { center: MyCenter; onNotice: (message: string) => void }) {
  const { openAgent } = useMyAgent()
  const [params, setParams] = useSearchParams()
  const [editor, setEditor] = useState<{ initial: StagePlan; editing: boolean }>()
  const [editingActions, setEditingActions] = useState<string>()
  const [deleting, setDeleting] = useState<StagePlan>()
  const [completing, setCompleting] = useState<StagePlan>()
  const [deleteError, setDeleteError] = useState('')
  const rootRef = useRef<HTMLElement>(null)
  const selectedPlanId = params.get('planId')
  const requestedPeriod = params.get('period')
  const legacyHorizon = params.get('horizon')
  const selectedPeriod: GoalPerspective | 'future' = requestedPeriod === 'recent' ? 'week'
    : requestedPeriod === 'future' || legacyHorizon === 'long-term' || legacyHorizon === 'next-stage' ? 'future'
      : goalPeriods.some(item => item.id === requestedPeriod) ? requestedPeriod as GoalPerspective
        : legacyHorizon === 'near-term' ? 'week' : legacyHorizon === 'school-year' ? 'year' : 'all'
  const requestedCategory = params.get('category')
  const category: GoalCategory | 'all' = goalCategories.some(item => item.id === requestedCategory) ? requestedCategory as GoalCategory : 'all'
  const status: GoalStatusFilter = ['paused', 'completed', 'ended'].includes(params.get('status') ?? '') ? params.get('status') as GoalStatusFilter : 'active'
  const visible = goalsForPerspective(center.plans, selectedPeriod, status, category)
  const showFutureNotice = selectedPeriod === 'future' || visible.some(plan => getGoalPeriod(plan) === 'future')
  const futureCount = center.plans.filter(plan => getGoalPeriod(plan) === 'future').length
  const linkedEdit = params.get('action') === 'edit' ? center.plans.find(plan => plan.id === params.get('planId')) : undefined
  const linkedNew = params.get('action') === 'new'
  const selectedPlan = selectedPlanId ? center.plans.find(plan => plan.id === selectedPlanId) : undefined
  const actionPlan = editingActions ? center.plans.find(plan => plan.id === editingActions) : undefined

  useEffect(() => {
    if (!selectedPlanId) return
    const frame = window.requestAnimationFrame(() => {
      const target = [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-plan-id]') ?? [])].find(element => element.dataset.planId === selectedPlanId)
      target?.scrollIntoView({ behavior: 'instant', block: 'nearest' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [selectedPlanId])

  function setFilter(key: string, value: string) {
    setParams(current => { const next = new URLSearchParams(current); next.set('view', 'goals'); if (legacyHorizon && !next.has('period')) next.set('period', selectedPeriod); next.delete('horizon'); next.delete('planId'); if (key === 'category' && value !== 'custom') next.delete('customCategoryId'); next.set(key, value); return next }, { preventScrollReset: true })
  }
  function closeLinked() { setParams(current => { const next = new URLSearchParams(current); ['action', 'planId', 'title', 'focus', 'criteria', 'step', 'dreamId'].forEach(key => next.delete(key)); return next }, { replace: true, preventScrollReset: true }) }
  function closeDetails() { setParams(current => { const next = new URLSearchParams(current); next.delete('planId'); return next }, { replace: true, preventScrollReset: true }) }
  function renderCard(plan: StagePlan) { return <PlanCard key={plan.id} plan={plan} center={center} highlighted={params.get('planId') === plan.id} onOpen={() => setParams(current => { const next = new URLSearchParams(current); next.set('view', 'goals'); next.set('planId', plan.id); return next }, { preventScrollReset: true })} onNotice={onNotice} /> }
  const newKey = params.toString()
  const periodTabs: { id: GoalPerspective; label: string }[] = [{ id: 'all', label: '全部' }, { id: 'week', label: '本周' }, { id: 'month', label: '本月' }, { id: 'term', label: '本学期' }, { id: 'year', label: '本学年' }]
  const focusedCurrent = status === 'active'
  const filteredVisible = visible.filter(plan => category !== 'custom' || !params.get('customCategoryId') || plan.customCategoryId === params.get('customCategoryId'))
  return <section ref={rootRef} className="my-planning-root" aria-label="目标工作台">
    <div className="my-goals-toolbar"><nav className="my-goals-periods" aria-label="选择时间视角">{periodTabs.map(item => <button key={item.id} type="button" aria-pressed={selectedPeriod === item.id} onClick={() => setFilter('period', item.id)}>{item.label}</button>)}</nav>
      <details className="my-goals-options" open={category !== 'all' || status !== 'active' || selectedPeriod === 'future'}><summary><SlidersHorizontal size={14} />查看全部 / 筛选<ChevronDown size={13} /></summary><div className="my-goals-options-content">
        <label>类别<select aria-label="筛选目标类别" value={category} onChange={event => setFilter('category', event.target.value)}><option value="all">所有类别</option>{goalCategories.filter(item => item.id !== 'custom').map(item => <option key={item.id} value={item.id}>{item.label}</option>)}{(center.customCategories ?? []).length > 0 && <option value="custom">自定义类别</option>}</select></label>
        {category === 'custom' && <label>自定义类别<select aria-label="筛选自定义类别" value={params.get('customCategoryId') ?? ''} onChange={event => { setParams(current => { const next = new URLSearchParams(current); if (event.target.value) next.set('customCategoryId', event.target.value); else next.delete('customCategoryId'); return next }, { preventScrollReset: true }) }}><option value="">所有自定义类别</option>{center.customCategories?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <label>状态<select aria-label="筛选目标状态" value={status} onChange={event => setFilter('status', event.target.value)}><option value="active">正在推进</option><option value="paused">暂时暂停</option><option value="completed">已达成</option><option value="ended">停止推进（未达成）</option></select></label>
        <button type="button" onClick={() => setEditor({ initial: createDraft(selectedPeriod === 'all' || selectedPeriod === 'future' ? 'term' : selectedPeriod), editing: false })}><Pencil size={13} />自己填写目标</button><Link to="/me?view=journey">探索未来方向<ArrowRight size={13} /></Link><details className="my-goal-category-disclosure"><summary>类别管理<ChevronDown size={13} /></summary><CustomCategoryManager center={center} onNotice={onNotice} /></details>
      </div></details>
    </div>
    {showFutureNotice && <div className="my-goals-future-note"><p>长期升学或职业方向会出现在“全部”里；还没准备好定目标的想法，可以先放进梦想清单慢慢聊。</p><Link to="/me?view=journey">前往成长地图<ArrowRight size={14} /></Link></div>}
    {selectedPeriod === 'week' && <p className="my-goals-perspective-note">这里显示周期为“本周”的目标。同一学期或学年的目标仍在原周期里更新，不会重复出现。</p>}
    {filteredVisible.length > 0 ? <div className="my-goals-grid">{filteredVisible.map(renderCard)}</div>
      : <div className="my-goals-empty"><Sparkles size={19} /><div><strong>{status === 'completed' ? '达成的目标会留在这里' : status === 'paused' ? '暂停的目标会保留在这里' : status === 'ended' ? '停止推进的目标仍可回看' : center.plans.length ? '这个周期还没有目标' : '先从一个小目标开始'}</strong><p>{selectedPeriod === 'week' ? '可以写下这一周真正想做的一件事。' : '从学习、兴趣或生活里挑一件在意的事，和 Mia 一起拆成适合自己的步骤。'}</p><button type="button" className="btn soft" onClick={() => openAgent({ intent: 'goal' })}>和 Mia 一起想想 <ArrowRight size={14} /></button></div>{category !== 'all' && <button type="button" className="btn plain" onClick={() => setFilter('category', 'all')}>查看所有类别</button>}{futureCount > 0 && !showFutureNotice && <Link to="/me?view=journey">我的未来方向<ArrowRight size={14} /></Link>}</div>}
    {focusedCurrent && <Link className="my-goals-idea-strip" to="/me?view=journey&map=dreams"><span><Sparkles size={17} /></span><span><strong>还在探索，暂时不想定成目标？</strong><small>去成长地图收藏愿望，想清楚后再决定要不要行动。</small></span><ArrowRight size={18} /></Link>}
    {linkedNew && <LinkedEditor key={newKey} params={params} center={center} close={closeLinked} onSaved={id => { setParams({ view: 'goals', period: 'all', planId: id }, { replace: true, preventScrollReset: true }); onNotice('目标已保存。详情里可以查看、勾选或调整行动计划。') }} />}
    {linkedEdit && !linkedNew && <PlanEditor key={linkedEdit.id} initial={linkedEdit} editing center={center} close={closeLinked} onSave={() => { setParams({ view: 'goals', period: 'all', planId: linkedEdit.id, ...(linkedEdit.paused ? { status: 'paused' } : {}) }, { replace: true, preventScrollReset: true }); onNotice('目标已更新。') }} />}
    {editor && !linkedNew && !linkedEdit && <PlanEditor key={editor.initial.id} {...editor} center={center} close={() => setEditor(undefined)} onSave={() => { setParams({ view: 'goals', period: 'all', planId: editor.initial.id, ...(editor.initial.paused ? { status: 'paused' } : {}) }, { preventScrollReset: true }); setEditor(undefined); onNotice('目标已保存。详情里可以查看、勾选或调整行动计划。') }} />}
    {selectedPlan && !editor && !linkedNew && !linkedEdit && <PlanDetails plan={selectedPlan} center={center} relatedGoal={center.plans.find(item => item.id === selectedPlan.relatedGoalId)} direction={center.directions?.find(item => item.id === selectedPlan.directionId)} close={closeDetails} onEdit={() => { setEditor({ initial: selectedPlan, editing: true }); closeDetails() }} onEditActions={() => setEditingActions(selectedPlan.id)} onDelete={() => { setDeleteError(''); setDeleting(selectedPlan); closeDetails() }} onComplete={() => setCompleting(selectedPlan)} onNotice={onNotice} />}
    {actionPlan && <ActionPlanEditor key={actionPlan.id} plan={actionPlan} close={() => setEditingActions(undefined)} onSaved={() => { setEditingActions(undefined); onNotice('行动计划已更新。') }} />}
    {completing && <CompletionDialog plan={completing} close={() => setCompleting(undefined)} onSaved={() => { setCompleting(undefined); onNotice('目标已达成，回顾已保存。') }} />}
    {deleting && <PlanDialog title="移除这个目标？" close={() => setDeleting(undefined)}><div className="my-planning-delete"><p>「{deleting.title}」及行动清单将从本机移除。已有复盘记录仍会保留。也可以取消后选择暂停或结束。</p>{deleteError && <p className="error-message" role="alert">{deleteError}</p>}<div><button type="button" className="btn" onClick={() => setDeleting(undefined)}>保留目标</button><button type="button" className="btn my-planning-danger" onClick={() => { try { updateMyCenter(current => ({ ...current, plans: current.plans.filter(plan => plan.id !== deleting.id) })); setDeleting(undefined); onNotice('目标已移除。') } catch (failure) { setDeleteError(errorMessage(failure)) } }}><Trash2 size={15} />确认移除</button></div></div></PlanDialog>}
  </section>
}

function LinkedEditor({ params, center, close, onSaved }: { params: URLSearchParams; center: MyCenter; close: () => void; onSaved: (id: string) => void }) {
  const [initial] = useState(() => {
    const requested = params.get('period')
    const horizon = params.get('horizon')
    const period: GoalPeriod = goalPeriods.some(item => item.id === requested) ? requested as GoalPeriod : horizon === 'long-term' || horizon === 'next-stage' ? 'future' : horizon === 'school-year' ? 'year' : requested === 'recent' || horizon === 'near-term' ? 'week' : 'term'
    const draft = createDraft(period)
    const focus = params.get('focus')?.slice(0, 40) || draft.focus
    const actionDates = params.getAll('actionDate')
    const actionTimes = params.getAll('actionTime')
    const actionDurations = params.getAll('actionDuration')
    return { ...draft, title: params.get('title')?.slice(0, 100) ?? '', focus, category: getGoalCategory({ focus }), successCriteria: params.get('criteria')?.slice(0, 1500) ?? '', steps: params.getAll('step').map((title, index) => ({ id: newId(), title: title.trim().slice(0, 160), done: false, date: actionDates[index] ?? undefined, time: actionTimes[index] ?? undefined, duration: actionDurations[index] ? Number(actionDurations[index]) : undefined })).filter(step => step.title).slice(0, 30) }
  })
  return <PlanEditor initial={initial} editing={false} center={center} close={close} onSave={() => onSaved(initial.id)} />
}
