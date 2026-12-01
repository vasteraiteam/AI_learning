import { t, getLocale } from '../core/i18n'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { ArrowUp, ArrowUpRight, BookOpen, FileText, NotebookPen, Plus, Sparkles, Square, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  addProposal,
  newId,
  noteHref,
  resolveProposal,
  sourceHref,
  updateData,
  useData,
  type Proposal,
  type Source,
} from '../core/store'
import { requestDemo } from '../core/demo-api'
import './mia.css'

type Variant = 'reader' | 'dock' | 'workspace'
type Message = {
  id: string
  role: 'assistant' | 'user'
  text: string
  source?: Source
  status?: 'streaming' | 'stopped' | 'error'
}
type Thread = {
  id: string
  title: string
  source?: Source
  updatedAt: number
  messages: Message[]
}
type History = { activeId: string; threads: Thread[] }
type MiaModel = {
  isOpen: boolean
  isStreaming: boolean
  source: Source
  contextLabel: string
  styleLabel: string
  thread: Thread | undefined
  threads: Thread[]
  draft: string
  setDraft: (draft: string) => void
  open: (overrides?: Source) => void
  close: () => void
  send: (prompt: string, attachedSource?: Source) => Promise<void>
  stop: () => void
  selectThread: (id: string) => void
  newThread: () => void
  setSource: (source: Source) => void
  expand: () => void
  createReview: (source?: Source, title?: string) => void
}

const MiaContext = createContext<MiaModel | null>(null)
const historyKey = 'ailo-mia-history-v1'
const readyHistory = (): History => ({ activeId: newId(), threads: [] })

function loadHistory(): History {
  try {
    const raw = localStorage.getItem(historyKey)
    if (!raw) return readyHistory()
    const saved = JSON.parse(raw) as History
    return {
      activeId: saved.activeId,
      threads: saved.threads.map((thread) => ({
        ...thread,
        messages: thread.messages.map((message) =>
          message.status === 'streaming' ? { ...message, status: 'stopped' } : message,
        ),
      })),
    }
  } catch {
    return readyHistory()
  }
}

function wrapMessageUpdate(
  history: History,
  threadId: string,
  messageId: string,
  patch: Partial<Message>,
): History {
  return {
    ...history,
    threads: history.threads.map((thread) =>
      thread.id === threadId
        ? {
            ...thread,
            messages: thread.messages.map((item) =>
              item.id === messageId ? { ...item, ...patch } : item,
            ),
          }
        : thread,
    ),
  }
}

