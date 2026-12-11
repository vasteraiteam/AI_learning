import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowDownToLine, CalendarDays, ChartNoAxesCombined, Check, CheckCheck, CircleHelp, Database, FolderArchive, House, Route, ShieldCheck, Sparkles, Target, UserRound, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useData, todayKey } from '../core/store'
import { MyAdvisorGoals } from './my-advisor-goals'
import { MyAdvisorHome } from './my-advisor-home'
import { MyDataCenter } from './my-data-center'
import { MyLearningInsights } from './my-learning-insights'
import { MyYearArchive } from './my-year-archive'
import { MyGrowthJourney } from './my-growth-journey'
import { MyAgentProvider, useMyAgent } from './my-agent-context'
import { MyAgentPanel } from './my-agent-panel'
import { ageFromBirthDate, readMyCenterError, updateMyCenter, useMyCenter } from './my-center-store'
import type { MyCenter as CenterData } from './my-center-store'
import './my-center.css'

const sections = [
  { id: 'advisor', title: '成长概览', Icon: House },
  { id: 'goals', title: '我的目标', Icon: Target },
  { id: 'insights', title: '学情分析', Icon: ChartNoAxesCombined },
  { id: 'journey', title: '成长地图', Icon: Route },
  { id: 'archive', title: '成长档案', Icon: FolderArchive },
] as const
const profileFields = [
  { id: 'name', label: '姓名 / 学习昵称', placeholder: '你希望被怎样称呼' },
  { id: 'email', label: '联系邮箱', placeholder: '选填，用于档案记录' },
  { id: 'birthDate', label: '出生日期', placeholder: '' },
  { id: 'region', label: '国家或地区', placeholder: '如：中国' },
  { id: 'city', label: '城市', placeholder: '如：武汉' },
  { id: 'school', label: '学校名称', placeholder: '填写所在学校' },
  { id: 'grade', label: '当前年级', placeholder: '如：九年级 / G9' },
  { id: 'curriculum', label: '课程体系', placeholder: '如：校内课程 / IB / A-Level' },
] as const
const profileCompletion = (profile: Record<string, unknown>) => {
  const keys = ['name', 'birthDate', 'region', 'city', 'school', 'grade', 'curriculum', 'schoolType']
  return { filled: keys.filter(key => Boolean(String(profile[key] || '').trim())).length, total: keys.length }
}

export function MyCenter() {
  return <MyAgentProvider><MyCenterContent /></MyAgentProvider>
}

