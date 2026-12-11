import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowRight, Check, Heart, MessageCircle, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { newId } from '../core/store'
import type { MyCenter, StagePlan } from './my-center-store'
import { updateMyCenter } from './my-center-store'
import { useMyAgent } from './my-agent-context'
import './my-goal-dreams.css'

type Dream = NonNullable<MyCenter['dreams']>[number]

const errorMessage = (failure: unknown) => failure instanceof Error ? failure.message : '暂时无法保存，请稍后再试。'

function savedGoalHref(plan: StagePlan) {
  const params = new URLSearchParams({ view: 'goals', period: 'all', planId: plan.id })
  if (plan.status === 'completed') params.set('status', 'completed')
  else if (plan.paused) params.set('status', 'paused')
  return '/me?' + params.toString()
}

function DreamDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const trigger = document.activeElement
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={dialogRef} className="my-dream-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}>
    <div className="my-dream-dialog-head"><h2 id={titleId}>{title}</h2><button type="button" className="btn btn-square plain" aria-label="关闭梦想窗口" onClick={close}><X size={18} /></button></div>
    {children}
  </dialog>
}

function DreamEditor({ dream, close, onSaved }: { dream?: Dream; close: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(dream?.title ?? '')
  const [note, setNote] = useState(dream?.note ?? '')
  const [error, setError] = useState('')
  const errorRef = useRef<HTMLParagraphElement>(null)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextTitle = title.trim(), nextNote = note.trim()
    if (!nextTitle || nextTitle.length > 100 || nextNote.length > 1000) {
      setError('用 1–100 字写下愿望，补充的想法可以在 1000 字以内。')
      window.requestAnimationFrame(() => errorRef.current?.focus())
      return
    }
    try {
      updateMyCenter(current => {
        const dreams = current.dreams ?? []
        const existing = dream && dreams.find(item => item.id === dream.id)
        if (dream && !existing) throw new Error('这个愿望已被移除，请关闭窗口后再查看。')
        const saved: Dream = { ...existing, id: existing?.id ?? newId(), title: nextTitle, note: nextNote, createdAt: existing?.createdAt ?? new Date().toISOString() }
        return { ...current, dreams: existing ? dreams.map(item => item.id === saved.id ? saved : item) : [saved, ...dreams] }
      })
      onSaved()
    } catch (failure) { setError(errorMessage(failure)) }
  }
  return <DreamDialog title={dream ? '再聊聊这个愿望' : '收藏一个愿望'} close={close}>
    <form className="my-dream-form" onSubmit={submit}>
      <p>可以是想去的地方、想学的事，或想成为的样子。现在先记下，慢慢来就好。</p>
      <label>我的愿望<input autoFocus required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：有一天能办一场自己的画展" /></label>
      <label>还有一点想法（选填）<textarea rows={4} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} placeholder="是什么让我对这件事心动？" /></label>
      {error && <p ref={errorRef} tabIndex={-1} className="error-message" role="alert">{error}</p>}
      <div className="my-dream-form-actions"><button type="button" className="btn" onClick={close}>再想想</button><button type="submit" className="btn primary"><Check size={15} />{dream ? '保存想法' : '收藏愿望'}</button></div>
    </form>
  </DreamDialog>
}

export function MyGoalDreams({ center, onNotice }: { center: MyCenter; onNotice: (message: string) => void }) {
  const { openAgent } = useMyAgent()
  const [editing, setEditing] = useState<{ dream?: Dream }>()
  const [deleting, setDeleting] = useState<Dream>()
  const [error, setError] = useState('')
  const headingId = useId()
  const dreams = center.dreams ?? []

  function dreamToGoal(dream: Dream) {
    openAgent({ intent: 'goal', dreamId: dream.id, prompt: `我想从梦想清单里的「${dream.title}」开始，和你一起商量一个适合现在的小目标。${dream.note ? `我的想法是：${dream.note}` : ''}`, sendImmediately: true })
  }
  function removeDream() {
    if (!deleting) return
    try {
      updateMyCenter(current => ({ ...current, dreams: (current.dreams ?? []).filter(dream => dream.id !== deleting.id) }))
      setDeleting(undefined)
      onNotice('这个愿望已从清单移除。')
    } catch (failure) { setError(errorMessage(failure)) }
  }

  return <section className="my-dreams" aria-labelledby={headingId}>
    <header className="my-dreams-page-heading"><div><span className="my-kicker">WISHES & POSSIBILITIES</span><h2 id={headingId}>我的梦想清单</h2><p>先把愿望收藏下来，和 Mia 慢慢探索；等你想好要行动时，再把它变成目标。</p></div><button type="button" className="btn primary" onClick={() => setEditing({})}><Plus size={15} />收藏一个愿望</button></header>
    <div className="my-dreams-guidance"><Heart size={17} /><p>愿望可以变化，不必先想好计划或完成日期。你决定开始行动后，Mia 会陪你把愿望整理成一个可调整的目标。</p></div>
    <div className="my-dreams-content">
      {dreams.length > 0 ? <ul className="my-dreams-list">{dreams.map(dream => {
          const goal = dream.convertedGoalId ? center.plans.find(plan => plan.id === dream.convertedGoalId) : undefined
          return <li key={dream.id} className="my-dream-item">
            <div className="my-dream-item-copy"><span className="my-dream-item-spark"><Sparkles size={15} /></span><div><h3>{dream.title}</h3>{dream.note && <p>{dream.note}</p>}{goal ? <Link className="my-dream-goal-link" to={savedGoalHref(goal)}><Check size={13} />已转为目标 · 查看进展<ArrowRight size={13} /></Link> : dream.convertedGoalId ? <span className="my-dream-goal-missing">关联目标已移除，这个愿望仍保留在清单里。</span> : <span className="my-dream-status">还在探索</span>}</div></div>
            <div className="my-dream-item-actions">{!goal && <button type="button" className="my-dream-cocreate" onClick={() => dreamToGoal(dream)}><MessageCircle size={14} />准备行动？和 Mia 一起设为目标<ArrowRight size={13} /></button>}<div className="my-dream-edit-actions"><button type="button" aria-label={`编辑愿望：${dream.title}`} onClick={() => setEditing({ dream })}><Pencil size={14} /></button><button type="button" aria-label={`移除愿望：${dream.title}`} onClick={() => { setError(''); setDeleting(dream) }}><Trash2 size={14} /></button></div></div>
          </li>
        })}</ul> : <div className="my-dreams-empty"><Sparkles size={18} /><div><strong>愿望不必一开始就变成目标</strong><p>先记下让你心动的事，之后再慢慢探索也可以。</p><button type="button" className="my-dream-add" onClick={() => setEditing({})}><Plus size={15} />写下第一个愿望</button></div></div>}
    </div>
    {editing && <DreamEditor dream={editing.dream} close={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); onNotice('愿望已保存，准备好时可以和 Mia 一起迈出第一步。') }} />}
    {deleting && <DreamDialog title="移除这个愿望？" close={() => setDeleting(undefined)}><div className="my-dream-delete"><p>「{deleting.title}」将从梦想清单移除，已经确认的目标和复盘记录会保留。</p>{error && <p className="error-message" role="alert">{error}</p>}<div className="my-dream-form-actions"><button type="button" className="btn" onClick={() => setDeleting(undefined)}>继续收藏</button><button type="button" className="btn my-dream-danger" onClick={removeDream}><Trash2 size={15} />确认移除</button></div></div></DreamDialog>}
  </section>
}
