import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Award, BookOpen, BookOpenCheck, CalendarDays, ChevronRight, Download, FileText, Flag, FolderArchive, GraduationCap, Image, MapPin, MessageCircle, NotebookPen, Pencil, Plus, School, Sparkles, Trophy, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { loadPdf, sourceHref } from '../core/store'
import type { Data, GrowthRecord } from '../core/store'
import { academicYearFor, updateMyCenter } from './my-center-store'
import type { AcademicArchiveYear, Evidence, MyCenter, PersonalDocument } from './my-center-store'
import { isAcademicYear, legacyYear, recordAcademicYear } from './my-data-center'
import { useMyAgent } from './my-agent-context'
import './my-year-archive.css'

type Props = { center: MyCenter; data: Data; onNotice: (message: string) => void }
type YearInfo = AcademicArchiveYear
type YearRecord = { key: string; title: string; date: string; body: string; item?: Evidence; legacy?: GrowthRecord }
type YearArchive = { info: YearInfo; records: YearRecord[]; documents: PersonalDocument[] }

const sections = [
  { key: 'grade', name: '学科成绩', add: '添加成绩', Icon: BookOpenCheck, tone: 'violet', empty: '按学科记录成绩、等级和评语。' },
  { key: 'competition', name: '竞赛', add: '添加竞赛', Icon: Trophy, tone: 'amber', empty: '记下参与的竞赛、级别和结果。' },
  { key: 'activity', name: '课外活动', add: '添加活动', Icon: Sparkles, tone: 'green', empty: '记录社团、运动或艺术活动。' },
  { key: 'honor', name: '荣誉', add: '添加荣誉', Icon: Award, tone: 'amber', empty: '归档奖项、荣誉称号与颁发机构。' },
  { key: 'experience', name: '经历', add: '添加经历', Icon: MapPin, tone: 'green', empty: '记录志愿服务、科研、实习或夏校。' },
  { key: 'milestone', name: '里程碑', add: '添加里程碑', Icon: Flag, tone: 'violet', empty: '留下一次突破或一个重要时刻。' },
  { key: 'portfolio', name: '作品', add: '添加作品', Icon: BookOpen, tone: 'green', empty: '记录代表这一年积累的作品与项目。' },
] as const
const legacySections: Partial<Record<GrowthRecord['kind'], Evidence['kind']>> = {
  grade: 'grade', achievement: 'honor', activity: 'activity', portfolio: 'portfolio',
}
const legacyTabs: Record<GrowthRecord['kind'], string> = {
  grade: 'grades', achievement: 'awards', activity: 'activities', portfolio: 'portfolio', learning: 'overview', goal: 'goals', reflection: 'goals',
}
const documentLabels: Record<PersonalDocument['category'], string> = {
  transcript: '成绩单', certificate: '证书与奖状', report: '报告', photo: '成长照片', other: '其他文档',
}
const gradeOptions = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三']

function nextGrade(value: string): string {
  const grade = value.trim()
  const chinese = gradeOptions.indexOf(grade)
  if (chinese >= 0) return gradeOptions[chinese + 1] ?? ''
  const junior: Record<string, string> = { 初一: '初二', 初二: '初三', 初三: '高一' }
  if (junior[grade]) return junior[grade]
  const year = /^Year\s+([1-9]|1[0-3])$/i.exec(grade)
  if (year) return Number(year[1]) < 13 ? 'Year ' + (Number(year[1]) + 1) : ''
  const international = /^G\s*([1-9]|1[0-2])$/i.exec(grade)
  return international && Number(international[1]) < 12 ? 'G' + (Number(international[1]) + 1) : ''
}

