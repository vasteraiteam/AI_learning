import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { updateData, useData } from '../core/store'
import type { Data } from '../core/store'
import { lessonActivities, quadraticLessons } from './course-lessons'
import type { LessonActivity } from './course-lessons'
import { gradeSixLessons } from './grade-six-lessons'
import { gradeSixChapters } from './grade-six-maths'
import { GradeSixFigure } from './grade-six-figure'
import { ClassroomPlot } from './classroom-plot'
import { classroomGuidance } from './classroom-guidance'
import './vertex-class.css'

export const vertexPath = '/courses/maths/lessons/vertex'
export function lessonClassPath(unit: string, activity: LessonActivity, knowledge: boolean, courseId = "maths") {
  return vertexPath + '?' + new URLSearchParams({ unit, activity, tab: knowledge ? 'knowledge' : 'path', course: courseId })
}

const directory = '/courses/maths?tab=path'
const steps = [
  { title: '认识顶点式', board: 'y = a(x − h)² + k', script: '这是二次函数的顶点式。当 x 等于 h 时，括号里是零。此时 y 等于 k，所以顶点是 h 和 k。' },
  { title: '读出顶点与对称轴', board: 'y = −(x + 2)² + 5', script: '看括号里的 x 加二。什么数加二等于零？是负二。所以顶点是负二、五，对称轴是 x 等于负二。' },
  { title: '换一道题', board: 'y = 2(x − 3)² + 1', script: '现在试试这道题。x 减三等于零时，x 等于三。代回去得到 y 等于一，所以顶点是三、一。' },
]
const questions = [
  { prompt: 'y = −(x + 4)² + 6 的顶点是什么？', options: ['(−4, 6)', '(4, 6)', '(−4, −6)'], step: 1, explanation: '令 x + 4 = 0，得到 x = −4。代入后 y = 6。' },
  { prompt: 'y = 2(x − 5)² + 1 的对称轴是什么？', options: ['x = 5', 'x = −5', 'y = 1'], step: 2, explanation: '令 x − 5 = 0，得到对称轴 x = 5。' },
]
const initial: NonNullable<Data['vertexClass']> = { step: 0, phase: 'lesson', marked: [], wrong: [] }
function save(change: (current: typeof initial) => typeof initial) {
  updateData(data => ({ ...data, vertexClass: change(data.vertexClass ?? initial) }))
}

