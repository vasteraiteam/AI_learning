import { SchoolTextbooks } from './textbooks'
import { t, getLocale } from '../core/i18n'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { BookOpen, CalendarDays, FileCheck2, GraduationCap, Link2, Plus, ScanLine, ShieldCheck, Sparkles, Target } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { addProposal, loadPdf as loadLocalFile, newId, resolveProposal, savePdf as saveLocalFile, sourceHref, updateData, useData } from '../core/store'
import type { GrowthRecord, Profile, Source } from '../core/store'
import { ProposalCard } from './mia'
import { requestDemo } from '../core/demo-api'
import './growth.css'

type Category = GrowthRecord['kind']
type RecordDraft = Omit<GrowthRecord, 'id' | 'createdAt'>
type OcrMode = 'grade' | 'profile'
const kinds: Record<Category, string> = {
  learning: '学习成果', grade: '成绩', achievement: '成就', activity: '活动',
  portfolio: '作品', goal: '目标', reflection: '反思',
}
const tabs = [
  { id: 'overview', label: '总览' }, { id: 'profile', label: '学生档案' }, { id: 'grades', label: '成绩' },
  { id: 'awards', label: '成就' }, { id: 'activities', label: '活动' }, { id: 'portfolio', label: '作品' },
  { id: 'goals', label: '目标与反思' },
] as const

export function My() {
  const data = useData()
  const links = [
    { to: '/me/growth', title: '成长记录', description: `${data.records.length} 条学习与成长记录`, tone: 'mint' },
    { to: '/settings', title: '个人设置', description: '编辑档案、Mia 偏好与隐私', tone: 'lilac' },
    { to: '/courses', title: '我的课程', description: `${data.courses.length} 门课程`, tone: 'sky' },
    { to: '/space', title: '我的资料', description: `${data.materials.length} 份学习资料`, tone: 'peach' },
  ]
  return <div className="my-page">
    <header className="title-row my-heading"><div><span className="eyebrow">MY SPACE</span><h1>{t("我的")}</h1><p className="muted">{t("管理你的学习档案、成长记录和个人内容。")}</p></div><div className="my-avatar" aria-hidden="true">{data.profile.name.charAt(0) || t('学')}</div></header>
    <section className="card my-profile-card"><div><span className="eyebrow">{t("学生档案")}</span><h2>{data.profile.name || t('学习者')}</h2><p className="muted">{[t(data.profile.grade), t(data.profile.curriculum), data.profile.school].filter(Boolean).join(' · ') || t('完善档案，让学习内容更适合你。')}</p></div><Link className="btn" to="/settings">{t("编辑档案")}</Link></section>
    <div className="my-grid">{links.map(item => <Link key={item.to} className="card my-entry" to={item.to}><span className={'my-entry-icon ' + item.tone}>{t(item.title).slice(0, 1)}</span><span><strong>{t(item.title)}</strong><small className="muted">{t(item.description)}</small></span><span aria-hidden="true">→</span></Link>)}</div>
    <section className="card my-coming"><h2>{t("更多个人功能")}</h2><p className="muted">{t("后续可在这里加入学习统计、收藏内容、成就展示和账号管理。")}</p><span className="badge">{t("即将推出")}</span></section>
  </div>
}

type TabId = typeof tabs[number]['id']
const categoryForTab: Partial<Record<TabId, Category>> = {
  grades: 'grade', awards: 'achievement', activities: 'activity', portfolio: 'portfolio', goals: 'goal',
}
const gradeFields = [
  { id: 'score', label: '成绩或等级' }, { id: 'year', label: '学年' },
  { id: 'term', label: '学期' }, { id: 'school', label: '学校' }, { id: 'curriculum', label: '教育体系' },
] as const
const profileOcrFields = [
  { id: 'school', label: '学校' }, { id: 'grade', label: '年级' },
  { id: 'curriculum', label: '教育体系' }, { id: 'city', label: '城市' },
] as const
type ProfileOcrDraft = Partial<Pick<Profile, typeof profileOcrFields[number]['id']>>
type OcrResult = { title?: string; content?: string; score?: string; term?: string; body?: string; profile?: ProfileOcrDraft }

