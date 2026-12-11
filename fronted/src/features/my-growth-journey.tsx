import { useId } from 'react'
import { ArrowRight, BookOpen, ChevronRight, Compass, Flag, FolderArchive, GraduationCap, MapPin, Sparkles, UserRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { todayKey } from '../core/store'
import type { Data } from '../core/store'
import { useMyAgent } from './my-agent-context'
import { academicYearFor, getGoalHorizon } from './my-center-store'
import type { AcademicArchiveYear, GrowthDirection, MyCenter, StagePlan } from './my-center-store'
import { isAcademicYear, legacyYear, recordAcademicYear } from './my-data-center'
import { MyGoalDreams } from './my-goal-dreams'
import './my-growth-journey.css'

type JourneyYear = AcademicArchiveYear & { records: { title: string; date: string; example: boolean }[]; documentCount: number }
type DirectionKind = GrowthDirection['kind']
type DirectionEntry = { id: string; kind: DirectionKind; title: string; description: string; date: string; direction?: GrowthDirection; plan?: StagePlan }
const blueprints = [
  { kind: 'self', title: '未来的我', subtitle: '职业与生活的想象', Icon: UserRound, tone: 'purple' },
  { kind: 'university', title: '我的大学', subtitle: '大学与专业的探索', Icon: GraduationCap, tone: 'blue' },
  { kind: 'next-stage', title: '我的下一站', subtitle: '下一个学习阶段', Icon: MapPin, tone: 'green' },
  { kind: 'passion', title: '兴趣与特长', subtitle: '发现喜欢与擅长', Icon: Sparkles, tone: 'gold' },
] as const
const tabs = [{ id: 'journey', label: '我的旅程' }, { id: 'blueprint', label: '未来蓝图' }, { id: 'dreams', label: '梦想清单' }, { id: 'review', label: '成长回顾' }] as const

function journeyYears(center: MyCenter, data: Data) {
  const groups = new Map<string, JourneyYear>()
  const ensure = (year: string) => {
    if (!isAcademicYear(year)) return undefined
    let group = groups.get(year)
    if (!group) {
      group = { academicYear: year, grade: '', school: '', notes: '', records: [], documentCount: 0 }
      groups.set(year, group)
    }
    return group
  }
  for (const year of center.years ?? []) {
    const group = ensure(year.academicYear)
    if (group) Object.assign(group, year)
  }
  for (const record of center.evidence) {
    ensure(recordAcademicYear(record.academicYear, record.date, record.createdAt))?.records.push({ title: record.title, date: record.date || record.createdAt, example: false })
  }
  for (const record of data.records.filter(item => item.confirmed !== false)) {
    const group = ensure(legacyYear(record))
    if (group) {
      group.records.push({ title: record.title, date: record.recordDate || record.createdAt, example: record.id.startsWith('demo-') })
      if (!group.school && record.school) group.school = record.school
    }
  }
  for (const document of center.documents) {
    const group = ensure(recordAcademicYear(document.academicYear, document.createdAt))
    if (group) group.documentCount += 1
  }
  return [...groups.values()].sort((a, b) => a.academicYear.localeCompare(b.academicYear)).map(year => ({ ...year, records: year.records.sort((a, b) => b.date.localeCompare(a.date)) }))
}

function yearHref(year: string) {
  return '/me?' + new URLSearchParams({ view: 'archive', year }).toString()
}

function directionEntries(center: MyCenter): DirectionEntry[] {
  const directions = center.directions ?? []
  const entries: DirectionEntry[] = directions.map(direction => ({ id: 'direction:' + direction.id, kind: direction.kind, title: direction.title, description: direction.description, date: direction.updatedAt, direction }))
  const normalized = new Set(directions.map(direction => direction.title.trim().toLocaleLowerCase()))
  for (const plan of center.plans) {
    if (plan.status !== 'active' || (!['long-term', 'next-stage'].includes(getGoalHorizon(plan)) && plan.period !== 'future') || normalized.has(plan.title.trim().toLocaleLowerCase())) continue
    const kind: DirectionKind = getGoalHorizon(plan) === 'next-stage' ? 'next-stage'
      : plan.category === 'interest' ? 'passion' : /大学|专业|本科|university|college/i.test(plan.title) ? 'university' : 'self'
    entries.push({ id: 'plan:' + plan.id, kind, title: plan.title, description: plan.why || plan.successCriteria, date: plan.createdAt, plan })
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date))
}

