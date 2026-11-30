import { t } from '../core/i18n'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, BookOpen, GraduationCap, MapPin, Rocket, Sparkles, Target, UserRound } from 'lucide-react'
import { demoData, newId, updateData, useData } from '../core/store'
import type { Course, Profile } from '../core/store'
import { Brand, MiaOrb, Problem } from '../core/ui'
import { requestDemo } from '../core/demo-api'

const labels = ['欢迎', '账号', '地区', '学校', '教育阶段', '课程', '学习目标', 'Mia 设置', '成长档案', '进入 Today']
const titles = ['今天，想学点什么？', '创建你的学习空间', '你在哪里学习？', '选择你的学校', '你的学习阶段', '添加你的第一门课', '定一个学习目标', '认识你的学习伙伴', '确认你的成长档案', '准备好，一起开始']
const descriptions = [
  '和 Mia 一起安排今天、读懂资料，把值得保留的学习成果放进成长档案。',
  '填写昵称，体验模拟登录。这个学习空间会保存在当前浏览器。',
  '地区帮助你看到合适的课程建议和连接选项。',
  '如果暂时不想填写，可以跳过这一步。',
  '按你的学习阶段和课程体系调整内容和界面。',
  '输入你正在学习的课程，也可以稍后在课程里继续添加。',
  '可以是一次考试，也可以是这周想弄懂的一个知识点。',
  '在学习过程中，你随时可以调整 Mia 的引导方式。',
  '这些内容用于组织你的学习记录，之后可以在设置中修改。',
  '你的学习空间已经准备好。Mia 会在每个页面陪你学习。',
]
const icons = [Sparkles, UserRound, MapPin, GraduationCap, GraduationCap, BookOpen, Target, Sparkles, UserRound, Rocket]

