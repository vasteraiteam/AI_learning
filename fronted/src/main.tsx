import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useData } from './core/store'
import { setRegionLocale, t } from './core/i18n'
import { MiaWorkspace } from './features/mia'
import { Onboarding } from './features/onboarding'
import { Today } from './features/today'
import { CourseHub, Courses, MaterialPage, NotePage, Space } from './features/resources'
import { ArtifactPage, ToolRun, Tools } from './features/tools'
import { Growth, My, Settings } from './features/growth'
import { Collaboration } from './features/collaboration'
import { StudentEntry } from './features/student-entry'
import { VertexClass } from './features/vertex-class'
import { KetChallengePage } from './features/ket-challenge-page'
import { CourseChallengePage } from './features/course-challenge-page'
import './styles.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })
function App() {
  const { onboarded, profile } = useData()
  setRegionLocale(profile.region)
  return <Routes>
    <Route path="/collaboration" element={<Collaboration />} />
    <Route path="/login" element={<Collaboration />} />
    <Route path="/ket-challenge/:id" element={<KetChallengePage />} />
    <Route path="/course-challenge/:id" element={<CourseChallengePage />} />
    <Route path="/student" element={<Navigate to="/today" replace />} />
    <Route path="/teacher/*" element={<Collaboration />} />
    <Route path="/parent/*" element={<Collaboration />} />
    <Route path="/onboarding" element={onboarded ? <Navigate to="/today" replace /> : <Onboarding />} />
    <Route element={<StudentEntry />}>
      <Route path="/today" element={<Today />} />
      <Route path="/classroom" element={<Collaboration />} />
      <Route path="/courses" element={<CourseEntry />} />
      <Route path="/courses/manage" element={<Courses />} />
      <Route path="/courses/:courseId" element={<CourseHub />} />
      <Route path="/courses/maths/lessons/vertex" element={<VertexClass />} />
      <Route path="/space" element={<Space />} />
      <Route path="/space/materials/:materialId" element={<MaterialPage />} />
      <Route path="/space/notes/:noteId" element={<NotePage />} />
      <Route path="/tools" element={<div className="page"><Tools /></div>} />
      <Route path="/tools/:toolId" element={<div className="page"><ToolRun /></div>} />
      <Route path="/tools/artifacts/:artifactId" element={<div className="page"><ArtifactPage /></div>} />
      <Route path="/me" element={<div className="page"><My /></div>} />
      <Route path="/me/growth" element={<div className="page"><Growth /></div>} />
      <Route path="/growth" element={<Navigate to="/me/growth" replace />} />
      <Route path="/settings" element={<div className="page"><Settings /></div>} />
      <Route path="/mia" element={<div className="page"><MiaWorkspace /></div>} />
    </Route>
    <Route path="*" element={<Navigate to={onboarded ? '/today' : '/onboarding'} replace />} />
  </Routes>
}
function CourseEntry() {
  const { courses, lastCourseId, courseFilters } = useData()
  if (courseFilters && courses.some(item => item.id === courseFilters.courseId)) {
    const { courseId, subject, grade, book } = courseFilters
    const query = new URLSearchParams({ subject, grade })
    if (book !== undefined) query.set('book', book)
    return <Navigate to={'/courses/' + encodeURIComponent(courseId) + '?' + query} replace />
  }
  const course = courses.find(item => item.id === lastCourseId) ?? courses[0]
  return course ? <Navigate to={'/courses/' + encodeURIComponent(course.id) + '?profile=1'} replace /> : <Courses />
}
const root = createRoot(document.getElementById('root')!)
function boot() {
  root.render(<StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></StrictMode>)
}
async function start() {
  try {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledRequest: 'bypass', quiet: true })
    boot()
  } catch {
    root.render(<main className="boot-error"><h1>{t('暂时无法打开学习空间')}</h1><p>{t('模拟服务启动失败。请使用本地预览地址，确认浏览器允许 Service Worker，再重试。')}</p><button className="btn primary" onClick={() => location.reload()}>{t('重试')}</button></main>)
  }
}
void start()