function newYearSuggestion(archives: YearArchive[], currentYear: string, profileGrade: string, profileSchool: string): YearInfo {
  const latest = archives.filter(archive => isAcademicYear(archive.info.academicYear))
    .sort((first, second) => second.info.academicYear.localeCompare(first.info.academicYear))[0]
  const currentStart = Number(currentYear.slice(0, 4))
  const latestStart = latest ? Number(latest.info.academicYear.slice(0, 4)) : undefined
  const start = Math.max(currentStart, latestStart === undefined ? currentStart : latestStart + 1)
  const academicYear = start < 9999 ? String(start).padStart(4, '0') + '-' + String(start + 1).padStart(4, '0') : ''
  const previousGrade = latest?.info.grade || (latest?.info.academicYear === currentYear ? profileGrade : '')
  const grade = latestStart === undefined
    ? profileGrade
    : start === latestStart + 1 ? nextGrade(previousGrade) : ''
  return {
    academicYear, grade,
    school: latest?.info.school || (latest ? inheritedSchool(latest) : '') || profileSchool,
    notes: '',
  }
}

function archiveLink(year?: string) {
  const params = new URLSearchParams({ view: 'archive' })
  if (year) params.set('year', year)
  return '/me?' + params.toString()
}

function dataLink(year: string, tab: 'evidence' | 'documents', options: Record<string, string> = {}) {
  const params = new URLSearchParams({ view: 'data', tab, year, from: 'archive', ...options })
  return '/me?' + params.toString()
}

function buildYears(center: MyCenter, records: GrowthRecord[]) {
  const groups = new Map<string, YearArchive>()
  const ensure = (year: string): YearArchive => {
    const existing = groups.get(year)
    if (existing) return existing
    const group: YearArchive = { info: { academicYear: year, grade: '', school: '', notes: '' }, records: [], documents: [] }
    groups.set(year, group)
    return group
  }
  for (const year of center.years ?? []) ensure(year.academicYear).info = year
  for (const item of center.evidence) {
    const year = recordAcademicYear(item.academicYear, item.date, item.createdAt)
    if (year) ensure(year).records.push({ key: 'evidence:' + item.id, title: item.title, date: item.date, body: item.body, item })
  }
  for (const legacy of records) {
    const year = legacyYear(legacy)
    if (year) ensure(year).records.push({ key: 'legacy:' + legacy.id, title: legacy.title, date: legacy.recordDate || legacy.createdAt, body: legacy.body, legacy })
  }
  for (const item of center.documents) {
    const year = recordAcademicYear(item.academicYear, item.createdAt)
    if (year) ensure(year).documents.push(item)
  }
  for (const group of groups.values()) {
    group.records.sort((first, second) => second.date.localeCompare(first.date))
    group.documents.sort((first, second) => second.createdAt.localeCompare(first.createdAt))
  }
  return [...groups.values()].sort((first, second) => second.info.academicYear.localeCompare(first.info.academicYear))
}

function dateLabel(date: string) {
  const calendar = date.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(calendar) ? calendar.replaceAll('-', '.') : ''
}

function inheritedSchool(archive: YearArchive) {
  const schools = [...new Set(archive.records.flatMap(record => record.legacy?.school?.trim() ? [record.legacy.school.trim()] : []))]
  return schools.length === 1 ? schools[0] : ''
}

function hasRecordKind(record: YearRecord, type: Evidence['kind']) {
  return record.item?.kind === type || (record.legacy && legacySections[record.legacy.kind] === type)
}

function yearReviewDraft(archive: YearArchive): string {
  const lines = [
    archive.info.academicYear + ' 学年回顾草稿',
    '本地整理：仅汇总此学年已归档记录的数量与标题，不推断能力、表现或成长结论。请核对后补充自己的感受。',
    '',
    '本学年共归档 ' + archive.records.length + ' 条成长记录。',
  ]
  for (const section of sections) {
    const rows = archive.records.filter(record => hasRecordKind(record, section.key))
    if (!rows.length) continue
    lines.push('', section.name + '：' + rows.length + ' 条')
    for (const record of rows.slice(0, 5)) {
      lines.push('· ' + (record.title.replace(/\s+/g, ' ').trim().slice(0, 80) || '未命名记录'))
    }
    if (rows.length > 5) lines.push('其余 ' + (rows.length - 5) + ' 条可在本学年档案中查看。')
  }
  const other = archive.records.filter(record => record.legacy && !legacySections[record.legacy.kind])
  if (other.length) {
    lines.push('', '其他成长记录：' + other.length + ' 条')
    for (const record of other.slice(0, 5)) {
      lines.push('· ' + (record.title.replace(/\s+/g, ' ').trim().slice(0, 80) || '未命名记录'))
    }
    if (other.length > 5) lines.push('其余 ' + (other.length - 5) + ' 条可在本学年档案中查看。')
  }
  if (!archive.records.length) lines.push('这一学年尚无已归档的成长记录，补充记录后可重新整理。')
  lines.push('', '留给自己的话：', '这一年我最想记住的是：', '下一学年我想继续尝试的是：')
  return lines.join('\n')
}