export function MiaProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const data = useData()
  const [history, setHistory] = useState(loadHistory)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [openOnRoute, setOpenOnRoute] = useState<string>()
  const [isStreaming, setStreaming] = useState(false)
  const [attachment, setAttachment] = useState<{ route: string; source: Source }>()
  const request = useRef<AbortController | null>(null)
  const route = location.pathname
  const isOpen = openOnRoute === route
  const routeKey = location.key + route + location.search
  const active = history.threads.find((thread) => thread.id === history.activeId)
  const materialPath = route.match(/^\/space\/materials\/([^/]+)$/)
  const coursePath = route.match(/^\/courses\/([^/]+)$/)
  const notePath = route.match(/^\/space\/notes\/([^/]+)$/)
  const artifactPath = route.match(/^\/tools\/artifacts\/([^/]+)$/)
  const activeMaterial = data.materials.find((item) => item.id === materialPath?.[1])
  const activeNote = data.notes.find((item) => item.id === notePath?.[1])
  const activeArtifact = data.artifacts.find((item) => item.id === artifactPath?.[1])
  const pageParam = Number(new URLSearchParams(location.search).get('page'))
  const activePage = activeMaterial && (
    Number.isInteger(pageParam) && pageParam > 0
      ? Math.min(activeMaterial.pageCount || pageParam, pageParam)
      : activeMaterial.page
  )
  const routeSource: Source = activeMaterial
    ? { materialId: activeMaterial.id, courseId: activeMaterial.courseId, page: activePage }
    : activeNote
      ? { ...activeNote.source, courseId: activeNote.courseId ?? activeNote.source?.courseId, noteId: activeNote.id }
      : activeArtifact
        ? { ...activeArtifact.source, courseId: activeArtifact.courseId ?? activeArtifact.source?.courseId, artifactId: activeArtifact.id }
        : coursePath
          ? { courseId: coursePath[1] }
          : {}
  const source = attachment?.route === routeKey
    ? attachment.source
    : route === '/mia' ? active?.source ?? {} : routeSource
  const course = data.courses.find((item) => item.id === source.courseId)
  const material = data.materials.find((item) => item.id === source.materialId)
  const courseTitle = course?.title
  const materialTitle = material?.title
  const resourceTitle = data.notes.find((item) => item.id === source.noteId)?.title
    ?? data.artifacts.find((item) => item.id === source.artifactId)?.title
  const contextLabel = [
    courseTitle,
    resourceTitle,
    materialTitle,
    materialTitle && source.page ? t(`第 ${source.page} 页`) : '',
  ].filter(Boolean).join(' / ') || (route === '/today' || route === '/' ? 'Today · 今日计划' : '当前学习空间')
  const styleLabel = [t(data.profile.miaStyle), t(data.profile.miaLanguage)].filter(Boolean).join(' · ')

  useEffect(() => {
    try {
      localStorage.setItem(historyKey, JSON.stringify(history))
    } catch {
      // Storage may be disabled. Keep the in-memory conversation usable.
    }
  }, [history])

  useEffect(() => () => request.current?.abort(), [])

  function open(overrides?: Source) {
    if (overrides) setAttachment({ route: routeKey, source: overrides })
    setOpenOnRoute(route)
  }

  function close() {
    setOpenOnRoute(undefined)
  }

  function setSource(next: Source) {
    setAttachment({ route: routeKey, source: next })
    if (route === '/mia') {
      setHistory((current) => ({
        ...current,
        threads: current.threads.map((thread) =>
          thread.id === current.activeId ? { ...thread, source: next } : thread,
        ),
      }))
    }
  }

  function expand() {
    const threadId = history.activeId
    setHistory((current) => {
      const previous = current.threads.find((thread) => thread.id === threadId)
      if (!previous && !source.courseId && !source.materialId && !source.noteId && !source.artifactId) return current
      const thread: Thread = previous
        ? { ...previous, source }
        : { id: threadId, source, title: resourceTitle ?? materialTitle ?? courseTitle ?? '学习对话', updatedAt: Date.now(), messages: [] }
      return {
        ...current,
        threads: [thread, ...current.threads.filter((item) => item.id !== threadId)],
      }
    })
    setAttachment(undefined)
    close()
    navigate('/mia')
  }

  function setActiveId(id: string) {
    request.current?.abort()
    setAttachment(undefined)
    setHistory((current) => ({ ...current, activeId: id }))
  }

  function createReview(reviewSource: Source = source, title?: string, reveal = true) {
    const related = data.materials.find((item) => item.id === reviewSource.materialId)
    const relatedCourse = data.courses.find((item) => item.id === reviewSource.courseId)
    const subject = related?.title.replace(/\.pdf$/i, '') ?? relatedCourse?.title
    const reviewTitle = title ?? (subject ? '复习 · ' + subject : '进行一轮复习')
    const pending = data.proposals.some((item) =>
      item.status === 'pending' && item.kind === 'review' && item.title === reviewTitle &&
      item.threadId === history.activeId && item.source?.courseId === reviewSource.courseId &&
      item.source?.materialId === reviewSource.materialId && item.source?.page === reviewSource.page &&
      item.source?.noteId === reviewSource.noteId && item.source?.artifactId === reviewSource.artifactId,
    )
    if (!pending) {
      addProposal({
        title: reviewTitle,
        body: '今天 16:30 · 10 分钟',
        kind: 'review',
        threadId: history.activeId,
        source: reviewSource,
      })
    }
    setHistory((current) => {
      if (current.threads.some((thread) => thread.id === current.activeId)) return current
      const thread: Thread = {
        id: current.activeId,
        title: subject ? subject + '复习' : '学习计划',
        source: reviewSource,
        messages: [],
        updatedAt: Date.now(),
      }
      return { ...current, threads: [thread, ...current.threads] }
    })
    if (reveal && route !== '/mia') open(reviewSource)
  }

  async function send(prompt: string, attachedSource: Source = source) {
    const text = prompt.trim()
    if (!text || request.current) return
    const threadId = history.activeId
    const question: Message = { id: newId(), text, role: 'user', source: attachedSource }
    const answer: Message = { id: newId(), text: '', role: 'assistant', source: attachedSource, status: 'streaming' }
    setHistory((current) => {
      const previous = current.threads.find((thread) => thread.id === threadId)
      const next = {
        id: threadId,
        title: previous?.title ?? text.slice(0, 22),
        source: attachedSource,
        updatedAt: Date.now(),
        messages: [...(previous?.messages ?? []), question, answer],
      }
      return { ...current, threads: [next, ...current.threads.filter((thread) => thread.id !== threadId)] }
    })
    const controller = new AbortController()
    request.current = controller
    setStreaming(true)
    try {
      const conversation = (active?.messages ?? [])
        .filter((message) => !message.status && message.text)
        .slice(-12)
        .map(({ role, text: previousText }) => ({ role, text: previousText }))
      const response = await requestDemo('/api/mia', {
          prompt: text,
          conversation,
          courseTitle: data.courses.find((item) => item.id === attachedSource.courseId)?.title,
          materialTitle: data.materials.find((item) => item.id === attachedSource.materialId)?.title,
          page: attachedSource.page,
          style: data.profile.miaStyle,
          language: data.profile.miaLanguage,
      }, controller.signal)
      if (!response.ok || !response.body) throw new Error('Mia response unavailable')
      if (controller.signal.aborted) throw new Error('Stopped')
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      const cancelReader = () => { void reader.cancel().catch(() => undefined) }
      controller.signal.addEventListener('abort', cancelReader, { once: true })
      let accumulated = ''
      try {
        while (!controller.signal.aborted) {
          const chunk = await reader.read()
          if (chunk.done) break
          accumulated += chunk.value
          const streamedText = accumulated
          setHistory((current) =>
            wrapMessageUpdate(current, threadId, answer.id, { text: streamedText }),
          )
        }
      } finally {
        controller.signal.removeEventListener('abort', cancelReader)
        reader.releaseLock()
      }
      if (controller.signal.aborted) throw new Error('Stopped')
      setHistory((current) => wrapMessageUpdate(current, threadId, answer.id, { status: undefined }))
      if (/(安排|加入|添加|建立|创建).*(复习|计划|任务)/.test(text)) {
        createReview(attachedSource, undefined, false)
      }
      if (/归档|记入成长|保存到成长/.test(text)) {
        const title = '学习回顾 · ' + (data.materials.find((item) => item.id === attachedSource.materialId)?.title
          ?? data.courses.find((item) => item.id === attachedSource.courseId)?.title
          ?? text.slice(0, 18))
        addProposal({
          title,
          body: '确认后保存这次文字辅导的回顾和关联来源。',
          kind: 'archive',
          threadId,
          source: attachedSource,
          record: { title, body: accumulated, kind: 'learning', source: attachedSource },
        })
      }
    } catch {
      setHistory((current) => wrapMessageUpdate(current, threadId, answer.id, {
        status: controller.signal.aborted ? 'stopped' : 'error',
      }))
    } finally {
      if (request.current === controller) {
        request.current = null
        setStreaming(false)
      }
    }
  }

  return (
    <MiaContext.Provider value={{
      isOpen,
      isStreaming,
      source,
      contextLabel,
      styleLabel,
      thread: active,
      threads: history.threads,
      draft: drafts[history.activeId] ?? '',
      setDraft: (draft) => setDrafts((current) => ({ ...current, [history.activeId]: draft })),
      open,
      close,
      send,
      stop: () => request.current?.abort(),
      selectThread: setActiveId,
      newThread: () => setActiveId(newId()),
      setSource,
      expand,
      createReview,
    }}>
      {t(children)}
    </MiaContext.Provider>
  )
}

