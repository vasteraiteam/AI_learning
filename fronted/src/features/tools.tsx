import { t } from '../core/i18n'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, BookOpen, Camera, Check, ChevronRight, ClipboardPaste, Clock3, FileText, Layers, Link2, ListChecks, Mic, Network, Plus, SlidersHorizontal, Sparkles, Star, Upload, X } from 'lucide-react'
import { completeCourseReview, loadPdf, materialHref, newId, noteHref, recordCoursePractice, setCourseReviewItems, updateData, useData, type Artifact, type Source } from '../core/store'
import { addLearningEvidence } from '../core/learning-memory'
import { openPdf } from './pdf'
import { useMia } from './mia'
import { requestDemo } from '../core/demo-api'
import './tools.css'

const catalog = [
  { id: 'photo', title: '拍照答疑', description: '上传图片或输入题目，查看分步讲解', group: '答疑解惑', icon: Camera, tone: 'peach' },
  { id: 'explain', title: 'AI 讲解', description: '结合材料分步理解知识点', group: '答疑解惑', icon: Sparkles, tone: 'blue' },
  { id: 'summary', title: '文档摘要', description: '提炼资料重点并保存为笔记', group: '阅读理解', icon: FileText, tone: 'blue' },
  { id: 'notes', title: '学习笔记', description: '将零散内容整理成笔记', group: '创作整理', icon: BookOpen, tone: 'green' },
  { id: 'mindmap', title: '思维导图', description: '梳理概念间的联系', group: '创作整理', icon: Network, tone: 'purple' },
  { id: 'podcast', title: '学习播客', description: '把材料整理成音频脚本', group: '创作整理', icon: Mic, tone: 'peach' },
  { id: 'flashcards', title: '生成闪卡', description: '把讲义或笔记变成复习卡片', group: '练习记忆', icon: Layers, tone: 'purple' },
  { id: 'quiz', title: '生成测验', description: '按学习材料生成练习题', group: '练习记忆', icon: ListChecks, tone: 'blue' },
  { id: 'focus', title: '专注计时', description: '设定一段不受干扰的学习时间', group: '专注与休息', icon: Clock3, tone: 'green' },
  { id: 'tutor', title: '文字 Tutor', description: '请 Mia 一起读材料、解题', group: '共同学习', icon: Sparkles, tone: 'purple' },
  { id: 'plan', title: '学习计划', description: '安排学习任务和复习时间', group: '计划管理', icon: ListChecks, tone: 'blue' },
] as const
type Tool = typeof catalog[number]
const getTool = (id: string) => catalog.find((item) => item.id === id)

function addQuick(id: string) {
  updateData((data) => data.quickTools.includes(id) ? data : { ...data, quickTools: [...data.quickTools, id] })
}

function moveQuick(id: string, offset: number, targetId?: string) {
  updateData((data) => {
    const from = data.quickTools.indexOf(id)
    const to = targetId ? data.quickTools.indexOf(targetId) : from + offset
    if (from === -1 || to < 0 || to >= data.quickTools.length) return data
    const next = [...data.quickTools]
    next.splice(from, 1)
    next.splice(to, 0, id)
    return { ...data, quickTools: next }
  })
}

function ToolIcon({ tool }: { tool: Tool }) {
  const Icon = tool.icon
  return <span className={'tool-icon ' + tool.tone}><Icon size={17} /></span>
}