function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  useEffect(() => {
    const active = document.activeElement
    const dialog = ref.current
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (active instanceof HTMLElement && active.isConnected) active.focus()
    }
  }, [])
  return <dialog className="my-year-dialog" ref={ref} aria-labelledby={headingId} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="my-year-dialog-heading">
      <h2 id={headingId}>{title}</h2>
      <button className="btn btn-square" type="button" onClick={onClose} aria-label="关闭"><X size={18} /></button>
    </div>
    {children}
  </dialog>
}

function YearEditor({ initial, editing, years, onSave, onClose }: { initial: YearInfo; editing: boolean; years: string[]; onSave: (value: YearInfo) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const gradesId = useId()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = { ...draft, academicYear: draft.academicYear.trim(), grade: draft.grade.trim(), school: draft.school.trim() }
    if (!isAcademicYear(value.academicYear)) {
      setError('请输入连续的两个年份，例如 2026-2027。')
      return
    }
    if (!editing && years.includes(value.academicYear)) {
      setError('这个学年已存在。请打开该学年来编辑信息。')
      return
    }
    if (!value.grade) {
      setError('请填写这一学年所在的年级。')
      return
    }
    try {
      onSave(value)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法保存学年信息，请重试。')
    }
  }

  return <Dialog title={editing ? '编辑学年信息' : '新增学年'} onClose={onClose}>
    <form className="my-year-form" onSubmit={submit}>
      {!editing && <p className="my-year-help">已为你填入学年建议，请确认年级和学校。点击保存后才会新增，不会改变已有学年。</p>}
      <div className="my-year-form-pair">
        <label>学年<input autoFocus={!editing} value={draft.academicYear} onChange={event => setDraft({ ...draft, academicYear: event.target.value })} readOnly={editing} required maxLength={9} placeholder="2026-2027" /></label>
        <label>年级<input autoFocus={editing} value={draft.grade} onChange={event => setDraft({ ...draft, grade: event.target.value })} list={gradesId} required maxLength={40} placeholder="如：九年级 / G9" /></label>
        <datalist id={gradesId}>{gradeOptions.map(grade => <option key={grade} value={grade} />)}</datalist>
      </div>
      <label>所在学校（选填）<input value={draft.school} onChange={event => setDraft({ ...draft, school: event.target.value })} maxLength={160} placeholder="填写这一学年所在的学校" /></label>
      {error && <p className="my-year-error" role="alert">{error}</p>}
      <div className="my-year-form-actions">
        <button className="btn" type="button" onClick={onClose}>取消</button>
        <button className="btn primary" type="submit">保存学年</button>
      </div>
    </form>
  </Dialog>
}

