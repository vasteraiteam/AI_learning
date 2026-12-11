import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Check, ChevronDown, Compass, MessageCircle, Plus, Send, Sparkles, Target, Volume2, VolumeX, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { newId, todayKey } from '../core/store'
import type { Data } from '../core/store'
import { updateMyCenter } from './my-center-store'
import type { AdvisorMessage, GoalCategory, GoalPeriod, MyCenter, StagePlan } from './my-center-store'
import { MyAdvisorAvatar } from './my-advisor-avatar'
import { getAdvisorSchedule } from './my-advisor-goals'
import { useMyAgent } from './my-agent-context'
import { acceptDirectionDraft, acceptGoalDraft, acceptReviewDraft, agentOpening, appendAgentReply, categoryNames, normalizeGoalDraft, periodNames, personalAgentReply, savedGoalHref } from './my-agent-model'
import type { DirectionDraft, GoalDraft, ReviewDraft } from './my-agent-model'
import './my-agent-panel.css'

const failureText = (error: unknown) => error instanceof Error ? error.message : '暂时没能保存，请重试。'
const viewNames: Record<string, string> = { advisor: '成长概览', goals: '我的目标', insights: '学情分析', journey: '成长地图', archive: '成长档案', data: '档案资料', profile: '个人资料' }
const directionNames = { self: '未来的我', university: '我的大学', 'next-stage': '我的下一站', passion: '兴趣与特长' }
const priorityNames = { first: '优先处理', focus: '重点推进', flexible: '灵活安排', later: '暂缓考虑' }

function confirmationContext(center: MyCenter, messageId: string): MyCenter {
  const saved = center.advisorConversation?.find(message => message.id === messageId)
  if (!saved?.acceptedId) return center
  const text = saved.directionDraft ? '这个方向已经留在成长地图里。我们可以继续探索，也可以为它试一小步。' : saved.reviewDraft ? '这次回顾已经记下了。下一次，我们可以从这里接着聊。' : '目标已经确认了。我们就从适合你的第一步开始，之后也可以随时调整。'
  return { ...center, advisorConversation: [...(center.advisorConversation ?? []), {
    id: newId(), role: 'advisor', text, createdAt: new Date().toISOString(), topic: saved.topic,
    planId: saved.planId ?? saved.reviewDraft?.planId, directionId: saved.directionId,
    directionKind: saved.directionKind,
  }] }
}

function useProposalDraft<T extends GoalDraft | ReviewDraft | DirectionDraft>(message: AdvisorMessage, field: 'draft' | 'reviewDraft' | 'directionDraft', initial: () => T) {
  const [draft, setLocal] = useState<T>(initial)
  const [error, setError] = useState('')
  function setDraft(next: T) {
    setLocal(next)
    try {
      updateMyCenter(current => ({ ...current, advisorConversation: current.advisorConversation?.map(item => item.id === message.id && !item.acceptedId && !item.supersededBy ? { ...item, [field]: next } : item) }))
      setError('')
    } catch (failure) { setError(failureText(failure)) }
  }
  return { draft, setDraft, error, setError }
}

