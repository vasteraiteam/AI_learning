import { useEffect, useId } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { CourseLearningStatus } from './course-activity'
import { completeCourseReview, setCourseReviewItems, todayKey, updateData, useData } from '../core/store'
import { ClassroomEntries } from './classroom-entries'
import { KetMock } from './ket-mock'
import { CourseChallengeList } from './ket-challenge'
import { KetLearningMemory, KetTenseReview, ketTenseKnowledge } from './ket-learning-memory'
import { knowledgeEvidence, knowledgeStatus } from '../core/learning-memory'
import { ketVoiceLessons } from './ket-voice-lessons'

export const isKetCourse = (title: string) => title.trim().replace(/\s+/g, '').toUpperCase() === '剑桥英语KET'

export const ketOutlines = {
  A1: [
    ['One World', '同一个世界', '国家与国籍', '读世界主题短文，练习介绍自己来自哪里。'],
    ['I Feel Happy', '表达感受', 'be 动词与情绪词汇', '读人物对话，用简单句描述自己的感受。'],
    ['Me and My Family', '我和我的家人', '家庭成员、物主限定词和所有格', '读家庭介绍，练习介绍家人。'],
    ['In the City', '城市生活', '城市地点、there is / there are、some / any', '听问路对话，写几句介绍自己的街区。'],
    ['In My Free Time', '我的空闲时间', '一般现在时与频率副词', '听日常活动对话，写自己的作息或爱好。'],
    ['Friends', '朋友', 'have got / has got、外貌与性格', '听人物介绍，写几句描述一位朋友。'],
    ['Sporting Life', '运动生活', 'can 表达能力、运动词汇', '听运动相关对话，写自己会做的运动。'],
    ['Dance to the Music', '音乐与舞蹈', '现在进行时、like / don’t like + -ing', '听音乐主题对话，描述正在进行的活动。'],
    ['Would You Like Dessert?', '你想吃甜点吗？', 'must / mustn’t、can 表达请求', '读餐饮情境对话，练习点餐与提出请求。'],
    ['High Flyers', '飞行与探索', 'were / weren’t 与过去时间表达', '读飞行主题材料，用简单句描述过去的经历。'],
    ['A World of Animals', '动物世界', '一般过去时与动物词汇', '读动物主题材料，练习描述动物和过去发生的事。'],
    ['Getting About', '出行', '交通方式、形容词比较级、one / ones', '比较不同出行方式，练习用英语讨论行程。'],
  ],
  A2: [
    ['Having Fun', '休闲娱乐', '一般现在时、like + -ing', '谈论日常休闲活动和个人喜好。'],
    ['Money and How to Spend It', '金钱与消费', '一般现在时与现在进行时、购物词汇', '理解购物对话，写一封说明自己正在做什么的短邮件。'],
    ['Food for Life', '食物与生活', '可数与不可数名词、a / an、some / any', '讨论食物与饮品，写一份简单的餐饮介绍。'],
    ['Family Ties', '家庭关系', '主格和宾格代词、whose 与所有格', '理解家庭主题材料，练习介绍家庭成员。'],
    ['It Feels Like Home', '家的感觉', '程度副词与 -ed / -ing 形容词', '描述居住环境和感受，练习写一段介绍。'],
    ['Best Friends', '好朋友', '一般过去时与不规则动词', '理解朋友之间的经历，按顺序讲述一件往事。'],
    ['The Easy Life', '便利生活', 'have to / don’t have to、电子设备与家务', '描述生活中的责任，写一段关于家务的短文。'],
    ['Sporting Moments', '运动时刻', '过去进行时与一般过去时', '阅读体育故事，描述运动中正在发生和突然发生的事。'],
    ['The Wonders of the World', '世界奇观', '形容词比较级与最高级、can / can’t', '比较自然或人文景观，写一封介绍某个地方的邮件。'],
    ['Around Town', '城镇生活', 'be going to 与未来安排', '理解城镇生活情境，练习写邀请或回复。'],
    ['Future Bodies', '未来的身体', 'will / won’t 与第一条件句', '谈论身体与未来变化，练习用英语作预测。'],
    ['Travellers’ Tales', '旅行故事', 'will / won’t、when / if', '阅读旅行故事，练习写简短留言或旅行故事。'],
  ],
}

