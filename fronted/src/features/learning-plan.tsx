import { useState } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../core/i18n'
import { newId, updateData, useData } from '../core/store'
import type { Course, Task } from '../core/store'
import { changePlanStatus, confirmPlan, createPlanDraft, newPlanUnit, planPreview, planStatus, tasksForPlan, updateAction } from '../core/learning-plan'
import type { LearningPlan, PlanContent, PlanUnit } from '../core/learning-plan'
import './learning-plan.css'

export function CourseLearningPlan({ course }: { course: Course }) {
  const data = useData()
  const plan = data.learningPlans?.find(item => item.courseId === course.id && item.status !== 'archived')
  const draft = data.learningPlanDrafts?.[course.id]
  const [goal, setGoal] = useState('')
  const [error, setError] = useState('')
  const [previewing, setPreviewing] = useState(false)
  const tasks = tasksForPlan(data, plan?.id ?? '')
  const archived = data.learningPlans?.filter(item => item.courseId === course.id && item.status === 'archived') ?? []

  function run(action: () => void) {
    try { action(); setError(''); setPreviewing(false) }
    catch (error) { setError(error instanceof Error ? error.message : '无法保存学习计划，请重试。') }
  }

  function save(content: PlanContent, id = draft?.id ?? plan?.id ?? newId(), version = draft?.version ?? plan?.version ?? 0) {
    run(() => updateData(current => ({
      ...current, learningPlanDrafts: { ...current.learningPlanDrafts, [course.id]: { id, version, content } },
    })))
  }

  function discard() {
    run(() => updateData(current => {
      const drafts = { ...current.learningPlanDrafts }
      delete drafts[course.id]
      return { ...current, learningPlanDrafts: drafts }
    }))
  }

  const content = draft?.content
  const preview = content && planPreview(content, tasks)
  const setStatus = (status: LearningPlan['status']) => {
    if (plan) run(() => changePlanStatus(plan.id, plan.version, status))
  }

  return <section className="card resource-card-pad learning-plan">
    <h2>{t('学习计划')}</h2>
    {error && <p role="alert">{t(error)}</p>}
    {!content && !plan && <form onSubmit={event => { event.preventDefault(); if (goal.trim()) save(createPlanDraft(course, goal.trim())) }}>
      <label>{t('学习目标')}<input required value={goal} onChange={event => setGoal(event.target.value)} placeholder={t('例如：掌握本章知识并完成练习')} /></label>
      <button className="btn primary">{t('生成计划草稿')}</button>
    </form>}
    {content && <form onSubmit={event => { event.preventDefault(); setPreviewing(true) }}>
      <div className="plan-fields">
        <label>{t('计划名称')}<input required value={content.title} onChange={event => save({ ...content, title: event.target.value })} /></label>
        <label>{t('学习目标')}<input required value={content.outcome} onChange={event => save({ ...content, outcome: event.target.value })} /></label>
        <label>{t('开始日期')}<input required type="date" value={content.start} onChange={event => save({ ...content, start: event.target.value })} /></label>
        <label>{t('结束日期')}<input required type="date" min={content.start} value={content.end} onChange={event => save({ ...content, end: event.target.value })} /></label>
        <label>{t('未来七天行动上限')}<input required type="number" min="1" max="50" value={content.frequency || ''} onChange={event => save({ ...content, frequency: Number(event.target.value) })} /></label>
      </div>
      <p className="muted">{t('填写日期即可排程。未来七天内的行动会同步到「今日」，留空的行动可稍后安排。')}</p>
      {content.stages.map(stage => {
        const patch = (change: Partial<typeof stage>) => save({ ...content, stages: content.stages.map(item => item.id === stage.id ? { ...item, ...change } : item) })
        return <fieldset key={stage.id}>
          <legend>{stage.title || t('学习阶段')}</legend>
          <div className="plan-fields">
            <label>{t('阶段名称')}<input required value={stage.title} onChange={event => patch({ title: event.target.value })} /></label>
            <label>{t('阶段目标')}<input required value={stage.outcome} onChange={event => patch({ outcome: event.target.value })} /></label>
          </div>
          {stage.units.map(unit => {
            const changeUnit = (change: Partial<PlanUnit>) => patch({ units: stage.units.map(item => item.id === unit.id ? { ...item, ...change } : item) })
            const done = tasks.some(task => task.action?.unitId === unit.id && task.done)
            return <fieldset key={unit.id} disabled={done} className="plan-fields">
              <legend>{t(done ? '已完成的行动' : '学习行动')}</legend>
              <label>{t('行动名称')}<input required value={unit.title} onChange={event => changeUnit({ title: event.target.value })} /></label>
              <label>{t('行动日期')}<input type="date" min={content.start} max={content.end} value={unit.date} onChange={event => changeUnit({ date: event.target.value })} /></label>
              <label>{t('时间')}<input type="time" required={Boolean(unit.date)} value={unit.time} onChange={event => changeUnit({ time: event.target.value })} /></label>
              <label>{t('学习分钟数')}<input type="number" required min="1" max="1440" value={unit.minutes || ''} onChange={event => changeUnit({ minutes: Number(event.target.value) })} /></label>
              <label className="plan-check"><input type="checkbox" checked={unit.reminder} onChange={event => changeUnit({ reminder: event.target.checked })} />{t('站内提醒')}</label>
              <button type="button" className="btn" disabled={stage.units.length <= 1} onClick={() => patch({ units: stage.units.filter(item => item.id !== unit.id) })}>{t('移除行动')}</button>
            </fieldset>
          })}
          <div className="resource-actions">
            <button type="button" className="btn" onClick={() => patch({ units: [...stage.units, newPlanUnit()] })}>{t('添加行动')}</button>
            <button type="button" className="btn" disabled={content.stages.length <= 1 || stage.units.some(unit => tasks.some(task => task.done && task.action?.unitId === unit.id))} onClick={() => save({ ...content, stages: content.stages.filter(item => item.id !== stage.id) })}>{t('移除阶段')}</button>
          </div>
        </fieldset>
      })}
      <div className="resource-actions">
        <button type="button" className="btn" onClick={() => save({ ...content, stages: [...content.stages, { id: newId(), title: '', outcome: '', units: [newPlanUnit()] }] })}>{t('添加阶段')}</button>
        <button className="btn primary">{t('预览任务变更')}</button>
        <button type="button" className="btn" onClick={discard}>{t('丢弃草稿')}</button>
      </div>
      {previewing && draft && preview && <section aria-label={t('任务变更预览')}>
        <p role="status">{t('新增')} {preview.add.length} · {t('更新')} {preview.change.length} · {t('移除')} {preview.remove.length}</p>
        {[['新增', preview.add], ['更新', preview.change], ['移除', preview.remove]].map(([label, items]) =>
          (items as { id: string; title: string }[]).length > 0 && <p key={String(label)}>{t(String(label))} · {(items as { id: string; title: string }[]).map(item => item.title).join('、')}</p>)}
        <button type="button" className="btn primary" onClick={() => run(() => confirmPlan(course.id, draft.id, content, draft.version, plan ? '调整学习计划' : '确认学习计划'))}>{t('确认学习计划')}</button>
      </section>}
    </form>}
    {plan && !content && <>
      <h3>{plan.title} <span className="badge">{t(planStatus[plan.status])}</span></h3>
      <p>{plan.outcome}</p>
      <p className="muted">{plan.start} — {plan.end} · {t('已完成行动')} {tasks.filter(task => task.done).length}/{plan.stages.flatMap(stage => stage.units).length}</p>
      {plan.stages.map(stage => <section key={stage.id}>
        <h4>{stage.title}</h4><p>{stage.outcome}</p>
        <ul>{stage.units.map(unit => {
          const task = tasks.find(item => item.action?.unitId === unit.id)
          return <li key={unit.id}>{unit.title} · {unit.date ? unit.date + ' ' + unit.time : t('待安排')}{task?.action && ' · ' + t(actionStatus[task.action.status])}{task?.action?.feedback && <p>{task.action.feedback}</p>}</li>
        })}</ul>
      </section>)}
      <div className="resource-actions">
        {(plan.status === 'active' || plan.status === 'paused') && <>
          <button className="btn primary" onClick={() => save(plan)}>{t('调整计划')}</button>
          <button className="btn" onClick={() => setStatus(plan.status === 'active' ? 'paused' : 'active')}>{t(plan.status === 'active' ? '暂停计划' : '继续计划')}</button>
          <button className="btn" onClick={() => setStatus('completed')}>{t('结束计划')}</button>
        </>}
        {plan.status === 'completed' && <button className="btn" onClick={() => setStatus('archived')}>{t('归档计划')}</button>}
        <Link className="btn" to="/today">{t('查看今日任务')}</Link>
      </div>
      <PlanHistory plan={plan} />
    </>}
    {archived.map(item => <PlanHistory key={item.id} plan={item} />)}
  </section>
}