export function MyAgentPanel({ center, data, onNotice }: { center: MyCenter; data: Data; onNotice: (text: string) => void }) {
  const { isOpen, request, openAgent, closeAgent } = useMyAgent()
  const [params] = useSearchParams()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const processed = useRef(0)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [visibleCount, setVisibleCount] = useState(30)
  const [speaking, setSpeaking] = useState(false)
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null)
  const titleId = useId()
  const conversation = center.advisorConversation ?? []
  const last = conversation.at(-1)
  const currentPlan = center.plans.find(plan => plan.id === last?.planId)
  const currentDirection = center.directions?.find(item => item.id === last?.directionId)
  const contextName = currentPlan?.title ?? currentDirection?.title ?? viewNames[params.get('view') ?? 'advisor'] ?? '成长空间'

  useEffect(() => {
    if (!isOpen) return
    const dialog = dialogRef.current!
    const trigger = document.activeElement
    const mobile = window.matchMedia('(max-width: 1199px)')
    const show = () => {
      if (dialog.open) dialog.close()
      if (mobile.matches) dialog.showModal()
      else dialog.show()
    }
    show()
    inputRef.current?.focus({ preventScroll: true })
    mobile.addEventListener('change', show)
    return () => {
      mobile.removeEventListener('change', show)
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !request || request.sequence === processed.current) return
    processed.current = request.sequence
    try {
      updateMyCenter(current => {
        const createdAt = new Date().toISOString()
        const opening: AdvisorMessage = { id: newId(), role: 'advisor', createdAt, ...agentOpening(request, current, data, todayKey()) }
        const history = [...(current.advisorConversation ?? []), opening]
        const prompt = request.prompt?.trim()
        if (request.sendImmediately && prompt) {
          return { ...current, advisorConversation: appendAgentReply(history,
            { id: newId(), role: 'user', text: prompt, createdAt },
            { id: newId(), role: 'advisor', createdAt, ...personalAgentReply(prompt, history, current, data, todayKey()) },
          ) }
        }
        return { ...current, advisorConversation: history }
      })
      setInput(request.sendImmediately ? '' : request.prompt ?? '')
      setError('')
      inputRef.current?.focus({ preventScroll: true })
    } catch (failure) { setError(failureText(failure)) }
  }, [isOpen, request, data])

  useEffect(() => {
    if (isOpen && messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight
  }, [last?.id, isOpen])

  useEffect(() => {
    if (!isOpen && speechRef.current) { window.speechSynthesis?.cancel(); speechRef.current = null; setSpeaking(false) }
    return () => {
      if (speechRef.current) { speechRef.current.onend = null; speechRef.current.onerror = null; window.speechSynthesis?.cancel(); speechRef.current = null }
    }
  }, [isOpen])

  function send(event: FormEvent) {
    event.preventDefault()
    sendText(input)
  }

  function sendText(value: string) {
    const text = value.trim().slice(0, 1000)
    if (!text) return
    try {
      updateMyCenter(current => {
        const history = current.advisorConversation ?? []
        const createdAt = new Date().toISOString()
        return { ...current, advisorConversation: appendAgentReply(history,
          { id: newId(), role: 'user', text, createdAt },
          { id: newId(), role: 'advisor', createdAt, ...personalAgentReply(text, history, current, data, todayKey()) },
        ) }
      })
      setInput(''); setError(''); inputRef.current?.focus()
    } catch (failure) { setError(failureText(failure)) }
  }

  function speak() {
    if (speaking) { window.speechSynthesis.cancel(); speechRef.current = null; setSpeaking(false); return }
    const text = [...conversation].reverse().find(item => item.role === 'advisor')?.text ?? '我在这里。想聊什么都可以从你在意的事开始。'
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'zh-CN'
    utterance.onend = () => { setSpeaking(false); speechRef.current = null }
    utterance.onerror = () => { setSpeaking(false); speechRef.current = null }
    speechRef.current = utterance; setSpeaking(true); window.speechSynthesis.speak(utterance)
  }

  return <>
    {!isOpen && <button type="button" className="my-agent-launcher" onClick={() => openAgent()} aria-label="展开 Mia 成长伙伴"><span><MyAdvisorAvatar /></span><span><strong>Mia 在这里</strong><small>一起想想下一步</small></span><MessageCircle size={19} /></button>}
    <dialog ref={dialogRef} className={`my-agent-panel${speaking ? ' is-speaking' : ''}`} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); closeAgent() }}>
      <header className="my-agent-head"><span className="my-agent-mini-avatar"><MyAdvisorAvatar /></span><div><h2 id={titleId}>Mia <span>你的成长伙伴</span></h2><p>从了解你，到陪你走下一步</p></div><button type="button" aria-label="收起 Mia" onClick={closeAgent}><X size={19} /></button></header>
      <div className="my-agent-context"><span><span className="my-agent-dot" />正在陪你看</span><strong>{contextName}</strong>{typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window && <button type="button" title="朗读最后一条回复" aria-label={speaking ? '停止朗读' : '朗读 Mia 的回复'} onClick={speak}>{speaking ? <VolumeX size={15} /> : <Volume2 size={15} />}</button>}</div>
      <div className="my-agent-feed" ref={messagesRef} role="log" aria-label="与 Mia 的成长对话" aria-live="polite" aria-relevant="additions text">
        {!conversation.length && <div className="my-agent-welcome"><div><MyAdvisorAvatar /></div><h3>慢慢来，我和你一起。</h3><p>一个想法、一点进步，或一个还没想明白的问题，都可以从这里开始。</p></div>}
        {conversation.length > visibleCount && <button type="button" className="my-agent-earlier" onClick={() => setVisibleCount(value => value + 30)}>查看更早的对话</button>}
        {conversation.slice(-visibleCount).map(message => <div key={message.id} className={`my-agent-message is-${message.role}`}><span className="my-agent-speaker">{message.role === 'advisor' ? 'Mia' : '我'}</span><p>{message.text}</p>
          {message.supersededBy && <small className="my-agent-old-proposal">已根据后续讨论更新，请查看下面的新草案。</small>}
          {message.draft && !message.supersededBy && (message.acceptedId ? <Link className="my-agent-saved" to={savedGoalHref(center, message.acceptedId)} onClick={closeAgent}><Check size={14} />已确认 · 查看目标<ArrowRight size={13} /></Link> : <AgentGoalCard key={message.id} message={message} center={center} plan={center.plans.find(plan => plan.id === message.draft?.planId)} onSaved={() => onNotice('目标已确认保存，可以在“我的目标”继续推进。')} />)}
          {message.reviewDraft && !message.supersededBy && (message.acceptedId ? <Link className="my-agent-saved" to={'/me?view=goals&history=1&reviewId=' + encodeURIComponent(message.acceptedId)} onClick={closeAgent}><Check size={14} />回顾已保存 · 查看记录<ArrowRight size={13} /></Link> : <AgentReviewCard message={message} onSaved={() => onNotice('这次复盘已保存，下一次可以接着聊。')} />)}
          {message.directionDraft && !message.supersededBy && (message.acceptedId ? <div className="my-agent-direction-saved"><Link className="my-agent-saved" to={'/me?view=journey&map=blueprint&direction=' + message.directionDraft.kind} onClick={closeAgent}><Check size={14} />方向已留下 · 查看蓝图<ArrowRight size={13} /></Link><button type="button" onClick={() => openAgent({ intent: 'goal', directionId: message.acceptedId })}>为这个方向试一小步<ArrowRight size={13} /></button></div> : <AgentDirectionCard message={message} onSaved={() => onNotice('这个方向已记入成长地图，可以随着你的想法继续变化。')} />)}
          {!message.draft && !message.reviewDraft && message.action === 'goals' && <Link className="my-agent-text-link" to={'/me?view=goals' + (message.planId ? '&action=edit&planId=' + encodeURIComponent(message.planId) : '')} onClick={closeAgent}>打开目标卡片<ArrowRight size={13} /></Link>}
          {!message.draft && message.action === 'insights' && <Link className="my-agent-text-link" to="/me?view=insights" onClick={closeAgent}>查看学情记录<ArrowRight size={13} /></Link>}
          {message.id === last?.id && !!message.suggestions?.length && <div className="my-agent-suggestions" aria-label="可以这样开始">{message.suggestions.map(suggestion => <button type="button" key={suggestion} onClick={() => sendText(suggestion)}>{suggestion}<ArrowRight size={13} /></button>)}</div>}
        </div>)}
      </div>
      <footer className="my-agent-bottom"><div className="my-agent-topics" aria-label="切换交流话题"><button type="button" onClick={() => openAgent({ intent: 'goal' })}><Target size={13} />聊个目标</button><button type="button" onClick={() => openAgent({ intent: 'review', planId: currentPlan?.id })}><MessageCircle size={13} />回顾一下</button><button type="button" onClick={() => openAgent({ intent: 'explore' })}><Compass size={13} />探索未来</button></div>
        <form onSubmit={send} className="my-agent-composer"><textarea ref={inputRef} rows={2} maxLength={1000} aria-label="发给 Mia 的消息" value={input} placeholder="说说你的想法，不用先想好答案…" onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} /><button type="submit" disabled={!input.trim()} aria-label="发送消息"><Send size={17} /></button></form>
        {error && <p className="my-agent-error" role="alert">{error}</p>}
        <p className="my-agent-mode">交互预览 · 本地引导对话，尚未连接 AI 服务</p>
      </footer>
    </dialog>
  </>
}