export function KetOutline({ courseId, level, grade, unit, tab, shortcutsOnly = false }: {
  courseId: string; level: keyof typeof ketOutlines; grade: string; unit: string | null; tab: string | null; shortcutsOnly?: boolean
}) {
  const reviewing = tab === 'review'
  const [search] = useSearchParams()
  const knowledge = tab === 'knowledge'
  const directoryId = useId()
  const data = useData()
  const units = ketOutlines[level]
  const historyKey = courseId + ':ket:' + level
  const progress = data.ketClassProgress?.[historyKey]
  const resume = progress && !progress.finished ? progress : undefined
  const completedUnits = new Set(data.ketCompletedUnits?.[historyKey])
  if (progress?.finished && progress.activity === 'practice') completedUnits.add(progress.unit)
  const reviewPrefix = 'ket:' + level + ':'
  const remembered = data.lastCourseUnits?.[historyKey]
  const savedIndex = units.findIndex((_, index) => remembered === String(index + 1))
  const selectedIndex = units.findIndex((_, index) => unit === String(index + 1))
  const current = selectedIndex < 0 ? Math.max(savedIndex, 0) : selectedIndex
  const [title, translation, focus, task] = units[current]
  const reviewId = reviewPrefix + (current + 1)
  const reviewItems = (data.courses.find(course => course.id === courseId)?.reviewItems ?? [])
    .filter(item => item.id.startsWith(reviewPrefix) || item.id.startsWith('artifact:') || item.id.startsWith('knowledge:' + level + ':'))
  const dueItems = reviewItems.filter(item => !item.dueDate || item.dueDate <= todayKey())
  const inReview = reviewItems.some(item => item.id === reviewId)
  const unitHref = (index: number) => '?' + new URLSearchParams({ level, grade, unit: String(index + 1) })
  const classHref = (unit: string, activity: 'explain' | 'example' | 'practice', index = 0) =>
    '/courses/maths/lessons/vertex?' + new URLSearchParams({ ket: level, course: courseId, grade, unit, activity, stepIndex: String(index), tab: knowledge ? 'knowledge' : 'path' })
  const continueUnit = String(Math.max(savedIndex, 0) + 1)
  let continueHref = classHref(continueUnit, 'explain')
  let continueLabel = '开始学习'
  if (resume) {
    continueHref = classHref(resume.unit, resume.activity, resume.index)
    continueLabel = '继续学习'
  } else if (progress?.finished && progress.unit === continueUnit) {
    if (progress.activity === 'practice') {
      if (continueUnit === ketVoiceLessons[level].unit) {
        continueHref = '?' + new URLSearchParams({ level, grade, tab: 'mock' })
        continueLabel = '查看单元小测'
      } else {
        continueHref = unitHref(Math.max(savedIndex, 0))
        continueLabel = '查看已学单元'
      }
    } else {
      continueHref = classHref(continueUnit, progress.activity === 'explain' ? 'example' : 'practice')
      continueLabel = progress.activity === 'explain' ? '进入对话示范' : '进入随堂练习'
    }
  }
  const reviewHref = (id: string) => '?' + new URLSearchParams({ level, grade, tab: 'review', unit: id.slice(reviewPrefix.length) })
  const reviewTarget = (item: typeof reviewItems[number]) => item.id.startsWith('artifact:') || item.id.startsWith('knowledge:') ? item.href
    : item.dueDate && units.some((_, index) => item.id === reviewPrefix + (index + 1))
      ? '/courses/maths/lessons/vertex?' + new URLSearchParams({ ket: level, course: courseId, grade, unit: item.id.slice(reviewPrefix.length), activity: 'practice', review: '1' })
      : reviewHref(item.id)

  useEffect(() => {
    if (selectedIndex < 0 || unit === remembered || reviewing) return
    updateData(previous => ({
      ...previous,
      lastCourseUnits: { ...previous.lastCourseUnits, [historyKey]: String(selectedIndex + 1) },
    }))
  }, [historyKey, remembered, reviewing, selectedIndex, unit])

  return (
    <>
    <div className="study-shortcuts">
      <section className="study-resume" aria-label="继续学习">
        <div><strong>继续学习</strong><span>{resume ? `Unit ${resume.unit} · ${units[Number(resume.unit) - 1]?.[0]} · 第 ${resume.index + 1} 步` : `Unit ${Math.max(savedIndex, 0) + 1} · ${units[Math.max(savedIndex, 0)][0]}`}</span></div>
        <Link className="btn primary" to={continueHref}>{continueLabel}</Link>
      </section>
      <section className="study-resume" aria-label="待复习">
        <div><Link className="study-review-heading" to={'?' + new URLSearchParams({ level, grade, tab: 'review' })} aria-current={reviewing ? 'page' : undefined}><strong>待复习</strong></Link><span>{dueItems.length ? `今天 ${dueItems.length} 项待复习` : reviewItems.length ? '暂无到期复习' : '暂无待复习内容'}</span></div>
        {dueItems[0] && <Link className="btn primary" to={reviewTarget(dueItems[0])}>开始复习</Link>}
        {dueItems[0]?.id === 'knowledge:A2:' + ketTenseKnowledge && <small>巩固习惯和正在发生的动作：做两道新题。</small>}
      </section>
      <CourseChallengeList subject="剑桥英语 KET" supportsResults />
      <CourseLearningStatus courseId={courseId} />
    </div>
    <KetLearningMemory courseId={courseId} level={level} grade={grade} />
    {!shortcutsOnly && reviewing && level === 'A2' && search.get('knowledge') === ketTenseKnowledge && <KetTenseReview key={courseId + level} courseId={courseId} grade={grade} />}
    {!shortcutsOnly && reviewing && <section className="card resource-card-pad study-review" aria-label="KET 待复习列表">
      <h2>待复习</h2>
      {!reviewItems.length && <p>可以从单元详情把需要巩固的内容加入待复习。</p>}
      {reviewItems.map(item => (
        <div className="resource-list-row" key={item.id}>
          {item.dueDate && item.dueDate > todayKey() ? <span className="resource-list-text">{item.title} · {item.dueDate} 开放</span>
            : <Link className="resource-list-text" to={reviewTarget(item)}>{item.title}</Link>}
          {!item.dueDate && <button type="button" className="btn" onClick={() => completeCourseReview(courseId, item.id)}>完成复习</button>}
        </div>
      ))}
    </section>}
    {!shortcutsOnly && (tab === 'mock' ? <KetMock key={level} level={level} courseId={courseId} grade={grade} /> : <section className="card study-workspace" aria-label={knowledge ? "KET 知识点学习" : "KET 单元学习"}>
      <aside className="study-directory is-open" aria-labelledby={directoryId}>
        <h2 id={directoryId}>{knowledge ? '知识点目录' : '单元目录'}</h2>
        <p className="study-directory-progress">已完成随堂练习 {completedUnits.size}/{units.length}</p>
        <ol className="study-directory-items ket-unit-list">
          {units.map(([name, chinese, topic], index) => (
            <li key={name}>
              <Link to={unitHref(index) + (knowledge ? '&tab=knowledge' : '')} aria-current={index === current ? 'page' : undefined}>
                 <span>{knowledge ? topic : `Unit ${index + 1} · ${name}`}<small>{chinese}{completedUnits.has(String(index + 1)) && ' · 已练习'}</small></span>
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </aside>
      <div className="study-content">
        <h2>Unit {current + 1} · {title}</h2>
        <p>{translation}</p>
        <h3>语言重点</h3>
        <p>{focus}</p>
        {level === 'A2' && current === 1 && <p>学习提示：{knowledgeStatus(knowledgeEvidence(data, courseId, level, ketTenseKnowledge))} <Link to={'?' + new URLSearchParams({ level, grade, tab: 'review', knowledge: ketTenseKnowledge })}>开始巩固</Link></p>}
        <h3>学习任务</h3>
        <p>{task}</p>
        <ClassroomEntries exampleLabel="对话示范" href={activity => classHref(String(current + 1), activity)} />
        <div className="resource-actions">
          {inReview ? reviewItems.find(item => item.id === reviewId)?.dueDate
            ? <Link className="btn" to={'?' + new URLSearchParams({ level, grade, tab: 'review' })}>查看复习安排</Link>
            : <button type="button" className="btn" onClick={() => completeCourseReview(courseId, reviewId)}>完成复习</button>
            : <button type="button" className="btn" onClick={() => setCourseReviewItems(courseId, [{
                id: reviewId, title: `Unit ${current + 1} · ${title}`, href: '/courses/' + encodeURIComponent(courseId) + unitHref(current) + '&tab=review',
              }])}>加入待复习</button>}
        </div>
      </div>
    </section>)}
    </>
  )
}