export function Onboarding() {
  const data = useData()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState<Profile>(data.profile)
  const [course, setCourse] = useState('')
  const [error, setError] = useState('')
  const Icon = icons[step]

  const login = useMutation({
    mutationFn: async (name: string) => {
      const response = await requestDemo('/api/login', { name })
      if (!response.ok) throw new Error('暂时无法完成模拟登录，请重试。')
    },
  })

  function change<Field extends keyof Profile>(key: Field, value: Profile[Field]) {
    setProfile(previous => ({ ...previous, [key]: value, ...(key === 'region' ? { miaLanguage: value === '中国' ? '简体中文' : 'English' } : {}) }))
    if (key === 'region') updateData(current => ({ ...current, profile: { ...current.profile, region: String(value), miaLanguage: value === '中国' ? '简体中文' : 'English' } }))
  }

  function finish(example = false) {
    if (example) updateData(() => demoData())
    else {
      const courses: Course[] = course.trim() ? [{
        id: newId(), title: course.trim(), category: profile.curriculum,
        description: '', goal: profile.goal, units: [],
      }] : []
      updateData(previous => ({ ...previous, profile, onboarded: true, courses: [...previous.courses, ...courses] }))
    }
    navigate('/today', { replace: true })
  }

  async function advance() {
    setError('')
    try {
      if (step === 1) await login.mutateAsync(profile.name)
      if (step === 9) finish()
      else setStep(current => current + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : '无法保存，请重试。')
    }
  }

  return <div className="onboarding">
    <aside className="onboard-side">
      <Brand />
      <div className="onboard-visual"><MiaOrb /><p>{t("我的学习。")}<br />{t("我的世界。")}<br />{t("我的成长。")}</p></div>
      <div className="onboard-side-footer"><Sparkles size={16} />{t(" Mia 一直在你身边")}</div>
    </aside>
    <main className="onboard-main">
      <div className="onboard-mobile-brand"><Brand /></div>
      <div className="onboard-card">
        <div className="onboard-progress">
          <span>{t(labels[step])}</span><span>{t("第 ")}{t(step + 1)}{t(" / 10 步")}</span>
        </div>
        <div className="onboard-meter" aria-hidden="true"><i style={{ width: (step + 1) * 10 + '%' }}/></div>
        <div className="icon-box lilac"><Icon size={22} /></div>
        <h1>{t(titles[step])}</h1><p className="muted">{t(descriptions[step])}</p>
        <form onSubmit={event => { event.preventDefault(); void advance() }}>
          {step === 1 && <label>{t("学习昵称")}<input autoFocus required maxLength={32} value={profile.name} onChange={e => change('name',e.target.value)} placeholder={t("例如 小林")} /></label>}
          {step === 2 && <div className="form-grid"><label>{t("国家或地区")}<select value={profile.region} onChange={e => change('region',e.target.value)}>{['中国','新加坡','英国','美国','其他'].map(region => <option key={region} value={region}>{t(region)}</option>)}</select></label><label>{t("城市")}<input value={profile.city} onChange={e => change('city',e.target.value)} placeholder={t("选填")} /></label></div>}
          {step === 3 && <label>{t("学校名称")}<input value={profile.school} onChange={e => change('school',e.target.value)} placeholder={t("输入学校名称")} /></label>}
          {step === 4 && <div className="form-grid"><label>{t("年龄")}<input type="number" required min={5} max={99} value={profile.age || ''} onChange={e => change('age',Number(e.target.value))} /></label><label>{t("年级")}<select value={profile.grade} onChange={e => change('grade',e.target.value)}>{['小学','七年级','八年级','九年级','十年级','十一年级','十二年级','大学','其他'].map(grade => <option key={grade} value={grade}>{t(grade)}</option>)}</select></label><label>{t("教育体系")}<select value={profile.curriculum} onChange={e => change('curriculum',e.target.value)}>{['校内课程','国际课程','大学课程','考试备考','兴趣拓展','自定义'].map(type => <option key={type} value={type}>{t(type)}</option>)}</select></label></div>}
          {step === 5 && <><label>{t("课程名称")}<input value={course} onChange={e => setCourse(e.target.value)} placeholder={t("输入自定义课程名，例如 生物")} maxLength={60} /></label><div className="onboard-suggestions" aria-label={t("课程名称建议")}>{['生物','数学','英语'].map(title => <button className={'btn '+(course === title ? 'soft' : '')} key={title} type="button" onClick={() => setCourse(title)}>{t(title)}</button>)}</div></>}
          {step === 6 && <label>{t("学习目标")}<textarea rows={3} value={profile.goal} onChange={e => change('goal',e.target.value)} placeholder={t("例如：这周能独立讲清光合作用的两个阶段。")} /></label>}
          {step === 7 && <div className="form-grid"><label>{t("引导方式")}<select value={profile.miaStyle} onChange={e => change('miaStyle',e.target.value)}>{['耐心引导','简明直接','鼓励练习'].map(choice => <option key={choice} value={choice}>{t(choice)}</option>)}</select></label><label>{t("回答语言")}<select value={profile.miaLanguage} onChange={e => change('miaLanguage',e.target.value)}><option value={"简体中文"}>{t("简体中文")}</option><option value="English">English</option><option value={"中文 + English"}>{t("中文 + English")}</option></select></label></div>}
          {step === 8 && <dl className="onboard-profile"><div><dt>{t("学习昵称")}</dt><dd>{profile.name}</dd></div><div><dt>{t("教育阶段")}</dt><dd>{t(profile.grade)} · {t(profile.curriculum)}</dd></div><div><dt>{t("学习地区")}</dt><dd>{[t(profile.region), profile.city, profile.school].filter(Boolean).join(' · ')}</dd></div>{course && <div><dt>{t("第一门课程")}</dt><dd>{course}</dd></div>}{profile.goal && <div><dt>{t("学习目标")}</dt><dd>{profile.goal}</dd></div>}</dl>}
          {step === 9 && <div className="onboard-ready"><MiaOrb /> <strong>{profile.name}{t("，学习空间见。")}</strong></div>}
          {error && <Problem>{t(error)}</Problem>}
          <div className="onboard-actions">
            {step > 0 && <button type="button" className="btn" disabled={login.isPending} onClick={() => {setError(''); setStep(step - 1)}}><ArrowLeft size={16}/>{t(" 上一步")}</button>}
            {step === 3 && <button type="button" className="btn plain" onClick={() => { change('school',''); setStep(4) }}>{t("跳过学校")}</button>}
            <button className="btn primary" disabled={login.isPending}>{t(login.isPending ? '正在登录…' : step === 0 ? '开始设置' : step === 9 ? '进入 Today' : '继续')}<ArrowRight size={16}/></button>
          </div>
        </form>
        {step === 0 && <><Link className="btn soft" to="/login">{t('登录三端工作台')}</Link><button type="button" className="btn plain onboard-demo" onClick={() => { try { finish(true) } catch { setError('无法保存示例数据，请检查浏览器存储。') } }}>{t("进入示例空间")}</button></>}
      </div>
    </main>
  </div>
}
