import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowLeft, Award, BookOpen, Check, ChevronRight, Download, FileText, FolderArchive, Image, Pencil, Plus, Search, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { deleteMaterialFile, loadPdf, newId, savePdf, todayKey } from '../core/store'
import type { Data, GrowthRecord } from '../core/store'
import { academicYearFor, updateMyCenter } from './my-center-store'
import type { Evidence, MyCenter, PersonalDocument } from './my-center-store'
import './my-data-center.css'

type Props = { center: MyCenter; data: Data; onNotice: (message: string) => void }
type EvidenceKind = Evidence['kind']
type CenterView = 'evidence' | 'documents' | 'learning' | 'passport'
type RowKind = EvidenceKind | 'learning' | 'achievement' | 'goal' | 'reflection'
type EvidenceRow = { id: string; title: string; kind: RowKind; academicYear: string; date: string; body: string; details: string[]; evidence?: Evidence; legacy?: GrowthRecord }
const evidenceKinds: Record<EvidenceKind, string> = { grade: '学科成绩', competition: '竞赛', honor: '荣誉', experience: '经历', activity: '课外活动', milestone: '里程碑', portfolio: '作品' }
const rowKinds: Record<RowKind, string> = { ...evidenceKinds, learning: '学习成果', achievement: '成就', goal: '目标', reflection: '反思' }
const documentKinds: Record<PersonalDocument['category'], string> = { transcript: '成绩单', certificate: '证书与奖状', report: '报告', photo: '成长照片', other: '其他文档' }
const legacyTabs: Partial<Record<GrowthRecord['kind'], string>> = { grade: 'grades', achievement: 'awards', activity: 'activities', portfolio: 'portfolio', goal: 'goals', reflection: 'goals' }
const maxFileSize = 10 * 1024 * 1024

function displayDate(value: string) {
  if (!value) return '日期未填写'
  const date = new Date(value.length === 10 ? value + 'T12:00:00' : value)
  return Number.isNaN(date.getTime()) ? '日期未填写' : date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

export function isAcademicYear(value: string): boolean {
  return /^\d{4}-\d{4}$/.test(value) && Number(value.slice(0, 4)) > 0 && Number(value.slice(5)) === Number(value.slice(0, 4)) + 1
}

export function recordAcademicYear(value: string, date: string, fallback?: string): string {
  if (isAcademicYear(value)) return value
  const inferred = academicYearFor(date)
  if (isAcademicYear(inferred)) return inferred
  const fallbackYear = fallback ? academicYearFor(fallback) : ''
  return isAcademicYear(fallbackYear) ? fallbackYear : ''
}

export function legacyYear(record: GrowthRecord) {
  const value = (record.year ?? '').trim().replace(/学年$/, '').trim().replace(/\s*[-–—/]\s*/, '-')
  const year = /^\d{4}$/.test(value) ? `${value}-${Number(value) + 1}` : value
  return recordAcademicYear(year, record.recordDate || record.createdAt, record.createdAt)
}

function readRows(center: MyCenter, data: Data): EvidenceRow[] {
  return [
    ...center.evidence.map(item => ({ id: 'personal:' + item.id, title: item.title, kind: item.kind, academicYear: recordAcademicYear(item.academicYear, item.date, item.createdAt), date: item.date, body: item.body, details: [item.subject, item.organization, item.level, item.score].filter(Boolean), evidence: item })),
    ...data.records.map(item => ({ id: 'growth:' + item.id, title: item.title, kind: item.kind, academicYear: legacyYear(item), date: item.recordDate || item.createdAt.slice(0, 10), body: item.body, details: [item.score, item.term, item.school, item.curriculum].filter((value): value is string => Boolean(value)), legacy: item })),
  ].sort((a, b) => b.date.localeCompare(a.date))
}

function defaultYears() {
  const start = Number(academicYearFor(new Date()).slice(0, 4))
  return Array.from({ length: 5 }, (_, index) => `${start - index}-${start - index + 1}`)
}

function blankEvidence(year = academicYearFor(new Date()), kind: EvidenceKind = 'grade'): Evidence {
  return { id: newId(), title: '', kind, academicYear: year, date: year === academicYearFor(new Date()) ? todayKey() : '', organization: '', subject: '', score: '', level: '', body: '', createdAt: new Date().toISOString() }
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}

function CenterDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const active = document.activeElement
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close(); if (active instanceof HTMLElement) active.focus() }
  }, [])
  return <dialog ref={ref} className="my-data-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="my-data-dialog-heading"><h2 id={titleId}>{title}</h2><button type="button" className="btn btn-square" onClick={onClose} aria-label="关闭弹窗"><X size={18} /></button></div>
    {children}
  </dialog>
}