function PlanHistory({ plan }: { plan: LearningPlan }) {
  return <details>
    <summary>{t(plan.status === 'archived' ? '已归档' : '版本记录')} · {plan.title}</summary>
    {plan.history.slice().reverse().map(entry => <details key={entry.version}>
      <summary>v{entry.version} · {t(entry.reason)} · {new Date(entry.at).toLocaleString()}</summary>
      <p>{entry.content.outcome} · {entry.content.start} — {entry.content.end}</p>
      <ul>{entry.content.stages.map(stage => <li key={stage.id}>{stage.title}<ul>{stage.units.map(unit => <li key={unit.id}>{unit.title} · {unit.date ? unit.date + ' ' + unit.time : t('待安排')}</li>)}</ul></li>)}</ul>
    </details>)}
  </details>
}

const actionStatus = { scheduled: '已安排', in_progress: '进行中', completed: '已完成', rescheduled: '已改期', skipped: '已跳过', needs_review: '待复习' }

export function PlanActionForm({ task, plan, run }: { task: Task; plan?: LearningPlan; run: (action: () => void) => void }) {
  const [date, setDate] = useState(task.date)
  const [time, setTime] = useState(task.time)
  const [reminder, setReminder] = useState(Boolean(task.action?.remindAt))
  const [feedback, setFeedback] = useState(task.action?.feedback ?? '')
  if (!task.action || !plan) return null
  const status = task.action.status
  const editable = plan.status === 'active'
  return <div className="learning-plan">
    <p>{t(actionStatus[status])} · {task.action.minutes} {t('分钟')}</p>
    <form onSubmit={event => {
      event.preventDefault()
      run(() => updateAction(task.id, { feedback, ...(editable && !task.done ? { date, time, reminder } : {}) }))
    }}>
      {editable && !task.done && <div className="plan-fields">
        <label>{t('行动日期')}<input type="date" required min={plan.start} max={plan.end} value={date} onChange={event => setDate(event.target.value)} /></label>
        <label>{t('时间')}<input type="time" required value={time} onChange={event => setTime(event.target.value)} /></label>
        <label className="plan-check"><input type="checkbox" checked={reminder} onChange={event => setReminder(event.target.checked)} />{t('站内提醒')}</label>
      </div>}
      <label>{t('学习反馈')}<textarea value={feedback} onChange={event => setFeedback(event.target.value)} /></label>
      <div className="resource-actions">
        <button className="btn">{t('保存行动')}</button>
        {editable && !task.done && <>
          {status !== 'in_progress' && <button type="button" className="btn" onClick={() => run(() => updateAction(task.id, { status: 'in_progress' }))}>{t('开始学习')}</button>}
          {status !== 'needs_review' && <button type="button" className="btn" onClick={() => run(() => updateAction(task.id, { status: 'needs_review' }))}>{t('标为待复习')}</button>}
          <button type="button" className="btn" onClick={() => run(() => updateAction(task.id, { status: 'skipped' }))}>{t('跳过行动')}</button>
        </>}
      </div>
    </form>
  </div>
}
