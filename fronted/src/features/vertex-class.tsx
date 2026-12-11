import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CourseChallenge } from './course-activity'
import { recordCoursePractice, setCourseReviewItems, todayKey, updateData, useData, withCoursePractice, withCourseReviewItems } from '../core/store'
import type { Data } from '../core/store'
import { lessonActivities, quadraticLessons } from './course-lessons'
import type { LessonActivity } from './course-lessons'
import { gradeSixLessons } from './grade-six-lessons'
import { gradeSixChapters } from './grade-six-maths'
import { GradeSixFigure } from './grade-six-figure'
import { ClassroomPlot } from './classroom-plot'
import { classroomGuidance } from './classroom-guidance'
import { CircleAreaClass } from './circle-area-class'
import { getKetVoiceLesson, ketVoiceLessons } from './ket-voice-lessons'
import { isKetCourse, ketOutlines } from './ket-outline'
import { ClassroomDirectory } from './classroom-directory'
import { addLearningEvidence, knowledgeEvidence, knowledgeStatus, scheduleKnowledgeReview } from '../core/learning-memory'
import { ketTenseKnowledge } from './ket-learning-memory'
import './vertex-class.css'

export const vertexPath = '/courses/maths/lessons/vertex'
export function lessonClassPath(unit: string, activity: LessonActivity, knowledge: boolean, courseId = "maths", filters?: URLSearchParams) {
  const query = new URLSearchParams({ unit, activity, tab: knowledge ? 'knowledge' : 'path', course: courseId })
  for (const key of ['profile', 'subject', 'grade', 'book']) {
    const value = filters?.get(key)
    if (value != null) query.set(key, value)
  }
  return vertexPath + '?' + query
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
  onspeechend: (() => void) | null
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
  const ketLevel = query.get('ket')
  const ketCourse = data.courses.find(course => course.id === query.get('course') && isKetCourse(course.title))
  const ketUnit = query.get('unit')
  const ketOutline = (ketLevel === 'A1' || ketLevel === 'A2') && ketOutlines[ketLevel].find((_, index) => String(index + 1) === ketUnit)
  const hasKetCourse = Boolean(ketCourse)
  const ket = useMemo(() => hasKetCourse && (ketLevel === 'A1' || ketLevel === 'A2') && (ketUnit === null || ketOutline)
    ? getKetVoiceLesson(ketLevel, ketUnit, ketOutline ? ketOutline[0] + ' · ' + ketOutline[1] : '') : undefined,
  [hasKetCourse, ketLevel, ketUnit, ketOutline])
  const requestedStep = Number(query.get('stepIndex'))
  const [ketIndex, setKetIndex] = useState(Number.isInteger(requestedStep) && requestedStep >= 0 && requestedStep < (ket?.steps.length ?? 0) ? requestedStep : 0)
  const [ketBoardText, setKetBoardText] = useState('')
  const ketSentence = useRef(0)
  const [ketFinished, setKetFinished] = useState(false)
  const [readingKet, setReadingKet] = useState(false)
  const [ketAnswer, setKetAnswer] = useState('')
  const [transferAnswer, setTransferAnswer] = useState<boolean>()
  const [ketReply, setKetReply] = useState('')
  const [askingTutor, setAskingTutor] = useState(false)
  const tutorRequest = useRef<AbortController | null>(null)
  const ketSteps = ket && (query.get('review') === '1' ? ket.reviewSteps : ket.steps)
  const ketStep = ketSteps?.[ketIndex]
  const ketUsedHint = useRef(false)
  const ketActivity = query.get('activity')
  const ketReviewing = query.get('review') === '1'
  const ketTeaching = ketActivity === 'explain' || ketActivity === 'example'
  const ketTeachingText = ketStep && (ketActivity === 'explain'
    ? ketStep.feedback.replace(/^Good\. /, '')
    : ketStep.prompt + ' ' + ketStep.pattern.split(' / ')[0])
  const ketIntroduced = useRef(false)
  const unit = query.get('unit') ?? ''
  const courseId = query.get('course') === 'grade-six-maths' ? 'grade-six-maths' : 'maths'
  const activity = lessonActivities.find(item => item.id === query.get('activity'))
  const lesson = activity ? (courseId === 'grade-six-maths' ? gradeSixLessons[unit] : quadraticLessons[unit]) : undefined
  const returnQuery = new URLSearchParams({
    tab: query.get('tab') === 'knowledge' ? 'knowledge' : 'path', unit,
  })
  for (const key of ['profile', 'subject', 'grade', 'book']) {
    const value = query.get(key)
    if (value !== null) returnQuery.set(key, value)
  }
  const returnPath = ket && ketCourse && ketLevel ? '/courses/' + encodeURIComponent(ketCourse.id) + '?' + new URLSearchParams({ level: ketLevel, unit: ket.unit, grade: query.get('grade') ?? '', tab: returnQuery.get('tab') ?? 'path' }) : lesson ? '/courses/' + courseId + '?' + returnQuery : directory
  const practice = activity?.id === 'practice'
  const adaptive = courseId === 'grade-six-maths' && unit === '圆的面积' && practice
  const adaptiveVoice = useRef<(text: string) => void>(() => {})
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
  const [graded, setGraded] = useState(false)
  const [mode, setMode] = useState('已暂停')
  const [mic, setMic] = useState<'off' | 'on' | 'closing'>('off')
  const [error, setError] = useState('')
  const [playbackError, setPlaybackError] = useState('')
  const [draftAnswers, setAnswers] = useState<Record<number, number>>({})
  const answers = progress.answers ?? draftAnswers
  const result = Boolean(progress.answers)
  const speech = useRef<Recognition | null>(null)
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const autoplayBlocked = useRef(false)
  const revealTimer = useRef<number | undefined>(undefined)
  const speechStartTimer = useRef<number | undefined>(undefined)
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
  const stopRecognition = useRef<(() => void) | null>(null)
  const [heard, setHeard] = useState('')

  const stopReveal = useCallback(() => {
    window.clearInterval(revealTimer.current)
    revealTimer.current = undefined
  }, [])

  const stopAudio = useCallback(() => {
    stopReveal()
    window.clearTimeout(speechStartTimer.current)
    utterance.current = null
    window.speechSynthesis?.cancel()
  }, [stopReveal])

  useEffect(() => () => {
    tutorRequest.current?.abort()
    tutorRequest.current = null
    if (speech.current) {
      const recognition = speech.current
      speech.current = null
      recognition.abort()
    }
    stopAudio()
  }, [stopAudio])

  function speak(text: string, status: string, onComplete?: () => void, reveal?: (length: number) => void, onUnavailable?: () => void) {
    stopAudio()
    const synthesis = window.speechSynthesis
    if (ket) setPlaybackError('')
    if (!synthesis || !window.SpeechSynthesisUtterance) {
      setMode('请阅读字幕')
      if (ket) setPlaybackError('当前浏览器不支持语音播放。')
      onUnavailable?.()
      return
    }
    const next = new SpeechSynthesisUtterance(text)
    autoplayBlocked.current = false
    next.lang = ket && !/\p{Script=Han}/u.test(text) ? 'en-GB' : 'zh-CN'
    if (next.lang === 'en-GB') {
      const englishVoices = synthesis.getVoices().filter(voice => /^en(?:-|$)/i.test(voice.lang))
      const voice = englishVoices.find(voice => voice.localService && voice.lang.toLowerCase() === 'en-gb')
        ?? englishVoices.find(voice => voice.localService)
        ?? englishVoices.find(voice => voice.lang.toLowerCase() === 'en-gb')
        ?? englishVoices[0]
      if (voice) {
        next.voice = voice
        next.lang = voice.lang
      }
    }
    utterance.current = next
    setMode(status)
    next.onstart = () => window.clearTimeout(speechStartTimer.current)
    if (reveal) {
      let visible = 0
      const advance = (length: number) => {
        if (utterance.current !== next || length <= visible) return
        visible = length
        reveal(visible)
      }
      next.onstart = () => {
        if (utterance.current !== next) return
        window.clearTimeout(speechStartTimer.current)
        advance(1)
        // Some system voices never report word boundaries.
        revealTimer.current = window.setInterval(() => advance(Math.min(text.length - 1, visible + 1)), 230)
      }
      next.onboundary = event => {
        if (utterance.current !== next) return
        window.clearTimeout(speechStartTimer.current)
        stopReveal()
        advance(Math.min(text.length, event.charIndex + Math.max(1, event.charLength || 0)))
      }
    }
    next.onend = () => {
      if (utterance.current !== next) return
      window.clearTimeout(speechStartTimer.current)
      stopReveal()
      reveal?.(text.length)
      utterance.current = null
      setMode('已暂停')
      onComplete?.()
    }
    next.onerror = event => {
      if (utterance.current !== next) return
      window.clearTimeout(speechStartTimer.current)
      stopReveal()
      utterance.current = null
      autoplayBlocked.current = event.error === 'not-allowed'
      setMode('请阅读字幕')
      if (ket) {
        setPlaybackError(event.error === 'not-allowed' ? '浏览器拦截了自动播放，点击右下角开启课堂声音。'
          : /^(language-unavailable|voice-unavailable|synthesis-unavailable)$/.test(event.error)
            ? '浏览器无法使用英语语音，请检查系统是否已安装英语语音后重试。'
            : '老师语音播放失败，请重试。')
      }
      onUnavailable?.()
    }
    if (ket) {
      speechStartTimer.current = window.setTimeout(() => {
        if (utterance.current !== next) return
        stopAudio()
        autoplayBlocked.current = true
        setPlaybackError('老师语音没有开始，点击右下角开启课堂声音。')
        setMode('等待开启声音')
        onUnavailable?.()
      }, 3000)
    }
    synthesis.resume()
    synthesis.speak(next)
  }

  function playKetStep(index: number, sentence = 0) {
    const current = ketSteps?.[index]
    if (!current) {
      finishKetTeaching(index - 1)
      return
    }
    saveKetProgress(index, false)
    setKetIndex(index)
    const text = ketActivity === 'explain' ? current.feedback.replace(/^Good\. /, '')
      : ketActivity === 'example' ? current.prompt + ' ' + current.pattern.split(' / ')[0]
      : current.prompt
    const parts = ketTeaching ? text.match(/[^.!?]+[.!?]*\s*/g) ?? [text] : [text]
    const prefix = parts.slice(0, sentence).join('')
    const segment = parts[sentence] ?? text
    ketSentence.current = sentence
    if (ketTeaching) setKetBoardText(prefix)
    speak(segment, ketTeaching ? '老师讲解中' : '老师提问中', () => {
      if (ketTeaching) {
        if (sentence + 1 < parts.length) playKetStep(index, sentence + 1)
        else playKetStep(index + 1)
      }
      else setMode('等待作答')
    }, ketTeaching ? length => setKetBoardText(prefix + segment.slice(0, length)) : undefined,
    ketTeaching ? () => setKetBoardText(text) : undefined)
  }

  function finishKetTeaching(index = ketIndex) {
    saveKetProgress(index, true)
    setKetFinished(true)
    setMode('播放结束')
  }

  function readKetStep() {
    stopAudio()
    if (!readingKet) {
      setPlaybackError('')
      setReadingKet(true)
      setMode('阅读中')
    } else if (ketSteps?.[ketIndex + 1]) {
      saveKetProgress(ketIndex + 1, false)
      setKetIndex(ketIndex + 1)
    } else finishKetTeaching()
  }

  function saveKetProgress(index: number, finished: boolean) {
    updateData(previous => withKetProgress(previous, index, finished))
  }

  function withKetProgress(previous: Data, index: number, finished: boolean): Data {
    if (!ket || !ketCourse || ketReviewing) return previous
    const key = ketCourse.id + ':ket:' + ketLevel
    const activity = ketActivity === 'explain' || ketActivity === 'example' ? ketActivity : 'practice'
    const completed = previous.ketCompletedUnits?.[key] ?? []
    return {
      ...previous,
      ketClassProgress: { ...previous.ketClassProgress, [key]: { unit: ket.unit, activity, index, finished } },
      lastCourseUnits: { ...previous.lastCourseUnits, [key]: ket.unit },
      ketCompletedUnits: finished && activity === 'practice' && !completed.includes(ket.unit)
        ? { ...previous.ketCompletedUnits, [key]: [...completed, ket.unit] } : previous.ketCompletedUnits,
    }
  }

  function answerKetPractice(text: string, readAloud = true) {
    if (!ketStep || !ket || !ketCourse || !ketLevel) return
    const correct = ketStep.accepts.test(text)
    const next = correct ? ketSteps?.[ketIndex + 1] : undefined
    if (!correct) ketUsedHint.current = true
    if (ketLevel === 'A2' && ket.unit === '2' && ketIndex === 1) {
      addLearningEvidence([{ courseId: ketCourse.id, level: 'A2', knowledge: ketTenseKnowledge, source: ketReviewing ? 'review' : 'practice', question: ketStep.prompt, correct }])
      if (!correct) scheduleKnowledgeReview(ketCourse.id, 'A2', query.get('grade') ?? '', ketTenseKnowledge, false)
    }
    const reply = correct ? ketStep.feedback + (next ? ' ' + next.prompt : ' You have finished the practice.')
      : 'Try an answer using this pattern. ' + ketStep.pattern
    if (correct) {
      setKetIndex(ketIndex + 1)
      if (next) saveKetProgress(ketIndex + 1, false)
      else {
        const id = 'ket:' + ketLevel + ':' + ket.unit
        const previous = ketCourse.reviewItems?.find(item => item.id === id)
        const interval = ketReviewing && !ketUsedHint.current ? Math.min(14, Math.max(3, (previous?.interval ?? 1) * 2)) : 1
        const due = new Date()
        due.setDate(due.getDate() + interval)
        updateData(data => withCoursePractice(withCourseReviewItems(withKetProgress(data, ketIndex, true), ketCourse.id, [{
          id, title: 'Unit ' + ket.unit + ' · ' + ket.title, href: returnPath, dueDate: todayKey(due), interval, usedHint: ketUsedHint.current,
        }]), ketCourse.id))
      }
    }
    setKetReply(reply)
    const feedbackDone = () => setMode(correct && !next ? '练习完成' : '等待作答')
    if (readAloud) speak(reply, '老师回答中', feedbackDone, undefined, feedbackDone)
    else {
      stopAudio()
      setPlaybackError('')
      feedbackDone()
    }
  }

  function playKetOpening() {
    if (!ket || !ketStep) return
    saveKetProgress(ketIndex, false)
    if (ketIntroduced.current) {
      playKetStep(ketIndex)
      return
    }
    const evidence = ketCourse && ketLevel === 'A2' && ket.unit === '2' ? knowledgeEvidence(data, ketCourse.id, ketLevel, ketTenseKnowledge) : []
    const reminder = evidence.length >= 2 && knowledgeStatus(evidence) === '建议巩固' ? ' We will also revisit the difference between habits and actions happening now.' : ''
    speak("Hello! I'm Mia. Today we're learning about " + ket.title.split(' · ')[0] + '.' + reminder + " Let's get started.", '老师开场中', () => {
      ketIntroduced.current = true
      playKetStep(ketIndex)
    })
  }

  function resumeKetLesson() {
    if (ketFinished) { setMode('播放结束'); return }
    if (!ketIntroduced.current) playKetOpening()
    else if (ketTeaching) playKetStep(ketIndex, ketSentence.current)
    else setMode('等待作答')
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
    if (/^((请|老师)[，, ]*)?(继续(讲|上课)?|接着讲)[。！! ]*$/.test(question)) {
      readStep()
      return
    }
    if (lesson) {
      let answer = '我听到了。你是卡在题目条件、公式的用法，还是这一步的计算？可以说一下你已经想到哪一步。'
      if (unit === '圆的面积') {
        if (/换.{0,4}例|举例/.test(question)) {
          answer = '想象一个直径十厘米的圆形纸片。从圆心到纸边有多远？先找到那段距离，再想想面积公式需要什么。'
        } else if (/直径|半径|除以.?二/.test(question)) {
          answer = '直径是从圆的一边穿过圆心到另一边。把它在圆心处分成两段，每段就是一条半径。比如直径十厘米，半径是多少？'
        } else if (/平方|公式|圆周率/.test(question)) {
          answer = '平方表示把半径乘自己。半径五厘米时，先算五乘五，再乘圆周率。你可以试着说说面积应该用什么单位。'
        }
      }
      speak(answer, '老师回答中', afterAnswer, undefined, afterAnswer)
      return
    }
    const mark = /^(?:请(?:帮我)?|帮我)?[，, ]*(?:把这一步)?[，, ]*(?:先)?(?:标记|记下|记一下)/.test(question)
    if (mark) markStep()
    let answer = '你指的是板书里的哪一项？可以问括号里的符号、顶点坐标或对称轴。'
    if (mark) answer = '已把这一步加入待复习。'
    else if (/换.{0,4}例|举例/.test(question)) answer = '试试 y 等于 x 加四的平方再加七。先想什么数加四等于零。答案是负四，所以顶点是负四、七。'
    else if (/负二|负2|变号|加二|加2|符号/.test(question) && index === 1) answer = '看板书里的 x 加二。顶点处平方项要等于零，所以 x 加二等于零，两边减二得到 x 等于负二。'
    else if (/对称轴/.test(question)) answer = '先找让括号等于零的 x。抛物线左右对称，经过顶点的竖线就是对称轴。'
    else if (/顶点|平方/.test(question)) answer = '想想平方项最小能到多少。当它等于零时，括号外剩下的常数就是顶点的纵坐标。'
    speak(answer, '老师回答中', afterAnswer, undefined, afterAnswer)
  }

  useEffect(() => {
    finishVoiceTurn.current = text => {
      if (ket) {
        setMode('等待作答')
        if (!ketStep) return
        if (!text.trim()) {
          resumeKetLesson()
          return
        }
        const repeat = /\b(repeat|again|pardon)\b/i.test(text)
        const help = /\b(help|example|hint|what does|how do)\b/i.test(text)
        const question = /^(?:mia[ ,]+)?(?:why|how|what|when|where|who|could you|can you|does|is it|do i|should i)\b|[?？]/i.test(text)
        if (ketTeaching || !ketIntroduced.current || repeat || help || question) {
          const resume = resumeKetLesson
          if (repeat) {
            setKetReply(ketStep.prompt)
            speak(ketStep.prompt, '老师回答中', resume, undefined, resume)
            return
          }
          async function answerQuestion() {
            const token = sessionStorage.getItem('ailo.collaboration.token')
            const request = new AbortController()
            tutorRequest.current = request
            setAskingTutor(true)
            setMode('老师正在思考')
            try {
              if (!token) throw new Error('登录学生账号后可以使用 AI 问答。')
              const response = await fetch('/api/v1/classroom/question', {
                method: 'POST', signal: request.signal,
                headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: JSON.stringify({ question: text.slice(0, 800), context: [ketLevel, ket?.title, ketTeaching ? 'Teaching' : 'Live exercise', ketStep?.prompt, ketStep?.feedback, ketTeaching ? ketStep?.pattern : ''].join('\n') }),
              })
              if (response.status === 503) throw new Error('课堂 AI 服务尚未配置。')
              if (response.status === 429) throw new Error('提问太快，请稍后重试。')
              if (!response.ok) throw new Error('暂时无法获取 AI 回答，请稍后重试。')
              const { answer } = await response.json()
              if (request.signal.aborted) return
              setKetReply(answer)
              speak(answer, '老师回答中', resume, undefined, resume)
            } catch (reason) {
              if (request.signal.aborted) return
              setKetReply('')
              setError(reason instanceof TypeError ? '语音问答连接中断，请稍后重试。' : (reason as Error).message)
              resume()
            } finally {
              if (tutorRequest.current === request) {
                tutorRequest.current = null
                setAskingTutor(false)
              }
            }
          }
          if (!ketTeaching) ketUsedHint.current = true
          void answerQuestion()
          return
        }
        answerKetPractice(text)
        return
      }
      if (adaptive) {
        setMode('等待作答')
        if (text.trim()) adaptiveVoice.current(text)
        return
      }
      if (text.trim()) ask(text, resumeLesson)
      else resumeLesson()
    }
  })

  function toggleMic() {
    if (ket && autoplayBlocked.current) {
      if (ketIntroduced.current && ketTeaching) playKetStep(ketIndex, ketSentence.current)
      else playKetOpening()
      return
    }
    if (speech.current) {
      stopRecognition.current?.()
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
    const previousSegments: string[] = []
    recognition.lang = ket ? 'en-GB' : 'zh-CN'
    recognition.continuous = true
    let closingTimer: number | undefined
    let silenceTimer: number | undefined
    function finish(message = '') {
      if (speech.current !== recognition) return
      window.clearTimeout(closingTimer)
      window.clearTimeout(silenceTimer)
      speech.current = null
      stopRecognition.current = null
      setMic('off')
      const text = [...previousSegments, ...transcript].join(' ').trim()
      setHeard(text)
      setError(message || (text ? '' : '没有听清，请重新开麦再说一遍。'))
      if (message && !text) {
        if (ket) resumeKetLesson()
        else setMode('语音不可用')
      }
      else finishVoiceTurn.current(text)
    }
    stopRecognition.current = () => {
      if (closingTimer !== undefined) return
      window.clearTimeout(silenceTimer)
      setMic('closing')
      setMode('正在处理语音')
      closingTimer = window.setTimeout(() => {
        if (speech.current !== recognition) return
        finish()
        recognition.abort()
      }, 1800)
      try { recognition.stop() } catch { finish() }
    }
    recognition.onspeechstart = () => {
      window.clearTimeout(silenceTimer)
      if (speech.current === recognition) setMode('正在听')
    }
    recognition.onspeechend = () => {
      if (!ket || speech.current !== recognition || closingTimer !== undefined) return
      window.clearTimeout(silenceTimer)
      silenceTimer = window.setTimeout(() => {
        if (speech.current === recognition) stopRecognition.current?.()
      }, 2200)
    }
    recognition.onresult = event => {
      if (speech.current !== recognition) return
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript[i] = event.results[i][0].transcript
      }
      setHeard([...previousSegments, ...transcript].join(' ').trim())
    }
    recognition.onerror = event => {
      if (event.error === 'no-speech' && closingTimer === undefined) return
      finish(event.error === 'not-allowed' ? '请在浏览器中允许麦克风权限，再重新开麦。'
        : event.error === 'no-speech' ? '' : '语音连接中断，请重新开麦。')
    }
    recognition.onend = () => {
      if (speech.current !== recognition) return
      if (closingTimer !== undefined) { finish(); return }
      previousSegments.push(...transcript)
      transcript.length = 0
      try { recognition.start() } catch { finish('语音连接中断，请重新开麦。') }
    }
    try {
      speech.current = recognition
      recognition.start()
      stopAudio()
      setMic('on')
      setMode('正在听')
      setError('')
      setHeard('')
    } catch {
      speech.current = null
      stopRecognition.current = null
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
    if (!ket && !quiz && canTeach && !adaptive) readStep()
    // Start on entry and when the sample advances to the next step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, quiz, canTeach, adaptive, ket])

  useEffect(() => {
    if (ket) playKetOpening()
    // Play the opening once for each classroom session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ket])

  if (query.has('ket') && !ket) return <Link to="/courses">返回课程</Link>
  if (!ket && (activity || query.has('unit') || query.has('activity'))) {
    if (!lesson || !data.courses.some(course => course.id === courseId && course.units.includes(unit))) {
      return <Link to={directory}>返回章节目录</Link>
    }
  } else if (!ket && !data.courses.some(course => course.id === 'maths' && course.units.includes('顶点与对称轴'))) return <Link to="/courses">返回课程</Link>
  if (ket && ketCourse && (ketLevel === 'A1' || ketLevel === 'A2')) {
    const courseHref = '/courses/' + encodeURIComponent(ketCourse.id)
    const grade = query.get('grade') ?? ''
    const nextTeaching = new URLSearchParams(query)
    nextTeaching.delete('stepIndex')
    nextTeaching.set('activity', ketActivity === 'explain' ? 'example' : 'practice')
    const canTakeMock = ket.unit === ketVoiceLessons[ketLevel].unit
    return <div className="resource-page vertex-page">
    <header className="vertex-header"><Link to={returnPath}>← 返回 KET 单元目录</Link><h1>{ketLevel} · {ket.title}</h1></header>
    <div className="vertex-classroom">
      <ClassroomDirectory current={ketLevel + ':' + ket.unit} groups={(['A1', 'A2'] as const).map(level => ({
        title: level + ' · 语言知识点',
        items: ketOutlines[level].map(([name, , topic], index) => {
          const unitId = String(index + 1)
          const next = new URLSearchParams(query)
          next.set('ket', level)
          next.set('unit', unitId)
          next.delete('review')
          next.delete('stepIndex')
          return {
            id: level + ':' + unitId,
            label: topic + ' · ' + name,
            href: vertexPath + '?' + next,
          }
        }),
      }))} />
    <div className="vertex-layout">
      <section className="vertex-board vertex-board-voice" aria-label="课堂板书">
        <h2>{ketStep ? (query.get('review') === '1' ? '口语复习' : ketActivity === 'explain' ? '知识讲解' : ketActivity === 'example' ? '对话示范' : '随堂练习') + ' · ' + (ketIndex + 1) + ' / ' + (ketSteps?.length ?? 0) : '练习完成'}</h2>
        {(data.profile.school || data.profile.grade) && <small className="muted">当前学习档案：{[data.profile.school, data.profile.grade].filter(Boolean).join(' · ')}</small>}
        {ketLevel === 'A2' && ket.unit === '2' && knowledgeStatus(knowledgeEvidence(data, ketCourse.id, 'A2', ketTenseKnowledge)) === '建议巩固' && <p>学习提示：上次练习中，时态知识点建议巩固。</p>}
        {ketStep && <>
          <p lang="en">{ketTeaching ? (playbackError || readingKet ? ketTeachingText : ketBoardText) : ketStep.prompt}</p>
        </>}
        {heard && <p>听到「{heard}」</p>}
        {ketReply && <p lang="en" aria-live="polite">{ketReply}</p>}
        {error && <p role="alert">{error}</p>}
        {playbackError && <p role="status">{playbackError}</p>}
        {ketFinished && ketActivity === 'explain' && ketLevel === 'A2' && ket.unit === '2' && <div aria-label="课后变式题">
          <p lang="en">Leo usually walks to school. Look! He ___ his bike now.</p>
          {transferAnswer === undefined ? ['rides', 'is riding'].map((choice, index) => <button key={choice} type="button" className="btn" onClick={() => {
            const correct = index === 1
            setTransferAnswer(correct)
            addLearningEvidence([{ courseId: ketCourse.id, level: 'A2', knowledge: ketTenseKnowledge, source: 'practice', question: 'Look! He ___ his bike now.', correct }])
            if (!correct) scheduleKnowledgeReview(ketCourse.id, 'A2', query.get('grade') ?? '', ketTenseKnowledge, false)
            else recordCoursePractice(ketCourse.id)
          }}>{choice}</button>) : <p role="status">{transferAnswer ? '答对了。' : '答错了，已安排明天复习。'}Look 和 now 表示动作正在发生，所以用 is riding。</p>}
        </div>}
        {ketStep && ketTeaching && !ketFinished && <button className="btn" type="button" onClick={readKetStep}>
          {!readingKet ? '改用文字阅读' : ketSteps?.[ketIndex + 1] ? '阅读下一步' : '完成阅读'}
        </button>}
        {ketStep && !ketTeaching && <>
          <p className="muted">可以开麦或输入英语作答。说 “Can you repeat?” 可请老师重说。</p>
          <form className="resource-form" onSubmit={event => {
            event.preventDefault()
            const answer = ketAnswer.trim()
            if (!answer) return
            setError('')
            setKetAnswer('')
            answerKetPractice(answer, false)
          }}>
            <label>输入英语答案<input value={ketAnswer} maxLength={800} onChange={event => setKetAnswer(event.target.value)} /></label>
            <div className="resource-actions"><button className="btn" disabled={!ketAnswer.trim() || mic !== 'off' || askingTutor}>提交文字答案</button></div>
          </form>
        </>}
        <div className="resource-actions">
          {ketTeaching && ketFinished && <Link className="btn primary" to={'?' + nextTeaching.toString()}>
            {ketActivity === 'explain' ? '进入对话示范' : '进入随堂练习'}
          </Link>}
          {!ketStep && (ketReviewing
            ? <Link className="btn primary" to={courseHref + '?' + new URLSearchParams({ level: ketLevel, grade, tab: 'review' })}>返回待复习</Link>
            : canTakeMock
              ? <Link className="btn primary" to={courseHref + '?' + new URLSearchParams({ level: ketLevel, grade, tab: 'mock' })}>进入单元小测</Link>
              : <Link className="btn primary" to={returnPath}>返回单元</Link>)}
        </div>
      </section>
      {ketStep && !readingKet && !ketFinished && <div className="vertex-voice">
        <span className="vertex-voice-status" role="status">{mode}</span>
        <button type="button" className="vertex-mic" aria-label="课堂麦克风" aria-pressed={mic !== 'off'} disabled={mic === 'closing' || askingTutor} onClick={toggleMic}>
          {mic === 'off' ? <MicOff size={18} /> : <Mic size={18} />}
          {mic === 'off' ? autoplayBlocked.current ? '开启课堂声音' : '开启麦克风' : mic === 'closing' ? '处理中' : '说完了'}
        </button>
      </div>}
    </div>
    </div>
  </div>
  }
  return <div className="resource-page vertex-page">
    <header className="vertex-header">
      <Link to={returnPath}>← {query.get('tab') === 'knowledge' ? '返回知识点目录' : '返回章节目录'}</Link>
      <h1>{lesson ? unit + ' · ' + activity?.label : quiz ? '顶点与对称轴 · 随堂自测' : '顶点与对称轴'}</h1>
      {!lesson && !quiz && <p>{index + 1} / {steps.length} · {step.title}</p>}
    </header>
    <div className="vertex-classroom">
      <ClassroomDirectory current={lesson ? unit : quiz ? undefined : String(index)} groups={lesson
        ? lessonGroups.map(group => ({
          title: group.title,
          items: group.units.map(name => ({
            id: name,
            label: name,
            href: lessonClassPath(name, activity!.id, query.get('tab') === 'knowledge', courseId, query),
            onSelect: () => updateData(previous => ({ ...previous, lastCourseUnits: { ...previous.lastCourseUnits, [courseId]: name } })),
          })),
        }))
        : [{ title: '顶点与对称轴', items: steps.map((item, itemIndex) => ({
          id: String(itemIndex), label: item.title, href: vertexPath + '?step=' + itemIndex,
        })) }]} />
      <div className="vertex-layout">
      <section ref={boardRef} className={'vertex-board' + (!quiz ? ' vertex-board-voice' : '')} aria-label="课堂板书" tabIndex={0}>
        {adaptive ? <CircleAreaClass courseId={courseId} reviewing={query.has('review')}
          reviewHref={lessonClassPath(unit, 'practice', false, courseId, query) + '&review=1'}
          listening={mic !== 'off'} voice={adaptiveVoice}
          speak={line => speak(line, '老师讲解中', () => setMode('等待作答'), undefined, () => setMode('等待作答'))}
        /> : quiz ? <form onSubmit={event => {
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
            recordCoursePractice(courseId)
            setWritten(step.board)
            const reviewId = 'lesson:' + unit
            if (practiceAnswer === lesson.correctIndex) {
              setCourseReviewItems(courseId, [], [reviewId])
            } else {
              setCourseReviewItems(courseId, [{ id: reviewId, title: unit, href: lessonClassPath(unit, 'practice', false, courseId) }])
            }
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
        <span className="vertex-voice-status" role="status">{mode}{heard && <small title={heard}> · 听到「{heard.length > 32 ? heard.slice(0, 32) + '…' : heard}」</small>}</span>
        <button type="button" className="vertex-mic" aria-label="课堂麦克风"
          aria-pressed={mic !== 'off'} disabled={mic === 'closing'} onClick={toggleMic}>
          {mic === 'off' ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          {mic === 'off' ? '开启麦克风' : mic === 'closing' ? '处理中' : '说完了'}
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
  const review = vertexReviewSteps(progress)
  return <>
      {review.map(index => <Link className="resource-list-row" key={index} to={vertexPath + '?step=' + index}>
        <span className="resource-list-text"><strong>{steps[index].title}</strong><small>{steps[index].board}</small></span>
        <span>{progress?.wrong.includes(index) ? '自测错题' : '课堂标记'} →</span>
      </Link>)}
  </>
}

export function vertexReviewSteps(progress: Data['vertexClass']) {
  return [...new Set([...(progress?.marked ?? []), ...(progress?.wrong ?? [])])].filter(index => steps[index])
}

export function VertexMockTest() {
  const [answer, setAnswer] = useState<number>()
  const [submitted, setSubmitted] = useState(false)
  const options = ['顶点 (2, 3)，对称轴 x = 2', '顶点 (−2, 3)，对称轴 x = −2', '顶点 (−2, −3)，对称轴 x = −2']
  return <form className="card resource-card-pad" onSubmit={event => {
    event.preventDefault()
    if (answer === undefined) return
    if (answer !== 1) save(current => ({ ...current, wrong: [...new Set([...current.wrong, 1])] }))
    recordCoursePractice('maths')
    setSubmitted(true)
  }}>
    <h2>二次函数样卷</h2>
    <fieldset disabled={submitted}>
      <legend className="mock-test-question" data-result={submitted ? (answer === 1 ? 'correct' : 'incorrect') : undefined}>
        1. y = −(x + 2)² + 3 的顶点与对称轴是什么？
        {submitted && <span className="mock-test-result">{answer === 1 ? '答对' : '答错'}</span>}
      </legend>
      <div className="mock-test-options">
      {options.map((option, index) => <label className="vertex-option" key={option}>
        <input type="radio" name="vertex-mock" required onChange={() => setAnswer(index)} /> {option}
      </label>)}
      </div>
    </fieldset>
    {submitted ? <><p>{answer === 1 ? '正确。' : '已加入待复习。'} 令 x + 2 = 0，得到 x = −2，代入后 y = 3。 <Link to={vertexPath + '?step=1'}>查看对应讲解</Link></p><CourseChallenge preset={{ questions: [{ question: 'y = −(x + 2)² + 3 的顶点与对称轴是什么？', options, answer: 1 }], answers: [answer!] }} /></> : <button className="btn primary">交卷</button>}
  </form>
}