export function Tools() {
  const data = useData()
  const mia = useMia()
  const navigate = useNavigate()
  const [teacherPrompt, setTeacherPrompt] = useState('')
  const [teacherFile, setTeacherFile] = useState<HTMLInputElement | null>(null)
  const [editing, setEditing] = useState(false)
  const [dragged, setDragged] = useState('')
  const quick = data.quickTools.map(getTool).filter((tool): tool is Tool => Boolean(tool))
  const filtered = catalog

  function favorite(id: string) {
    updateData((current) => ({
      ...current,
      favoriteTools: current.favoriteTools.includes(id)
        ? current.favoriteTools.filter((item) => item !== id)
        : [...current.favoriteTools, id],
    }))
  }

  function renderTool(tool: Tool, isQuick: boolean, index: number) {
    const isFavorite = data.favoriteTools.includes(tool.id)
    const inQuick = data.quickTools.includes(tool.id)
    return <article
      key={tool.id}
      className={'card tool-tile' + (editing && isQuick ? ' tool-reorderable' : '')}
      data-tool-id={tool.id}
      role="link"
      tabIndex={0}
      aria-label={t('打开') + t(tool.title)}
      onClick={(event) => {
        const target = event.target as HTMLElement
        if (target.closest('button, a, input, textarea, select')) return
        navigate('/tools/' + tool.id)
      }}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
          event.preventDefault()
          navigate('/tools/' + tool.id)
        }
      }}
      draggable={editing && isQuick}
      onDragStart={(event) => {
        if (!editing || !isQuick) return
        setDragged(tool.id)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', tool.id)
      }}
      onDragEnd={() => setDragged('')}
      onDragOver={(event) => {
        if (editing && isQuick && dragged) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
        }
      }}
      onDrop={(event) => {
        if (!editing || !isQuick || !dragged) return
        event.preventDefault()
        moveQuick(dragged, 0, tool.id)
        setDragged('')
      }}
    >
      <div className="tool-card-top">
        <ToolIcon tool={tool} />
        <div className="tool-quick-actions">
          <button type="button" aria-label={t('收藏') + t(tool.title)} aria-pressed={isFavorite} title={isFavorite ? t('取消收藏') : t('收藏')} onClick={() => favorite(tool.id)}><Star size={15} /></button>
          {editing && isQuick && <>
            <button type="button" aria-label={t('上移') + t(tool.title)} disabled={index === 0} onClick={() => moveQuick(tool.id, -1)}><ArrowUp size={14} /></button>
            <button type="button" aria-label={t('下移') + t(tool.title)} disabled={index === quick.length - 1} onClick={() => moveQuick(tool.id, 1)}><ArrowDown size={14} /></button>
            <button type="button" aria-label={t('从快捷工具移除') + t(tool.title)} onClick={() => updateData((current) => ({ ...current, quickTools: current.quickTools.filter((id) => id !== tool.id) }))}><X size={14} /></button>
          </>}
          {!isQuick && <button type="button" aria-label={t('添加') + t(tool.title) + t('到快捷工具')} title={inQuick ? t('已添加') : t('添加到快捷工具')} disabled={inQuick} onClick={() => addQuick(tool.id)}>{inQuick ? <Check size={14} /> : <Plus size={14} />}</button>}
        </div>
      </div>
      <h3>{t(tool.title)}</h3>
      <p className="muted">{t(tool.description)}</p>
    </article>
  }

  return <>
    <section className="teacher-hub" aria-label={t("AI 学习助手")}>
      <div className="teacher-hub-heading"><h1>{t("李同学，今天学什么？")}</h1><p>{t(data.profile.grade || 'Year 9')}{t(" · 每一个问题都是进步的起点")}</p></div>
      <form className="teacher-composer" onSubmit={(event) => { event.preventDefault(); if (teacherPrompt.trim()) mia.open(); }}>
        <div className="teacher-composer-main"><textarea aria-label={t("向 AI 数字人老师提问")} rows={2} value={teacherPrompt} onChange={(event) => setTeacherPrompt(event.target.value)} placeholder={t("问题答疑 模式…输入问题或内容")} /><button className="teacher-send" type="submit" aria-label={t("发送问题")} disabled={!teacherPrompt.trim()}><ChevronRight /></button></div>
        <div className="teacher-composer-tools"><input ref={setTeacherFile} accept="image/*" className="teacher-file-input" type="file" onChange={() => mia.open()} /><button type="button" title={t("拍照/图片")} aria-label={t("拍照/图片")} onClick={() => teacherFile?.click()}><Camera /><span>{t("拍照/图片")}</span></button><button type="button" title={t("上传文档")} aria-label={t("上传文档")} onClick={() => mia.open()}><Upload /><span>{t("上传文档")}</span></button><button type="button" title={t("粘贴文字")} aria-label={t("粘贴文字")} onClick={() => mia.open()}><ClipboardPaste /><span>{t("粘贴文字")}</span></button><button type="button" title={t("粘贴链接")} aria-label={t("粘贴链接")} onClick={() => mia.open()}><Link2 /><span>{t("粘贴链接")}</span></button><button type="button" title={t("录音")} aria-label={t("录音")} onClick={() => mia.open()}><Mic /><span>{t("录音")}</span></button></div>
      </form>
    </section>
    <section className="tools-section" aria-label={t("我的快捷工具")}>
      <div className="title-row"><h2>{t("常用工具")}</h2><span className="muted">{t(editing ? '在工具库添加，用上下箭头调整顺序' : '快速进入常用学习工具')}</span></div>
      {quick.length ? <div className="tool-grid">{quick.map((tool, index) => renderTool(tool, true, index))}</div> : <div className="card tool-form muted">{t("还没有快捷工具。可以从下面的工具库添加。")}</div>}
    </section>
    <section className="tools-section" aria-label={t("工具库")}>
      <div className="title-row"><h2>{t("工具库")}</h2><button type="button" className={'btn ' + (editing ? 'primary' : '')} aria-pressed={editing} onClick={() => setEditing((value) => !value)}><SlidersHorizontal size={15} />{t("自定义工具")}</button></div>
      {filtered.length ? <div className="tool-grid">{filtered.map((tool, index) => renderTool(tool, false, index))}</div> : <div className="card tool-form muted">{t("没有符合条件的工具。")}</div>}
    </section>
  </>
}

