import { useEffect, useState, type RefObject } from 'react'
import { recordCoursePractice, setCourseReviewItems, todayKey, updateData, useData } from '../core/store'
import { GradeSixFigure } from './grade-six-figure'

export const circleAreaReviewId = 'circle-area:radius'

const questions = [
  { prompt: '直径是 8 厘米，求面积时应该用哪个数作半径？', options: ['8 厘米', '4 厘米', '16 厘米'], correct: 1 },
  { prompt: '圆形花坛的直径是 10 米，它的面积是多少？', options: ['100π 平方米', '10π 平方米', '25π 平方米'], correct: 2 },
  { prompt: '圆形桌面的直径是 12 分米，它的面积是多少？', options: ['36π 平方分米', '144π 平方分米', '6π 平方分米'], correct: 0 },
  { prompt: '圆形水池的直径是 14 米，它的面积是多少？', options: ['14π 平方米', '49π 平方米', '196π 平方米'], correct: 1 },
]
const hints = ['先找圆心。半径是从圆心到圆边的距离。', '穿过圆心的直径由两条半径组成，先用直径除以二。', '得到半径后，先把半径平方，再乘圆周率。']

export function CircleAreaClass({ courseId, reviewing, reviewHref, speak, listening, voice }: {
  courseId: string; reviewing: boolean; reviewHref: string; speak: (line: string) => void; listening: boolean
  voice: RefObject<(text: string) => void>
}) {
  const record = useData().courses.find(course => course.id === courseId)?.reviewItems?.find(item => item.id === circleAreaReviewId)
  const [questionIndex, setQuestionIndex] = useState(() => reviewing ? 2 + ((record?.interval ?? 1) % 2) : 0)
  const [hintCount, setHintCount] = useState(0)
  const [usedHint, setUsedHint] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [finished, setFinished] = useState(false)
  const [selected, setSelected] = useState<number>()
  const question = questions[questionIndex]

  function hint() {
    if (hintCount >= hints.length) return
    setUsedHint(true)
    setHintCount(hintCount + 1)
    speak(hints[hintCount])
  }

  function submit() {
    if (selected === undefined || finished) return
    const correct = selected === question.correct
    if (!correct) {
      setUsedHint(true)
      const line = selected === (questionIndex === 2 ? 1 : questionIndex === 1 || questionIndex === 0 ? 0 : 2)
        ? '你用到了直径。先在图上找圆心，想想一条直径能分成几条半径。'
        : '先用直径求半径，再检查面积公式里哪个量需要平方。'
      setFeedback(line)
      setHintCount(count => Math.max(count, 1))
      speak(line)
    } else if (questionIndex === 0) {
      setFeedback('半径是 4 厘米。接下来试着用半径平方乘圆周率。')
      setQuestionIndex(1)
      setSelected(undefined)
      setHintCount(0)
      speak('半径是四厘米。下一题，试着先求半径，再求面积。')
    } else {
      if (!reviewing) updateData(data => ({
        ...data,
        courses: data.courses.map(course => course.id === courseId && !course.completedUnits?.includes('圆的面积')
          ? { ...course, completedUnits: [...(course.completedUnits ?? []), '圆的面积'] } : course),
      }))
      const interval = reviewing && !usedHint ? Math.min(14, Math.max(3, (record?.interval ?? 1) * 2)) : 1
      const due = new Date()
      due.setDate(due.getDate() + interval)
      setCourseReviewItems(courseId, [{ id: circleAreaReviewId, title: '圆的面积 · 由直径求面积', href: reviewHref, dueDate: todayKey(due), interval, usedHint }])
      const line = (usedHint ? '你借助提示完成了这道题。' : '你独立答对了这道题。') + (interval === 1 ? '明天再试一道。' : `${interval} 天后再复习。`)
      setFeedback(line)
      recordCoursePractice(courseId)
      setFinished(true)
      speak(line)
    }
  }

  useEffect(() => {
    voice.current = text => {
      if (finished) { speak(feedback); return }
      if (/换个例|举个例/.test(text)) {
        setUsedHint(true)
        speak('想象直径为六的圆。从圆心到两边各走三步，所以半径就是三。现在再看白板上的题。')
      } else if (/再讲|重复/.test(text) && hintCount > 0) {
        speak(hints[hintCount - 1])
      } else if (/提示|不会|不懂/.test(text) && hintCount < hints.length) {
        hint()
      } else if (/半径|直径|公式|平方|圆周率|为什么/.test(text)) {
        setUsedHint(true)
        const line = /半径|直径/.test(text)
          ? '一条直径穿过圆心，从圆心往两边各是一条半径。所以已知直径，先除以二。'
          : '圆的面积用圆周率乘半径的平方。平方就是半径乘自己。先找半径，再代入公式。'
        setFeedback(line)
        setHintCount(count => Math.max(count, 2))
        speak(line)
      } else {
        const line = '我听到了。你是想问怎么从直径求半径，还是怎么用面积公式？'
        setFeedback(line)
        speak(line)
      }
    }
  })

  if (reviewing && !finished && (!record?.dueDate || record.dueDate > todayKey())) {
    return <p>{record?.dueDate ? `下次复习在 ${record.dueDate} 开放。` : '请先完成圆的面积随堂练习。'}</p>
  }

  return <div className="vertex-board-body">
    <div className="vertex-board-copy">
      <h2>{reviewing ? '圆的面积 · 复习' : questionIndex === 0 ? '圆的面积 · 先试一题' : '圆的面积 · 换题验证'}</h2>
      {!finished && <form onSubmit={event => { event.preventDefault(); submit() }}>
        <fieldset disabled={listening}>
          <legend>{question.prompt}</legend>
          {question.options.map((option, index) => <label className="vertex-option" key={option}>
            <input type="radio" name="circle-area" checked={selected === index} onChange={() => setSelected(index)} /> {option}
          </label>)}
        </fieldset>
        <div className="resource-actions">
          <button className="btn primary" disabled={listening || selected === undefined}>提交答案</button>
          <button type="button" className="btn" disabled={listening || hintCount >= hints.length} onClick={hint}>需要提示</button>
        </div>
      </form>}
      {feedback && <p role="status">{feedback}</p>}
      {!finished && hintCount > 0 && <p>{hints[hintCount - 1]}</p>}
    </div>
    {hintCount > 0 && !finished && <div className="vertex-board-visual">
      <GradeSixFigure kind="circle" progress={hintCount / hints.length} running={!listening} />
    </div>}
  </div>
}