function startDraft(kind: Category, profile: Profile): RecordDraft {
  return {
    kind, title: '', body: '', year: kind === 'grade' ? String(new Date().getFullYear()) : undefined,
    school: kind === 'grade' ? profile.school : undefined, curriculum: kind === 'grade' ? profile.curriculum : undefined,
  }
}

function sourceLabel(source?: Source) {
  if (!source) return ''
  if (source.materialId) return source.page ? '查看讲义第 ' + source.page + ' 页' : '查看原讲义'
  if (source.noteId) return '查看原笔记'
  if (source.artifactId) return '查看学习产物'
  if (source.courseId) return '查看课程'
  return ''
}

function RecordAttachment({ attachment }: { attachment: NonNullable<GrowthRecord['attachment']> }) {
  const [error, setError] = useState('')

  async function download() {
    setError('')
    try {
      const file = await loadLocalFile(attachment.blobId)
      if (!file) throw new Error('材料不存在')
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = attachment.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setError('本机原件无法读取。')
    }
  }

  return <div>
    <button type="button" className="badge growth-source" onClick={() => void download()}>{t("下载原件 · ")}{attachment.name}</button>
    {error && <p role="alert">{t(error)}</p>}
  </div>
}

function GrowthTimeline({ records, title, filters, onEdit, onDelete }: { records: GrowthRecord[]; title: string; filters?: boolean; onEdit: (record: GrowthRecord) => void; onDelete: (record: GrowthRecord) => void }) {
  const data = useData()
  const [selections, setSelections] = useState<Record<string, string>>({})
  const [period, setPeriod] = useState('all')
  const [kind, setKind] = useState('')
  const [courseId, setCourseId] = useState('')
  const fields = filters ? gradeFields.filter((field) => field.id !== 'score') : []
  const displayed = records.filter((record) => {
    const date = new Date(record.recordDate ? record.recordDate + 'T12:00:00' : record.createdAt)
    const now = new Date()
    const inPeriod = period === 'all' || (date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear())
    return inPeriod && (!kind || record.kind === kind) && (!courseId || record.source?.courseId === courseId) && Object.entries(selections).every(([key, value]) => !value || record[key as keyof GrowthRecord] === value)
  })

  return <section className="card growth-card">
    <div className="title-row"><h2>{t(title)}</h2>{!filters && <select aria-label={t("时间范围")} value={period} onChange={(event) => setPeriod(event.target.value)}>
      <option value="all">{t("全部时间")}</option><option value="month">{t("本月")}</option>
    </select>}</div>
    {!filters && <div className="growth-filters"><select aria-label={t("按记录类型筛选")} value={kind} onChange={event => setKind(event.target.value)}><option value="">{t("全部类型")}</option>{Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select><select aria-label={t("按课程筛选")} value={courseId} onChange={event => setCourseId(event.target.value)}><option value="">{t("全部课程")}</option>{data.courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></div>}
    {fields.length > 0 && <div className="growth-filters">
      {fields.map((field) => {
        const options = [...new Set(records.map((record) => record[field.id]).filter((value): value is string => Boolean(value)))].sort()
        return <select key={field.id} aria-label={t('按') + field.label + t('筛选')} value={selections[field.id] ?? ''} onChange={(event) => setSelections({ ...selections, [field.id]: event.target.value })}>
          <option value="">{t("全部")}{t(field.label)}</option>
          {options.map((value) => <option key={value} value={value}>{t(value)}</option>)}
        </select>
      })}
    </div>}
    {displayed.length === 0 ? <div className="empty">{t("还没有符合条件的记录。")}</div> : <ol className="growth-timeline">
      {displayed.map((record) => {
        const href = sourceHref(record.source)
        const date = new Date(record.recordDate ? record.recordDate + 'T12:00:00' : record.createdAt).toLocaleDateString(getLocale(), { year: 'numeric', month: 'long', day: 'numeric' })
        const gradeDetails = [record.score && '成绩 ' + record.score, record.year, record.term, record.school, record.curriculum].filter(Boolean)
        return <li key={record.id} data-testid="growth-record">
          <div className="growth-date muted">{t(date)} · {t(kinds[record.kind])}</div>
          <div className="section-heading"><h3>{record.title}</h3><div className="growth-record-actions"><button type="button" className="btn" onClick={() => onEdit(record)}>{t("编辑记录")}</button><button type="button" className="btn" onClick={() => onDelete(record)}>{t("删除记录")}</button></div></div>
          <p className="growth-record-meta">{t(record.origin === 'manual' ? '学生填写' : record.origin === 'ocr' ? '识别内容 · 已核对' : record.origin === 'agent' ? 'Mia 建议 · 已确认' : '已有记录 · 来源未标注')}{t(record.confirmed && record.origin !== 'ocr' && record.origin !== 'agent' ? ' · 已确认' : '')}</p>
          {record.body && <p className="muted">{record.body}</p>}
          {gradeDetails.length > 0 && <p>{t(gradeDetails.join(' · '))}</p>}
          {href && <Link className="badge growth-source" to={href}>{t(sourceLabel(record.source))}</Link>}
          {record.attachment && <RecordAttachment attachment={record.attachment} />}
        </li>
      })}
    </ol>}
  </section>
}

export function Growth() {
  const data = useData()
  const [search, setSearch] = useSearchParams()
  const tab = tabs.find((item) => item.id === search.get('tab')) ?? tabs[0]
  const [draft, setDraft] = useState<RecordDraft>()
  const [editingId, setEditingId] = useState<string>()
  const [deleting, setDeleting] = useState<GrowthRecord>()
  const [ocr, setOcr] = useState<OcrMode>()
  const [profileDraft, setProfileDraft] = useState<ProfileOcrDraft>()
  const [readingOcr, setReadingOcr] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const saveLock = useRef(false)
  const [file, setFile] = useState<File>()
  const [sourceId, setSourceId] = useState('')
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const editor = useRef<HTMLElement>(null)
  const editorOpen = Boolean(draft || ocr)
  const records = [...data.records].sort((a, b) => (b.recordDate || b.createdAt.slice(0, 10)).localeCompare(a.recordDate || a.createdAt.slice(0, 10)) || b.createdAt.localeCompare(a.createdAt))
  const goals = records.filter((record) => record.kind === 'goal')
  const pending = data.proposals.filter((proposal) => proposal.kind === 'archive' && ['pending', 'running'].includes(proposal.status))

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!editorOpen || !editor.current) return
    editor.current.focus({ preventScroll: true })
    editor.current.scrollIntoView({ block: 'nearest' })
  }, [editorOpen])

  function startManual() {
    stopOcr()
    setEditingId(undefined)
    setDraft(startDraft(categoryForTab[tab.id] ?? 'learning', data.profile))
    setError('')
    setSaveMessage('')
  }

  function editRecord(record: GrowthRecord) {
    stopOcr()
    setEditingId(record.id)
    setDraft({ ...record })
    setError('')
    setSaveMessage('')
  }

  function stopOcr() {
    request.current?.abort()
    request.current = null
    setReadingOcr(false)
    setOcr(undefined)
    setProfileDraft(undefined)
  }

  function startOcr(mode: OcrMode) {
    stopOcr()
    setDraft(undefined)
    setEditingId(undefined)
    setFile(undefined)
    setSourceId('')
    setError('')
    setSaveMessage('')
    setOcr(mode)
  }

  async function extract() {
    if (request.current || !ocr) return
    const material = data.materials.find((item) => item.id === sourceId)
    if (!file && !material) {
      setError('选择一张照片、PDF 或已保存的资料。')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setReadingOcr(true)
    setError('')
    try {
      const response = await requestDemo('/api/generate', { toolId: ocr === 'profile' ? 'profile-ocr' : 'growth-ocr', fileName: file?.name, materialTitle: material?.title }, controller.signal)
      if (!response.ok) throw new Error('无法提取')
      const result = await response.json() as OcrResult
      if (controller.signal.aborted) return
      if (ocr === 'profile') {
        if (!result.profile) throw new Error('没有识别到档案字段')
        setProfileDraft(result.profile)
        return
      }
      setDraft({
        ...startDraft('grade', data.profile),
        title: result.title ?? '成绩识别草稿',
        body: result.body ?? '',
        score: result.score ?? result.content ?? '',
        term: result.term ?? '',
        source: !file && material ? { materialId: material.id, courseId: material.courseId, page: material.page } : undefined,
      })
    } catch {
      if (!controller.signal.aborted) setError('提取失败。你可以重试或手动添加记录。')
    } finally {
      if (request.current === controller) {
        request.current = null
        if (!controller.signal.aborted) setReadingOcr(false)
      }
    }
  }

  async function archiveAttachment() {
    if (!file) return
    const blobId = 'growth-attachment-' + newId()
    await saveLocalFile(blobId, file)
    return { blobId, name: file.name }
  }

  const profileChanges = profileOcrFields.flatMap(({ id, label }) => {
    const value = profileDraft?.[id]?.trim()
    return value && value !== data.profile[id] ? [{ id, label, value }] : []
  })

  async function saveExtractedProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (profileChanges.length === 0 || saveLock.current) return
    saveLock.current = true
    setArchiving(true)
    setError('')
    try {
      const material = file ? undefined : data.materials.find((item) => item.id === sourceId)
      const attachment = await archiveAttachment()
      const record: GrowthRecord = {
        id: newId(), createdAt: new Date().toISOString(), kind: 'learning',
        origin: 'ocr', confirmed: true, title: '学生档案更新', body: profileChanges.map(({ label, value }) => label + '：' + value).join('\n'),
        source: material ? { materialId: material.id, courseId: material.courseId, page: material.page } : undefined,
        attachment,
      }
      updateData((current) => ({
        ...current,
        profile: { ...current.profile, ...Object.fromEntries(profileChanges.map(({ id, value }) => [id, value])) },
        records: [record, ...current.records],
      }))
      stopOcr()
      setSaveMessage('学生档案已更新，并已归入成长时间线。')
    } catch {
      setError('无法保存。检查浏览器可用空间后重试。')
    } finally {
      saveLock.current = false
      setArchiving(false)
    }
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft?.title.trim() || saveLock.current) return
    saveLock.current = true
    setArchiving(true)
    const record: RecordDraft = {
      ...draft, origin: draft.origin ?? (ocr ? 'ocr' : editingId ? undefined : 'manual'), confirmed: draft.confirmed ?? (ocr ? true : undefined), title: draft.title.trim(), body: draft.body.trim(),
      ...(draft.kind === 'grade' ? {} : { score: undefined, year: undefined, term: undefined, school: undefined, curriculum: undefined }),
    }
    try {
      if (ocr) {
        record.attachment = await archiveAttachment()
        const proposal = addProposal({
          title: record.title, body: record.body, kind: 'archive', source: record.source, record,
        })
        resolveProposal(proposal.id, 'approve')
        setSaveMessage('已确认，正在归入成长档案。')
      } else {
        updateData((current) => ({
          ...current, records: editingId ? current.records.map(item => item.id === editingId ? { ...item, ...record } : item) : [{ ...record, id: newId(), createdAt: new Date().toISOString() }, ...current.records],
        }))
        setSaveMessage('记录已保存。')
      }
      stopOcr()
      setDraft(undefined)
      setEditingId(undefined)
      setError('')
      setSearch({})
    } catch {
      setError('无法保存。检查浏览器可用空间后重试。')
    } finally {
      saveLock.current = false
      setArchiving(false)
    }
  }

  const tabRecords = records.filter((record) => tab.id === 'goals'
    ? record.kind === 'goal' || record.kind === 'reflection' : record.kind === categoryForTab[tab.id])

  return <>
    <header className="title-row">
      <div><span className="eyebrow">GROWTH</span><h1>{t("我的成长档案")}</h1><p className="muted">{t("回看学习成果，并整理值得保留的记录。")}</p></div>
      <button type="button" className="btn primary" disabled={archiving} onClick={startManual}><Plus size={16} />{t(" 添加记录")}</button>
    </header>
    <nav className="growth-tabs" aria-label={t("档案分类")}>
      {tabs.map((item) => <button key={item.id} type="button" aria-current={item.id === tab.id ? 'page' : undefined} onClick={() => {
        if (item.id === 'overview') setSearch({})
        else setSearch({ tab: item.id })
      }}>{t(item.label)}</button>)}
    </nav>
    {saveMessage && <p className="growth-feedback" role="status">{t(saveMessage)}</p>}

    {deleting && <section className="card growth-card growth-delete" role="alertdialog" aria-labelledby="delete-record-title" aria-describedby="delete-record-description">
      <h2 id="delete-record-title">{t("删除成长记录？")}</h2><p id="delete-record-description">{t("将删除「")}{deleting.title}{t("」这条记录。关联的课程、资料和原始附件不会被删除。")}</p>
      <div className="inline-buttons"><button type="button" className="btn primary" onClick={() => {
        try { updateData(current => ({ ...current, records: current.records.filter(item => item.id !== deleting.id) })); if (editingId === deleting.id) { setDraft(undefined); setEditingId(undefined) }; setDeleting(undefined); setSaveMessage('记录已删除。') }
        catch { setError('删除失败，请检查本机存储后重试。') }
      }}>{t("确认删除")}</button><button type="button" className="btn" onClick={() => setDeleting(undefined)}>{t("取消删除")}</button></div>{error && <p role="alert">{t(error)}</p>}
    </section>}
    {editorOpen && <section ref={editor} tabIndex={-1} className="card growth-card growth-editor" aria-label={ocr ? t("核对提取的成长记录") : t("编辑成长记录")}>
      {profileDraft ? <form className="growth-form" onSubmit={(event) => void saveExtractedProfile(event)}>
        <div className="title-row"><h2>{t("核对档案字段")}</h2><span className="badge">{t("模拟 OCR")}</span></div>
        <p className="muted">{t("请核对并修改示例值。清空字段会保留原值，确认后将更新学生档案并记录来源。")}</p>
        <div className="growth-field-grid">{profileOcrFields.map(({ id, label }) => <div key={id} className="growth-ocr-field">
          <label>{t(label)}<input value={profileDraft[id] ?? ''} aria-describedby={'growth-profile-previous-' + id}
            onChange={(event) => setProfileDraft({ ...profileDraft, [id]: event.target.value })} />
          </label>
          <small className="muted" id={'growth-profile-previous-' + id}>{t("当前值：")}{t(data.profile[id] || '未填写')}</small>
        </div>)}</div>
        {error && <p role="alert">{t(error)}</p>}
        <div className="inline-buttons">
          <button type="submit" className="btn primary" disabled={archiving || profileChanges.length === 0}>{t(archiving ? '保存中…' : '确认更新并归档')}</button>
          <button type="button" className="btn" disabled={archiving} onClick={() => { stopOcr(); setError('') }}>{t("取消")}</button>
        </div>
      </form> : draft ? <form className="growth-form" onSubmit={(event) => void saveRecord(event)}>
        <div className="title-row"><h2>{t(ocr ? '核对提取结果' : editingId ? '编辑成长记录' : '添加成长记录')}</h2>{ocr && <span className="badge">{t("模拟 OCR")}</span>}</div>
        <label>{t("记录类型")}<select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as Category })}>
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
        </select></label>
        <label>{t("记录标题")}<input required value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        {draft.kind === 'grade' && <div className="growth-field-grid">{gradeFields.map((field) => <label key={field.id}>{t(field.label)}<input value={draft[field.id] ?? ''} onChange={(event) => setDraft({ ...draft, [field.id]: event.target.value })} /></label>)}</div>}
        <label>{t("记录日期")}<input type="date" value={draft.recordDate ?? ''} onChange={(event) => setDraft({ ...draft, recordDate: event.target.value || undefined })} /></label>
        <label>{t("记录内容")}<textarea value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} /></label>
        <label>{t("关联课程")}<select value={draft.source?.courseId ?? ''} onChange={(event) => { const courseId = event.target.value || undefined; const material = data.materials.find(item => item.id === draft.source?.materialId); setDraft({ ...draft, source: { ...draft.source, courseId, ...(material && material.courseId !== courseId ? { materialId: undefined, page: undefined } : {}) } }) }}><option value="">{t("不关联课程")}</option>{data.courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
        <label>{t("关联讲义")}<select value={draft.source?.materialId ?? ''} onChange={(event) => {
          const material = data.materials.find((item) => item.id === event.target.value)
          setDraft({ ...draft, source: material ? { ...draft.source, materialId: material.id, page: material.page, courseId: material.courseId ?? draft.source?.courseId } : { ...draft.source, materialId: undefined, page: undefined } })
        }}><option value="">{t("不关联讲义")}</option>{data.materials.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        {error && <p role="alert">{t(error)}</p>}
        <div className="inline-buttons">
          <button type="submit" className="btn primary" disabled={archiving || !draft.title.trim()}>{t(archiving ? "保存中…" : ocr ? '确认归档成绩' : '保存记录')}</button>
          <button type="button" className="btn" disabled={archiving} onClick={() => { setDraft(undefined); stopOcr(); setError('') }}>{t("取消")}</button>
        </div>
      </form> : <div className="growth-form">
        <div className="title-row"><h2>{t(ocr === 'profile' ? '提取档案草稿' : '提取成绩草稿')}</h2><span className="badge">{t("模拟 OCR")}</span></div>
        <label>{t(ocr === 'profile' ? '档案材料照片或 PDF' : '成绩单照片或 PDF')}<input type="file" accept="image/*,application/pdf" disabled={readingOcr} onChange={(event) => {
          const selected = event.target.files?.[0]
          if (selected && ((!selected.type.startsWith('image/') && selected.type !== 'application/pdf') || selected.size > 20 * 1024 * 1024)) {
            event.target.value = ''
            setFile(undefined)
            setError('请选择 20 MB 以内的图片或 PDF。')
            return
          }
          setFile(selected)
          if (selected) setSourceId('')
          setError('')
        }} /></label>
        <label>{t("或选择已有资料")}<select value={sourceId} disabled={readingOcr || Boolean(file)} onChange={(event) => setSourceId(event.target.value)}>
          <option value="">{t("不选择已有资料")}</option>{data.materials.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        {error && <p role="alert">{t(error)}</p>}
        <div className="inline-buttons">
          <button type="button" className="btn primary" disabled={readingOcr} onClick={() => void extract()}><ScanLine size={15} />{t(readingOcr ? '正在提取…' : error ? '重试模拟提取' : '模拟提取')}</button>
          <button type="button" className="btn" onClick={() => { stopOcr(); setError('') }}>{t(readingOcr ? '取消提取' : '取消')}</button>
        </div>
      </div>}
    </section>}

    {tab.id === 'profile' ?
      <section className="card growth-card">
        <div className="title-row growth-profile-heading">
          <h2>{t("学生档案")}</h2>
          <div className="inline-buttons">
            <button type="button" className="btn soft" disabled={archiving} onClick={() => startOcr('profile')}><ScanLine size={15} />{t("从档案材料提取")}</button>
            <Link className="btn" to="/settings#profile">{t("编辑档案")}</Link>
          </div>
        </div>
        <dl className="growth-profile">{[
          ['学习昵称', data.profile.name], ['国家或地区', data.profile.region], ['城市', data.profile.city],
          ['学校', data.profile.school], ['年级', data.profile.grade], ['教育体系', data.profile.curriculum], ['学习目标', data.profile.goal],
        ].map(([label, value]) => <ProfileField key={label} label={label} value={value} />)}</dl>
      </section> : tab.id === 'overview' ? <>
        <div className="growth-stats">
          <Stat label={t("课程")} value={data.courses.length + ' 门'} Icon={BookOpen} tone="blue" />
          <Stat label={t("已归档成果")} value={records.length + ' 项'} Icon={FileCheck2} tone="" />
          <Stat label={t("学习目标")} value={goals.length + ' 个'} Icon={Target} tone="green" />
        </div>
        <div className="growth-columns">
          <GrowthTimeline records={records} title={t("成长时间线")} onEdit={editRecord} onDelete={setDeleting} />
          <aside className="growth-cards">
            <section className="card growth-card growth-cards">
              <h2>{t("待确认记录")}</h2>
              {pending.length > 0 ? pending.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />) : <p className="muted">{t("没有待确认的记录。可从成绩材料提取草稿。")}</p>}
              <button className="btn soft" type="button" disabled={archiving} onClick={() => startOcr('grade')}><Sparkles size={15} />{t("从成绩单提取")}</button>
            </section>
            <section className="card growth-card">
              <h2>{t("学习目标")}</h2>
              {goals.length > 0 ? <><h3>{goals[0].title}</h3><p className="muted">{goals[0].body}</p></>
                : <p className="muted">{data.profile.goal || t('暂未设置学习目标。')}</p>}
              <button type="button" className="btn soft" onClick={() => setSearch({ tab: 'goals' })}>{t("查看目标与反思")}</button>
            </section>
          </aside>
        </div>
      </> : <>
        {tab.id === 'grades' && <div className="growth-section-actions">
          <button className="btn soft" type="button" disabled={archiving} onClick={() => startOcr('grade')}><ScanLine size={15} />{t("从成绩单提取")}</button>
        </div>}
        <GrowthTimeline key={tab.id} records={tabRecords} title={tab.label} filters={tab.id === 'grades'} onEdit={editRecord} onDelete={setDeleting} />
      </>}
  </>
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return <><dt>{t(label)}</dt><dd>{value ? (['国家或地区','年级','教育体系'].includes(label) ? t(value) : value) : t('未填写')}</dd></>
}