function YearNotes({ initial, archive, save }: { initial: string; archive: YearArchive; save: (notes: string, original: string) => void }) {
  const [draft, setDraft] = useState<{ value: string; original: string }>()
  const [error, setError] = useState('')
  const notesId = useId()
  const hasNotes = Boolean(initial.trim())

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    try {
      save(draft.value.trim(), draft.original)
      setDraft(undefined)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法保存年度笔记，请重试。')
    }
  }

  return <section className="card my-year-note" aria-labelledby={notesId}>
    <div className="my-year-section-head">
      <div><span className="my-year-icon green"><NotebookPen size={18} /></span><h3 id={notesId}>年度笔记</h3></div>
      {!draft && <button className="btn" type="button" onClick={() => setDraft({ value: initial, original: initial })}><Pencil size={14} />{hasNotes ? '编辑笔记' : '写年度笔记'}</button>}
    </div>
    {draft ? <form className="my-year-form" onSubmit={submit}>
      <label>写下这一年的总结<textarea autoFocus value={draft.value} onChange={event => setDraft({ ...draft, value: event.target.value })} rows={5} maxLength={5000} placeholder="这一年你学到了什么？最想记住哪个时刻？" /></label>
      <p className="my-year-help">草稿仅在本地整理。你可以自由修改，点击保存笔记后才会写入档案。</p>
      {error && <p className="my-year-error" role="alert">{error}</p>}
      <div className="my-year-form-actions">
        <button className="btn" type="button" onClick={() => { setDraft(undefined); setError('') }}>取消</button>
        <button className="btn primary" type="submit">保存笔记</button>
      </div>
    </form> : <>
      <p className={hasNotes ? 'my-year-note-text' : 'my-year-panel-empty'}>{hasNotes ? initial : '记下这一年的进步、收获和想留给自己的话。'}</p>
      {!hasNotes && <div className="my-year-review-action">
        <button className="btn soft" type="button" onClick={() => { setDraft({ value: yearReviewDraft(archive), original: initial }); setError('') }}><NotebookPen size={15} />生成年度回顾草稿</button>
        <p className="my-year-help">按本学年已有记录的数量与标题在本地整理，可编辑后保存，不推断能力。</p>
      </div>}
    </>}
  </section>
}

function RecordList({ rows, year }: { rows: YearRecord[]; year: string }) {
  return <ul className="my-year-record-list">{rows.map(record => {
    const { item, legacy } = record
    const detail = item
      ? [item.kind !== 'grade' && item.subject, item.level, item.score, item.organization]
      : [legacy?.score, legacy?.term, legacy?.school, legacy?.curriculum, legacy?.kind === 'goal' && '目标', legacy?.kind === 'reflection' && '反思']
    const description = [dateLabel(record.date), ...detail.filter(Boolean), legacy?.confirmed === false && '待核对'].filter(Boolean).join(' · ')
    const source = sourceHref(legacy?.source)
    return <li key={record.key}>
      <div>
        <h4>{record.title}</h4>
        {description && <p className="my-year-record-meta">{description}</p>}
        {record.body && <p className="my-year-record-body">{record.body}</p>}
        {source && <Link className="my-year-text-link" to={source}>查看来源<ChevronRight size={13} /></Link>}
      </div>
      {item && <Link className="btn btn-square" to={dataLink(year, 'evidence', { kind: item.kind, edit: item.id })} aria-label={'编辑' + item.title}><Pencil size={14} /></Link>}
      {legacy && <Link className="my-year-text-link" to={'/me/growth?tab=' + legacyTabs[legacy.kind]}>原记录<ChevronRight size={13} /></Link>}
    </li>
  })}</ul>
}

function Grades({ rows, year }: { rows: YearRecord[]; year: string }) {
  const subjects = new Map<string, YearRecord[]>()
  for (const row of rows) {
    const subject = row.item?.subject.trim() || '未标注学科'
    subjects.set(subject, [...(subjects.get(subject) ?? []), row])
  }
  return <div className="my-year-subjects">{[...subjects.entries()].map(([subject, entries]) => <div key={subject} className="my-year-subject">
    <h4>{subject}<span>{entries.length} 条</span></h4>
    <RecordList rows={entries} year={year} />
  </div>)}</div>
}

function FileDownload({ blobId, name }: { blobId: string; name: string }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function download() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const blob = await loadPdf(blobId)
      if (!blob) throw new Error('找不到本机原件。')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法读取本机原件。')
    } finally {
      setBusy(false)
    }
  }
  return <div className="my-year-file-actions">
    <button className="btn" type="button" disabled={busy} onClick={() => void download()} aria-label={busy ? '正在读取' + name : '下载' + name}><Download size={14} />{busy ? '读取中' : '下载'}</button>
    {error && <small className="my-year-error" role="alert">{error}</small>}
  </div>
}

const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

