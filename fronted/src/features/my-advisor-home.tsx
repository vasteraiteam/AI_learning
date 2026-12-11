import { useState } from 'react'
import { ArrowRight, Bell, ChartNoAxesCombined, Compass, FolderArchive, Send, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { todayKey } from '../core/store'
import type { Data, Profile } from '../core/store'
import { getAdvisorSchedule } from './my-advisor-goals'
import { getCurrentPlan } from './my-advisor-dialogue'
import { MyAdvisorAvatar } from './my-advisor-avatar'
import { useMyAgent } from './my-agent-context'
import { getGoalHorizon } from './my-center-store'
import type { MyCenter, MyProfile } from './my-center-store'
import './my-advisor-home.css'

export function MyAdvisorHome({ center, data, profile }: { center: MyCenter; data: Data; profile: Profile & MyProfile }) {
  const { openAgent } = useMyAgent()
  const [input, setInput] = useState('')
  const current = getCurrentPlan({ ...center, plans: center.plans.filter(plan => plan.period !== 'future' && !['long-term', 'next-stage'].includes(getGoalHorizon(plan))) }, todayKey())
  const nextStep = current?.steps.find(step => !step.done)
  const schedule = getAdvisorSchedule(center)
  const due = schedule?.enabled && schedule.due && !schedule.snoozed && !schedule.skipped
  const latestReview = [...(center.advisor?.reviews ?? [])].sort((a, b) => b.date.localeCompare(a.date))[0]
  const name = profile.name.trim() || '同学'
  const observations = current
    ? nextStep ? `你正在推进「${current.title}」。最近做起来还顺利吗？我们可以聊聊进展，也可以一起调整下一步。`
      : current.steps.length ? `「${current.title}」的行动都已勾选。接下来，可以聊聊你真正收获了什么。`
        : `你为自己定下了「${current.title}」。我们可以一起找出最容易开始的一步。`
    : latestReview ? `上次你为自己留下了「${latestReview.next}」。今天想继续聊聊，还是有了新的想法？`
      : profile.goal.trim() ? `你在资料里记下了「${profile.goal.trim()}」。想从这里聊起，还是先说说最近的心情？`
        : data.courses.length ? `你已经有了 ${data.courses.length} 门课程的学习记录。今天想聊聊学习、设一个目标，还是一起探索未来？`
          : '想聊聊学习、定一个小目标，或想象未来的自己？不必先有完整的答案，我们一起慢慢想。'

  function send() {
    const prompt = input.trim()
    if (!prompt) return
    openAgent({ intent: 'chat', prompt, sendImmediately: true })
    setInput('')
  }

  return <div className="my-home">
    <section className="my-home-companion" aria-labelledby="my-home-greeting">
      <div className="my-home-portrait" aria-hidden="true"><span className="my-home-portrait-halo" /><MyAdvisorAvatar /><span className="my-home-portrait-name">Mia</span></div>
      <div className="my-home-conversation">
        <span className="my-home-eyebrow">你的 Personal Agent</span>
        <h1 id="my-home-greeting">{name}，今天想聊些什么？</h1>
        <p>{observations}</p>
        <form className="my-home-composer" onSubmit={event => { event.preventDefault(); send() }}>
          <input aria-label="和 Mia 聊聊你的想法" placeholder="说说你的想法，我们一起梳理…" maxLength={420} value={input} onChange={event => setInput(event.target.value)} />
          <button type="submit" disabled={!input.trim()} aria-label="发送想法给 Mia"><Send size={18} /></button>
        </form>
        <div className="my-home-topics"><button type="button" onClick={() => openAgent({ intent: 'goal' })}>我想定个目标</button><span>·</span><button type="button" onClick={() => openAgent({ intent: 'review', ...(current ? { planId: current.id } : {}) })}>回顾一下最近</button></div>
      </div>
    </section>

    {due && schedule && <div className="my-home-review-reminder"><Bell size={16} /><span>到了约好的复盘时间 · {schedule.dueDate.replaceAll('-', '.')}</span><button type="button" onClick={() => openAgent({ intent: 'review' })}>现在聊聊<ArrowRight size={13} /></button></div>}

    <section className="my-home-current" aria-labelledby="my-home-current-title">
      <header><h2 id="my-home-current-title"><Target size={17} />正在努力的事</h2><Link to="/me?view=goals">全部目标<ArrowRight size={13} /></Link></header>
      {current ? <div className="my-home-current-body"><div><h3>{current.title}</h3><p>{nextStep ? `下一步：${nextStep.title}` : current.steps.length ? '行动已完成，接下来对照自己的标准回顾成果。' : '可以和 Mia 商量一个适合现在的行动。'}</p>{current.steps.length > 0 && <span className="my-home-action-count">已完成 {current.steps.filter(step => step.done).length} / {current.steps.length} 项行动</span>}</div><Link className="btn" to={'/me?' + new URLSearchParams({ view: 'goals', planId: current.id, period: 'all' }).toString()}>查看目标<ArrowRight size={14} /></Link></div> : <div className="my-home-current-body"><div><h3>先从一件在意的小事开始</h3><p>想清楚想做什么，再决定什么时候、怎么做。</p></div><button type="button" className="btn soft" onClick={() => openAgent({ intent: 'goal' })}>和 Mia 一起定目标<ArrowRight size={14} /></button></div>}
    </section>

    <nav className="my-home-links" aria-label="进一步了解我的成长">
      <Link to="/me?view=insights"><ChartNoAxesCombined size={18} /><span>看看学情</span><ArrowRight size={14} /></Link>
      <Link to="/me?view=journey"><Compass size={18} /><span>探索成长地图</span><ArrowRight size={14} /></Link>
      <Link to="/me?view=archive"><FolderArchive size={18} /><span>翻翻成长档案</span><ArrowRight size={14} /></Link>
    </nav>
  </div>
}