export function useMia() {
  const value = useContext(MiaContext)
  if (!value) throw new Error('Mia must be used within MiaProvider')
  return value
}

export function MiaAvatar({ size = 'sm' }: { size?: 'sm' | 'md' | 'lg' }) {
  return <span aria-hidden="true" className={'mia-avatar mia-avatar--' + size}><img src="/mia-dragon.png" alt="" /></span>
}

const stateLabel: Record<Proposal['status'], string> = {
  pending: '待确认',
  running: '执行中',
  done: '已完成',
  rejected: '已拒绝',
}

export function ProposalCard({ proposal, onView }: { proposal: Proposal; onView?: () => void }) {
  const navigate = useNavigate()
  const data = useData()
  const [saveError, setSaveError] = useState('')
  const review = proposal.kind === 'review'
  const href = sourceHref(proposal.source)
  const material = data.materials.find((item) => item.id === proposal.source?.materialId)
  const course = data.courses.find((item) => item.id === proposal.source?.courseId)
  const linkedSource = material?.title
    ?? data.notes.find((item) => item.id === proposal.source?.noteId)?.title
    ?? data.artifacts.find((item) => item.id === proposal.source?.artifactId)?.title
    ?? course?.title
  function decide(choice: 'approve' | 'reject') {
    try {
      resolveProposal(proposal.id, choice)
      setSaveError('')
    } catch {
      setSaveError('无法保存操作。请检查本机存储空间后重试。')
    }
  }
  return (
    <article className={'mia-proposal mia-proposal--' + proposal.status} data-testid="proposal-card" data-proposal-id={proposal.id}>
      <div className="mia-proposal-top">
        <span className={'mia-state mia-state--' + proposal.status} role="status">{t(stateLabel[proposal.status])}</span>
        <span className="muted">{t(review ? '加入今日计划' : '写入成长档案')}</span>
      </div>
      <strong>{proposal.title}</strong>
      {proposal.body && <p>{proposal.body}</p>}
      {proposal.error && <p role="alert">{t(proposal.error)}</p>}
      {saveError && <p role="alert">{t(saveError)}</p>}
      {href && linkedSource && (
        <Link className="mia-source-link" to={href}>
          <FileText size={13} aria-hidden="true" />
          {linkedSource}{t(material && proposal.source?.page ? ' · 第 ' + proposal.source.page + ' 页' : '')}
        </Link>
      )}
      {proposal.status === 'pending' && onView && (
        <button type="button" className="btn soft mia-view-result" onClick={onView}>{t("查看建议")}</button>
      )}
      {proposal.status === 'pending' && !onView && (
        <div className="mia-actions">
          <button type="button" className="btn primary" onClick={() => decide('approve')}>
            {t(review ? '确认加入 Today' : '确认归档')}
          </button>
          <button type="button" className="btn" onClick={() => decide('reject')}>
            {t(review ? '暂不添加' : '暂不归档')}
          </button>
        </div>
      )}
      {proposal.status === 'running' && <progress aria-label={t("任务执行进度")} />}
      {proposal.status === 'done' && (
        <button type="button" className="btn soft mia-view-result" onClick={() => navigate(review ? '/today' : '/me/growth')}>
          {t(review ? '查看今日计划' : '查看成长记录')} <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      )}
    </article>
  )
}