function Landscape() {
  const id = useId().replaceAll(':', '')
  return <svg className="my-map-landscape" viewBox="0 0 600 240" fill="none" aria-hidden="true">
    <defs><linearGradient id={id + '-sky'} x1="300" y1="0" x2="300" y2="240" gradientUnits="userSpaceOnUse"><stop stopColor="#e8eff8" /><stop offset="1" stopColor="#dee6f2" /></linearGradient><linearGradient id={id + '-hill'} x1="300" y1="116" x2="300" y2="240" gradientUnits="userSpaceOnUse"><stop stopColor="#b6c6dd" /><stop offset="1" stopColor="#98acc9" /></linearGradient></defs>
    <path d="M0 0h600v240H0z" fill={`url(#${id}-sky)`} /><circle cx="425" cy="66" r="28" fill="#F7E3BC" /><circle cx="425" cy="66" r="41" fill="#F7E3BC" opacity=".16" />
    <path d="m108 187 119-116 79 68 75-53 111 109 108-42v87H0Z" fill="#ced9e9" /><path d="m208 173 93-87 62 64 61-61 117 113 59-30v68H118Z" fill="#b9c9df" />
    <path d="M0 222c92-53 176-80 267-58 124 32 192-48 333-34v110H0Z" fill={`url(#${id}-hill)`} /><path d="M327 240c-99-44-19-60 58-68 70-7 31-17 12-26" stroke="#F7F2EC" strokeWidth="16" strokeLinecap="round" /><path d="M397 146c-23-13-14-21 6-30" stroke="#F7F2EC" strokeWidth="5" strokeLinecap="round" />
    <path d="M475 178v-40m0 3 16 7-16 7" stroke="#728bae" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><path d="m475 141 16 7-16 7" fill="#e7eef7" /><path d="m528 195 6-17 7 17h-13Zm-11-7 5-12 4 12h-9Z" fill="#7d93b1" /><path d="M534 194v7m-12-13v7" stroke="#7d93b1" strokeWidth="2" />
  </svg>
}