type ToolResult = { title: string; content: string }

export function ToolRun() {
  const { toolId = '' } = useParams()
  const [search] = useSearchParams()
  const tool = getTool(toolId)
  if (!tool) return <div className="card tool-form"><h1>{t("找不到这个工具")}</h1><Link className="btn" to="/tools">{t("返回工具库")}</Link></div>
  return <ToolRunForm key={toolId + ':' + search.toString()} tool={tool} params={search} />
}

function ToolRunForm({ tool, params }: { tool: Tool; params: URLSearchParams }) {
  const data = useData()
  const navigate = useNavigate()
  const mia = useMia()
  const requestedNote = data.notes.find((note) => note.id === params.get('noteId'))
  const initialMaterial = params.get('materialId') || requestedNote?.source?.materialId
  const [materialId, setMaterialId] = useState(initialMaterial || '')
  const material = data.materials.find((item) => item.id === materialId)
  const [courseId, setCourseId] = useState(material?.courseId || requestedNote?.courseId || params.get('courseId') || '')
  const course = data.courses.find((item) => item.id === courseId)
  const [input, setInput] = useState(requestedNote?.body ?? '')
  const [photo, setPhoto] = useState<{ file: File; url: string }>()
  const [result, setResult] = useState<ToolResult>()
  const [resultSource, setResultSource] = useState<Source>()
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  const explicitPage = Number(params.get('page') || requestedNote?.source?.page || 0)
  const page = material && (!material.kind || material.kind === 'pdf') ? Math.max(1, Math.min(material.pageCount || 1, material.id === initialMaterial && explicitPage > 0 ? explicitPage : material.page)) : undefined
  const isNote = tool.id === 'summary' || tool.id === 'notes'
  const isPhoto = tool.id === 'photo'
  const isPractice = tool.id === 'flashcards' || tool.id === 'quiz'

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  useEffect(() => () => request.current?.abort(), [])

  async function generate() {
    if (request.current) return
    if (isPhoto ? !photo && !input.trim() : !input.trim() && !material) {
      setError(isPhoto ? '请上传题目照片，或输入题目内容。' : '请选择一份资料，或输入要学习的内容。')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setSaveError('')
    setResult(undefined)
    const source = { courseId: course?.id, materialId: material?.id, page, noteId: requestedNote?.id }
    try {
      if (isPractice) {
        let excerpt = requestedNote ? input.trim() : material?.content?.trim() || ''
        if (!excerpt && material && page) {
          const pdfInput = material.demoUrl ?? await (await loadPdf(material.id))?.arrayBuffer()
          if (!pdfInput) throw new Error('无法打开 PDF，请重新添加资料。')
          const pdf = await openPdf(pdfInput, controller.signal)
          try {
            const content = await (await pdf.getPage(page)).getTextContent()
            excerpt = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('')
          } finally {
            await pdf.destroy()
          }
        }
        controller.signal.throwIfAborted()
        const sentences = [...new Set((excerpt || input).split(/[。！？!?\n]+/).map(line => line.trim()).filter(line => line.length >= 8))].slice(0, 8)
        if (!sentences.length) throw new Error('没有读到足够的文字，请选择有文字的 PDF 页面或粘贴学习内容。')
        const content = sentences.map(sentence => {
          const split = sentence.match(/^(.{3,}?)[：:](.+)$/)
          if (split) return `写出「${split[1]}」的含义。\n答案：${split[2].trim()}`
          const start = Math.floor(sentence.length / 2)
          const answer = sentence.slice(start)
          return `补全原文：${sentence.slice(0, start)}____\n答案：${answer}`
        }).join('\n\n')
        setResult({ title: (requestedNote?.title || material?.title || course?.title || '学习内容') + ' · ' + tool.title, content })
        setResultSource(source)
        return
      }
      const response = await requestDemo('/api/generate', {
        toolId: tool.id, title: requestedNote?.title || material?.title.replace(/\.pdf$/i, '') || course?.title, input: input.trim(), courseName: course?.title,
        materialTitle: material?.title, page, fileName: photo?.file.name,
      }, controller.signal)
      if (!response.ok) throw new Error('服务暂时不可用')
      const next = await response.json() as ToolResult
      if (!next.title?.trim() || !next.content?.trim()) throw new Error('服务返回了空结果')
      if (!controller.signal.aborted) {
        setResult(next)
        setResultSource(source)
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(isPractice && error instanceof Error ? error.message : '生成失败。你的输入已保留，可重试。')
    } finally {
      if (request.current === controller) {
        request.current = null
        if (!controller.signal.aborted) setBusy(false)
      }
    }
  }

  function cancel() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setError('已取消生成。可修改输入后重新生成。')
  }

  function save() {
    if (!result || !result.title.trim() || !result.content.trim() || busy) return
    const item = {
      id: newId(), title: result.title.trim(), body: result.content.trim(),
      courseId: resultSource?.courseId, source: resultSource,
      createdAt: new Date().toISOString(),
    }
    try {
      if (isNote) {
        updateData((current) => ({ ...current, notes: [item, ...current.notes] }))
        navigate(noteHref(item.id))
      } else {
        updateData((current) => ({ ...current, artifacts: [{ ...item, toolId: tool.id }, ...current.artifacts] }))
        navigate('/tools/artifacts/' + item.id)
      }
    } catch {
      setSaveError('无法保存。你的编辑已保留，请检查本机存储空间后重试。')
    }
  }

  let saveLabel = '保存产物'
  if (isNote) saveLabel = '保存为笔记'
  if (tool.id === 'flashcards') saveLabel = '保存闪卡'
  if (tool.id === 'quiz') saveLabel = '保存测验'

  return <>
    <Link className="tool-action-link" to="/tools">{t("← 返回工具库")}</Link>
    <header className="title-row">
      <div><span className="eyebrow">TOOLS · {t(tool.group)}</span><h1>{t(tool.title)}</h1><p className="muted">{t(tool.description)}</p></div>
      {tool.id !== 'focus' && !isPractice && <span className="badge">{t("模拟服务")}</span>}
    </header>
    {tool.id === 'focus' ? <FocusTimer /> : tool.id === 'tutor' ? <section className="card tool-form">
      <h2>{t("开始辅导")}</h2><button type="button" className="btn primary" onClick={() => mia.open({ courseId: course?.id, materialId: material?.id, page })}>{t("打开文字 Tutor")}</button>
    </section> : tool.id === 'plan' ? <section className="card tool-form">
      <h2>{t("安排学习计划")}</h2><Link className="btn primary" to="/today">{t("查看今日计划")}</Link><button type="button" className="btn" onClick={() => mia.open({ courseId: course?.id, materialId: material?.id, page })}>{t("和 Mia 一起安排")}</button>
    </section> :
      <div className="tool-run-grid">
        <section className="card tool-form" aria-label={t("提供学习材料")}>
          <h2>{t(isPhoto ? '提供题目' : '提供学习材料')}</h2>
          {isPhoto ? <>
            <label>{t("题目照片 ")}<input type="file" accept="image/*" disabled={busy} onChange={(event) => {
              const file = event.target.files?.[0]
              if (file && (!file.type.startsWith('image/') || file.size > 15 * 1024 * 1024)) {
                event.target.value = ''
                setError('请选择 15 MB 以内的图片。')
                setPhoto(undefined)
                return
              }
              setError('')
              setPhoto(file ? { file, url: URL.createObjectURL(file) } : undefined)
            }} /></label>
            {photo && <img className="tool-photo-preview" alt={t("题目照片预览")} src={photo.url} />}
            <small className="muted">{t("OCR 和讲解为模拟，照片保留在本机。")}</small>
          </> : <>
            <label>{t("关联资料 ")}<select value={materialId} disabled={busy} onChange={(event) => {
              const id = event.target.value
              setMaterialId(id)
              const selected = data.materials.find((item) => item.id === id)
              setCourseId(selected?.courseId ?? '')
            }}><option value="">{t("不使用文件")}</option>{data.materials.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
            {material && <div className="tool-context">{page && <span className="badge">{t("第 ")}{t(page)}{t(" 页")}</span>}<Link className="tool-action-link" to={materialHref(material.id, page)}>{t("查看原资料 ↗")}</Link></div>}
            {material && <small className="muted">{isPractice ? '从文本或当前 PDF 页提取内容生成填空题。图片和扫描件可手动粘贴文字。' : t("当前为模拟生成，不会读取所选资料的内容；可在下方输入学习内容。")}</small>}
          </>}
          <label>{t("关联课程 ")}<select disabled={busy || Boolean(material?.courseId)} value={courseId} onChange={(event) => setCourseId(event.target.value)}>
            <option value="">{t("暂不关联")}</option>{data.courses.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <label>{t(isPhoto ? '题目内容或补充说明' : '学习内容或补充说明')}<textarea disabled={busy} value={input} onChange={(event) => setInput(event.target.value)} placeholder={isPhoto ? t('输入题目，或说明希望如何讲解')  : t('粘贴一段内容，或说明你想重点复习什么')} /></label>
          <div className="inline-buttons">
            <button className="btn primary" type="button" disabled={busy} onClick={() => void generate()}><Sparkles size={16} />{t(busy ? '正在生成…' : isPractice ? tool.title : '生成模拟结果')}</button>
            {busy && <button className="btn" type="button" onClick={cancel}>{t("取消生成")}</button>}
          </div>
          {error && <p role="alert">{t(error)}</p>}
        </section>
        <section className="card tool-form" aria-label={t("结果预览")}>
          <div className="title-row"><h2>{t("结果预览")}</h2>{result && <span className="badge">{t("可编辑")}</span>}</div>
          {busy ? <p className="muted" role="status">{t("正在准备模拟结果…")}</p> : result ? <>
            <div className="tool-result-source"><strong>{t("保存位置")}</strong><span>{t(isNote ? '学习空间 · 我的笔记' : '学习空间 · AI 产物')}{resultSource?.courseId ? t(' · 同时关联课程：') + (data.courses.find(item => item.id === resultSource.courseId)?.title ?? t('课程')) : ''}</span>{resultSource?.materialId && <Link to={materialHref(resultSource.materialId, resultSource.page)}>{t("查看来源资料")}{t(resultSource.page ? ' · 第 ' + resultSource.page + ' 页' : '')}</Link>}{resultSource?.noteId && <Link to={noteHref(resultSource.noteId)}>{t("查看来源笔记")}</Link>}</div>
            <label>{t("结果标题")}<input value={result.title} onChange={(event) => setResult({ ...result, title: event.target.value })} /></label>
            <label>{t("结果正文")}<textarea rows={8} value={result.content} onChange={(event) => setResult({ ...result, content: event.target.value })} /></label>
            {(tool.id === 'flashcards' || tool.id === 'quiz') && <small className="muted">{t("每道题之间空一行。使用「答案：」标记答案，可逐张翻看。")}</small>}
            {saveError && <p role="alert">{t(saveError)}</p>}
            <button type="button" className="btn primary" disabled={!result.title.trim() || !result.content.trim()} onClick={save}>{t(saveLabel)}</button>
          </> : <p className="muted">{t("生成后可核对、编辑和保存。")}</p>}
        </section>
      </div>}
  </>
}

function FocusTimer() {
  const [minutes, setMinutes] = useState(25)
  const [remaining, setRemaining] = useState(1500)
  const [endAt, setEndAt] = useState<number | null>(null)
  useEffect(() => {
    if (endAt === null) return
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0) setEndAt(null)
    }, 250)
    return () => window.clearInterval(timer)
  }, [endAt])
  return <section className="card tool-form">
    <label>{t("专注分钟数")}<input type="number" min={1} max={120} value={minutes} disabled={endAt !== null} onChange={(event) => {
      const value = Math.min(120, Math.max(1, Math.trunc(Number(event.target.value)) || 1))
      setMinutes(value)
      setRemaining(value * 60)
    }} /></label>
    <p className="tool-timer" aria-label={t("剩余时间")}>{t(Math.floor(remaining / 60))}:{String(remaining % 60).padStart(2, '0')}</p>
    <div className="inline-buttons">
      {endAt !== null ? <button type="button" className="btn primary" onClick={() => setEndAt(null)}>{t("暂停")}</button> : <button type="button" className="btn primary" onClick={() => {
        const seconds = remaining || minutes * 60
        setRemaining(seconds)
        setEndAt(Date.now() + seconds * 1000)
      }}>{t("开始专注")}</button>}
      <button type="button" className="btn" onClick={() => { setEndAt(null); setRemaining(minutes * 60) }}>{t("重置")}</button>
    </div>
    {remaining === 0 && <p role="status">{t("本次专注结束。")}</p>}
  </section>
}