function AnswerNote({ message }: { message: Message }) {
  const data = useData()
  const source = message.source
  const material = data.materials.find((item) => item.id === source?.materialId)
  const course = data.courses.find((item) => item.id === source?.courseId)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const noteId = 'mia-note-' + message.id
  const isSaved = data.notes.some((note) => note.id === noteId)
  if (!source?.materialId && !source?.courseId) return null

  function save(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !body.trim()) return
    try {
      updateData((current) => current.notes.some((note) => note.id === noteId) ? current : ({ ...current, notes: [{
        id: noteId, title: title.trim(), body: body.trim(), courseId: source?.courseId,
        source, createdAt: new Date().toISOString(),
      }, ...current.notes] }))
      setEditing(false)
      setError('')
    } catch {
      setError('笔记未保存。请检查本机存储空间后重试。')
    }
  }

  if (isSaved) return <Link className="mia-source-link" to={noteHref(noteId)}><NotebookPen size={13} aria-hidden="true" />{t(" 查看已保存的笔记")}</Link>
  if (!editing) return <button type="button" className="mia-chip mia-answer-note-trigger" onClick={() => {
    const subject = material?.title.replace(/\.pdf$/i, '') ?? course?.title
    setTitle(subject ? subject + ' · Mia 学习笔记' : 'Mia 学习笔记')
    setBody(message.text)
    setEditing(true)
  }}><NotebookPen size={13} aria-hidden="true" />{t(" 保存为笔记")}</button>
  return <form className="mia-answer-note" onSubmit={save}>
    <label>{t("笔记标题")}<input required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
    <label>{t("笔记内容")}<textarea required value={body} onChange={(event) => setBody(event.target.value)} rows={5} /></label>
    {error && <p role="alert">{t(error)}</p>}
    <div className="mia-actions">
      <button type="submit" className="btn primary" disabled={!title.trim() || !body.trim()}>{t("保存笔记")}</button>
      <button type="button" className="btn" onClick={() => { setEditing(false); setError('') }}>{t("取消")}</button>
    </div>
  </form>
}