function PassportSheet({ name, school, grade, purpose, rows }: { name: string; school: string; grade: string; purpose: string; rows: EvidenceRow[] }) {
  return <article className="my-data-passport-sheet">
    <div className="my-data-passport-brand"><BookOpen size={20} /><span>爱学纪 / LEARNING PASSPORT</span></div>
    <p className="my-data-kicker">我的成长，一步一步留下印记</p><h2>{name || '学习者'}的学习护照</h2>
    <p className="my-data-passport-info">{[school, grade].filter(Boolean).join(' · ') || '个人成长记录'}</p>
    {purpose && <p className="my-data-passport-purpose">用途：{purpose}</p>}
    <div className="my-data-passport-records">{rows.map(row => <section key={row.id}>
      <div className="my-data-passport-record-meta"><span>{rowKinds[row.kind]}</span><span>{row.academicYear} 学年 / {displayDate(row.date)}</span></div>
      <h3>{row.title}</h3>{row.details.length > 0 && <p className="my-data-passport-info">{row.details.join(' · ')}</p>}{row.body && <p>{row.body}</p>}
    </section>)}</div>
    <footer>由学生从本机记录中整理，内容为自行填写或已有记录，未经学校或第三方认证。生成于 {displayDate(todayKey())}。</footer>
  </article>
}

function LearningLibrary({ data }: { data: Data }) {
  const sections = [
    { key: 'materials', title: '学习资料', subtitle: '学习空间里保存的文件', entries: data.materials.map(item => ({ id: item.id, title: item.title, meta: [data.courses.find(course => course.id === item.courseId)?.title, `${item.pageCount} 页`].filter(Boolean).join(' · '), to: '/space/materials/' + encodeURIComponent(item.id) })), empty: '还没有保存的学习资料。' },
    { key: 'notes', title: '学习笔记', subtitle: '课堂记录与自己的思考', entries: data.notes.map(item => ({ id: item.id, title: item.title, meta: displayDate(item.createdAt), to: '/space/notes/' + encodeURIComponent(item.id) })), empty: '还没有保存的学习笔记。' },
    { key: 'artifacts', title: '学习产物', subtitle: '已保存的闪卡、练习与生成内容', entries: data.artifacts.map(item => ({ id: item.id, title: item.title, meta: displayDate(item.createdAt), to: '/tools/artifacts/' + encodeURIComponent(item.id) })), empty: '还没有保存的学习产物。' },
  ]
  return <div className="my-data-learning">
    <section className="card my-data-course-library"><div className="my-data-list-heading"><h3>课程单元进度 <span>{data.courses.length} 门课程</span></h3><small>来自课程内标记的完成状态</small></div>
      {data.courses.length ? <ul>{data.courses.map(course => {
        const units = [...new Set(course.units)]
        const completed = units.filter(unit => course.completedUnits?.includes(unit)).length
        return <li key={course.id}><div className="my-data-course-name"><span className="my-data-record-icon sky"><BookOpen size={18} /></span><div><h3>{course.title}</h3><p>{course.category || '个人课程'}</p></div><Link className="btn" to={'/courses/' + encodeURIComponent(course.id)}>查看课程<ChevronRight size={13} /></Link></div><div className="my-data-course-progress">{units.length ? <><progress max={units.length} value={completed} aria-label={course.title + '已完成单元'} /><span>{completed} / {units.length} 单元已完成</span></> : <span>尚未设置课程单元</span>}</div></li>
      })}</ul> : <div className="my-data-empty"><span className="my-data-empty-icon"><BookOpen size={26} /></span><h3>课程积累，会逐渐丰富起来</h3><p>已有课程及单元完成情况会在这里汇集。</p></div>}
      <p className="my-data-list-note">单元进度只统计你在课程中标记的完成情况，不代表学科掌握度。</p>
    </section>
    <div className="my-data-learning-grid">{sections.map(section => <section key={section.key} className="card my-data-learning-section"><div className="my-data-list-heading"><div><h3>{section.title} <span>{section.entries.length}</span></h3><p>{section.subtitle}</p></div><FileText size={17} /></div>{section.entries.length ? <ul>{section.entries.map(item => <li key={item.id}><Link to={item.to}><span><strong>{item.title}</strong><small>{item.meta}</small></span><ChevronRight size={14} /></Link></li>)}</ul> : <p className="my-data-learning-empty">{section.empty}</p>}</section>)}</div>
  </div>
}