export function MyGrowthJourney({ center, data, onNotice }: { center: MyCenter; data: Data; onNotice: (message: string) => void }) {
  const { openAgent } = useMyAgent()
  const [params, setParams] = useSearchParams()
  const selectedTab = tabs.find(tab => tab.id === params.get('map'))?.id ?? 'journey'
  const selectedKind = blueprints.find(item => item.kind === params.get('direction'))?.kind
  const id = useId()
  const currentYear = academicYearFor(todayKey())
  const years = journeyYears(center, data)
  const past = years.filter(year => year.academicYear < currentYear)
  const current = years.find(year => year.academicYear === currentYear)
  const profile = { ...data.profile, ...center.profile }
  const entries = directionEntries(center)
  const reviews = [...(center.advisor?.reviews ?? [])].sort((a, b) => b.date.localeCompare(a.date))
  const selectedEntries = selectedKind ? entries.filter(entry => entry.kind === selectedKind) : entries

  function selectTab(value: typeof tabs[number]['id'], kind?: DirectionKind) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      next.set('view', 'journey'); next.set('map', value)
      if (kind) next.set('direction', kind); else next.delete('direction')
      return next
    }, { preventScrollReset: true })
  }

  function explore(kind: DirectionKind, entry?: DirectionEntry) {
    openAgent({ intent: 'explore', directionKind: kind, ...(entry?.direction ? { directionId: entry.direction.id } : {}), ...(entry?.plan ? { planId: entry.plan.id } : {}) })
  }

  const blueprintTiles = <div className="my-map-blueprints">{blueprints.map(({ kind, title, subtitle, Icon, tone }) => {
    const matches = entries.filter(entry => entry.kind === kind)
    return <button key={kind} type="button" className={`my-map-blueprint is-${tone}${selectedKind === kind && selectedTab === 'blueprint' ? ' is-selected' : ''}`} aria-label={`${title}：${matches[0]?.title || '我还在探索'}`} onClick={() => { selectTab('blueprint', kind); if (!matches.length) explore(kind) }}>
      <span className="my-map-blueprint-icon"><Icon size={21} /></span><strong>{title}<ChevronRight size={14} /></strong><span className="my-map-blueprint-subtitle">{subtitle}</span><span className={`my-map-blueprint-thought${matches.length ? ' has-thought' : ''}`}>{matches[0]?.title || '我还在探索'}</span>{matches.length > 1 && <small>还有 {matches.length - 1} 个想法</small>}
    </button>
  })}</div>

  return <div className="my-map">
    <header className="my-map-heading"><div><h1>我的成长地图</h1><p>让未来有方向</p></div><span><Compass size={17} />YOUR JOURNEY</span></header>
    <section className="my-map-hero" aria-labelledby="my-map-hero-title"><Landscape /><div className="my-map-hero-copy"><h2 id="my-map-hero-title">未来，有很多种可能。</h2><p>从现在出发，慢慢找到属于自己的方向。</p><span><MapPin size={13} />{current?.grade || profile.grade || '当前学习阶段'}<i />{currentYear} 学年</span></div></section>
    <div className="my-map-tabs" role="tablist" aria-label="成长地图视图">{tabs.map((tab, index) => <button key={tab.id} type="button" role="tab" id={`${id}-${tab.id}`} aria-controls={`${id}-panel`} aria-selected={selectedTab === tab.id} tabIndex={selectedTab === tab.id ? 0 : -1} onClick={() => selectTab(tab.id)} onKeyDown={event => {
      const nextIndex = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : undefined
      if (nextIndex !== undefined) { event.preventDefault(); selectTab(tabs[nextIndex].id); event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[nextIndex].focus() }
    }}>{tab.label}</button>)}</div>

    <div className="my-map-tabpanel" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${selectedTab}`}>
      {selectedTab === 'journey' && <>
        <section className="my-map-route" aria-labelledby="my-map-route-title"><div className="my-map-section-heading"><h2 id="my-map-route-title">一步一步，走到这里</h2>{past.length > 2 && <button type="button" onClick={() => selectTab('review')}>更早的旅程<ArrowRight size={13} /></button>}</div>
          <ol className="my-map-stops">
            {past.length ? past.slice(-2).map(year => <li className="is-past" key={year.academicYear}><span className="my-map-stop-dot" /><Link to={yearHref(year.academicYear)}><small>{year.academicYear}</small><h3>{year.grade || '过往学年'}</h3><p>{year.records[0]?.title || year.school || '这一年的成长故事'}{year.records[0]?.example ? ' · 示例' : ''}</p><span>翻开这一年<ChevronRight size={12} /></span></Link></li>) : <li className="is-past"><span className="my-map-stop-dot" /><Link to="/me?view=archive"><small>走过的路</small><h3>过去的我</h3><p>这里还没有记录，可以补上以前的故事。</p><span>补充过往学年<ChevronRight size={12} /></span></Link></li>}
            <li className="is-current"><span className="my-map-stop-dot"><MapPin size={13} /></span><Link to={current ? yearHref(currentYear) : '/me?view=archive'}><small>{currentYear} · 你在这里</small><h3>{current?.grade || profile.grade || '现在的我'}</h3><p>{current?.records[0]?.title || current?.school || profile.school || '每一次尝试，都在成为新的一部分。'}{current?.records[0]?.example ? ' · 示例' : ''}</p><span>{current ? '打开本学年档案' : '记录这一年'}<ChevronRight size={12} /></span></Link></li>
            <li className="is-future"><span className="my-map-stop-dot"><Flag size={12} /></span><button type="button" onClick={() => selectTab('blueprint')}><small>未完待续</small><h3>未来的我</h3><p>{entries[0]?.title || '我还在探索'}</p><span>看看未来蓝图<ChevronRight size={12} /></span></button></li>
          </ol>
        </section>
        <section aria-labelledby="my-map-possibilities"><div className="my-map-section-heading"><h2 id="my-map-possibilities">未来，可以从这些地方开始</h2><span>方向可以慢慢明确</span></div>{blueprintTiles}</section>
      </>}

      {selectedTab === 'blueprint' && <section aria-labelledby="my-map-blueprint-title"><div className="my-map-section-heading"><h2 id="my-map-blueprint-title">我的未来蓝图</h2><span>先探索，再决定</span></div>{blueprintTiles}
        {selectedEntries.length > 0 && <div className="my-map-direction-list">{selectedEntries.map(entry => <article key={entry.id} className="my-map-direction"><header><span>{blueprints.find(item => item.kind === entry.kind)?.title}{entry.plan?.paused ? ' · 暂时放一放' : ''}</span><time dateTime={entry.date.slice(0, 10)}>{entry.date.slice(0, 10).replaceAll('-', '.')}</time></header><h3>{entry.title}</h3>{entry.description && <p>{entry.description}</p>}{entry.direction?.history?.length ? <details><summary>探索的足迹 · {entry.direction.history.length} 次记录</summary><ul>{entry.direction.history.map((item, index) => <li key={`${item.date}-${index}`}><time dateTime={item.date.slice(0, 10)}>{item.date.slice(0, 10).replaceAll('-', '.')}</time><p>{item.text}</p></li>)}</ul></details> : null}<footer><button type="button" onClick={() => explore(entry.kind, entry)}>和 Mia 继续探索<ArrowRight size={13} /></button>{entry.plan && <Link to={'/me?' + new URLSearchParams({ view: 'goals', planId: entry.plan.id, period: 'all', ...(entry.plan.paused ? { status: 'paused' } : {}) }).toString()}>查看原有目标</Link>}</footer></article>)}</div>}
        {selectedKind && !selectedEntries.length && <p className="my-map-blueprint-empty">这个方向还留着空白。和 Mia 聊过、由你确认的想法，会保存在这里。</p>}
      </section>}

      {selectedTab === 'dreams' && <MyGoalDreams center={center} onNotice={onNotice} />}

      {selectedTab === 'review' && <div className="my-map-review"><section aria-labelledby="my-map-review-title"><div className="my-map-section-heading"><h2 id="my-map-review-title">聊过的收获，留下的改变</h2><button type="button" onClick={() => openAgent({ intent: 'review' })}>一起回顾<ArrowRight size={13} /></button></div>{reviews.length ? <div className="my-map-review-list">{reviews.map(review => <article key={review.id} className="my-map-review-entry"><header><span>{center.plans.find(plan => plan.id === review.planId)?.title || '一次成长回顾'}</span><time dateTime={review.date.slice(0, 10)}>{review.date.slice(0, 10).replaceAll('-', '.')}</time></header><dl>{review.win && <div><dt>收获</dt><dd>{review.win}</dd></div>}{review.challenge && <div><dt>卡点</dt><dd>{review.challenge}</dd></div>}{review.next && <div><dt>下一步</dt><dd>{review.next}</dd></div>}</dl></article>)}</div> : <div className="my-map-review-empty"><BookOpen size={22} /><p>还没有保存过复盘。一次小小的进步，或一个没想通的问题，都可以成为开始。</p></div>}</section>
        <section aria-labelledby="my-map-years-title"><div className="my-map-section-heading"><h2 id="my-map-years-title">按学年，翻看自己的故事</h2><Link to="/me?view=archive">完整成长档案<ArrowRight size={13} /></Link></div>{years.length ? <div className="my-map-year-list">{[...years].reverse().map(year => <Link to={yearHref(year.academicYear)} key={year.academicYear}><FolderArchive size={18} /><div><strong>{year.academicYear}{year.grade ? ' · ' + year.grade : ''}</strong><p>{year.academicYear > currentYear ? '已提前建立的学年档案' : `${year.records.length} 条成长记录 · ${year.documentCount} 份资料`}</p></div><ChevronRight size={15} /></Link>)}</div> : <Link className="my-map-review-empty" to="/me?view=archive"><FolderArchive size={22} /><p>还没有学年档案。从这一年开始记录吧。</p><ArrowRight size={15} /></Link>}</section>
      </div>}
    </div>
  </div>
}