function SourcePicker({ close }: { close: () => void }) {
  const mia = useMia()
  const data = useData()
  return (
    <div className="mia-source-picker">
      <label className="mia-field">{t("选择课程或材料 ")}<select defaultValue="" autoFocus onChange={(event) => {
          const value = event.target.value
          if (value.startsWith('material:')) {
            const item = data.materials.find((entry) => entry.id === value.slice(9))
            if (item) mia.setSource({ materialId: item.id, courseId: item.courseId, page: item.page })
          } else if (value.startsWith('course:')) {
            mia.setSource({ courseId: value.slice(7) })
          }
          close()
        }}>
          <option value="" disabled>{t("选择来源")}</option>
          <optgroup label={t("课程")}>
            {data.courses.map((item) => <option key={item.id} value={'course:' + item.id}>{item.title}</option>)}
          </optgroup>
          <optgroup label={t("资料")}>
            {data.materials.map((item) => <option key={item.id} value={'material:' + item.id}>{item.title}</option>)}
          </optgroup>
        </select>
      </label>
      <button type="button" aria-label={t("关闭来源选择")} className="mia-icon-button" onClick={close}><X size={16} /></button>
    </div>
  )
}

export function MiaPane({
  variant = 'reader',
  focusProposal,
}: {
  variant?: Variant
  focusProposal?: { id: string; requestedAt: number }
}) {
  const mia = useMia()
  const { proposals } = useData()
  const { draft, setDraft } = mia
  const [pickingSource, setPickingSource] = useState(false)
  const [proposalError, setProposalError] = useState('')
  const transcript = useRef<HTMLDivElement | null>(null)
  const heading = useRef<HTMLHeadingElement | null>(null)
  const messages = mia.thread?.messages ?? []
  const cards = proposals.filter((proposal) => !proposal.threadId || proposal.threadId === mia.thread?.id)
  const lastMessage = messages.at(-1)

  useEffect(() => {
    if (variant === 'dock') heading.current?.focus({ preventScroll: true })
  }, [variant])

  useEffect(() => {
    const pane = transcript.current
    if (pane) pane.scrollTop = pane.scrollHeight
  }, [lastMessage?.text, lastMessage?.id, cards.length])

  useEffect(() => {
    if (!focusProposal) return
    const card = transcript.current?.querySelector('[data-proposal-id="' + CSS.escape(focusProposal.id) + '"]')
    card?.scrollIntoView({ block: 'nearest' })
    card?.querySelector('button')?.focus({ preventScroll: true })
  }, [focusProposal, mia.thread?.id])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim() || mia.isStreaming) return
    void mia.send(draft)
    setDraft('')
  }

  return (
    <section
      className={'mia-pane mia-pane--' + variant}
      data-testid={'mia-' + variant}
      aria-label={t("Mia 对话")}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          if (pickingSource) setPickingSource(false)
          else if (variant !== 'workspace') mia.close()
        }
      }}
    >
      {variant !== 'workspace' && (
        <header className="mia-pane-header">
          <MiaAvatar />
          <div className="mia-pane-heading">
            <h2 ref={heading} tabIndex={variant === 'dock' ? -1 : undefined}>Mia</h2>
            <span>{t(variant === 'reader' ? '材料助手' : '学习助手')}{t(" · 模拟")}</span>
          </div>
          <button type="button" className="btn mia-expand" onClick={mia.expand}>{t("展开工作区 ")}<ArrowUpRight size={13} aria-hidden="true" /></button>
          {(variant !== 'reader' || mia.isOpen) && (
            <button type="button" className="mia-icon-button" aria-label={t("关闭 Mia")} onClick={mia.close}><X size={17} /></button>
          )}
        </header>
      )}
      {variant === 'workspace' && <div className="mia-thread-title"><strong>{mia.thread?.title ?? t('新对话')}</strong><span>{t(mia.styleLabel ? mia.styleLabel + ' · ' : '')}{t("模拟")}</span></div>}
      <div data-testid="mia-context" className="mia-context">
        <span>{t(mia.source.materialId || mia.source.courseId || mia.source.noteId || mia.source.artifactId ? '已关联' : '当前页面')}</span>
        <strong>{t(mia.contextLabel)}</strong>
      </div>
      {mia.isStreaming && <span className="mia-assistive" role="status">{t("Mia 正在回答")}</span>}
      <div className="mia-transcript" ref={transcript}>
        {messages.length === 0 && (
          <div className="mia-welcome">
            <MiaAvatar size="md" />
            <div>
              <strong>{t("今天想一起学什么？")}</strong>
              <p>{t(mia.source.materialId ? '可以从当前页开始提问，或把它加到你的复习计划。' : '问我一道题，或者把今天的学习安排清楚。')}</p>
            </div>
          </div>
        )}
        {messages.map((message, index) => (
          <div className={'mia-message mia-message--' + message.role} key={message.id}>
            {message.role === 'assistant' && <MiaAvatar />}
            <div className="mia-bubble">
              <div data-testid="mia-message-text">{message.text || (message.status === 'streaming' ? t('正在组织回答…') : '')}</div>
              {message.role === 'assistant' && sourceHref(message.source) && message.text && (
                <Link className="mia-source-link" to={sourceHref(message.source) ?? '#'}>
                  <FileText size={13} aria-hidden="true" /> {t(message.source?.page ? '讲义第 ' + message.source.page + ' 页' : '打开来源')}
                </Link>
              )}
              {message.role === 'assistant' && message.text && !message.status && <AnswerNote message={message} />}
              {message.status === 'stopped' && <span className="mia-message-status" role="status">{t("已停止生成")}</span>}
              {message.status === 'error' && (
                <div className="mia-message-status" role="alert">{t(" 模拟服务暂时无法回答。 ")}<button type="button" className="mia-retry" disabled={mia.isStreaming} onClick={() => {
                    const question = messages[index - 1]
                    const prompt = question?.text.replaceAll('【模拟失败】', '').trim()
                    void mia.send(prompt || '请继续解释当前内容', question?.source)
                  }}>{t("重试")}</button>
                </div>
              )}
            </div>
          </div>
        ))}
        {cards.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />)}
      </div>
      <form className="mia-composer" onSubmit={submit}>
        {!pickingSource && (
          <div className="mia-composer-actions">
            <button type="button" className="mia-chip" onClick={() => setPickingSource(true)}><Plus size={13} aria-hidden="true" />{t(" 添加课程或材料")}</button>
            <button type="button" className="mia-chip" onClick={() => {
              try { mia.createReview(); setProposalError('') }
              catch { setProposalError('未能保存建议。请检查本机存储空间后重试。') }
            }}><Sparkles size={13} aria-hidden="true" />{t(" 建议复习计划")}</button>
          </div>
        )}
        {proposalError && <span className="mia-message-status" role="alert">{t(proposalError)}</span>}
        {pickingSource && <SourcePicker close={() => setPickingSource(false)} />}
        <div className="mia-composer-input">
          <textarea aria-label={t("给 Mia 发消息")} placeholder={t("给 Mia 发消息…")} value={draft} onChange={(event) => setDraft(event.target.value)} rows={1}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}
          />
          {mia.isStreaming
            ? <button type="button" className="mia-send" aria-label={t("停止生成")} onClick={mia.stop}><Square size={15} /></button>
            : <button type="submit" className="mia-send" aria-label={t("发送消息")} disabled={!draft.trim()}><ArrowUp size={17} /></button>}
        </div>
      </form>
    </section>
  )
}

