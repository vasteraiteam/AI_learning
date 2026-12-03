import { Link } from 'react-router-dom'
import { knowledgeStatus, removeLearningEvidence } from '../core/learning-memory'
import { materialHref, useData } from '../core/store'

export function CourseMemory({ courseId }: { courseId: string }) {
  const data = useData()
  const evidence = (data.learningEvidence ?? []).filter(item => item.courseId === courseId)
  const materials = data.materials.filter(item => item.courseId === courseId)
  const topics = [...new Set(evidence.map(item => item.knowledge))]
  return <details className="card resource-card-pad" aria-label="学习记忆"><summary>学习记忆与课程资料</summary>
    <p className="muted">学习记录保存在当前浏览器，挑战仅分享成绩。</p>
    <p><strong>学校档案：</strong>{[data.profile.school, data.profile.grade, data.profile.curriculum].filter(Boolean).join(' · ') || '尚未填写'} <Link to="/settings">修改档案</Link></p>
    {topics.length ? topics.map(topic => <p key={topic}><strong>{topic}：</strong>{knowledgeStatus(evidence.filter(item => item.knowledge === topic))} · {evidence.filter(item => item.knowledge === topic).length} 条记录</p>) : <p>完成有记录的练习后，这里会显示学习情况。</p>}
    {evidence.slice(-10).reverse().map(item => <div className="resource-list-row" key={item.id}><span>{item.knowledge} · {item.question} · {item.correct ? '答对' : '答错'}</span><button type="button" className="btn" onClick={() => removeLearningEvidence(item.id)}>删除记录</button></div>)}
    <p><strong>关联资料：</strong>{materials.length ? materials.map((item, index) => <span key={item.id}>{index ? '、' : ''}<Link to={materialHref(item.id, item.page)}>{item.title}</Link></span>) : '暂无'}</p>
  </details>
}