function PhotoTile({ item, onPreview }: { item: PersonalDocument; onPreview: (value: { name: string; url: string }) => void }) {
  const [image, setImage] = useState<{ url?: string; unavailable?: boolean }>()
  useEffect(() => {
    let url: string | undefined
    let active = true
    if (imageTypes.includes(item.mimeType)) {
      void loadPdf(item.blobId).then(blob => {
        if (!active) return
        if (!blob) { setImage({ unavailable: true }); return }
        url = URL.createObjectURL(blob.type === item.mimeType ? blob : blob.slice(0, blob.size, item.mimeType))
        setImage({ url })
      }).catch(() => { if (active) setImage({ unavailable: true }) })
    }
    return () => { active = false; if (url) URL.revokeObjectURL(url) }
  }, [item.blobId, item.mimeType])

  return <li className="my-year-photo">
    {image?.url ? <button type="button" aria-label={'查看照片' + item.name} className="my-year-photo-preview" onClick={() => { if (image.url) onPreview({ name: item.name, url: image.url }) }}><img src={image.url} alt="" loading="lazy" onError={() => setImage({ unavailable: true })} /></button>
      : <div className="my-year-photo-preview" aria-hidden="true"><Image size={24} /></div>}
    <div className="my-year-photo-content">
      <div><strong>{item.name}</strong><small>{image?.unavailable ? '预览不可用' : dateLabel(item.createdAt)}</small></div>
      <FileDownload blobId={item.blobId} name={item.name} />
    </div>
  </li>
}