export function MiaDock() {
  const location = useLocation()
  const mia = useMia()
  if (!mia.isOpen || location.pathname.startsWith('/space/materials/') || location.pathname === '/mia') return null
  return <aside className="mia-dock"><MiaPane variant="dock" /></aside>
}

function displayDate(timestamp: number) {
  const date = new Date(timestamp)
  return date.toDateString() === new Date().toDateString()
    ? '今天'
    : new Intl.DateTimeFormat(getLocale(), { month: 'long', day: 'numeric' }).format(date)
}

export function MiaWorkspace() {
  const { proposals } = useData()
  const mia = useMia()
  const [compactTab, setCompactTab] = useState<'history' | 'conversation' | 'tasks'>('conversation')
  const [focusProposal, setFocusProposal] = useState<{ id: string; requestedAt: number }>()
  const tasks = proposals.filter((proposal) => proposal.status !== 'rejected')
  return (
    <div className="mia-workspace" data-testid="mia-workspace-view">
      <div className="title-row mia-workspace-title">
        <div><MiaAvatar size="lg" /><div><h1>{t("Mia 工作区")}</h1><p className="muted">{t("继续对话、查看任务进度和处理待确认操作。")}</p></div></div>
        <Link className="btn" to="/settings">{t("偏好设置")}</Link>
      </div>
      <div className="mia-workspace-tabs tabs" aria-label={t("Mia 工作区视图")}>
        <button aria-pressed={compactTab === 'history'} type="button" onClick={() => setCompactTab('history')}>{t("历史")}</button>
        <button aria-pressed={compactTab === 'conversation'} type="button" onClick={() => setCompactTab('conversation')}>{t("对话")}</button>
        <button aria-pressed={compactTab === 'tasks'} type="button" onClick={() => setCompactTab('tasks')}>{t("任务中心")}</button>
      </div>
      <div className={'mia-workspace-grid mia-workspace-grid--' + compactTab}>
        <aside className="mia-history" aria-label={t("最近对话")}>
          <button className="btn primary mia-new-thread" type="button" onClick={() => {
            mia.newThread()
            setCompactTab('conversation')
          }}><Plus size={15} aria-hidden="true" />{t(" 新对话")}</button>
          <h2>{t("最近对话")}</h2>
          {mia.threads.length === 0 && <p className="muted">{t("对话开始后会保存在这里。")}</p>}
          {mia.threads.map((thread) => (
            <button className="mia-thread-button" aria-pressed={thread.id === mia.thread?.id} key={thread.id} type="button" onClick={() => {
              mia.selectThread(thread.id)
              setCompactTab('conversation')
            }}>
              <strong>{thread.title}</strong>
              <span>{t(displayDate(thread.updatedAt))}</span>
            </button>
          ))}
        </aside>
        <MiaPane variant="workspace" focusProposal={focusProposal} />
        <aside className="mia-task-center" aria-label={t("任务中心")}>
          <div className="mia-task-center-title"><h2>{t("任务中心")}</h2><span className="muted">{t(tasks.length)}{t(" 项")}</span></div>
          {(['pending', 'running', 'done'] as const).map((status) => {
            const group = tasks.filter((item) => item.status === status)
            return (
              <div className="mia-task-group" key={status}>
                <div className="mia-task-group-heading">
                  <span className={'mia-state mia-state--' + status}>{t(stateLabel[status])}</span>
                  <span className="muted">{t(group.length)}</span>
                </div>
                {!group.length && <div className="mia-task-empty"><BookOpen size={14} aria-hidden="true" />{t(" 暂无")}{t(stateLabel[status])}{t("任务")}</div>}
                {group.map((proposal) => (
                  <ProposalCard key={proposal.id} proposal={proposal} onView={() => {
                    if (proposal.threadId && proposal.threadId !== mia.thread?.id) mia.selectThread(proposal.threadId)
                    setCompactTab('conversation')
                    setFocusProposal({ id: proposal.id, requestedAt: Date.now() })
                  }} />
                ))}
              </div>
            )
          })}
        </aside>
      </div>
    </div>
  )
}
