import { useCallback, useEffect, useState } from 'react'

type Overview = { students: { id: string; name: string }[]; assignments: { id: string; title: string; total: number; submitted: number; pending: number; reviewed: number }[] }
export function TeacherOverview({ classId, refresh, api, label, select }: { classId: string; refresh: number; api: <T>(path: string, body?: unknown) => Promise<T>; label: (zh: string, en: string) => string; select: (id: string) => void }) {
  const [data, setData] = useState<Overview | null>(null), [error, setError] = useState(''), [pendingOnly, setPendingOnly] = useState(false)
  const load = useCallback(async () => {
    setError('')
    try { setData(await api<Overview>(`/classrooms/${classId}/overview`)) } catch { setData(null); setError(label('无法加载班级概览，请重试。', 'Could not load the class overview. Please retry.')) }
  }, [api, classId, label])
  useEffect(() => { setData(null); void load() }, [load, refresh])
  return <section className="card collab-panel teacher-overview" aria-label={label('班级概览', 'Class overview')}><div className="section-heading"><h2>{label('班级概览', 'Class overview')}</h2><button className="btn" onClick={() => void load()}>{label('刷新概览', 'Refresh overview')}</button></div>
    {error && <p role="alert">{error}</p>}{data && <><div className="teacher-metrics"><div><strong>{data.students.length}</strong><span>{label('名学生','Students')}</span></div><div><strong>{data.assignments.length}</strong><span>{label('项任务','Assignments')}</span></div><div><strong>{data.assignments.reduce((sum,item)=>sum+item.pending,0)}</strong><span>{label('份待反馈','Awaiting review')}</span></div><div><strong>{data.assignments.reduce((sum,item)=>sum+item.reviewed,0)}</strong><span>{label('份已反馈','Reviewed')}</span></div></div><details><summary>{label('学生名单', 'Students')} · {data.students.length}</summary><ul>{data.students.map(student => <li key={student.id}>{student.name}</li>)}</ul>{!data.students.length && <p className="muted">{label('还没有学生加入。', 'No students have joined yet.')}</p>}</details>
      <label className="guardian-check"><input type="checkbox" checked={pendingOnly} onChange={e => setPendingOnly(e.target.checked)} />{label('仅显示待反馈任务', 'Only show assignments awaiting feedback')}</label>
      {data.assignments.filter(item => !pendingOnly || item.pending > 0).map(item => <button key={item.id} aria-label={label('查看任务：', 'View assignment: ') + item.title} className="collab-item" onClick={() => select(item.id)}><strong>{item.title}</strong><p>{label('已提交', 'Submitted')} {item.submitted}/{item.total} · {label('待反馈', 'Awaiting feedback')} {item.pending} · {label('已反馈', 'Reviewed')} {item.reviewed}</p></button>)}
      {!data.assignments.some(item => !pendingOnly || item.pending > 0) && <p className="muted">{label('暂无符合条件的任务。', 'No matching assignments.')}</p>}
    </>}
  </section>
}
