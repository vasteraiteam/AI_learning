import { BookOpen, ClipboardList, FileText, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { lessonActivities, type LessonActivity } from './course-lessons'

export function ClassroomEntries({ href, exampleLabel }: {
  href?: (activity: LessonActivity) => string
  exampleLabel?: string
}) {
  return <>
    <div className="study-lesson-grid" role="group" aria-label="课堂活动">
      {lessonActivities.map(({ id, label }, index) => {
        const Icon = [BookOpen, FileText, ClipboardList][index]
        const content = <>
          <span className="study-lesson-icon"><Icon size={19} aria-hidden="true" /></span>
          <span>{id === 'example' ? exampleLabel ?? label : label}</span>
          {href && <Play className="study-lesson-play" size={14} fill="currentColor" aria-hidden="true" />}
        </>
        return href
          ? <Link key={id} className="btn study-lesson-entry" to={href(id)}>{content}</Link>
          : <button key={id} className="btn study-lesson-entry" type="button" disabled>{content}</button>
      })}
    </div>
    {!href && <p className="muted">本节课堂内容准备中。</p>}
  </>
}