function YearDetail({ archive, onEdit, onSaveNotes }: { archive: YearArchive; onEdit: () => void; onSaveNotes: (notes: string, original: string) => void }) {
  const { openAgent } = useMyAgent()
  const { info, records, documents } = archive
  const year = info.academicYear
  const school = info.school || inheritedSchool(archive)
  const currentYear = academicYearFor(new Date())
  const future = isAcademicYear(year) && year > currentYear
  const photos = documents.filter(item => item.category === 'photo')
  const files = documents.filter(item => item.category !== 'photo').map(item => ({ key: 'personal:' + item.id, name: item.name, blobId: item.blobId, description: documentLabels[item.category] }))
  for (const record of records) {
    const attachment = record.legacy?.attachment
    if (attachment) files.push({ ...attachment, key: record.key, description: '原成长记录 · ' + record.title })
  }
  const otherRecords = records.filter(record => record.legacy && !legacySections[record.legacy.kind])
  const [preview, setPreview] = useState<{ name: string; url: string }>()
  const [category, setCategory] = useState<string>(() => sections.find(section => records.some(record => hasRecordKind(record, section.key)))?.key ?? (photos.length ? 'photos' : files.length ? 'files' : info.notes.trim() ? 'notes' : 'grade'))
  const selectedSection = sections.find(section => section.key === category)
  const selectedRecords = selectedSection ? records.filter(record => hasRecordKind(record, selectedSection.key)) : []
  const highlight = records.find(record => hasRecordKind(record, 'milestone') || hasRecordKind(record, 'honor')) ?? records[0]
  const heading = useRef<HTMLHeadingElement>(null)
  const panelId = useId()
  useEffect(() => { heading.current?.focus() }, [year])
  const categories = [
    ...sections.map(section => ({ id: section.key, label: section.name, count: records.filter(record => hasRecordKind(record, section.key)).length, Icon: section.Icon })),
    { id: 'photos', label: '成长照片', count: photos.length, Icon: Image },
    { id: 'files', label: '重要文档', count: files.length, Icon: FolderArchive },
    { id: 'notes', label: '年度笔记', count: info.notes.trim() ? 1 : 0, Icon: NotebookPen },
    ...(otherRecords.length ? [{ id: 'other', label: '其他记录', count: otherRecords.length, Icon: BookOpen }] : []),
  ]

  return <>
    <div className="my-year-detail-top">
      <Link className="my-year-text-link" to={archiveLink()}><ArrowLeft size={16} />全部学年</Link>
      <button type="button" className="btn" onClick={onEdit}><Pencil size={14} />编辑学年</button>
    </div>
    <header className="my-year-detail-hero">
      <span className="my-year-hero-icon"><GraduationCap size={33} /></span>
      <div>
        <span className="my-kicker">{future ? '即将开启的一章' : year === currentYear ? '正在书写的一章' : '值得珍藏的一章'}</span>
        <h2 ref={heading} tabIndex={-1}>{year} 学年</h2>
        <p>{info.grade || '年级未填写'}{school ? ' · ' + school : ''}</p>
      </div>
      <div className="my-year-detail-totals">
        <span><strong>{records.length}</strong>成长记录</span>
        <span><strong>{photos.length}</strong>成长照片</span>
        <span><strong>{files.length}</strong>重要文档</span>
      </div>
    </header>
    <section className="my-year-reflection">
      <div><span className="my-year-reflection-icon"><Sparkles size={20} /></span></div>
      <div className="my-year-reflection-copy">
        <h3>{future ? '为下一段旅程，留一页空白。' : highlight ? '让经历留下来，也让成长被看见。' : '这一年的故事，从你开始记录。'}</h3>
        <p>{info.notes.trim() ? info.notes.split('\n').find(line => line.trim()) : highlight ? `已记录「${highlight.title}」。还记得这段经历给你带来了什么吗？` : future ? '先记下你的期待。随着学年展开，再慢慢补充真实的经历与成果。' : '一份成绩、一段经历或一个小小的突破，都可以成为这一年的一部分。'}</p>
        {info.notes.trim() && <button type="button" onClick={() => setCategory('notes')}>读完整的年度笔记<ArrowRight size={13} /></button>}
      </div>
      <button type="button" className="btn soft" onClick={() => openAgent({ intent: future ? 'explore' : 'review', prompt: future ? `我想聊聊 ${year} 学年（${info.grade || '下一阶段'}）的期待。` : `我想回顾 ${year} 学年。档案里有 ${records.length} 条成长记录${highlight ? `，其中包括「${highlight.title}」` : ''}。请和我一起聊聊这一年的收获。` })}><MessageCircle size={15} />{future ? '聊聊未来的期待' : '和 Mia 回顾这一年'}</button>
    </section>
    <section className="my-year-records-workspace" aria-label="学年内容">
      <div className="my-year-category-heading"><h3>这一年的积累</h3><span>选择一个类别，查看或补充记录</span></div>
      <div className="my-year-category-filter" aria-label="档案分类">{categories.map(({ id, label, count, Icon }) => <button type="button" key={id} aria-pressed={category === id} aria-controls={panelId} onClick={() => setCategory(id)}><Icon size={15} /><span>{label}</span>{count > 0 && <small>{count}</small>}</button>)}</div>
      <div id={panelId} className="my-year-category-content" aria-live="polite">
        {selectedSection && <section className="card my-year-panel">
          <div className="my-year-section-head"><div><span className={'my-year-icon ' + selectedSection.tone}><selectedSection.Icon size={18} /></span><h3>{selectedSection.name}</h3><span className="my-year-count">{selectedRecords.length}</span></div><Link className="btn soft" to={dataLink(year, 'evidence', { kind: selectedSection.key, add: '1' })}><Plus size={15} />{selectedSection.add}</Link></div>
          {selectedRecords.length ? selectedSection.key === 'grade' ? <Grades rows={selectedRecords} year={year} /> : <RecordList rows={selectedRecords} year={year} /> : <div className="my-year-category-empty"><selectedSection.Icon size={28} /><h4>还没有{selectedSection.name}记录</h4><p>{selectedSection.empty}</p><Link className="my-year-text-link" to={dataLink(year, 'evidence', { kind: selectedSection.key, add: '1' })}>留下第一条记录<ArrowRight size={14} /></Link></div>}
        </section>}
        {category === 'photos' && <section className="card my-year-panel">
          <div className="my-year-section-head"><div><span className="my-year-icon green"><Image size={18} /></span><h3>成长照片</h3><span className="my-year-count">{photos.length}</span></div><Link className="btn soft" to={dataLink(year, 'documents', { category: 'photo' })}><Plus size={15} />上传照片</Link></div>
          {photos.length ? <ul className="my-year-photo-grid">{photos.map(item => <PhotoTile key={item.id} item={item} onPreview={setPreview} />)}</ul> : <div className="my-year-category-empty"><Image size={28} /><h4>把值得记住的瞬间留下来</h4><p>活动合影、作品照片，或任何属于这一年的小确幸。</p></div>}
        </section>}
        {category === 'files' && <section className="card my-year-panel">
          <div className="my-year-section-head"><div><span className="my-year-icon violet"><FolderArchive size={18} /></span><h3>重要文档</h3><span className="my-year-count">{files.length}</span></div><Link className="btn soft" to={dataLink(year, 'documents')}><Plus size={15} />上传文档</Link></div>
          {files.length ? <ul className="my-year-files">{files.map(({ key, name, blobId, description }) => <li key={key}><FileText size={19} /><div><strong>{name}</strong><small>{description}</small></div><FileDownload blobId={blobId} name={name} /></li>)}</ul> : <div className="my-year-category-empty"><FolderArchive size={28} /><h4>给重要文件一个固定的位置</h4><p>归档成绩单、证书和报告，未来需要时随时回看。</p></div>}
        </section>}
        <div hidden={category !== 'notes'}><YearNotes key={year} initial={info.notes} archive={archive} save={onSaveNotes} /></div>
        {category === 'other' && <section className="card my-year-panel"><div className="my-year-section-head"><h3>其他成长记录</h3><span className="my-year-count">{otherRecords.length}</span></div><RecordList rows={otherRecords} year={year} /></section>}
      </div>
    </section>
    {preview && <Dialog title={preview.name} onClose={() => setPreview(undefined)}><img className="my-year-large-photo" src={preview.url} alt={preview.name} /></Dialog>}
  </>
}

