import { useId } from 'react'
import type { ReactNode } from 'react'
import { ArrowRight, BookOpen, ChartNoAxesCombined, Check, ChevronDown, ChevronRight, ClipboardCheck, FileText, Lightbulb, ListChecks, MessageCircle, NotebookPen, Sparkles, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { todayKey } from '../core/store'
import type { Data } from '../core/store'
import type { Evidence, MyCenter } from './my-center-store'
import { getLearningInsights } from './my-learning-insights-model'
import { useMyAgent } from './my-agent-context'
import './my-learning-insights.css'

const learningDataHref = '/me?view=data&tab=learning'
const performanceHref = '/me?view=data&tab=evidence'
const performanceNames: Partial<Record<Evidence['kind'], string>> = {
  grade: '成绩', competition: '竞赛', honor: '荣誉', portfolio: '作品',
}

function EvidenceDimension({ title, summary, description, hasEvidence, Icon, children }: {
  title: string
  summary: string
  description: string
  hasEvidence: boolean
  Icon: typeof BookOpen
  children: ReactNode
}) {
  return <details className="my-insights-dimension">
    <summary>
      <span className="my-insights-dimension-icon"><Icon size={17} aria-hidden="true" /></span>
      <span className="my-insights-dimension-name">{title}</span>
      <span className={"my-insights-evidence-state" + (hasEvidence ? " has-evidence" : "")}>{hasEvidence ? "已有学习线索" : "等待积累"}</span>
      <span className="my-insights-dimension-description">{description}</span>
      <span className="my-insights-dimension-summary">{summary}<span>查看依据</span></span>
      <ChevronDown className="my-insights-chevron" size={16} aria-hidden="true" />
    </summary>
    <div className="my-insights-disclosure">{children}</div>
  </details>
}

function SourceRow({ title, meta, href }: { title: string; meta?: string; href?: string }) {
  const label = <><span>{title}</span>{meta && <small>{meta}</small>}</>
  return <li className="my-insights-source">{href
    ? <Link to={href}>{label}<ChevronRight size={13} aria-hidden="true" /></Link>
    : <div>{label}</div>}
  </li>
}

function FootnoteLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="my-insights-inline" to={to}>{children}<ArrowRight size={14} aria-hidden="true" /></Link>
}