function MyCenterContent() {
  const { isOpen, openAgent } = useMyAgent()
  const data = useData()
  const center = useMyCenter()
  const [params] = useSearchParams()
  const requestedView = params.get('view')
  const section = requestedView === 'planning' ? 'goals'
    : requestedView === 'profile' || requestedView === 'data' ? requestedView
    : sections.find(item => item.id === requestedView)?.id ?? 'advisor'
  const activeMain = section === 'data' ? 'archive' : section
  const [notice, setNotice] = useState('')
  const profile = { ...data.profile, ...center.profile }
  const readError = readMyCenterError()

  function exportData() {
    if (readMyCenterError()) return
    const payload = {
      schema: 'ailo.my-center.export.v1', exportedAt: new Date().toISOString(),
      storage: '当前浏览器的本机学习空间', profile: { ...profile, age: ageFromBirthDate(profile.birthDate) }, center,
      existingGrowthRecords: data.records,
      learningSummary: { courses: data.courses, notes: data.notes, artifacts: data.artifacts, materials: data.materials },
      note: '文档元信息包含在内，文件原件需在数据中心逐个下载。此文件不包含账号凭据，也不提供自动导入。',
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `爱学纪-我的成长数据-${todayKey()}.json`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('已导出成长数据。文件原件可以在档案里下载。')
  }

  return <div className={`my-center${isOpen ? ' has-agent' : ''}`}>
    <header className="my-space-header">
      <div className="my-space-identity">
        <span className="my-space-mark"><CompassMark /></span>
        <span>我的成长空间</span>
      </div>
      <div className="my-space-utilities"><button type="button" className="my-space-agent-button" aria-expanded={isOpen} onClick={() => openAgent()}><Sparkles size={15} />和 Mia 聊聊</button><Link className="my-space-profile" to="/me?view=profile" aria-current={section === 'profile' ? 'page' : undefined} onClick={() => setNotice('')}>
        <UserRound size={16} />个人资料
      </Link></div>
    </header>
    <nav className="my-center-tabs" aria-label="我的成长空间">
      {sections.map(({ id, title, Icon }) => <Link
        key={id}
        to={id === 'advisor' ? '/me' : '/me?view=' + id}
        aria-current={activeMain === id ? 'page' : undefined}
        onClick={() => setNotice('')}
      ><Icon size={17} />{title}</Link>)}
    </nav>
    {readError && <p className="my-alert" role="alert">{readError}</p>}
    {notice && <div className="my-notice" role="status"><Check size={16} /><span>{notice}</span><button type="button" aria-label="关闭提示" onClick={() => setNotice('')}><X size={15} /></button></div>}
    {section === 'advisor' && <MyAdvisorHome center={center} data={data} profile={profile} />}
    {section === 'goals' && <MyAdvisorGoals center={center} data={data} onNotice={setNotice} />}
    {section === 'insights' && <MyLearningInsights center={center} data={data} />}
    {section === 'journey' && <MyGrowthJourney center={center} data={data} onNotice={setNotice} />}
    {section === 'archive' && <MyYearArchive center={center} data={data} onNotice={setNotice} />}
    {section === 'profile' && <StudentProfile center={center} onNotice={setNotice} />}
    {section === 'data' && <MyDataCenter center={center} data={data} onNotice={setNotice} />}
    {(activeMain === 'archive' || section === 'profile') && <footer className="my-space-footer">
      <small><ShieldCheck size={14} />保存于当前浏览器</small>
      {activeMain === 'archive' && <Link to="/me?view=data&tab=passport">学习护照</Link>}
      {section === 'archive' && <Link to="/me?view=data&tab=evidence"><Database size={14} />数据管理</Link>}
      <button type="button" onClick={exportData} disabled={Boolean(readError)}><ArrowDownToLine size={14} />导出数据</button>
    </footer>}
    <MyAgentPanel center={center} data={data} onNotice={setNotice} />
  </div>
}

function CompassMark() {
  return <Target size={19} aria-hidden="true" />
}

function StudentProfile({ center, onNotice }: { center: CenterData; onNotice: (value: string) => void }) {
  const data = useData()
  const saved = { ...data.profile, ...center.profile }
  const [draft, setDraft] = useState(saved)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const editorRef = useRef<HTMLFormElement>(null)
  const completion = profileCompletion(saved)
  const age = ageFromBirthDate(saved.birthDate)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.name.trim()) { setError('请填写姓名或学习昵称。'); return }
    if (draft.birthDate && ageFromBirthDate(draft.birthDate) === undefined) { setError('请选择有效的出生日期，不能晚于今天。'); return }
    const extras = Object.fromEntries([...profileFields.map(field => field.id), 'schoolType', 'goal'].map(key => [key, String(draft[key as keyof typeof draft] || '').trim()]))
    try {
      updateMyCenter(current => ({ ...current, profile: { ...current.profile, ...extras } }))
      setEditing(false); setError(''); onNotice('学生档案已保存到“我的”本机资料。')
    } catch { setError('档案未能保存，请检查浏览器可用空间后重试。') }
  }
  return <div className="my-profile-layout"><section className="card my-panel"><div className="my-panel-heading"><div><span className="my-kicker">STUDENT PROFILE</span><h2>认识独一无二的你</h2><p>保存基本信息、学校情况与自己的成长方向。</p></div>{!editing && <button className="btn soft" type="button" onClick={() => { setDraft(saved); setError(''); setEditing(true); window.setTimeout(() => editorRef.current?.querySelector('input')?.focus(), 0) }}>编辑档案</button>}</div>{editing ? <form ref={editorRef} onSubmit={submit} className="my-profile-form"><div className="my-profile-fields">{profileFields.map(field => <label key={field.id}>{field.label}{field.id === 'name' && <span className="my-required">必填</span>}<input type={field.id === 'email' ? 'email' : field.id === 'birthDate' ? 'date' : 'text'} maxLength={field.id === 'email' ? 254 : 100} max={field.id === 'birthDate' ? todayKey() : undefined} required={field.id === 'name'} placeholder={field.placeholder} value={draft[field.id]} onChange={event => setDraft({ ...draft, [field.id]: event.target.value })} /></label>)}<label>学校类型<select value={draft.schoolType} onChange={event => setDraft({ ...draft, schoolType: event.target.value })}><option value="">请选择学校类型</option>{['公立学校', '私立学校', '国际学校', '居家教育', '其他'].map(type => <option key={type}>{type}</option>)}</select></label></div><label>我的成长方向<textarea rows={3} maxLength={600} value={draft.goal} onChange={event => setDraft({ ...draft, goal: event.target.value })} placeholder="可以是一门想学好的学科、一项想尝试的活动，或未来想成为的自己。" /></label>{error && <p className="my-alert" role="alert">{error}</p>}<div className="my-form-actions"><button className="btn primary" type="submit">保存档案</button><button className="btn" type="button" onClick={() => { setEditing(false); setError('') }}>取消</button></div></form> : <><dl className="my-profile-details">{[...profileFields.map(field => ({ label: field.label, value: saved[field.id] })), { label: '年龄', value: age !== undefined ? `${age} 岁（按出生日期计算）` : '' }, { label: '学校类型', value: saved.schoolType }].map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.value || <span className="my-unfilled">待补充</span>}</dd></div>)}</dl><div className="my-profile-direction"><Target size={19} /><div><h3>我的成长方向</h3><p>{saved.goal || '还没有填写，先给未来一个小小的方向。'}</p></div></div></>}</section><aside className="my-profile-aside"><section className="card my-panel"><span className="my-kicker">A LITTLE MORE ABOUT YOU</span><h2>档案完整度</h2><div className="my-completion-number">{Math.round(completion.filled / completion.total * 100)}<small>%</small></div><progress value={completion.filled} max={completion.total} aria-label="档案核心信息填写进度"/><p>已填写 {completion.filled} / {completion.total} 项核心信息。联系邮箱和成长方向可按需填写。</p><ul className="my-check-list"><li><CheckCheck size={16} />信息支持随时修改</li><li><ShieldCheck size={16} />仅保存在当前浏览器</li><li><CalendarDays size={16} />年龄根据生日自动计算</li></ul></section><section className="my-soft-card"><CircleHelp size={19}/><h3>档案与规划怎样配合？</h3><p>档案记录“我是谁”；数据中心沉淀“我做过什么”；目标管理帮助你想清楚“下一步去哪里”。</p></section></aside></div>
}