function Stat({ label, value, Icon, tone }: { label: string; value: string; Icon: typeof BookOpen; tone: string }) {
  return <article className="card growth-stat"><span className={'tool-icon ' + tone}><Icon size={17} aria-hidden="true" /></span><div><p className="muted">{t(label)}</p><strong>{t(value)}</strong></div></article>
}

const platforms = [
  { id: 'canvas', label: 'Canvas', description: '课程与作业消息' },
  { id: 'classroom', label: 'Google Classroom', description: '课程与作业消息' },
  { id: 'calendar', label: '学习日历', description: '学习日程与提醒' },
]

export function Settings() {
  const data = useData()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState(false)
  const [profile, setProfile] = useState(data.profile)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function changeConnection(id: string, connected: boolean) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(id)
    setStatus('')
    setError('')
    try {
      const response = await requestDemo('/api/sync', { platform: id, action: connected ? 'connect' : 'revoke' }, controller.signal)
      if (!response.ok) throw new Error('连接失败')
      const next = await response.json() as { connected?: boolean }
      if (controller.signal.aborted) return
      if (typeof next.connected !== 'boolean') throw new Error('连接状态不可用')
      const isConnected = next.connected
      updateData((current) => ({ ...current, connections: { ...current.connections, [id]: isConnected } }))
      setStatus(isConnected ? '模拟连接已建立。' : '模拟连接已撤销。')
    } catch {
      if (!controller.signal.aborted) setError('无法更新连接。请重试。')
    } finally {
      if (request.current === controller) {
        request.current = null
        if (!controller.signal.aborted) setBusy('')
      }
    }
  }

  function cancelConnection() {
    request.current?.abort()
    request.current = null
    setBusy('')
    setStatus('已取消，连接状态没有变化。')
  }

  function toggle(key: 'shareStudyData' | 'notifications', value: boolean) {
    updateData((current) => ({ ...current, privacy: { ...current.privacy, [key]: value } }))
  }

  const profileFields = [
    { id: 'name', label: '学习昵称' }, { id: 'school', label: '学校' },
    { id: 'grade', label: '年级' }, { id: 'curriculum', label: '教育体系' }, { id: 'goal', label: '学习目标' },
  ] as const

  return <div className="settings-page">
    <header className="title-row settings-heading">
      <div><h1>{t("个人设置")}</h1><p className="muted">{t("管理你的档案、Mia 偏好、隐私与连接。")}</p></div>
    </header>
    <div className="settings-layout">
    <nav className="settings-nav" aria-label={t("个人设置")}>
      <a href="#profile"><GraduationCap size={17} />{t('学生档案')}</a>
      <a href="#school-textbooks"><BookOpen size={17} />{t('学校与教材')}</a>
      <a href="#mia"><Sparkles size={17} />{t('Mia 偏好')}</a>
      <a href="#privacy"><ShieldCheck size={17} />{t('隐私与通知')}</a>
      <a href="#connections"><Link2 size={17} />{t('连接管理')}</a>
    </nav>
    <div className="growth-settings">
      <section className="card growth-card" id="profile">
        <div className="title-row"><h2><GraduationCap size={18} />{t(" 学生档案")}</h2>
          {!editing && <button type="button" className="btn" onClick={() => { setProfile(data.profile); setEditing(true) }}>{t("编辑档案")}</button>}
        </div>
        {editing ? <form className="growth-form" onSubmit={(event) => {
          event.preventDefault()
          if (!profile.name.trim()) return
          updateData((current) => ({ ...current, profile: { ...current.profile, ...Object.fromEntries(profileFields.map(field => [field.id, profile[field.id]])), name: profile.name.trim() } }))
          setEditing(false)
        }}>
          <div className="growth-field-grid">
            {profileFields.map((field) => <label key={field.id}>{t(field.label)}<input required={field.id === 'name'} value={profile[field.id]} onChange={(event) => setProfile({ ...profile, [field.id]: event.target.value })} /></label>)}
          </div>
          <div className="inline-buttons"><button type="submit" className="btn primary">{t("保存档案")}</button><button type="button" className="btn" onClick={() => setEditing(false)}>{t("取消")}</button></div>
        </form> : <p className="muted">{[data.profile.name, data.profile.school, t(data.profile.grade), t(data.profile.curriculum)].filter(Boolean).join(' · ')}</p>}
      </section>
      <SchoolTextbooks />
      <section className="card growth-card" id="mia">
        <h2><Sparkles size={18} />{t(" Mia 偏好")}</h2>
        <label className="setting-row"><span><strong>{t("辅导风格")}</strong><small className="muted">{t("保存你的辅导风格偏好")}</small></span><select value={data.profile.miaStyle} onChange={(event) => updateData((current) => ({ ...current, profile: { ...current.profile, miaStyle: event.target.value } }))}>
          {[...new Set([data.profile.miaStyle, '耐心引导', '简明直接', '启发提问'])].map((value) => <option key={value} value={value}>{t(value)}</option>)}
        </select></label>
      </section>
      <section className="card growth-card" id="privacy">
        <h2><ShieldCheck size={18} />{t(" 隐私与通知")}</h2>
        <label className="setting-row"><span><strong>{t("共享学习数据偏好")}</strong><small className="muted">{t("默认关闭。此设置保存在当前浏览器。")}</small></span><input className="setting-toggle" type="checkbox" checked={data.privacy.shareStudyData} onChange={(event) => toggle('shareStudyData', event.target.checked)} /></label>
        <label className="setting-row"><span><strong>{t("学习动态提醒")}</strong><small className="muted">{t("保存你的应用内提醒偏好。")}</small></span><input className="setting-toggle" type="checkbox" checked={data.privacy.notifications} onChange={(event) => toggle('notifications', event.target.checked)} /></label>
      </section>
      <section className="card growth-card" id="connections">
        <div className="title-row"><h2><Link2 size={18} />{t(" 连接管理")}</h2><span className="badge">{t("模拟连接")}</span></div>
        <p className="muted">{t("连接状态保存在本机。可随时撤销。")}</p>
        {platforms.map((platform) => <div className="setting-row" key={platform.id}>
          <span><strong>{t(platform.label)}</strong><small className="muted">{t(platform.description)} · {t(data.connections[platform.id] ? '已模拟连接' : '未连接')}</small></span>
          <div className="growth-connection-actions">
            <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void changeConnection(platform.id, !data.connections[platform.id])}>
              {t(busy === platform.id ? '处理中…' : data.connections[platform.id] ? '撤销连接' : '模拟连接')}
            </button>
            {busy === platform.id && <button type="button" className="btn" onClick={cancelConnection}>{t("取消")}</button>}
          </div>
        </div>)}
        {error && <p role="alert">{t(error)}</p>}
        {status && <p role="status">{t(status)}</p>}
        <Link className="btn soft" to="/space"><CalendarDays size={15} />{t("前往 Space 手动上传")}</Link>
      </section>
    </div>
    </div>
  </div>
}