export function MyLearningInsights({ center, data }: { center: MyCenter; data: Data }) {
  const { openAgent } = useMyAgent()
  const summaryId = useId()
  const mapId = useId()
  const planId = useId()
  const today = todayKey()
  const insights = getLearningInsights(data, center, today)
  const {
    courses, completedUnits, totalUnits, openTasks, completedTasks, overdueCount,
    notes, artifacts, reviews, performance, pastPerformance, hasExample, draft,
  } = insights
  const performanceCount = performance.length + pastPerformance.length
  const tasksCount = openTasks.length + completedTasks.length
  const workCount = notes.length + artifacts.length + reviews.length

  return <div className="my-insights">
    <header className="my-insights-heading">
      <div><span className="my-kicker">UNDERSTAND YOUR LEARNING</span><h1>学情分析</h1><p>看见积累，也找到接下来值得试的一步。</p></div>
      <button className="btn soft" type="button" onClick={() => openAgent({ intent: 'insights' })}><MessageCircle size={16} />和 Mia 看看学情</button>
    </header>
    <section className="my-insights-overview" aria-labelledby={summaryId}>
      <div className="my-insights-observation">
        <span className="my-insights-observation-label"><Sparkles size={15} />这一阶段的观察</span>
        <h2 id={summaryId}>{overdueCount ? '先给未完成的事，留一点空间。' : completedUnits || workCount || performanceCount ? '你走过的每一步，都有迹可循。' : '从一次小小的记录，开始了解自己。'}</h2>
        <p>{draft.reason}</p>
        <button type="button" onClick={() => openAgent({ intent: 'review', prompt: '我想结合当前的学习记录，回顾最近的收获和困难，再一起确定下一步。' })}>和 Mia 一起回顾<ArrowRight size={14} /></button>
      </div>
      <dl className="my-insights-metrics">
        <div><dt>课程完成标记</dt><dd>{totalUnits ? <>{completedUnits}<small> / {totalUnits}</small></> : '—'}<span>{courses.length ? `${courses.length} 门课程的单元` : '等待添加课程'}</span></dd></div>
        <div><dt>学习积累</dt><dd>{workCount}<span>笔记、产物与复盘</span></dd></div>
        <div><dt>成果证据</dt><dd>{performanceCount}<span>成绩、荣誉与作品</span></dd></div>
      </dl>
    </section>
    <div className="my-insights-source-caption"><span><ChartNoAxesCombined size={14} />基于截至 {today.replaceAll('-', '.')} 的全部已记录数据</span>{hasExample && <span className="my-insights-example">包含示例记录</span>}</div>

    <div className="my-insights-columns">
      <section className="card my-insights-panel my-insights-map" aria-labelledby={mapId}>
        <header>
          <h2 id={mapId}>能力图谱</h2>
          <p>每个维度都从真实记录出发。展开卡片，看看已有线索和下一次验证的方法。</p>
          <span className="my-insights-evidence-note">完成过 ≠ 已掌握 · 目前展示学习线索，尚不评定能力等级</span>
        </header>

        <div className="my-insights-evidence-grid">
        <EvidenceDimension title="学科理解" description="从学过的知识，到独立理解与运用" hasEvidence={completedUnits > 0} summary={totalUnits ? `${completedUnits} / ${totalUnits} 单元已标记` : '暂无课程单元'} Icon={BookOpen}>
          {courses.length ? <ul className="my-insights-course-list">{courses.map(course => <li key={course.id}>
            <details className="my-insights-course">
              <summary>
                <span>{course.title}</span>
                <span className="my-insights-course-count">{course.total ? `${course.completed.length} / ${course.total}` : '暂无单元'}</span>
                <ChevronDown className="my-insights-chevron" size={13} aria-hidden="true" />
              </summary>
              {course.total > 0 && <progress value={course.completed.length} max={course.total} aria-label={`${course.title}已标记完成的单元`} />}
              {course.total > 0 && <ul className="my-insights-topic-list">
                {course.completed.map(unit => <li key={unit}><Check size={13} aria-hidden="true" /><span>{unit}</span><small>已标记完成</small></li>)}
                {course.pending.map(unit => <li key={unit}><span className="my-insights-topic-dot" aria-hidden="true" /><span>{unit}</span><small>待标记</small></li>)}
              </ul>}
              <FootnoteLink to={'/courses/' + encodeURIComponent(course.id)}>查看课程</FootnoteLink>
            </details>
          </li>)}</ul> : <p>添加课程后，这里会显示你已经标记的单元和待学内容。</p>}
          <p className="my-insights-note">以现有课程中的完成标记为依据。要判断是否掌握，可以试着独立完成一道对应练习。</p>
        </EvidenceDimension>

        <EvidenceDimension title="自主规划" description="安排下一步，逐渐找到自己的节奏" hasEvidence={completedTasks.length > 0} summary={tasksCount ? `${completedTasks.length} / ${tasksCount} 项任务完成` : '暂无任务记录'} Icon={ListChecks}>
          {openTasks.length > 0 && <><h3>待跟进任务</h3><ul className="my-insights-source-list">{openTasks.slice(0, 3).map(task => <SourceRow key={task.id} title={task.title} meta={task.date && `${task.date}${task.date < today ? ' · 已过计划日期' : ''}`} />)}</ul></>}
          {completedTasks.length > 0 && <><h3>已完成记录</h3><ul className="my-insights-source-list">{completedTasks.slice(0, 3).map(task => <SourceRow key={task.id} title={task.title} meta={task.date && `${task.date} · 计划日期`} />)}</ul></>}
          <p className="my-insights-note">任务状态来自已有清单。任务完成标记和计划日期可用于安排下一步，按时完成需要实际完成日期才能判断。</p>
          <FootnoteLink to="/today">前往今日计划</FootnoteLink>
        </EvidenceDimension>

        <EvidenceDimension title="表达与反思" description="把学到的内容，变成自己的表达" hasEvidence={workCount > 0} summary={workCount ? `${workCount} 份笔记、产物与复盘` : '暂无学习记录'} Icon={NotebookPen}>
          {notes.length > 0 && <><h3>近期保存的笔记</h3><ul className="my-insights-source-list">{notes.slice(0, 3).map(note => <SourceRow key={note.id} title={note.title} meta={note.createdAt.slice(0, 10)} href={'/space/notes/' + encodeURIComponent(note.id)} />)}</ul></>}
          {artifacts.length > 0 && <><h3>近期学习产物</h3><ul className="my-insights-source-list">{artifacts.slice(0, 3).map(artifact => <SourceRow key={artifact.id} title={artifact.title} meta={artifact.createdAt.slice(0, 10)} href={'/tools/artifacts/' + encodeURIComponent(artifact.id)} />)}</ul></>}
          {reviews.length > 0 && <><h3>已确认的复盘</h3><ul className="my-insights-source-list">{reviews.slice(0, 3).map(review => <SourceRow key={review.id} title={review.win || review.challenge || '一次学习回顾'} meta={review.date.slice(0, 10)} href="/me?view=goals&action=review" />)}</ul></>}
          <p className="my-insights-note">{workCount ? '想知道记住了多少，可以隔一天合上资料复述要点，再把结果记下来。' : '下一次复习时，试着留下一份笔记或练习结果。'}</p>
          <FootnoteLink to={learningDataHref}>查看学习数据</FootnoteLink>
        </EvidenceDimension>

        <EvidenceDimension title="实践与成果" description="在练习、作品和真实经历里验证" hasEvidence={performanceCount > 0} summary={performanceCount ? `${performanceCount} 条成果记录` : '暂无成果记录'} Icon={ClipboardCheck}>
          {performance.length > 0 && <ul className="my-insights-source-list">{performance.slice(0, 3).map(item => <SourceRow key={item.id} title={item.title} meta={[performanceNames[item.kind], item.subject, item.score, item.date].filter(Boolean).join(' · ')} />)}</ul>}
          {pastPerformance.length > 0 && <><h3>原有成长记录</h3><ul className="my-insights-source-list">{pastPerformance.slice(0, 3).map(item => <SourceRow key={item.id} title={item.title} meta={[item.score, item.recordDate || item.createdAt.slice(0, 10)].filter(Boolean).join(' · ')} />)}</ul></>}
          <p className="my-insights-note">{performanceCount ? '成绩保留原来的计分方式。要观察变化，可以连续记录同一学科、同一标准下的表现。' : '可以从补充一条成绩、成就或作品记录开始。'}</p>
          <FootnoteLink to={performanceHref}>查看成长证据</FootnoteLink>
        </EvidenceDimension>
        </div>
      </section>

      <section className="card my-insights-panel my-insights-draft" aria-labelledby={planId}>
        <header>
          <span className="my-kicker">ONE SMALL NEXT STEP</span>
          <h2 id={planId}><Target size={18} aria-hidden="true" />下一步，先试这一件事</h2>
          <p>这是一份建议，按你的时间和想法一起调整。</p>
        </header>
        <div className="my-insights-reason"><Lightbulb size={17} aria-hidden="true" /><p>{draft.reason}</p></div>
        <h3>{draft.title}</h3>
        <p className="my-insights-first-step">{draft.steps[0]}</p>
        <details className="my-insights-suggestion-detail">
          <summary>看看可以怎样做<ChevronDown size={15} /></summary>
          <ol className="my-insights-steps">{draft.steps.map(step => <li key={step}>{step}</li>)}</ol>
          <div className="my-insights-criteria"><FileText size={16} aria-hidden="true" /><p><strong>怎样知道有了进展</strong>{draft.criteria}</p></div>
        </details>
        <button className="btn primary my-insights-create" type="button" onClick={() => openAgent({ intent: 'goal', prompt: `我想试试「${draft.title}」。根据学习记录的建议是：${draft.reason} 我们可以从「${draft.steps[0]}」开始，一起商量适合我的安排。` })}>和 Mia 商量这一步<ArrowRight size={15} aria-hidden="true" /></button>

      </section>
    </div>
  </div>
}