function AgentGoalCard({ message, center, plan, onSaved }: { message: AdvisorMessage; center: MyCenter; plan?: StagePlan; onSaved: () => void }) {
  const { draft, setDraft, error, setError } = useProposalDraft<GoalDraft>(message, 'draft', () => normalizeGoalDraft(message.draft!, plan))
  const [editing, setEditing] = useState(false)
  function save(event: FormEvent) {
    event.preventDefault()
    try { updateMyCenter(current => confirmationContext(acceptGoalDraft(current, message.id, draft, newId(), new Date().toISOString()), message.id)); onSaved() } catch (failure) { setError(failureText(failure)) }
  }
  function updateSchedule(index: number, change: Partial<{ date: string; time: string; duration: number }>) {
    const actionSchedule = Array.from({ length: draft.steps.length }, (_, i) => ({ date: draft.actionSchedule?.[i]?.date ?? '', time: draft.actionSchedule?.[i]?.time ?? '', duration: draft.actionSchedule?.[i]?.duration ?? 0 }))
    actionSchedule[index] = { ...actionSchedule[index], ...change }
    setDraft({ ...draft, actionSchedule })
  }
  const customCategory = center.customCategories?.find(item => item.id === draft.customCategoryId)
  const action = draft.actionSchedule?.[0]
  const actionWhen = action?.date ? `${action.date}${action.time ? ` · ${action.time}` : ''}${action.duration ? ` · ${action.duration}分钟` : ''}` : ''
  return <form className="my-agent-proposal" onSubmit={save}><div className="my-agent-proposal-label"><Sparkles size={14} /><span>{draft.planId ? '调整草案' : '一起整理的目标'}</span><small>待你确认</small></div>
    {!editing ? <div className="my-agent-summary"><h3>{draft.title}</h3><div className="my-agent-summary-tags"><span>{periodNames[draft.period ?? 'recent']}</span><span>{draft.category === 'custom' ? customCategory?.name ?? categoryNames.custom : categoryNames[draft.category ?? 'academic']}</span><span>{priorityNames[draft.priority ?? 'focus']}</span></div><dl><div><dt>期待的变化</dt><dd>{draft.criteria || '可以先尝试，再一起明确。'}</dd></div><div><dt>从这一步开始</dt><dd>{draft.steps[0] || '先一起找出适合自己的第一步。'}{actionWhen && <small className="my-agent-summary-date">{actionWhen}</small>}</dd></div></dl>{draft.progressNote && <p className="my-agent-summary-date">目前进展 · {draft.progressNote}</p>}{draft.steps.length > 1 && <details><summary>还有 {draft.steps.length - 1} 个可调整的小行动<ChevronDown size={13} /></summary><ol start={2}>{draft.steps.slice(1).map((step, index) => <li key={index}>{step}</li>)}</ol></details>}{draft.endDate && <p className="my-agent-summary-date">期待完成 · {draft.endDate}</p>}</div> : <>
    <label>我想实现<input required maxLength={100} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
    <div className="my-agent-proposal-fields my-agent-goal-selects"><label>周期<select value={draft.period ?? 'recent'} onChange={event => setDraft({ ...draft, period: event.target.value as GoalPeriod })}>{Object.entries(periodNames).filter(([value]) => value !== 'future' || draft.period === 'future').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>类别<select value={draft.category ?? 'academic'} onChange={event => setDraft({ ...draft, category: event.target.value as GoalCategory, customCategoryId: event.target.value === 'custom' ? draft.customCategoryId : undefined })}>{Object.entries(categoryNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>优先级<select value={draft.priority ?? 'focus'} onChange={event => setDraft({ ...draft, priority: event.target.value as GoalDraft['priority'] })}>{Object.entries(priorityNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
    {draft.category === 'custom' && <label>自定义类别<select value={draft.customCategoryId ?? ''} onChange={event => setDraft({ ...draft, customCategoryId: event.target.value })}><option value="">选择一个类别</option>{(center.customCategories ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    <label>想看到的变化<textarea rows={2} maxLength={1500} value={draft.criteria} onChange={event => setDraft({ ...draft, criteria: event.target.value })} /></label>
    <fieldset><legend>从这些小行动开始</legend>{draft.steps.map((step, index) => <div className="my-agent-step-wrap" key={index}><div className="my-agent-step"><span>{index + 1}</span><input required aria-label={`草案行动 ${index + 1}`} maxLength={160} value={step} onChange={event => setDraft({ ...draft, steps: draft.steps.map((value, i) => i === index ? event.target.value : value) })} /><button type="button" aria-label={`删除草案行动 ${index + 1}`} onClick={() => setDraft({ ...draft, steps: draft.steps.filter((_, i) => i !== index), actionSchedule: draft.actionSchedule?.filter((_, i) => i !== index) })}><X size={13} /></button></div><details className="my-agent-action-time"><summary>{actionWhen && index === 0 ? `安排时间 · ${actionWhen}` : '安排这一步的时间（选填）'}<ChevronDown size={13} /></summary><div className="my-agent-proposal-fields"><label>日期<input type="date" value={draft.actionSchedule?.[index]?.date ?? ''} onChange={event => updateSchedule(index, { date: event.target.value })} /></label><label>时间<input type="time" value={draft.actionSchedule?.[index]?.time ?? ''} onChange={event => updateSchedule(index, { time: event.target.value })} /></label><label>时长（分钟）<input type="number" min={0} max={1440} step={5} value={draft.actionSchedule?.[index]?.duration || ''} onChange={event => updateSchedule(index, { duration: Number(event.target.value) || 0 })} /></label></div></details></div>)}<button type="button" className="my-agent-add-step" disabled={draft.steps.length >= 20} onClick={() => setDraft({ ...draft, steps: [...draft.steps, ''] })}><Plus size={13} />添加一步</button></fieldset>
    <details><summary>补充时间和原因 <ChevronDown size={13} /></summary><div className="my-agent-proposal-fields"><label>开始日期<input type="date" min="1900-01-01" value={draft.startDate ?? ''} onChange={event => setDraft({ ...draft, startDate: event.target.value })} /></label><label>期待完成<input type="date" min={draft.startDate || '1900-01-01'} value={draft.endDate ?? ''} onChange={event => setDraft({ ...draft, endDate: event.target.value })} /></label></div><label>为什么重要<textarea rows={2} maxLength={1000} value={draft.why ?? ''} onChange={event => setDraft({ ...draft, why: event.target.value })} /></label></details>
    </>}
    {error && <p className="my-agent-error" role="alert">{error}</p>}<div className="my-agent-proposal-actions"><button type="button" className="my-agent-adjust" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? '查看摘要' : '再调整一下'}</button><button type="submit" className="btn primary my-agent-confirm"><Check size={15} />{draft.planId ? '确认调整' : '确认目标'}</button></div><small className="my-agent-proposal-hint">也可以继续告诉 Mia 你想怎么调整。</small>
  </form>
}

function AgentReviewCard({ message, onSaved }: { message: AdvisorMessage; onSaved: () => void }) {
  const { draft, setDraft, error, setError } = useProposalDraft<ReviewDraft>(message, 'reviewDraft', () => ({ ...message.reviewDraft! }))
  const [editing, setEditing] = useState(false)
  return <form className="my-agent-proposal" onSubmit={event => {
    event.preventDefault()
    try { updateMyCenter(current => {
      const schedule = getAdvisorSchedule(current)
      return confirmationContext(acceptReviewDraft(current, message.id, draft, newId(), todayKey(), schedule?.due ? schedule.dueDate : undefined), message.id)
    }); onSaved() } catch (failure) { setError(failureText(failure)) }
  }}><div className="my-agent-proposal-label"><MessageCircle size={14} /><span>这次回顾</span><small>待你确认</small></div>
    {!editing ? <div className="my-agent-summary"><dl>{draft.win && <div><dt>值得留住的收获</dt><dd>{draft.win}</dd></div>}{draft.challenge && <div><dt>还不太顺利的地方</dt><dd>{draft.challenge}</dd></div>}<div><dt>接下来想试试</dt><dd>{draft.next}</dd></div></dl></div> : <>
    <label>值得留住的收获<textarea rows={2} maxLength={1500} value={draft.win} placeholder="一点进步，也值得记下来" onChange={event => setDraft({ ...draft, win: event.target.value })} /></label><label>还不太顺利的地方<textarea rows={2} maxLength={1500} value={draft.challenge} placeholder="没有也可以留空" onChange={event => setDraft({ ...draft, challenge: event.target.value })} /></label><label>接下来想试试<textarea required rows={2} maxLength={1500} value={draft.next} onChange={event => setDraft({ ...draft, next: event.target.value })} /></label>
    </>}
    {error && <p className="my-agent-error" role="alert">{error}</p>}<div className="my-agent-proposal-actions"><button type="button" className="my-agent-adjust" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? '查看摘要' : '再调整一下'}</button><button type="submit" className="btn primary my-agent-confirm"><Check size={15} />留住这次回顾</button></div><small className="my-agent-proposal-hint">保存回顾不会自动改变目标或行动。</small>
  </form>
}

function AgentDirectionCard({ message, onSaved }: { message: AdvisorMessage; onSaved: () => void }) {
  const { draft, setDraft, error, setError } = useProposalDraft<DirectionDraft>(message, 'directionDraft', () => ({ ...message.directionDraft! }))
  const [editing, setEditing] = useState(false)
  return <form className="my-agent-proposal is-direction" onSubmit={event => {
    event.preventDefault()
    try { updateMyCenter(current => confirmationContext(acceptDirectionDraft(current, message.id, draft, newId(), new Date().toISOString()), message.id)); onSaved() } catch (failure) { setError(failureText(failure)) }
  }}><div className="my-agent-proposal-label"><Compass size={14} /><span>{directionNames[draft.kind]}</span><small>一个未来的可能</small></div>
    {!editing ? <div className="my-agent-summary"><h3>{draft.title}</h3><p>{draft.description}</p></div> : <><label>这个方向<input required maxLength={100} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label><label>想留下的想法<textarea required rows={4} maxLength={2000} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></label></>}
    {error && <p className="my-agent-error" role="alert">{error}</p>}<div className="my-agent-proposal-actions"><button type="button" className="my-agent-adjust" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? '查看摘要' : '再调整一下'}</button><button type="submit" className="btn primary my-agent-confirm"><Check size={15} />留下这个方向</button></div><small className="my-agent-proposal-hint">留在成长地图里，随你的想法慢慢生长。</small>
  </form>
}