function makeCards(body: string) {
  return body.split(/\r?\n\s*\r?\n/).filter((block) => block.trim()).map((block) => {
    const [prompt, ...answer] = block.split(/(?:^|\n)\s*(?:答案|参考答案|Answer|Suggested answer)[：:]/i)
    return { prompt: prompt.trim(), answer: answer.join('答案：').trim() }
  })
}

export function ArtifactPage() {
  const { artifactId } = useParams()
  const data = useData()
  const artifact = data.artifacts.find((item) => item.id === artifactId)
  if (!artifact) return <section className="card tool-form"><h1>{t("找不到这份学习产物")}</h1><Link className="btn" to="/space">{t("返回学习空间")}</Link></section>
  return <ArtifactDetail key={artifact.id} artifact={artifact} />
}

function ArtifactDetail({ artifact }: { artifact: Artifact }) {
  const [search] = useSearchParams()
  const data = useData()
  const mia = useMia()
  const [cardIndex, setCardIndex] = useState(() => {
    const index = Number(search.get('card'))
    return Number.isSafeInteger(index) && index >= 0 ? index : 0
  })
  const [answerVisible, setAnswerVisible] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editedTitle, setEditedTitle] = useState(artifact.title)
  const [editedBody, setEditedBody] = useState(artifact.body)
  const [draftAnswer, setDraftAnswer] = useState('')
  const [checked, setChecked] = useState<boolean>()
  const cards = makeCards(artifact.body)
  const activeIndex = cards.length ? Math.min(cardIndex, cards.length - 1) : 0
  const card = cards[activeIndex]
  const isPractice = artifact.toolId === 'flashcards' || artifact.toolId === 'quiz'
  const course = data.courses.find((item) => item.id === artifact.courseId)
  const reviewId = 'artifact:' + artifact.id + ':' + activeIndex
  const inReview = course?.reviewItems?.some(item => item.id === reviewId)
  const source = { ...artifact.source, artifactId: artifact.id, courseId: artifact.courseId ?? artifact.source?.courseId }

  function go(offset: number) {
    setCardIndex(activeIndex + offset)
    setAnswerVisible(false)
    setDraftAnswer('')
    setChecked(undefined)
  }

  return <>
    <Link className="tool-action-link" to="/space">{t("← 返回学习空间")}</Link>
    <header className="title-row">
      <div><span className="eyebrow">TOOLS · {getTool(artifact.toolId)?.title ?? t('学习产物')}</span><h1>{artifact.title}</h1><p className="muted">{course?.title ?? t('个人学习')}{isPractice ? ' · 已保存到本机' : t(" · 模拟 AI 生成 · 已保存到本机")}</p></div>
      {!editing && <button className="btn" type="button" onClick={() => { setEditedTitle(artifact.title); setEditedBody(artifact.body); setEditing(true) }}>{t("编辑产物")}</button>}
    </header>
    <div className="tool-run-grid">
      <section className="card tool-form">
        {editing ? <>
          <label>{t("产物标题")}<input value={editedTitle} onChange={(event) => setEditedTitle(event.target.value)} /></label>
          <label>{t("产物正文")}<textarea rows={10} value={editedBody} onChange={(event) => setEditedBody(event.target.value)} /></label>
          <div className="inline-buttons">
            <button className="btn primary" type="button" disabled={!editedTitle.trim() || !editedBody.trim()} onClick={() => {
              updateData((current) => ({ ...current, artifacts: current.artifacts.map((item) => item.id === artifact.id ? { ...item, title: editedTitle.trim(), body: editedBody.trim() } : item) }))
              setEditing(false)
            }}>{t("保存修改")}</button>
            <button className="btn" type="button" onClick={() => setEditing(false)}>{t("取消")}</button>
          </div>
        </> : isPractice && card ? <>
          <div className="title-row"><h2>{t(artifact.toolId === 'quiz' ? '开始测验' : '复习闪卡')}</h2><span className="badge">{t(activeIndex + 1)} / {t(cards.length)}</span></div>
          <div className="tool-card-face">
            <p>{t(card.prompt)}</p>
            {artifact.toolId === 'quiz' && card.answer && <label>{t("我的答案 ")}<input value={draftAnswer} onChange={(event) => setDraftAnswer(event.target.value)} placeholder={t("先写下自己的答案")} /></label>}
            {artifact.toolId === 'quiz' && card.answer && course && <><button type="button" className="btn primary" disabled={!draftAnswer.trim() || checked !== undefined} onClick={() => {
              const normalize = (value: string) => value.trim().normalize('NFKC').replace(/\s+/g, '').toLowerCase()
              const correct = normalize(draftAnswer) === normalize(card.answer)
              setChecked(correct)
              addLearningEvidence([{ courseId: course.id, level: '课程', knowledge: artifact.title, source: 'practice', question: card.prompt, correct }])
              recordCoursePractice(course.id)
              if (correct) setCourseReviewItems(course.id, [], [reviewId])
              else setCourseReviewItems(course.id, [{ id: reviewId, title: card.prompt, href: '/tools/artifacts/' + encodeURIComponent(artifact.id) + '?card=' + activeIndex }])
            }}>检查答案</button>{checked !== undefined && <p role="status">{checked ? '答案匹配，已完成该题复习。' : '答案与参考答案不完全一致，已加入待复习。'}此处按文字精确匹配，请结合参考答案判断。</p>}</>}
            {card.answer && <button type="button" className="btn soft" onClick={() => setAnswerVisible((visible) => !visible)}>{t(answerVisible ? '隐藏答案' : '显示答案')}</button>}
            {answerVisible && card.answer && <p><strong>{t("参考答案")}</strong><br />{card.answer}</p>}
            {course && <button type="button" className="btn soft" onClick={() => {
              if (inReview) completeCourseReview(course.id, reviewId)
              else setCourseReviewItems(course.id, [{
                id: reviewId, title: card.prompt, href: '/tools/artifacts/' + encodeURIComponent(artifact.id) + '?card=' + activeIndex,
              }])
            }}>{inReview ? '完成复习' : '加入待复习'}</button>}
          </div>
          <div className="inline-buttons"><button type="button" className="btn" disabled={activeIndex === 0} onClick={() => go(-1)}>{t("上一题")}</button><button type="button" className="btn" disabled={activeIndex === cards.length - 1} onClick={() => go(1)}>{t("下一题")}</button></div>
        </> : <div className="tool-result-text">{artifact.body}</div>}
      </section>
      <section className="card tool-form">
        <h2>{t("继续学习")}</h2>
        <button className="btn primary" type="button" onClick={() => mia.createReview(source, '复习：' + artifact.title)}>{t("建议加入复习")}</button>
        {source.materialId && <Link className="btn soft" to={materialHref(source.materialId, source.page)}>{t("查看原讲义")}{t(source.page ? '第 ' + source.page + ' 页' : '')} ↗</Link>}
        {source.noteId && <Link className="btn" to={noteHref(source.noteId)}>{t("查看来源笔记")}</Link>}
        {course && <Link className="btn" to={'/courses/' + course.id + (isPractice ? '?tab=practice' : '')}>{t("返回关联课程")}</Link>}
        <button type="button" className="btn" onClick={() => mia.open(source)}>{t("问 Mia")}</button>
      </section>
    </div>
  </>
}