export function MyYearArchive({ center, data, onNotice }: Props) {
  const [params, setParams] = useSearchParams()
  const [editor, setEditor] = useState<{ initial: YearInfo; stored?: YearInfo; editing: boolean }>()
  const currentYear = academicYearFor(new Date())
  const archives = buildYears(center, data.records)
  const schools = center.profile.school || data.profile.school
  const grade = center.profile.grade || data.profile.grade
  const year = params.get('year')
  const active = archives.find(archive => archive.info.academicYear === year)

  function createYear() {
    setEditor({ editing: false, initial: newYearSuggestion(archives, currentYear, grade || '', schools || '') })
  }

  function editYear(archive: YearArchive) {
    const stored = center.years?.find(item => item.academicYear === archive.info.academicYear)
    setEditor({ editing: true, stored, initial: stored ?? { ...archive.info, school: inheritedSchool(archive) } })
  }

  function saveYear(value: YearInfo) {
    if (!editor) return
    updateMyCenter(current => {
      const years = current.years ?? []
      const latest = years.find(item => item.academicYear === value.academicYear)
      if (!editor.editing && buildYears(current, data.records).some(archive => archive.info.academicYear === value.academicYear)) {
        throw new Error('这个学年已存在，请打开该学年来编辑信息。')
      }
      if (editor.editing && ((latest?.grade ?? '') !== (editor.stored?.grade ?? '') || (latest?.school ?? '') !== (editor.stored?.school ?? ''))) {
        throw new Error('学年信息已在其他标签页更新。请关闭后查看最新信息。')
      }
      const next = { ...value, notes: latest?.notes ?? value.notes }
      return { ...current, years: latest ? years.map(item => item.academicYear === next.academicYear ? next : item) : [...years, next] }
    })
    setEditor(undefined)
    if (!editor.editing) setParams({ view: 'archive', year: value.academicYear })
    onNotice(editor.editing ? '学年信息已更新。' : '学年已新增。')
  }

  function saveNotes(notes: string, original: string) {
    if (!active) return
    const year = active.info.academicYear
    updateMyCenter(current => {
      const years = current.years ?? []
      const latest = years.find(item => item.academicYear === year)
      if ((latest?.notes ?? '') !== original) throw new Error('年度笔记已在其他标签页更新。请先复制当前草稿，再重新打开笔记。')
      const next = { ...(latest ?? active.info), notes }
      return { ...current, years: latest ? years.map(item => item.academicYear === year ? next : item) : [...years, next] }
    })
    onNotice('年度笔记已保存。')
  }

  return <div className="my-year-archive">
    {active ? <YearDetail key={active.info.academicYear} archive={active} onEdit={() => editYear(active)} onSaveNotes={saveNotes} /> : <>
      <header className="my-year-intro">
        <div className="my-year-intro-copy">
          <span className="my-kicker">YOUR STORY, YEAR BY YEAR</span>
          <h2>每一年，都值得被记住。</h2>
          <p>从成绩到经历，从小小的尝试到重要的突破。你的成长，在这里慢慢成册。</p>
        </div>
        <button type="button" className="btn primary" onClick={createYear}><Plus size={17} />新增学年</button>
      </header>
      {year && <p className="my-year-error" role="status">未找到该学年，已显示全部学年。</p>}
      <div className="my-year-overview-nav"><span><FolderArchive size={15} />成长档案 · 按学年珍藏</span><Link to="/me?view=journey">看看我的成长旅程<ArrowRight size={14} /></Link></div>
      {archives.length ? <section aria-label="学年时间线">
        <div className="my-year-timeline-heading"><h3><CalendarDays size={19} />学年时间线</h3><span>共 {archives.length} 个学年</span></div>
        <ol className="my-year-timeline">
          {archives.map(archive => {
            const { info, records, documents } = archive
            const current = info.academicYear === currentYear
            const future = isAcademicYear(info.academicYear) && info.academicYear > currentYear
            const highlight = records.find(record => hasRecordKind(record, 'milestone') || hasRecordKind(record, 'honor')) ?? records[0]
            const school = info.school || inheritedSchool(archive)
            const grades = records.filter(record => hasRecordKind(record, 'grade')).length
            const photoCount = documents.filter(item => item.category === 'photo').length
            const fileCount = documents.length - photoCount + records.filter(record => record.legacy?.attachment).length
            return <li className={current ? 'my-year-timeline-current' : future ? 'my-year-timeline-future' : undefined} key={info.academicYear}>
              <span className="my-year-node" aria-hidden="true"><span /></span>
              <Link className="card my-year-card" to={archiveLink(info.academicYear)}>
                <div className="my-year-card-main">
                  <span className={'my-year-icon ' + (current || future ? 'violet' : 'green')}><GraduationCap size={23} /></span>
                  <div><h3>{info.academicYear} 学年{current ? <small>正在记录</small> : future ? <small>即将开启</small> : <small className="is-past">过往学年</small>}</h3><p>{info.grade || '年级未填写'}{school && <span><School size={13} />{school}</span>}</p></div>
                </div>
                <div className="my-year-card-counts"><span><strong>{grades}</strong> 成绩</span><span><strong>{records.length - grades}</strong> 经历与成果</span><span><strong>{photoCount}</strong> 照片</span><span><strong>{fileCount}</strong> 文档</span></div>
                <span className="my-year-card-action">翻开这一年<ChevronRight size={16} /></span>
                <div className="my-year-card-memory">{highlight ? <><Flag size={14} /><span>{highlight.title}</span>{records.length > 1 && <small>还有 {records.length - 1} 条记录</small>}</> : <><NotebookPen size={14} /><span>{info.notes.trim() ? info.notes.split('\n').find(line => line.trim()) : future ? '先写下期待，等故事慢慢发生。' : '给这一年留下一条属于你的记录。'}</span></>}</div>
              </Link>
            </li>
          })}
        </ol>
      </section> : <section className="card my-year-empty">
        <span className="my-year-icon violet"><CalendarDays size={26} /></span>
        <h3>从第一个学年开始</h3>
        <p>选一个学年，填上你的年级，再把成绩、活动或照片归档到这一年。</p>
        <button type="button" className="btn soft" onClick={createYear}>新增第一个学年<ArrowRight size={16} /></button>
      </section>}
    </>}
    {editor && <YearEditor initial={editor.initial} editing={editor.editing} years={archives.map(archive => archive.info.academicYear)} onSave={saveYear} onClose={() => setEditor(undefined)} />}
  </div>
}