type Recognition = {
  lang: string
  continuous: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null
  onspeechstart: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

export function VertexClass() {
  const [query] = useSearchParams()
  return <ClassSession key={query.toString()} query={query} />
}

function ClassSession({ query }: { query: URLSearchParams }) {
  const data = useData()
  const unit = query.get('unit') ?? ''
  const courseId = query.get('course') === 'grade-six-maths' ? 'grade-six-maths' : 'maths'
  const activity = lessonActivities.find(item => item.id === query.get('activity'))
  const lesson = activity ? (courseId === 'grade-six-maths' ? gradeSixLessons[unit] : quadraticLessons[unit]) : undefined
  const returnPath = lesson ? '/courses/' + courseId + '?' + new URLSearchParams({
    tab: query.get('tab') === 'knowledge' ? 'knowledge' : 'path', unit,
  }) : directory
  const practice = activity?.id === 'practice'
  const example = activity?.id === 'example'
  const progress = data.vertexClass ?? initial
  const reviewParam = query.get('step')
  const review = reviewParam !== null && /^[0-2]$/.test(reviewParam) ? Number(reviewParam) : null
  const index = review ?? progress.step
  const step = lesson ? {
    title: activity?.label,
    board: practice ? lesson.question : example ? lesson.examplePrompt : lesson.objective,
    script: practice ? lesson.question : example ? lesson.example : lesson.explanation,
  } : steps[index]
  const [practiceAnswer, setPracticeAnswer] = useState<number>()
  const [directoryOpen, setDirectoryOpen] = useState(() => window.matchMedia('(min-width: 701px)').matches)
  const [graded, setGraded] = useState(false)
  const [mode, setMode] = useState('已暂停')
  const [mic, setMic] = useState<'off' | 'on' | 'closing'>('off')
  const [error, setError] = useState('')
  const [draftAnswers, setAnswers] = useState<Record<number, number>>({})
  const answers = progress.answers ?? draftAnswers
  const result = Boolean(progress.answers)
  const speech = useRef<Recognition | null>(null)
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const autoplayBlocked = useRef(false)
  const revealTimer = useRef<number | undefined>(undefined)
  const lessonSentence = useRef(!lesson && review === null && progress.sentence ? progress.sentence + 1 : 0)
  const [written, setWritten] = useState('')
  const [writtenFeedback, setWrittenFeedback] = useState('')
  const [guideIndex, setGuideIndex] = useState(0)
  const guideFinished = useRef(false)
  const boardRef = useRef<HTMLElement>(null)
  const guide = !practice && lesson && classroomGuidance[unit]
  const guideLines = guide ? [
    ...(example ? [guide[2]] : []),
    ...(step.script.match(/[^。！？]+[。！？]?/g) ?? [step.script]),
  ] : undefined
  const boardLines = written.split('\n')
  const plotProgress = guideLines ? (guideIndex + Math.min(1, (boardLines[guideIndex + 1]?.length ?? 0) / guideLines[guideIndex].length)) / guideLines.length : practice
    ? writtenFeedback.length / (5 + (lesson?.answer.length ?? 0))
    : Math.min(1, Math.max(0, (written.length - step.board.length) / step.script.length))
  const finishVoiceTurn = useRef<(text: string) => void>(() => {})

  const stopReveal = useCallback(() => {
    window.clearInterval(revealTimer.current)
    revealTimer.current = undefined
  }, [])

  const stopAudio = useCallback(() => {
    stopReveal()
    utterance.current = null
    window.speechSynthesis?.cancel()
  }, [stopReveal])

  useEffect(() => () => {
    if (speech.current) {
      const recognition = speech.current
      speech.current = null
      recognition.abort()
    }
    stopAudio()
  }, [stopAudio])

  function speak(text: string, status: string, onComplete?: () => void, reveal?: (length: number) => void, onUnavailable?: () => void) {
    stopAudio()
    if (!window.speechSynthesis) {
      setMode('请阅读字幕')
      onUnavailable?.()
      return
    }
    const next = new SpeechSynthesisUtterance(text)
    autoplayBlocked.current = false
    next.lang = 'zh-CN'
    utterance.current = next
    setMode(status)
    if (reveal) {
      let visible = 0
      const advance = (length: number) => {
        if (utterance.current !== next || length <= visible) return
        visible = length
        reveal(visible)
      }
      next.onstart = () => {
        if (utterance.current !== next) return
        advance(1)
        // Some system voices never report word boundaries.
        revealTimer.current = window.setInterval(() => advance(Math.min(text.length - 1, visible + 1)), 230)
      }
      next.onboundary = event => {
        if (utterance.current !== next) return
        stopReveal()
        advance(Math.min(text.length, event.charIndex + Math.max(1, event.charLength || 0)))
      }
    }
    next.onend = () => {
      if (utterance.current !== next) return
      stopReveal()
      reveal?.(text.length)
      utterance.current = null
      setMode('已暂停')
      onComplete?.()
    }
    next.onerror = event => {
      if (utterance.current !== next) return
      stopReveal()
      utterance.current = null
      autoplayBlocked.current = event.error === 'not-allowed'
      setMode('请阅读字幕')
      onUnavailable?.()
    }
    window.speechSynthesis.speak(next)
  }

  function readStep(start = lessonSentence.current) {
    if (guideLines) {
      readGuide(guideIndex)
      return
    }
    const text = practice ? step.board : step.board + '\n' + step.script
    const lines = text.match(/[^。？！\n]+[。？！]?\n?/g) ?? [text]
    // Saved sample lessons count only the explanation sentences.
    const offset = lesson ? 0 : 1
    const index = Math.min(start, lines.length - 1)
    function play(sentence: number) {
      lessonSentence.current = sentence
      const prefix = lines.slice(0, sentence).join('')
      const line = lines[sentence]
      if (!lesson && review === null) save(current => ({ ...current, sentence: Math.max(0, sentence - offset) }))
      speak(line.trimEnd(), practice ? '老师读题中' : '老师讲解中', () => {
        setWritten(prefix + line)
        if (sentence + 1 < lines.length) play(sentence + 1)
        else lessonSentence.current = lines.length
      }, length => setWritten(previous => previous.length > prefix.length + length ? previous : prefix + line.slice(0, length)),
      () => { setWritten(text); if (!autoplayBlocked.current) lessonSentence.current = lines.length })
    }
    if (start >= lines.length) {
      setWritten('')
      play(0)
    } else play(index)
  }

  function readGuide(at: number) {
    const line = guideLines?.[at]
    if (!line || !guideLines) return
    const prefix = [example ? step.board : unit, ...guideLines.slice(0, at)].join('\n') + '\n'
    setGuideIndex(at)
    const done = () => {
      setWritten(prefix + line)
      if (at + 1 < guideLines.length) readGuide(at + 1)
      else {
        guideFinished.current = true
        setMode('讲解结束')
      }
    }
    setWritten(previous => previous.startsWith(prefix) ? previous : prefix)
    speak(line, '老师讲解中', done,
      length => setWritten(previous => previous.length > prefix.length + length ? previous : prefix + line.slice(0, length)), done)
  }

  function readFeedback(answer: number) {
    if (!lesson) return
    const feedback = (answer === lesson.correctIndex ? '回答正确。' : '回答有误。') + lesson.answer
    speak(feedback, '老师讲解中', undefined,
      length => setWrittenFeedback(previous => previous.length >= length ? previous : feedback.slice(0, length)),
      () => setWrittenFeedback(feedback))
  }

  function resumeLesson() {
    if (guideLines) {
      if (guideFinished.current) setMode('讲解结束')
      else readGuide(guideIndex)
      return
    }
    if (graded && practiceAnswer !== undefined) {
      const feedback = (practiceAnswer === lesson?.correctIndex ? '回答正确。' : '回答有误。') + lesson?.answer
      if (autoplayBlocked.current || writtenFeedback !== feedback) readFeedback(practiceAnswer)
      else setMode('解析结束')
    } else if (autoplayBlocked.current || written !== (practice ? step.board : step.board + '\n' + step.script)) readStep()
    else setMode(practice ? '等待作答' : '讲解结束')
  }

  function ask(raw: string, afterAnswer?: () => void) {
    const question = raw.trim()
    if (!question) return
    if (guideLines && !guideFinished.current) {
      if (/继续|下一步|看解法/.test(question)) readGuide(Math.min(guideIndex + 1, guideLines.length - 1))
      else speak(guideLines[guideIndex], '老师引导中', afterAnswer, undefined, afterAnswer)
      return
    }
    if (/^((请|老师)[，, ]*)?(继续(讲|上课)?|接着讲)[。！! ]*$/.test(question)) {
      readStep()
      return
    }
    if (lesson) {
      const answer = practice && !graded
        ? '先试着选一个答案。提交后，我们一起看解题思路。'
        : practice ? lesson.answer : step.script
      speak(answer, '老师回答中', afterAnswer, undefined, afterAnswer)
      return
    }
    const mark = /^(?:请(?:帮我)?|帮我)?[，, ]*(?:把这一步)?[，, ]*(?:先)?(?:标记|记下|记一下)/.test(question)
    if (mark) markStep()
    let answer = '你指的是板书里的哪一项？可以问括号里的符号、顶点坐标或对称轴。'
    if (mark) answer = '已把这一步加入待复习。'
    else if (/换.{0,4}例|举例/.test(question)) answer = '试试 y 等于 x 加四的平方再加七。先想什么数加四等于零。答案是负四，所以顶点是负四、七。'
    else if (/负二|负2|变号|加二|加2|符号/.test(question) && index === 1) answer = '看板书里的 x 加二。顶点处平方项要等于零，所以 x 加二等于零，两边减二得到 x 等于负二。'
    else if (/顶点|对称轴|平方|为什么|不懂/.test(question)) answer = step.script
    speak(answer, '老师回答中', afterAnswer, undefined, afterAnswer)
  }

  useEffect(() => {
    finishVoiceTurn.current = text => {
      if (text.trim()) ask(text, resumeLesson)
      else resumeLesson()
    }
  })

  function toggleMic() {
    if (speech.current) {
      setMic('closing')
      setMode('正在处理语音')
      speech.current.stop()
      return
    }
    const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    if (!Constructor) {
      setError('当前浏览器不支持课堂语音识别。')
      return
    }
    const recognition = new Constructor()
    const transcript: string[] = []
    recognition.lang = 'zh-CN'
    recognition.continuous = true
    function finish(message = '') {
      if (speech.current !== recognition) return
      speech.current = null
      setMic('off')
      setError(message)
      finishVoiceTurn.current(transcript.join(' '))
    }
    recognition.onspeechstart = () => {
      if (speech.current === recognition) setMode('正在听')
    }
    recognition.onresult = event => {
      if (speech.current !== recognition) return
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript[i] = event.results[i][0].transcript
      }
    }
    recognition.onerror = event => {
      finish(event.error === 'not-allowed' ? '请在浏览器中允许麦克风权限，再重新开麦。'
        : event.error === 'no-speech' ? '' : '语音连接中断，请重新开麦。')
    }
    recognition.onend = () => finish()
    try {
      speech.current = recognition
      recognition.start()
      stopAudio()
      setMic('on')
      setMode('正在听')
      setError('')
    } catch {
      speech.current = null
      setError('无法启动语音识别，请重新开麦。')
    }
  }

  function markStep() {
    save(current => ({ ...current, marked: [...new Set([...current.marked, index])] }))
  }

  const quiz = !lesson && review === null && progress.phase !== 'lesson'
  const canTeach = data.courses.some(course => course.id === courseId && course.units.includes(lesson ? unit : '顶点与对称轴'))

  useEffect(() => {
    const board = boardRef.current
    const line = board?.querySelector('.vertex-current-line')
    if (!board || !line) return
    const availableBottom = board.getBoundingClientRect().bottom - 82
    const overflow = line.getBoundingClientRect().bottom - availableBottom
    if (overflow > 0) board.scrollTop += overflow
  }, [guideIndex, written])
  const course = data.courses.find(item => item.id === courseId)
  const lessonGroups = courseId === 'grade-six-maths'
    ? gradeSixChapters.map(group => ({ title: group.title, units: group.units.map(([name]) => name).filter(name => course?.units.includes(name) && gradeSixLessons[name]) })).filter(group => group.units.length)
    : [{ title: '二次函数', units: (course?.units ?? []).filter(name => quadraticLessons[name]) }]

  useEffect(() => {
    if (!quiz && canTeach) readStep()
    // Start on entry and when the sample advances to the next step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, quiz, canTeach])

  if (activity || query.has('unit') || query.has('activity')) {
    if (!lesson || !data.courses.some(course => course.id === courseId && course.units.includes(unit))) {
      return <Link to={directory}>返回章节目录</Link>
    }
  } else if (!data.courses.some(course => course.id === 'maths' && course.units.includes('顶点与对称轴'))) return <Link to="/courses">返回课程</Link>
  return <div className="resource-page vertex-page">
    <header className="vertex-header">
      <Link to={returnPath}>← {query.get('tab') === 'knowledge' ? '返回知识点目录' : '返回章节目录'}</Link>
      <h1>{lesson ? unit + ' · ' + activity?.label : quiz ? '顶点与对称轴 · 随堂自测' : '顶点与对称轴'}</h1>
      {!lesson && !quiz && <p>{index + 1} / {steps.length} · {step.title}</p>}
    </header>
    <div className="vertex-classroom">
      <aside className="vertex-directory">
        <details open={directoryOpen} onToggle={event => setDirectoryOpen(event.currentTarget.open)}>
          <summary>知识点目录 <span>{lesson ? unit : step.title}</span></summary>
          <nav aria-label="课堂知识点">
            {lesson ? lessonGroups.map(group => <div className="vertex-directory-group" key={group.title}>
              <h2>{group.title}</h2>
              {group.units.map(name => <Link key={name}
                to={lessonClassPath(name, activity!.id, query.get('tab') === 'knowledge', courseId)}
                aria-current={name === unit ? 'page' : undefined}
                onClick={() => updateData(previous => ({ ...previous, lastCourseUnits: { ...previous.lastCourseUnits, [courseId]: name } }))}>
                {name}
              </Link>)}
            </div>) : <div className="vertex-directory-group">
              <h2>顶点与对称轴</h2>
              {steps.map((item, itemIndex) => <Link key={item.title}
                to={vertexPath + '?step=' + itemIndex}
                aria-current={!quiz && itemIndex === index ? 'page' : undefined}>{item.title}</Link>)}
            </div>}
          </nav>
        </details>
      </aside>
      <div className="vertex-layout">
      <section ref={boardRef} className={'vertex-board' + (!quiz ? ' vertex-board-voice' : '')} aria-label="课堂板书" tabIndex={0}>
        {quiz ? <form onSubmit={event => {
          event.preventDefault()
          save(current => ({
            ...current, phase: 'done', answers,
            wrong: [...new Set([...current.wrong, ...questions.flatMap((question, i) => answers[i] === 0 ? [] : [question.step])])],
          }))
        }}>
          {questions.map((question, i) => <fieldset key={question.prompt} disabled={result}>
            <legend>{question.prompt}</legend>
            {question.options.map((option, j) => <label className="vertex-option" key={option}>
              <input type="radio" required name={'question-' + i} checked={answers[i] === j} onChange={() => setAnswers(previous => ({ ...previous, [i]: j }))} /> {option}
            </label>)}
            {result && <p>{answers[i] === 0 ? '正确。' : '已加入待复习。'} {question.explanation} <Link to={vertexPath + '?step=' + question.step}>回看讲解</Link></p>}
          </fieldset>)}
          {result ? <Link className="btn primary" to="/courses/maths">返回课程</Link> : <button className="btn primary">提交自测</button>}
        </form> : <div className="vertex-board-body">
          <div className="vertex-board-copy">
          <h2>{step.title}</h2>
          <p className="vertex-formula">{written.split('\n')[0]}</p>
          {lesson && practice ? <form onSubmit={event => {
            event.preventDefault()
            if (practiceAnswer === undefined || graded) return
            setGraded(true)
            setWritten(step.board)
            if (practiceAnswer === lesson.correctIndex) {
              updateData(current => ({
                ...current,
                courses: current.courses.map(course => course.id === courseId && !course.completedUnits?.includes(unit)
                  ? { ...course, completedUnits: [...(course.completedUnits ?? []), unit] } : course),
              }))
            }
            readFeedback(practiceAnswer)
          }}>
            <fieldset disabled={graded} aria-label="请选择答案">
              {lesson.options.map((option, optionIndex) => <label key={option} className="vertex-option">
                <input type="radio" name="lesson-answer" checked={practiceAnswer === optionIndex} onChange={() => setPracticeAnswer(optionIndex)} /> {option}
              </label>)}
            </fieldset>
            {graded ? <>
              <p>{writtenFeedback}</p>
              <button className="btn" type="button" disabled={mic !== 'off'} onClick={() => {
                setGraded(false)
                setPracticeAnswer(undefined)
                setWritten('')
                setWrittenFeedback('')
                readStep(0)
              }}>再做一次</button>
            </> : <button className="btn primary" disabled={mic !== 'off' || practiceAnswer === undefined}>提交答案</button>}
          </form> : boardLines.slice(1).map((line, index) =>
            <p key={index} className={guideLines && index === guideIndex ? 'vertex-current-line' : undefined}>{line}</p>)}
          </div>
          <div className="vertex-board-visual">
          {lesson?.figure && plotProgress > 0 && <GradeSixFigure key={unit + ':' + activity + ':' + graded} kind={lesson.figure}
            progress={Math.min(1, plotProgress)} running={mic === 'off' && mode !== '老师回答中' && mode !== '老师引导中'} />}
          <ClassroomPlot unit={unit} activity={activity?.id} step={index} progress={plotProgress}
            running={mic === 'off' && (mode === '老师讲解中' || mode === '已暂停' || mode === '请阅读字幕')} />
          </div>
        </div>}
      </section>
      {!quiz && <div className="vertex-voice">
        <span className="vertex-voice-status" role="status">{mode}</span>
        <button type="button" className="vertex-mic" aria-label="课堂麦克风"
          aria-pressed={mic !== 'off'} disabled={mic === 'closing'} onClick={toggleMic}>
          {mic === 'off' ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          {mic === 'off' ? '开启麦克风' : mic === 'closing' ? '处理中' : '关闭麦克风'}
        </button>
      </div>}
      </div>
    </div>
    {!quiz && <>
      {!lesson && <div className="resource-actions vertex-controls">
        {!lesson && <button className="btn" onClick={markStep} disabled={progress.marked.includes(index)}>{progress.marked.includes(index) ? '已加入待复习' : '标记这一步'}</button>}
        {!lesson && review === null && <button className="btn" onClick={() => {
          stopAudio()
          if (speech.current) {
            const recognition = speech.current
            speech.current = null
            recognition.abort()
            setMic('off')
          }
          setMode('已暂停')
          setWritten('')
          lessonSentence.current = 0
          save(current => index === steps.length - 1 ? { ...current, phase: 'quiz' } : { ...current, step: index + 1, sentence: 0 })
        }}>{index === steps.length - 1 ? '开始自测' : '下一步'}</button>}
        {!lesson && review !== null && <Link className="btn" to="/courses/maths" onClick={() => save(current => ({
          ...current, marked: current.marked.filter(item => item !== index), wrong: current.wrong.filter(item => item !== index),
        }))}>完成这条复习</Link>}
      </div>}
      {error && <p role="alert">{error}</p>}
    </>}
  </div>
}

export function VertexContinue() {
  const progress = useData().vertexClass
  return <section className="study-resume" aria-label="继续学习">
    <div><strong>{progress?.phase === 'done' ? '样课已完成' : '继续学习'}</strong>
      <span>顶点与对称轴{progress?.phase === 'lesson' ? ' · ' + steps[progress.step].title : ''}</span></div>
    <Link className="btn primary" to={vertexPath}>
      {progress?.phase === 'done' ? '查看自测结果' : progress?.phase === 'quiz' ? '完成随堂自测' : progress ? '继续上课' : '开始样课'}
    </Link>
  </section>
}

export function VertexReview() {
  const progress = useData().vertexClass
  const review = [...new Set([...(progress?.marked ?? []), ...(progress?.wrong ?? [])])]
  if (!review.length) return null
  return <section className="card resource-card-pad study-review">
      <h2>待复习</h2>
      {review.map(index => <Link className="resource-list-row" key={index} to={vertexPath + '?step=' + index}>
        <span className="resource-list-text"><strong>{steps[index].title}</strong><small>{steps[index].board}</small></span>
        <span>{progress?.wrong.includes(index) ? '自测错题' : '课堂标记'} →</span>
      </Link>)}
  </section>
}

export function VertexMockTest() {
  const [answer, setAnswer] = useState<number>()
  const [submitted, setSubmitted] = useState(false)
  const options = ['顶点 (2, 3)，对称轴 x = 2', '顶点 (−2, 3)，对称轴 x = −2', '顶点 (−2, −3)，对称轴 x = −2']
  return <form className="card resource-card-pad" onSubmit={event => {
    event.preventDefault()
    if (answer === undefined) return
    if (answer !== 1) save(current => ({ ...current, wrong: [...new Set([...current.wrong, 1])] }))
    setSubmitted(true)
  }}>
    <h2>二次函数样卷</h2>
    <fieldset disabled={submitted}>
      <legend>y = −(x + 2)² + 3 的顶点与对称轴是什么？</legend>
      {options.map((option, index) => <label className="vertex-option" key={option}>
        <input type="radio" name="vertex-mock" required onChange={() => setAnswer(index)} /> {option}
      </label>)}
    </fieldset>
    {submitted ? <p>{answer === 1 ? '正确。' : '已加入待复习。'} 令 x + 2 = 0，得到 x = −2，代入后 y = 3。 <Link to={vertexPath + '?step=1'}>查看对应讲解</Link></p> : <button className="btn primary">交卷</button>}
  </form>
}