export function MyDataCenter({ center, data, onNotice }: Props) {
  const [params] = useSearchParams()
  const preset = ['year', 'kind', 'category', 'from', 'edit', 'add'].map(key => params.get(key) || '')
  return <DataCenterPage key={JSON.stringify(preset)} center={center} data={data} onNotice={onNotice} />
}

function DataCenterPage({ center, data, onNotice }: Props) {
  const [params, setParams] = useSearchParams()
  const requestedTab = params.get('tab')
  const view: CenterView = requestedTab === 'documents' || requestedTab === 'learning' || requestedTab === 'passport' ? requestedTab : 'evidence'
  const requestedYear = params.get('year') ?? ''
  const presetYear = isAcademicYear(requestedYear) ? requestedYear : academicYearFor(new Date())
  const presetKind = Object.keys(evidenceKinds).find(value => value === params.get('kind')) as EvidenceKind | undefined
  const presetCategory = Object.keys(documentKinds).find(value => value === params.get('category')) as PersonalDocument['category'] | undefined
  const presetEdit = view === 'evidence' ? center.evidence.find(item => item.id === params.get('edit')) : undefined
  const presetAdd = view === 'evidence' && params.get('add') === '1'
  const fromArchive = params.get('from') === 'archive' && isAcademicYear(requestedYear)
  const returnTo = '/me?' + new URLSearchParams({ view: 'archive', year: presetYear }).toString()

  function setView(next: CenterView) {
    setParams(current => {
      const updated = new URLSearchParams(current)
      updated.set('view', 'data')
      updated.set('tab', next)
      updated.delete('add')
      updated.delete('edit')
      return updated
    })
  }
  const [year, setYear] = useState(isAcademicYear(requestedYear) ? presetYear : 'all')
  const [kind, setKind] = useState(presetKind ?? 'all')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Evidence | undefined>(() => {
    if (presetEdit) return { ...presetEdit, academicYear: recordAcademicYear(presetEdit.academicYear, presetEdit.date, presetEdit.createdAt) }
    return presetAdd ? blankEvidence(presetYear, presetKind) : undefined
  })
  const [editing, setEditing] = useState(Boolean(presetEdit))
  const [error, setError] = useState('')
  const [editorError, setEditorError] = useState('')
  const [deleting, setDeleting] = useState<{ type: 'evidence' | 'document'; id: string; title: string }>()
  const [deleteError, setDeleteError] = useState('')
  const [file, setFile] = useState<File>()
  const [documentYear, setDocumentYear] = useState(presetYear)
  const [documentCategory, setDocumentCategory] = useState<PersonalDocument['category']>(presetCategory ?? 'transcript')
  const [busy, setBusy] = useState('')
  const busyLock = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [purpose, setPurpose] = useState('成长记录展示')
  const [passportPreview, setPassportPreview] = useState(false)
  const rows = readRows(center, data)
  const years = [...new Set([...defaultYears(), presetYear, ...(center.years ?? []).map(item => item.academicYear), ...rows.map(row => row.academicYear), ...center.documents.map(item => recordAcademicYear(item.academicYear, item.createdAt))])].filter(isAcademicYear).sort().reverse()
  const search = query.trim().toLocaleLowerCase()
  const filtered = rows.filter(row => (year === 'all' || row.academicYear === year) && (kind === 'all' || row.kind === kind) && (!search || [row.title, row.body, ...row.details].join(' ').toLocaleLowerCase().includes(search)))
  const filteredDocuments = center.documents.filter(item => (year === 'all' || recordAcademicYear(item.academicYear, item.createdAt) === year) && (!search || item.name.toLocaleLowerCase().includes(search))).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const selectedRows = rows.filter(row => selected.includes(row.id))
  const profile = { ...data.profile, ...center.profile }

  function openEditor(evidence?: Evidence) {
    setEditing(Boolean(evidence))
    setDraft(evidence ? { ...evidence, academicYear: recordAcademicYear(evidence.academicYear, evidence.date, evidence.createdAt) } : blankEvidence(year === 'all' ? undefined : year, Object.keys(evidenceKinds).find(value => value === kind) as EvidenceKind | undefined))
    setEditorError('')
  }

  function closeEditor() {
    setDraft(undefined)
    if (params.has('add') || params.has('edit')) {
      const next = new URLSearchParams(params)
      next.delete('add')
      next.delete('edit')
      setParams(next, { replace: true })
    }
  }

  function saveEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    if (!draft.title.trim()) { setEditorError('请填写记录名称。'); return }
    if (!isAcademicYear(draft.academicYear)) { setEditorError('学年请按 2026-2027 的格式填写。'); return }
    if (!draft.date || !academicYearFor(draft.date) || draft.date > todayKey()) { setEditorError('请选择不晚于今天的有效记录日期；未来方向请在目标管理中记录。'); return }
    const record = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as Evidence
    if (record.kind !== 'grade' && record.kind !== 'competition') { record.subject = ''; record.score = '' }
    if (record.kind !== 'competition') record.level = ''
    try {
      updateMyCenter(current => {
        if (editing && !current.evidence.some(item => item.id === record.id)) {
          throw new Error('这条成长记录已在其他标签页删除，未保存本次修改。草稿仍保留，请先复制需要的内容。')
        }
        return { ...current, evidence: editing ? current.evidence.map(item => item.id === record.id ? record : item) : [record, ...current.evidence] }
      })
      closeEditor()
      onNotice(editing ? '成长记录已更新。' : '成长记录已保存到本机。')
    } catch (reason) { setEditorError(reason instanceof Error ? reason.message : '无法保存，请检查浏览器可用空间后重试。') }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyLock.current) return
    setError('')
    if (!file) { setError('请先选择要归档的文件。'); return }
    if (!isAcademicYear(documentYear)) { setError('请选择有效的归属学年，如 2026-2027。'); return }
    if (file.size === 0 || file.size > maxFileSize) { setError('请选择不超过 10 MB 的非空文件。'); return }
    const extension = file.name.split('.').at(-1)?.toLowerCase() || ''
    const allowedTypes: Record<string, string[]> = { pdf: ['application/pdf'], png: ['image/png'], jpg: ['image/jpeg'], jpeg: ['image/jpeg'], webp: ['image/webp'], txt: ['text/plain'] }
    if (!allowedTypes[extension] || (file.type && !allowedTypes[extension].includes(file.type))) { setError('支持 PDF、PNG、JPEG、WebP 和 TXT 文件，请检查文件格式。'); return }
    if (documentCategory === 'photo' && !allowedTypes[extension][0].startsWith('image/')) { setError('成长照片支持 PNG、JPEG 和 WebP 图片。'); return }
    busyLock.current = true
    setBusy('upload')
    const blobId = 'my-document-' + newId()
    let blobSaved = false
    let metadataSaved = false
    try {
      await savePdf(blobId, file)
      blobSaved = true
      const item: PersonalDocument = { id: newId(), blobId, name: file.name, category: documentCategory, academicYear: documentYear, size: file.size, mimeType: file.type || allowedTypes[extension][0], createdAt: new Date().toISOString() }
      updateMyCenter(current => ({ ...current, documents: [item, ...current.documents] }))
      metadataSaved = true
      setFile(undefined)
      if (fileInput.current) fileInput.current.value = ''
      onNotice('文档已归档到当前浏览器。')
    } catch (reason) {
      let message = reason instanceof Error ? reason.message : '无法归档文档，请检查浏览器可用空间。'
      if (blobSaved && !metadataSaved) {
        try { await deleteMaterialFile(blobId) } catch { message += ' 临时原件清理失败，可在浏览器存储管理中清理。' }
      }
      setError(message)
    } finally { busyLock.current = false; setBusy('') }
  }

  async function downloadDocument(item: PersonalDocument) {
    if (busyLock.current) return
    busyLock.current = true
    setBusy(item.id)
    setError('')
    try {
      const blob = await loadPdf(item.blobId)
      if (!blob) throw new Error('本机原件不存在，可能已被清理。请重新归档。')
      downloadBlob(blob, item.name)
      onNotice('已开始下载本机原件。')
    } catch (reason) { setError(reason instanceof Error ? reason.message : '无法读取本机原件，请重试。') }
    finally { busyLock.current = false; setBusy('') }
  }

  async function remove() {
    if (!deleting || busyLock.current) return
    busyLock.current = true
    setBusy('delete')
    setDeleteError('')
    try {
      if (deleting.type === 'evidence') {
        updateMyCenter(current => ({ ...current, evidence: current.evidence.filter(item => item.id !== deleting.id) }))
      } else {
        const removed: PersonalDocument[] = []
        updateMyCenter(current => {
          const item = current.documents.find(entry => entry.id === deleting.id)
          if (!item) throw new Error('这份文档已在其他标签页删除，请关闭确认框后查看最新列表。')
          removed.push(item)
          return { ...current, documents: current.documents.filter(entry => entry.id !== deleting.id) }
        })
        const item = removed[0]
        if (item) {
          try { await deleteMaterialFile(item.blobId) }
          catch (reason) {
            updateMyCenter(current => current.documents.some(entry => entry.id === item.id) ? current : { ...current, documents: [item, ...current.documents] })
            throw reason
          }
        }
      }
      setDeleting(undefined)
      onNotice(deleting.type === 'evidence' ? '成长记录已删除。' : '文档及本机原件已删除。')
    } catch (reason) { setDeleteError(reason instanceof Error ? reason.message : '无法完成删除，请重试。') }
    finally { busyLock.current = false; setBusy('') }
  }

  function exportPassport() {
    if (!selectedRows.length) return
    const safe = escapeHtml
    const html = `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(profile.name || '学习者')}的学习护照</title><style>body{margin:0;background:#f6f5f2;color:#262d36;font:15px/1.75 system-ui,sans-serif}main{max-width:760px;margin:40px auto;padding:48px;background:white;border-top:6px solid #5277aa}header{border-bottom:1px solid #dfe4eb;padding-bottom:26px}h1{font-size:32px}h2{font-size:20px}.brand,.meta,footer{font-size:12px;color:#616b78}section{padding:24px 0;border-bottom:1px solid #dfe4eb}p{white-space:pre-wrap;overflow-wrap:anywhere}footer{margin-top:24px}@media(max-width:600px){main{padding:24px;margin:0}h1{font-size:26px}}@media print{body{background:white}main{margin:0;max-width:none}section{break-inside:avoid}}</style><main><header><p class="brand">爱学纪 / LEARNING PASSPORT</p><h1>${safe(profile.name || '学习者')}的学习护照</h1><p>${safe([profile.school, profile.grade].filter(Boolean).join(' · '))}</p><p>用途：${safe(purpose.trim())}</p></header>${selectedRows.map(row => `<section><p class="meta">${safe(rowKinds[row.kind])} / ${safe(row.academicYear)} 学年 / ${safe(displayDate(row.date))}</p><h2>${safe(row.title)}</h2>${row.details.length ? `<p>${safe(row.details.join(' · '))}</p>` : ''}<p>${safe(row.body)}</p></section>`).join('')}<footer>由学生从本机记录中整理，内容为自行填写或已有记录，未经学校或第三方认证。生成于 ${safe(displayDate(todayKey()))}。此文件为独立副本，下载后可由持有者转发。</footer></main></html>`
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), '爱学纪-学习护照.html')
    onNotice('已下载所选记录的学习护照，仅包含预览内容。')
  }

  return <div className="my-data-center">
    {fromArchive && <Link className="btn plain" style={{ justifySelf: 'start' }} to={returnTo}><ArrowLeft size={15} />返回 {presetYear} 学年档案</Link>}
    <div className="my-data-summary"><div><span className="my-data-kicker">YOUR GROWTH LIBRARY</span><h2>把成长整理成自己的资产</h2><p>按学年收藏成绩、经历和重要时刻，随时回看，也为下一阶段做好准备。</p></div><span className="my-data-local"><ShieldCheck size={15} />本机档案</span></div>
    <nav className="my-data-navigation" aria-label="数据中心内容">
      {[{ id: 'evidence', label: '成长证据', count: rows.length, Icon: Award }, { id: 'documents', label: '重要文档', count: center.documents.length, Icon: FolderArchive }, { id: 'learning', label: '学习积累', count: data.notes.length + data.artifacts.length, Icon: BookOpen }, { id: 'passport', label: '学习护照', Icon: BookOpen }].map(({ id, label, count, Icon }) => <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id as typeof view); setError('') }}><Icon size={17} />{label}{count !== undefined && <span>{count}</span>}</button>)}
    </nav>
    {error && <p className="my-data-error" role="alert">{error}</p>}
    {params.has('edit') && !presetEdit && <p className="my-data-error" role="status">这条成长记录已不存在。</p>}
    {(view === 'evidence' || view === 'documents') && <div className="my-data-toolbar">
      <label className="my-data-search"><Search size={16} /><span className="my-data-sr">搜索{view === 'evidence' ? '成长证据' : '文档'}</span><input type="search" placeholder={view === 'evidence' ? '搜索记录、学科、机构…' : '搜索文档名称…'} value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label className="my-data-year"><span className="my-data-sr">筛选学年</span><select value={year} onChange={event => setYear(event.target.value)}><option value="all">全部学年</option>{years.map(value => <option key={value} value={value}>{value} 学年</option>)}</select></label>
      {view === 'evidence' && <label className="my-data-type"><span className="my-data-sr">筛选记录类型</span><select value={kind} onChange={event => setKind(event.target.value)}><option value="all">全部类型</option>{Object.entries(rowKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
      {view === 'evidence' && <button type="button" className="btn primary" onClick={() => openEditor()}><Plus size={16} />添加成长记录</button>}
    </div>}
    {view === 'evidence' && <section className="card my-data-evidence" aria-label="成长证据列表">
      <div className="my-data-list-heading"><h3>成长证据库 <span>{filtered.length}</span></h3><Link to="/me/growth">原成长记录入口<ChevronRight size={14} /></Link></div>
      {filtered.length ? <ul className="my-data-records">{filtered.map(row => <li key={row.id}>
        <div className={'my-data-record-icon ' + (row.kind === 'grade' ? 'sky' : row.kind === 'activity' || row.kind === 'experience' ? 'mint' : 'lilac')}>{row.kind === 'grade' ? <FileText size={19} /> : <Award size={19} />}</div>
        <div className="my-data-record-copy"><div className="my-data-record-category"><span>{rowKinds[row.kind]}</span><span>{row.academicYear} 学年</span></div><h3>{row.title}</h3><p className="my-data-record-details">{[displayDate(row.date), ...row.details].join(' · ')}</p>{row.body && <details><summary>查看记录内容</summary><p>{row.body}</p></details>}<small>{row.legacy ? '来自原成长记录' : '学生填写 · 本机保存'}</small></div>
        <div className="my-data-record-actions">{row.evidence ? <><button type="button" className="btn btn-square" aria-label={'编辑' + row.title} onClick={() => openEditor(row.evidence)}><Pencil size={15} /></button><button type="button" className="btn btn-square" aria-label={'删除' + row.title} onClick={() => { setDeleteError(''); setDeleting({ type: 'evidence', id: row.evidence!.id, title: row.title }) }}><Trash2 size={15} /></button></> : <Link className="btn" to={'/me/growth?tab=' + (legacyTabs[row.legacy!.kind] || 'overview')}>管理原记录</Link>}</div>
      </li>)}</ul> : <div className="my-data-empty"><span className="my-data-empty-icon"><FolderArchive size={27} /></span><h3>{rows.length ? '没有找到符合条件的记录' : '从一件值得记住的小事开始'}</h3><p>{rows.length ? '换个关键词，或查看全部学年和类型。' : '一次进步、一项荣誉、一段经历，都值得被认真收藏。'}</p>{rows.length ? <button type="button" className="btn" onClick={() => { setYear('all'); setKind('all'); setQuery('') }}>清除筛选</button> : <button type="button" className="btn soft" onClick={() => openEditor()}><Plus size={15} />添加第一条成长记录</button>}</div>}
      <div className="my-data-list-note">已有记录直接汇集在这里；单一年份按该年开始的学年整理（如 2026 → 2026-2027）。新记录独立保存在本机“我的”档案中。</div>
    </section>}
    {view === 'documents' && <>
      <form className="card my-data-upload" onSubmit={event => void upload(event)}><div><span className="my-data-kicker">DOCUMENT ARCHIVE</span><h3>{presetCategory === 'photo' ? '归档成长照片' : '为重要的时刻，保留一份原件'}</h3><p>{presetCategory === 'photo' ? '照片保存在当前浏览器，归档后可在学年详情查看。' : '成绩单、证书、报告和成长照片，只保存在当前浏览器。'}</p></div>
        <label className="my-data-file"><Upload size={22} /><span>{file ? file.name : documentCategory === 'photo' ? '选择成长照片' : '选择要归档的文件'}<small>{documentCategory === 'photo' ? 'PNG / JPEG / WebP' : 'PDF / PNG / JPEG / WebP / TXT'}，单个不超过 10 MB</small></span><input ref={fileInput} type="file" accept={documentCategory === 'photo' ? '.png,.jpg,.jpeg,.webp' : '.pdf,.png,.jpg,.jpeg,.webp,.txt'} aria-label="选择归档文件" disabled={Boolean(busy)} onChange={event => { setFile(event.target.files?.[0]); setError('') }} /></label>
        <div className="my-data-upload-fields"><label>文档类别<select value={documentCategory} disabled={Boolean(busy)} onChange={event => setDocumentCategory(event.target.value as PersonalDocument['category'])}>{Object.entries(documentKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>归属学年<select value={documentYear} disabled={Boolean(busy)} onChange={event => setDocumentYear(event.target.value)}>{years.map(value => <option key={value} value={value}>{value} 学年</option>)}</select></label><button className="btn primary" type="submit" disabled={!file || Boolean(busy)}><Upload size={15} />{busy === 'upload' ? '正在归档…' : '归档文档'}</button></div>
      </form>
      <section className="card my-data-documents" aria-label="本机文档列表"><div className="my-data-list-heading"><h3>文档档案 <span>{filteredDocuments.length}</span></h3><small>切换浏览器或清除网站数据后无法恢复原件</small></div>
        {filteredDocuments.length ? <ul>{filteredDocuments.map(item => <li key={item.id}><span className="my-data-document-icon">{item.category === 'photo' ? <Image size={21} /> : <FileText size={21} />}</span><div><h3>{item.name}</h3><p>{documentKinds[item.category]} · {item.academicYear} 学年 · {item.size < 1024 * 1024 ? (item.size / 1024).toFixed(1) + ' KB' : (item.size / 1024 / 1024).toFixed(1) + ' MB'}</p><small>归档于 {displayDate(item.createdAt)}</small></div><div className="my-data-document-actions"><button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void downloadDocument(item)}><Download size={15} />{busy === item.id ? '读取中…' : '下载'}</button><button type="button" className="btn btn-square" disabled={Boolean(busy)} aria-label={'删除文档' + item.name} onClick={() => { setDeleteError(''); setDeleting({ type: 'document', id: item.id, title: item.name }) }}><Trash2 size={15} /></button></div></li>)}</ul> : <div className="my-data-empty"><span className="my-data-empty-icon"><FileText size={27} /></span><h3>{center.documents.length ? '没有找到符合条件的文档' : '重要文档，都有自己的位置'}</h3><p>{center.documents.length ? '调整搜索或学年，查看其他文档。' : '选择一份成绩单或成长照片，归档到对应学年。'}</p></div>}
      </section>
    </>}
    {view === 'learning' && <LearningLibrary data={data} />}
    {view === 'passport' && <div className="my-data-passport-layout">
      <section className="card my-data-passport-options"><div className="my-data-list-heading"><h3>整理你的学习护照</h3><span className="my-data-local">本地预览</span></div><p className="my-data-help">挑选你想呈现的记录，生成一份属于你的成长展示。</p>
        <label className="my-data-purpose">展示用途<input maxLength={120} value={purpose} onChange={event => setPurpose(event.target.value)} placeholder="如：学期总结、升学准备、家校沟通" /></label>
        <div className="my-data-selection-heading"><strong>选择展示内容</strong><span>{selectedRows.length} / {rows.length} 项</span><button type="button" className="btn plain" disabled={!rows.length} onClick={() => setSelected(selectedRows.length === rows.length ? [] : rows.map(row => row.id))}>{selectedRows.length === rows.length && rows.length ? '取消全选' : '全选'}</button></div>
        {rows.length ? <div className="my-data-passport-choices">{rows.map(row => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /><span><strong>{row.title}</strong><small>{rowKinds[row.kind]} · {row.academicYear} 学年</small></span></label>)}</div> : <div className="my-data-empty"><p>添加成长证据后，就可以在这里挑选展示内容。</p><button type="button" className="btn soft" onClick={() => { setView('evidence'); openEditor() }}>添加成长记录</button></div>}
        <button type="button" className="btn primary my-data-preview-button" disabled={!selectedRows.length} onClick={() => setPassportPreview(true)}><BookOpen size={16} />预览学习护照</button>
      </section>
      <aside className="my-data-passport-aside"><span className="my-data-passport-emblem"><BookOpen size={33} strokeWidth={1.3} /></span><span className="my-data-kicker">LEARNING PASSPORT</span><h3>让成长被看见</h3><p>一份清晰的展示，从你亲自选择开始。</p><ul><li><Check size={15} />只呈现选中的成长记录</li><li><Check size={15} />基础信息仅含姓名、学校、年级</li><li><Check size={15} />预览后可下载独立 HTML 文件</li></ul><small>当前为本地整理与导出，不会生成公开分享链接。下载的文件是独立副本，转发后无法撤回。</small></aside>
    </div>}
    {draft && <CenterDialog title={editing ? '编辑成长记录' : '添加成长记录'} onClose={closeEditor}><form className="my-data-editor" onSubmit={saveEvidence}>
      <div className="my-data-editor-grid"><label>记录类型<select value={draft.kind} onChange={event => setDraft({ ...draft, kind: event.target.value as EvidenceKind, subject: '', score: '', level: '' })}>{Object.entries(evidenceKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>归属学年<input required maxLength={9} placeholder="2026-2027" list="my-data-year-options" value={draft.academicYear} onChange={event => setDraft({ ...draft, academicYear: event.target.value })} /><datalist id="my-data-year-options">{years.map(value => <option key={value} value={value} />)}</datalist></label></div>
      <label>记录名称<input autoFocus required maxLength={150} placeholder="例如：数学学期成绩、第一次完成志愿服务" value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
      <div className="my-data-editor-grid"><label>{draft.kind === 'experience' ? '记录日期 / 经历起点' : '记录日期'}<input required type="date" max={todayKey()} value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} /></label><label>{draft.kind === 'honor' || draft.kind === 'competition' ? '颁发 / 举办机构' : '学校 / 相关机构'}<input maxLength={150} value={draft.organization} onChange={event => setDraft({ ...draft, organization: event.target.value })} placeholder="选填" /></label></div>
      {(draft.kind === 'grade' || draft.kind === 'competition') && <div className="my-data-editor-grid"><label>学科<input maxLength={60} value={draft.subject} onChange={event => setDraft({ ...draft, subject: event.target.value })} placeholder="例如：数学、英语" /></label><label>{draft.kind === 'grade' ? '成绩 / 等级' : '比赛结果'}<input maxLength={100} value={draft.score} onChange={event => setDraft({ ...draft, score: event.target.value })} placeholder={draft.kind === 'grade' ? '例如：92 / 100、A' : '例如：金牌、前 10%、决赛'} /></label></div>}
      {draft.kind === 'competition' && <label>竞赛级别<select value={draft.level} onChange={event => setDraft({ ...draft, level: event.target.value })}><option value="">未填写</option>{['校级', '地区级', '全国级', '国际级'].map(value => <option key={value}>{value}</option>)}</select></label>}
      <label>{draft.kind === 'experience' ? '经历详情、角色与收获' : '记录内容 / 收获'}<textarea rows={4} maxLength={5000} value={draft.body} onChange={event => setDraft({ ...draft, body: event.target.value })} placeholder={draft.kind === 'experience' ? '记下类型、角色、起止时间，以及你学到的技能。' : '记录背景、过程和自己的进步，留给未来的自己。'} /></label>
      {editorError && <p className="my-data-error" role="alert">{editorError}</p>}<p className="my-data-help">由你填写并保存到当前浏览器，后续可继续编辑。</p><div className="my-data-dialog-actions"><button type="button" className="btn" onClick={closeEditor}>取消</button><button type="submit" className="btn primary">保存记录</button></div>
    </form></CenterDialog>}
    {deleting && <CenterDialog title={deleting.type === 'evidence' ? '删除这条成长记录？' : '删除这份本机文档？'} onClose={() => { if (!busy) setDeleting(undefined) }}><div className="my-data-delete-copy"><p><strong>{deleting.title}</strong></p><p>{deleting.type === 'document' ? '会移除文档信息及当前浏览器中的原件。删除后无法恢复。' : '会从“我的”本机档案移除这条记录，删除后无法恢复。'}</p></div>{deleteError && <p className="my-data-error" role="alert">{deleteError}</p>}<div className="my-data-dialog-actions"><button type="button" className="btn" disabled={Boolean(busy)} onClick={() => setDeleting(undefined)}>保留</button><button type="button" className="btn my-data-danger" disabled={Boolean(busy)} onClick={() => void remove()}>{busy === 'delete' ? '正在删除…' : '确认删除'}</button></div></CenterDialog>}
    {passportPreview && <CenterDialog title="学习护照预览" onClose={() => setPassportPreview(false)}><PassportSheet name={profile.name} school={profile.school} grade={profile.grade} purpose={purpose.trim()} rows={selectedRows} /><p className="my-data-help">仅导出上方预览内容，不包含邮箱、出生日期、未选记录或文档原件。</p><div className="my-data-dialog-actions"><button type="button" className="btn" onClick={() => setPassportPreview(false)}>返回调整</button><button type="button" className="btn primary" disabled={!selectedRows.length} onClick={exportPassport}><Download size={16} />下载学习护照（HTML）</button></div></CenterDialog>}
  </div>
}
