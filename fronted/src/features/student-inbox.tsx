import { useCallback, useEffect, useState } from 'react'
import { useLiveRefresh } from '../core/use-live-refresh'

type Task = { id: string; classroomId: string; classroomName: string; title: string; dueAt: string | null; status: string }
export function StudentInbox({ api, label, open }: { api: <T>(path: string) => Promise<T>; label: (zh: string, en: string) => string; open: (classId: string, assignmentId: string) => void }) {
  const [tasks, setTasks] = useState<Task[]>([]), [error, setError] = useState('')
  const load = useCallback(async () => {
    try { setTasks(await api<Task[]>('/my-assignments')); setError('') } catch { setError(label('任务暂时无法同步，请重试。', 'Could not sync assignments. Please retry.')) }
  }, [api, label])
  useEffect(() => { void load() }, [load])
  useLiveRefresh(load)
  return <section className="card collab-panel" aria-label={label('我的学习任务', 'My learning tasks')}><div className="section-heading"><h2>{label('我的学习任务', 'My learning tasks')}</h2><button className="btn" onClick={() => void load()}>{label('刷新任务', 'Refresh assignments')}</button></div>
    <p className="muted">{label('待提交', 'To submit')} {tasks.filter(task => task.status === 'not_submitted').length} · {label('已提交', 'Submitted')} {tasks.filter(task => task.status !== 'not_submitted').length}</p>
    {error && <p role="alert">{error}</p>}{!tasks.length && <p className="muted">{label('加入班级后，老师发布的任务会显示在这里。', 'Join a class to see your teacher’s assignments here.')}</p>}
    {tasks.map(task => <button className="collab-item" key={task.id} aria-label={label('打开学习任务：', 'Open learning task: ') + task.title} onClick={() => open(task.classroomId, task.id)}><strong>{task.title}</strong><p>{task.classroomName} · {task.status === 'not_submitted' ? label('待提交', 'To submit') : task.status === 'submitted' ? label('等待老师反馈', 'Awaiting teacher feedback') : label('查看老师反馈', 'View teacher feedback')}</p></button>)}
  </section>
}
