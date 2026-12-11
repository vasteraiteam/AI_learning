import { CourseChallenge, CourseLearningStatus } from "./course-activity";
import { CourseChallengeList, PendingChallenge } from "./ket-challenge";
import { CourseMemory } from './course-memory';
import { CourseMaterialSearch } from './course-material-search';
import { CourseLearningPlan } from './learning-plan'
import { addLearningEvidence, knowledgeStatus } from '../core/learning-memory';
import { ClassroomEntries } from "./classroom-entries";
import { textbookApi } from './textbooks'
import { isKetCourse, KetOutline } from './ket-outline'
import type { DirectorySchool, Education, Textbook } from './textbooks'
import { matchesTextbookGrade, textbookVersion } from '../core/textbook-options'
import { t, getLocale } from '../core/i18n'
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowDownToLine, ArrowLeft, BookOpen, CalendarDays, Camera, ChevronLeft, Target, ClipboardList,
  ChevronRight, ClipboardPaste, FileText, FolderOpen, Layers3, Link2, List, MessageCircle,
  Mic, NotebookPen, Plus, Search, Settings2, Sparkles, Sprout, Upload, CircleAlert, X,
} from "lucide-react";
import {
  completeCourseReview, recordCoursePractice, deleteMaterialFile, loadPdf, materialHref, newId, noteHref, savePdf, setCourseReviewItems, todayKey, updateData, useData,
} from "../core/store";
import type { Course, Material, Note } from "../core/store";
import { MiaPane, useMia } from "./mia";
import { gradeSixLessons } from "./grade-six-lessons";
import { gradeSixChapters, gradeSixOverview } from "./grade-six-maths";
import { quadraticChapter, quadraticLessons } from "./course-lessons";
import { VertexContinue, VertexReview, VertexMockTest, lessonClassPath, vertexPath, vertexReviewSteps } from "./vertex-class";
import { countPdfPages, openPdf } from "./pdf";
import type { PDFDocumentProxy } from "./pdf";
import "./resources.css";

const categories = ["校内课程", "国际课程", "考试准备", "大学课程", "兴趣拓展", "自定义"];
const samplePages = ["封面", "叶片与叶绿体", "光反应与碳固定", "影响光合作用的因素", "本节练习"];
function Header({ tag, title, subtitle, actions }: {
  tag: string; title: string; subtitle?: string; actions?: ReactNode;
}) {
  return (
    <header className="resource-heading">
      <div>
        <div className="eyebrow">{t(tag)}</div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{t(subtitle)}</p>}
      </div>
      {actions && <div className="resource-actions">{t(actions)}</div>}
    </header>
  );
}

function Dialog({ title, subtitle, close, children }: { title: string; subtitle?: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog className="resource-dialog" ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <div className="resource-dialog-head">
        <div><h2 id={titleId}>{title}</h2>{subtitle && <p className="resource-dialog-subtitle">{t(subtitle)}</p>}</div>
        <button className="dialog-close" type="button" onClick={close} aria-label={t("关闭")}><X size={16} /></button>
      </div>
      {t(children)}
    </dialog>
  );
}

const emptyCourse = { title: "", category: "自定义", description: "", goal: "", units: [] as string[] };

function KetSampleEntry() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  return <div>
    <button className="btn primary" type="button" onClick={() => {
      let destination = "";
      try {
        updateData(previous => {
          const existing = previous.courses.find(item => isKetCourse(item.title));
          const course = existing ?? { ...emptyCourse, id: newId(), title: "剑桥英语 KET", category: "考试准备", description: "A1 基础与 A2 备考" };
          destination = "/courses/" + encodeURIComponent(course.id) + (existing ? "?profile=1" : "?level=A2&unit=2");
          return {
            ...previous,
            courses: existing ? previous.courses : [...previous.courses, course],
            lastCourseId: course.id,
            courseFilters: undefined,
            ketLevels: existing ? previous.ketLevels : { ...previous.ketLevels, [course.id]: "A2" },
          };
        });
        navigate(destination);
      } catch {
        setError("无法保存课程，请检查浏览器存储后重试。");
      }
    }}>进入剑桥英语 KET</button>
    {error && <p role="alert" className="resource-error">{error}</p>}
  </div>;
}

function CourseForm({ initial, onSave, onCancel, onRemove }: {
  initial?: Course; onSave: (course: Course) => void; onCancel: () => void; onRemove?: () => void;
}) {
  const [form, setForm] = useState<Omit<Course, "id">>(initial ?? emptyCourse);
  const [units, setUnits] = useState(form.units.join("\n"));
  const [error, setError] = useState("");
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [confirmedBooks, setConfirmedBooks] = useState<Textbook[]>([]);
  useEffect(() => {
    if (!sessionStorage.getItem("ailo.collaboration.token")) return;
    let active = true;
    void Promise.all([
      textbookApi<Education | null>("/textbooks/profile"),
      textbookApi<Textbook[]>("/textbooks/catalog"),
    ]).then(([profile, books]) => {
      if (active) setConfirmedBooks(books.filter(book => !book.hidden && profile?.selections.some(item => item.textbookId === book.id)));
    }).catch(() => { /* Course editing is still available. */ });
    return () => { active = false; };
  }, []);
  const patch = (field: "title" | "category" | "description" | "goal", value: string) =>
    setForm((previous) => ({ ...previous, [field]: value }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmRemoval) return;
    const title = form.title.trim();
    if (!title) { setError("请输入课程名称。"); return; }
    try {
      onSave({
        ...initial,
        ...form,
        title,
        id: initial?.id ?? newId(),
        units: Array.from(new Set(units.split("\n").map((unit) => unit.trim()).filter(Boolean))),
      });
    } catch {
      setError("无法保存课程，请重试。");
    }
  }

  return (
    <form className="resource-form" onSubmit={submit}>
      {confirmRemoval ? <>
        <p>{t("确定移除课程")}「{initial?.title}」？{t("该课程的学习进度将一并移除，已保存的资料和笔记会保留。")}</p>
        {error && <p role="alert" className="resource-error">{t(error)}</p>}
        <div className="resource-actions">
          <button type="button" className="btn" onClick={() => { setError(""); setConfirmRemoval(false); }}>{t("返回编辑")}</button>
          <button type="button" className="btn resource-error" onClick={() => {
            try { onRemove?.(); } catch { setError("无法移除课程，请重试。"); }
          }}>{t("确认移除")}</button>
        </div>
      </> : <>
      <label>{t("课程名称")}<input value={form.title} required maxLength={80}
        onChange={(event) => patch("title", event.target.value)} /></label>
      <details className="course-form-details" open><summary>{t("更多课程信息（选填）")}</summary>
      {(confirmedBooks.length > 0 || form.textbookId) && <label>{t("关联教材")}<select value={form.textbookId ?? ""}
        onChange={(event) => setForm(previous => ({ ...previous, textbookId: event.target.value || undefined }))}>
        <option value="">{t("不关联教材")}</option>
        {form.textbookId && !confirmedBooks.some(book => book.id === form.textbookId) && <option value={form.textbookId}>{t("当前关联教材")}</option>}
        {confirmedBooks.map(book => <option key={book.id} value={book.id}>{[book.subject, book.grade, textbookVersion(book), book.volume].filter(Boolean).join(" · ")}</option>)}
      </select></label>}
      <label>{t("课程分类")}<select value={form.category} onChange={(event) => patch("category", event.target.value)}>
        {Array.from(new Set([...categories, form.category])).map((item) =>
          <option key={item} value={item}>{t(item)}</option>)}
      </select></label>
      <label>{t("课程简介")}<input value={form.description} maxLength={200}
        onChange={(event) => patch("description", event.target.value)} /></label>
      <label>{t("学习目标")}<input value={form.goal} maxLength={200}
        onChange={(event) => patch("goal", event.target.value)} /></label>
      <label>{t("学习路径（每行一个单元）")}<textarea value={units} rows={3} maxLength={3000}
        onChange={(event) => setUnits(event.target.value)} /></label>
      </details>
      {error && <p role="alert" className="resource-error">{t(error)}</p>}
      <div className="resource-actions">
        <button type="submit" className="btn primary">{t("保存课程")}</button>
        <button type="button" className="btn" onClick={onCancel}>{t("取消")}</button>
        {onRemove && <button type="button" className="btn resource-error" onClick={() => { setError(""); setConfirmRemoval(true); }}>{t("移除课程")}</button>}
      </div>
      </>}
    </form>
  );
}

function CourseTile({ course }: { course: Course }) {
  const completed = course.units.filter((unit) => course.completedUnits?.includes(unit)).length;
  const percent = course.units.length ? Math.round(100 * completed / course.units.length) : 0;
  return (
    <Link className="card resource-tile course-tile" to={"/courses/" + course.id}>
      <div className={"resource-tile-cover " + (course.id === "biology" ? "sage" : "lilac")}>
        {course.id === "biology" ? <Sprout size={34} /> : <BookOpen size={32} />}
        <span className="badge">{t(course.category)}</span>
      </div>
      <strong>{course.title}</strong>
      <span className="muted">{t(course.description || course.goal || "打开课程学习中心")}</span>
      <div className="course-meter-text"><progress value={percent} max={100} /><span>{t(percent)}%</span></div>
    </Link>
  );
}

export function Courses() {
  const data = useData();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<Course | null | false>(false);
  const editingExisting = !!editing && data.courses.some(course => course.id === editing.id);
  const visible = data.courses.filter((course) => (!category || course.category === category) &&
    course.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="resource-page courses-page">
      <Header tag="COURSES" title={t("管理课程")}
        actions={<>{data.courses.length > 0 && <Link className="btn" to="/courses">{t("返回学习")}</Link>}<KetSampleEntry /><button type="button" className="btn primary" onClick={() => setEditing(null)}><Plus size={16} />{t(" 新建课程")}</button></>} />
      <section>
        <div className="title-row resource-section-title">
          <h2>{t("所有课程")}</h2>
          <div className="resource-actions resource-filters">
            <label className="resource-search"><Search size={16} />
              <input placeholder={t("搜索课程")} aria-label={t("搜索课程")} value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <select aria-label={t("课程分类筛选")} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t("全部课程分类")}</option>{categories.map((item) => <option key={item} value={item}>{t(item)}</option>)}
            </select>
          </div>
        </div>
        {visible.length ? <div className="resource-grid">{visible.map((course) => (
          <div className="resource-stack" key={course.id}>
            <CourseTile course={course} />
            <button type="button" className="btn" aria-label={t("编辑课程") + " · " + course.title} onClick={() => setEditing(course)}>
              <Settings2 size={15} />{t("编辑")}
            </button>
          </div>
        ))}</div>
          : <div className="empty">{t(data.courses.length ? "没有符合筛选条件的课程。" : "还没有课程。你可以根据自己的学习内容创建一门课。")}</div>}
      </section>
      {editing !== false && (
        <Dialog title={editingExisting ? t("编辑课程") : t("新建课程")} close={() => setEditing(false)}>
          <CourseForm initial={editing ?? undefined} onCancel={() => setEditing(false)} onRemove={editingExisting && editing ? () => {
            const id = editing.id;
            updateData(previous => ({
              ...previous,
              courses: previous.courses.filter(item => item.id !== id),
              lastCourseId: previous.lastCourseId === id ? undefined : previous.lastCourseId,
              courseFilters: previous.courseFilters?.courseId === id ? undefined : previous.courseFilters,
            }));
            setEditing(false);
          } : undefined} onSave={(course) => {
            updateData((previous) => ({
              ...previous,
              courses: editingExisting
                ? previous.courses.map(item => item.id === course.id ? course : item)
                : [...previous.courses, course],
            }));
            setEditing(false);
          }} />
        </Dialog>
      )}
    </div>
  );
}

const courseTabs = [
  ["overview", "总览"], ["path", "学习路径"], ["materials", "课程资料"], ["tutor", "AI Tutor"],
  ["practice", "练习"], ["notes", "笔记"], ["progress", "学习进度"], ["plan", "学习计划"],
] as const;

function FileRow({ material, detail }: { material: Material; detail?: string }) {
  return (
    <Link className="resource-list-row resource-link-row" to={materialHref(material.id, material.page)}>
      <span className="icon-box resource-ico peach"><FileText size={17} /></span>
      <span className="resource-list-text">
        <strong>{material.title}</strong><small>{detail || (material.kind === "image" ? t("图片") : material.kind === "text" ? t("文本") : material.pageCount + t(" 页 · 上次读到第 ") + material.page + t(" 页"))}</small>
      </span>
      <span className="resource-list-cta">{t("预览 ")}<ChevronRight size={14} /></span>
    </Link>
  );
}

function NoteRow({ note }: { note: Note }) {
  return (
    <Link className="resource-list-row resource-link-row" to={noteHref(note.id)}>
      <span className="icon-box resource-ico sky"><NotebookPen size={17} /></span>
      <span className="resource-list-text">
        <strong>{note.title}</strong>
        <small>{note.source?.page ? t("关联讲义第 ") + note.source.page + t(" 页") : (note.body.slice(0, 70) || t("学习笔记"))}</small>
      </span>
      <ChevronRight size={15} />
    </Link>
  );
}

function ChapterWorkspace({ course, material, completeCount, knowledge = false }: { course: Course; material?: Material; completeCount?: number; knowledge?: boolean }) {
  const { vertexClass, lastCourseUnits, learningEvidence } = useData();
  const [query, setQuery] = useSearchParams();
  const selected = query.get("unit") ?? (knowledge ? undefined : lastCourseUnits?.[course.id]);
  const sampleUnit = "顶点与对称轴";
  const isSample = course.id === "maths" && course.units.includes(sampleUnit);
  const unit = selected && course.units.includes(selected) ? selected
    : isSample && vertexClass && vertexClass.phase !== "done" ? sampleUnit
    : course.units.find(item => !course.completedUnits?.includes(item) && !(isSample && item === sampleUnit && vertexClass?.phase === "done")) ?? course.units[0];
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const gradeSix = course.id === "grade-six-maths";
  const lesson = unit ? (gradeSix ? gradeSixLessons[unit] : course.id === "maths" ? quadraticLessons[unit] : undefined) : undefined;
  const chapter = !knowledge && course.id === "maths" ? quadraticChapter : undefined;
  const section = chapter?.sections.find(item => item.unit === unit);
  const gradeOverview = gradeSix && unit ? gradeSixOverview[unit] : undefined;
  const chapterUnits = chapter?.sections.map(item => item.unit).filter(item => course.units.includes(item)) ?? [];
  const groupedUnits = gradeSix ? gradeSixChapters.flatMap(group => group.units.map(([name]) => name)) : chapterUnits;
  const otherUnits = gradeSix && knowledge ? [] : course.units.filter(item => !groupedUnits.includes(item));
  if (!unit) return <section className="card resource-card-pad"><p>{t("还没有学习单元，可在编辑课程时添加。")}</p></section>;
  const renderUnits = (units: string[]) => <ul>{units.map(item => <li key={item}>
        <button type="button" aria-pressed={item === unit} onClick={() => {
          setQuery(current => {
            const next = new URLSearchParams(current);
            next.set("tab", knowledge ? "knowledge" : "path");
            next.set("unit", item);
            return next;
          }, { replace: true });
          if (!knowledge) updateData(previous => ({ ...previous, lastCourseUnits: { ...previous.lastCourseUnits, [course.id]: item } }));
          setDirectoryOpen(false);
        }}>
          <span>{t(chapter?.sections.find(entry => entry.unit === item)?.title ?? item)}</span>
          {course.completedUnits?.includes(item) || isSample && item === sampleUnit && vertexClass?.phase === "done" ? <small>已完成</small>
            : isSample && item === sampleUnit && vertexClass ? <small>学习中</small> : null}
        </button>
      </li>)}</ul>
  return <section className="card study-workspace" aria-label={knowledge ? "知识点学习" : "教材章节"}>
    <aside className={"study-directory" + (directoryOpen ? " is-open" : "")}>
      <div className="study-directory-heading">
        <h2>{knowledge ? "知识点目录" : "章节目录"}</h2>
        <button className="study-directory-toggle" type="button" aria-expanded={directoryOpen} aria-controls="study-chapters" onClick={() => setDirectoryOpen(open => !open)}>
          <span>{knowledge ? "知识点目录" : "章节目录"}</span><ChevronRight size={16} />
        </button>
        {completeCount !== undefined && <small className="study-directory-progress">已完成 {completeCount}/{course.units.length}</small>}
      </div>
      <div id="study-chapters" className="study-directory-items">
        {gradeSix && (knowledge
          ? renderUnits(course.units)
          : gradeSixChapters.map(group => <div key={group.title}>
            <h3 className="study-chapter-title">{group.title}</h3>
            {renderUnits(group.units.map(([name]) => name).filter(name => course.units.includes(name)))}
          </div>))}
        {chapter && chapterUnits.length > 0 && <>
          <h3 className="study-chapter-title">{chapter.title}<small>示例教材</small></h3>
          {renderUnits(chapterUnits)}
        </>}
        {otherUnits.length > 0 && <>
          {chapterUnits.length > 0 && <h3 className="study-chapter-title">其他章节</h3>}
          {renderUnits(otherUnits)}
        </>}
      </div>
    </aside>
    <div className="study-content" key={unit}>
      <h2>{t(section?.title ?? unit)}</h2>
      {section && <p>{section.overview}</p>}
      {gradeOverview && <p>{gradeOverview}</p>}
      {lesson && <p className="muted">{lesson.objective}</p>}
      {knowledge && <p>学习状态：{knowledgeStatus((learningEvidence ?? []).filter(item => item.courseId === course.id && item.knowledge === unit))}</p>}
      <ClassroomEntries href={lesson ? activity => lessonClassPath(unit, activity, knowledge, course.id, query) : undefined} />
      {material && <div className="resource-actions">
        <Link className="btn" to={materialHref(material.id, material.page)}>打开讲义</Link>
      </div>}
    </div>
  </section>;
}

function GradeSixMockTest({ course }: { course: Course }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const units = gradeSixChapters.flatMap(group => group.units.map(([unit]) => unit)
    .filter(unit => course.units.includes(unit) && gradeSixLessons[unit]).slice(0, 1));
  const score = units.filter(unit => answers[unit] === gradeSixLessons[unit].correctIndex).length;
  const currentUnit = units[questionIndex];
  const lastQuestion = questionIndex === units.length - 1;
  return <form className="card resource-card-pad" onSubmit={event => {
    event.preventDefault();
    if (submitted || answers[currentUnit] === undefined) return;
    if (!lastQuestion) {
      setQuestionIndex(questionIndex + 1);
      return;
    }
    if (units.some(unit => answers[unit] === undefined)) return;
    const wrong = units.filter(unit => answers[unit] !== gradeSixLessons[unit].correctIndex);
    addLearningEvidence(units.map(unit => ({ courseId: course.id, level: '课程', knowledge: unit, source: 'mock' as const, question: gradeSixLessons[unit].question, correct: answers[unit] === gradeSixLessons[unit].correctIndex })));
    setCourseReviewItems(course.id, wrong.map(unit => ({
      id: "lesson:" + unit, title: unit, href: lessonClassPath(unit, "practice", false, course.id),
    })), units.map(unit => "lesson:" + unit));
    recordCoursePractice(course.id);
    setSubmitted(true);
  }}>
    <h2>六年级数学模拟测试</h2>
    {submitted && <p role="status">答对 {score}/{units.length} 题</p>}
    {!submitted && <p className="muted" aria-live="polite">第 {questionIndex + 1} 题 / 共 {units.length} 题</p>}
    {(submitted ? units : [currentUnit]).map((unit, index) => {
      const lesson = gradeSixLessons[unit];
      const correct = answers[unit] === lesson.correctIndex;
      return <fieldset key={unit} disabled={submitted}>
        <legend className="mock-test-question" data-result={submitted ? (correct ? "correct" : "incorrect") : undefined}>
          {(submitted ? index : questionIndex) + 1}. {lesson.question}
          {submitted && <span className="mock-test-result">{correct ? "答对" : "答错"}</span>}
        </legend>
        <div className="mock-test-options">
        {lesson.options.map((option, index) => <label key={option} className="vertex-option">
          <input type="radio" name={unit} required checked={answers[unit] === index}
            onChange={() => setAnswers(current => ({ ...current, [unit]: index }))} /> {option}
        </label>)}
        </div>
        {submitted && <p>{lesson.answer}{" "}
          <Link to={lessonClassPath(unit, "explain", false, course.id)}>回看{unit}讲解</Link>
        </p>}
      </fieldset>;
    })}
    {submitted ? <div className="resource-actions"><button type="button" className="btn" onClick={() => {
      setAnswers({});
      setQuestionIndex(0);
      setSubmitted(false);
    }}>再做一次</button><CourseChallenge preset={{ questions: units.map(unit => ({ question: gradeSixLessons[unit].question, options: gradeSixLessons[unit].options, answer: gradeSixLessons[unit].correctIndex })), answers: units.map(unit => answers[unit]) }} /></div> : <div className="resource-actions">
      <button type="button" className="btn" disabled={questionIndex === 0} onClick={() => setQuestionIndex(questionIndex - 1)}>上一题</button>
      <button className="btn primary" disabled={answers[currentUnit] === undefined}>{lastQuestion ? "交卷" : "下一题"}</button>
    </div>}
  </form>;
}

export function CourseHub() {
  const data = useData();
  const { courseId } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [books, setBooks] = useState<Textbook[]>([]);
  const [schools, setSchools] = useState<DirectorySchool[]>([]);
  const [education, setEducation] = useState<Education | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      textbookApi<Textbook[]>("/textbooks/catalog"),
      textbookApi<Education | null>("/textbooks/profile"),
      textbookApi<DirectorySchool[]>("/textbooks/schools"),
    ]).then(([catalog, profile, directory]) => {
      if (!active) return;
      if (catalog.status === "fulfilled") setBooks(catalog.value.filter(item => !item.hidden));
      if (profile.status === "fulfilled") setEducation(profile.value);
      if (directory.status === "fulfilled") setSchools(directory.value);
      setProfileReady(true);
    });
    return () => { active = false; };
  }, []);
  const mia = useMia();
  const [editor, setEditor] = useState<"upload" | "attach" | null>(null);
  const course = data.courses.find((item) => item.id === courseId);
  const activeCourseId = course?.id;
  useEffect(() => {
    if (!activeCourseId || search.has("profile") || search.has("grade")) return;
    try {
      updateData(previous => previous.lastCourseId === activeCourseId ? previous : { ...previous, lastCourseId: activeCourseId });
    } catch { /* The course remains accessible when local storage is unavailable. */ }
  }, [activeCourseId, search]);
  if (!course) return <div className="empty">{t("找不到该课程。 ")}<Link to="/courses">{t("返回课程")}</Link></div>;

  const regionalBooks = books.filter(book => !book.country || book.country === (education?.country || data.profile.region));
  const courseChoices = data.courses.flatMap<{ id: string; subject: string; grade: string; book?: Textbook }>(item => {
    const book = books.find(entry => entry.id === item.textbookId);
    if (book) return [{ id: item.id, subject: book.subject, grade: book.grade, book }];
    if (item.id === "grade-six-maths") return [{ id: item.id, subject: "数学", grade: "六年级", book: undefined }];
    if (item.id === "maths") return [{ id: item.id, subject: "数学", grade: "九年级", book: undefined }];
    return [];
  });
  const courseChoice = courseChoices.find(item => item.id === course.id);
  const profileGrade = education?.grade || data.profile.grade;
  const schoolStages = new Set(schools.filter(school => education?.school && school.verified
    && school.school === education.school && school.country === education.country
    && school.province === education.province && school.city === education.city && school.district === education.district)
    .flatMap(school => school.stages ?? []));
  const gradesByStage = [
    { stage: "小学", grades: ["一年级", "二年级", "三年级", "四年级", "五年级", "六年级"] },
    { stage: "初中", grades: ["七年级", "八年级", "九年级"] },
    { stage: "高中", grades: ["高一", "高二", "高三"] },
  ];
  const verifiedGrades = gradesByStage.filter(({ stage }) => schoolStages.has(stage)).flatMap(({ grades }) => grades);
  const profileStage = gradesByStage.find(({ grades }) => grades.includes(profileGrade));
  const schoolGrades = verifiedGrades.length ? verifiedGrades : profileStage?.grades ?? [];
  const unlinkedCourses = data.courses.filter(item => !courseChoices.some(choice => choice.id === item.id));
  const subjects = [...new Set([
    ...courseChoices.map(item => item.subject),
    ...unlinkedCourses.map(item => item.title),
  ])];
  const requestedSubject = search.get("subject");
  const subject = requestedSubject && subjects.includes(requestedSubject) ? requestedSubject : courseChoice?.subject ?? course.title;
  const ketCourse = isKetCourse(subject) ? data.courses.find(item => isKetCourse(item.title)) : undefined;
  const requestedKetLevel = search.get("level");
  const ketLevel = requestedKetLevel === "A1" || requestedKetLevel === "A2" ? requestedKetLevel
    : (ketCourse && data.ketLevels?.[ketCourse.id]) || "A1";
  const subjectBooks = books.filter(book => book.subject === subject && (regionalBooks.includes(book)
    || education?.selections.some(item => item.textbookId === book.id)));
  const sampleChoices = courseChoices.filter(item => item.subject === subject && !item.book);
  const confirmedBook = subjectBooks.find(book => education?.selections.some(item => item.textbookId === book.id) && matchesTextbookGrade(book, profileGrade));
  const courseForBook = (book: Textbook, grade: string) => data.courses.find(item => item.textbookId === book.id)?.id
    ?? (book.subject === "数学" && grade === "六年级" && book.series === "人教版" && data.courses.some(item => item.id === "grade-six-maths") ? "grade-six-maths" : undefined);
  const useProfile = search.has("profile");
  const requestedGrade = search.get("grade") ?? (ketCourse ? data.courseFilters?.grade || profileGrade
    : useProfile || requestedSubject ? profileGrade : courseChoice?.grade ?? profileGrade);
  const grade = schoolGrades.length && !schoolGrades.includes(requestedGrade)
    ? (schoolGrades.includes(profileGrade) ? profileGrade : schoolGrades[0]) : requestedGrade;
  const gradeBooks = subjectBooks.filter(book => matchesTextbookGrade(book, grade));
  const explicitBook = grade === requestedGrade && (!requestedSubject || requestedSubject === subject) ? search.get("book") : null;
  const selectedBook = gradeBooks.find(book => book.id === (explicitBook ?? (useProfile || requestedSubject ? confirmedBook?.id : courseChoice?.book?.id)))
    ?? (explicitBook === null && !sampleChoices.some(item => item.grade === grade) ? gradeBooks.find(book => courseForBook(book, grade)) : undefined);
  const selectedCourseId = selectedBook ? courseForBook(selectedBook, grade)
    : sampleChoices.find(item => item.grade === grade)?.id;
  const unlinkedCourseId = !selectedBook && explicitBook === null && grade === profileGrade
    ? unlinkedCourses.find(item => item.id === course.id && item.title === subject)?.id
      ?? unlinkedCourses.find(item => item.title === subject)?.id
    : undefined;
  const displayedCourseId = selectedCourseId ?? unlinkedCourseId;
  const gradeOptions = schoolGrades.length ? schoolGrades : [...new Set([profileGrade, ...sampleChoices.map(item => item.grade), ...subjectBooks.flatMap(book => book.applicableGrades?.length ? book.applicableGrades : [book.grade])].filter(Boolean))];
  const filterHref = (id: string, nextSubject: string, nextGrade: string, book?: string, resetTab = false) => {
    const next = new URLSearchParams(search);
    next.delete("unit");
    next.delete("profile");
    next.delete("book");
    if (resetTab) next.delete("tab");
    next.set("subject", nextSubject);
    next.set("grade", nextGrade);
    if (book !== undefined) next.set("book", book);
    return "/courses/" + encodeURIComponent(id) + "?" + next.toString();
  };
  const rememberFilters = (courseId: string, subject: string, grade: string, book?: string) => {
    try {
      updateData(previous => ({ ...previous, courseFilters: { courseId, subject, grade, book } }));
    } catch { /* The URL still carries the filters when storage is unavailable. */ }
  };
  const changeFilters = (id: string, nextGrade: string, book?: string) => {
    rememberFilters(id, subject, nextGrade, book);
    navigate(filterHref(id, subject, nextGrade, book));
  };
  if (!profileReady && sessionStorage.getItem("ailo.collaboration.token")) return <p className="empty" role="status">正在读取学生档案…</p>;
  if (ketCourse && ketCourse.id !== course.id) {
    const next = new URLSearchParams({ level: ketLevel, grade });
    if (search.get("tab") === "plan") next.set("tab", "plan");
    return <Navigate replace to={"/courses/" + encodeURIComponent(ketCourse.id) + "?" + next} />;
  }
  if (!ketCourse && displayedCourseId && displayedCourseId !== course.id) {
    return <Navigate replace to={filterHref(displayedCourseId, subject, grade, selectedBook?.id)} />;
  }

  const requestedTab = search.get("tab");
  const tabHref = (tab: string) => {
    const next = new URLSearchParams(search);
    next.set("tab", tab);
    return "?" + next.toString();
  };
  const isMathSample = course.id === "maths" && course.units.includes("顶点与对称轴");
  const activeTab = courseTabs.some(([key]) => key === requestedTab) || ["knowledge", "mock", "review"].includes(requestedTab ?? "") ? requestedTab : "path";
  const toolTab = activeTab === "materials" || activeTab === "tutor" || activeTab === "practice" || activeTab === "notes";
  const reviewItems = course.reviewItems ?? [];
  const today = todayKey();
  const dueItems = reviewItems.filter(item => !item.dueDate || item.dueDate <= today);
  const legacySteps = isMathSample ? vertexReviewSteps(data.vertexClass) : [];
  const reviewCount = dueItems.length + legacySteps.length;
  const firstReviewHref = dueItems[0]?.href ?? (legacySteps.length ? vertexPath + "?step=" + legacySteps[0] : undefined);
  const nextReviewDate = reviewItems.flatMap(item => item.dueDate && item.dueDate > today ? [item.dueDate] : []).sort()[0];
  const materials = data.materials.filter((item) => item.courseId === course.id);
  const notes = data.notes.filter((item) => item.courseId === course.id);
  const artifacts = data.artifacts.filter((item) => item.courseId === course.id && ["flashcards", "quiz"].includes(item.toolId));
  const firstMaterial = materials.find((item) => item.id === data.lastMaterialId) ?? materials[0];
  const gradeSixUnits = course.id === "grade-six-maths" ? course.units.filter(unit => gradeSixLessons[unit]) : [];
  const lastUnit = data.lastCourseUnits?.[course.id];
  const resumeUnit = course.units.includes(lastUnit ?? "") ? lastUnit
    : course.units.find(unit => !course.completedUnits?.includes(unit)) ?? course.units[0];
  const completeCount = course.units.filter(unit => course.completedUnits?.includes(unit)
    || isMathSample && unit === "顶点与对称轴" && data.vertexClass?.phase === "done").length;
  const percent = course.units.length ? Math.round(100 * completeCount / course.units.length) : 0;
  const learningModes = [
    { key: "path", label: "教材章节", description: "按课本顺序学习", Icon: BookOpen },
    { key: "knowledge", label: "知识点学习", description: "查讲解、例题和练习", Icon: Sparkles },
    { key: "mock", label: "模拟测试", description: "检验学习效果", Icon: Target },
  ];
  const materialQuery = firstMaterial ? "&materialId=" + firstMaterial.id + "&page=" + firstMaterial.page : "";
  const materialsCard = (
    <section className="card resource-card-pad">
      <div className="title-row">
        <h2>{t("课程资料")}</h2>
        <div className="resource-actions"><button type="button" className="btn" onClick={() => setEditor("attach")}><Plus size={15} />{t(" 关联已有资料")}</button><button type="button" className="btn" onClick={() => setEditor("upload")}><Upload size={15} />{t(" 添加资料")}</button></div>
      </div>
      {materials.length ? materials.map((material) => <FileRow material={material} key={material.id} />)
        : <p className="muted">{t("还没有关联资料，可以上传 PDF、图片或添加文本。")}</p>}
      <Link className="btn" to={"/tools/flashcards?courseId=" + encodeURIComponent(course.id) + materialQuery}>用资料制作复习卡</Link>
      {activeTab === "overview" && notes.slice(0, 2).map((note) => <NoteRow note={note} key={note.id} />)}
    </section>
  );
  const progressCard = (
    <section className="card resource-card-pad">
      <h2>{t("课程进度")}</h2>
      <div className="title-row resource-progress-label"><strong>{t(percent)}%</strong>
        <small>{t("已完成 ")}{t(completeCount)} / {t(course.units.length)}{t(" 个单元")}</small></div>
      <progress value={percent} max={100} aria-label={t("课程学习进度")} />
    </section>
  );
  const tutorCard = (
    <section className="card resource-card-pad">
      <h2>{t("课程辅导")}</h2>
      <div className="resource-list-row">
        <span className="icon-box resource-ico lilac"><Sparkles size={18} /></span>
        <span className="resource-list-text"><strong>{course.title} AI Tutor</strong><small>{t("带上课程上下文，向 Mia 文字提问")}</small></span>
      </div>
      <button type="button" className="btn soft" onClick={() => mia.open({ courseId: course.id, materialId: firstMaterial?.id, page: firstMaterial?.page })}><Sparkles size={15} />{t(" 打开文字 Tutor")}</button>
    </section>
  );
  const practiceCard = (
    <section className="card resource-card-pad">
      <h2>{t("课程练习")}</h2>
      <div className="resource-actions">
        <Link className="btn soft" to={"/tools/flashcards?courseId=" + course.id + materialQuery}><Layers3 size={15} />{t(" 生成闪卡")}</Link>
        <Link className="btn soft" to={"/tools/quiz?courseId=" + course.id + materialQuery}><List size={15} />随手练</Link>
      </div>
      {artifacts.map((artifact) => (
        <Link className="resource-list-row resource-link-row" key={artifact.id} to={"/tools/artifacts/" + artifact.id}>
          <Layers3 size={17} /><strong className="resource-list-text">{artifact.title}</strong><ChevronRight size={14} />
        </Link>
      ))}
    </section>
  );

  return (
    <div className="resource-page course-studio">
      <div className="studio-top">
      <nav className="study-subjects" aria-label="课程切换">
        {[...new Set([...subjects, ...(subject ? [subject] : [])])].map(item => (
          <Link key={item} to={item === subject && ketCourse ? "?" + new URLSearchParams({ level: ketLevel, grade }) : item === subject ? tabHref("path") : filterHref(course.id, item, grade || profileGrade, undefined, true)}
            onClick={event => {
              if (item !== subject && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                rememberFilters(course.id, item, grade || profileGrade);
              }
            }}
            aria-current={item === subject ? "page" : undefined}><BookOpen size={16} aria-hidden="true" />{t(item)}</Link>
        ))}
      </nav>
      {ketCourse ? <div className="studio-textbook-switch">
        <select aria-label="KET 学习阶段" value={ketLevel} onChange={event => {
          const level = event.target.value === "A2" ? "A2" : "A1";
          updateData(previous => ({ ...previous, ketLevels: { ...previous.ketLevels, [ketCourse.id]: level } }));
          navigate("?" + new URLSearchParams({ level, grade }));
        }}>
          <option value="A1">A1 基础</option>
          <option value="A2">A2 备考</option>
        </select>
      </div> : subject && <div className="studio-textbook-switch">
        <select aria-label={t("年级")} value={grade} onChange={event => changeFilters(course.id, event.target.value)}>
          {gradeOptions.map(grade => <option key={grade} value={grade}>{t(grade)}</option>)}
        </select>
        <select id="studio-textbook" aria-label={t("教材版本")} value={selectedBook ? "book:" + selectedBook.id : selectedCourseId ?? ""} onChange={event => {
          const value = event.target.value;
          const book = gradeBooks.find(item => "book:" + item.id === value);
          if (value === "settings") navigate("/settings#school-textbooks");
          else if (book) changeFilters(courseForBook(book, grade) ?? course.id, grade, book.id);
          else changeFilters(value, grade, "");
        }}>
          {!selectedBook && !selectedCourseId && <option value="" disabled>{gradeBooks.length ? "请选择教材" : "暂无可选教材"}</option>}
          {sampleChoices.filter(item => item.grade === grade).map(item => (
            <option key={item.id} value={item.id}>{t(item.id === "grade-six-maths" ? "人教版 · 上下册" : "二次函数样课")}</option>
          ))}
          {gradeBooks.map(book => (
            <option key={book.id} value={"book:" + book.id}>{[textbookVersion(book), book.volume].filter(Boolean).join(" · ")}{book.id === confirmedBook?.id ? "（档案）" : ""}</option>
          ))}
          <option value="settings">{t("管理教材…")}</option>
        </select>
      </div>}
      {!ketCourse && <KetSampleEntry />}
      <Link className="studio-manage" to="/courses/manage">{t("管理课程")}</Link>
      </div>
      <section className="studio-main" aria-label="课程学习">
      <PendingChallenge />

      <nav className="studio-modes" aria-label={t("课程内容")}>
        {learningModes.map(({ key, label, description, Icon }) => (
          <Link key={key} className={"studio-mode studio-mode-" + key} to={ketCourse ? "?" + new URLSearchParams({ level: ketLevel, grade, tab: key, ...(search.get("unit") ? { unit: search.get("unit")! } : {}) }) : tabHref(key)}
            aria-current={activeTab === key || key === "path" && activeTab === "overview" ? "page" : undefined}>
            <span><strong>{label}</strong><small>{description}</small></span>
            <span className="studio-mode-icon"><Icon size={30} aria-hidden="true" /></span>
          </Link>
        ))}
      </nav>
      <div className="studio-book">
      {activeTab === "plan" ? <CourseLearningPlan key={course.id} course={course} /> :
      ketCourse ? <KetOutline courseId={ketCourse.id} level={ketLevel} grade={grade} unit={search.get("unit")} tab={activeTab} shortcutsOnly={toolTab} /> : !displayedCourseId ? <>
      <div className="study-shortcuts">
        <section className="study-resume" aria-label="继续学习"><div><strong>继续学习</strong><span>暂无匹配课程</span></div></section>
        <section className="study-resume" aria-label="待复习"><div><strong>待复习</strong><span>暂无匹配课程</span></div></section>
        <CourseChallengeList key={subject} subject={subject} />
        <CourseLearningStatus courseId={"unmatched:" + subject + ":" + grade} />
      </div>
      <section className="card resource-card-pad">
        <h2>{learningModes.find(mode => mode.key === activeTab)?.label ?? "课程学习"}</h2>
        <p>{grade}暂无匹配的{subject}课程。</p>
        <div className="resource-actions">
          {gradeBooks.length > 0 && <button className="btn" type="button" onClick={() => document.getElementById("studio-textbook")?.focus()}>切换教材</button>}
          <Link className="btn primary" to="/courses/manage">管理课程与教材关联</Link>
        </div>
      </section></> : <>
      <div className="study-shortcuts">
      {isMathSample ? <VertexContinue /> : resumeUnit ? <section className="study-resume" aria-label="继续学习">
        <div><strong>继续学习</strong><span>{resumeUnit}</span></div>
        <Link className="btn primary" to={gradeSixLessons[resumeUnit] && course.id === "grade-six-maths"
          ? lessonClassPath(resumeUnit, "explain", false, course.id, search)
          : "?" + new URLSearchParams({ ...Object.fromEntries(search), tab: "path", unit: resumeUnit })}>{lastUnit ? "继续学习" : "开始学习"}</Link>
      </section> : firstMaterial ? <section className="study-resume" aria-label="继续学习">
        <div><strong>继续学习</strong><span>{firstMaterial.title}</span></div>
        <Link className="btn primary" to={materialHref(firstMaterial.id, firstMaterial.page)}>阅读资料</Link>
        <Link className="btn" to={tabHref("practice")}>用资料练习</Link>
      </section> : <section className="study-resume" aria-label="继续学习">
        <strong>继续学习</strong>{course.units.length ? <Link className="btn primary" to={tabHref("path")}>查看章节</Link> : <button className="btn primary" type="button" onClick={() => setEditor("attach")}>关联资料</button>}
      </section>}
      <section className="study-resume" aria-label="待复习">
        <div><Link className="study-review-heading" to={tabHref("review")} aria-current={activeTab === "review" ? "page" : undefined}><strong>待复习</strong></Link><span>{reviewCount ? `今天 ${reviewCount} 项待复习` : nextReviewDate ? `下次复习 · ${nextReviewDate}` : "暂无待复习内容"}</span></div>
        {firstReviewHref && <Link className="btn primary" to={firstReviewHref}>开始复习</Link>}
      </section>
      <CourseChallengeList key={subject} subject={subject} />
      <CourseLearningStatus courseId={course.id} />
      </div>
      <CourseMemory courseId={course.id} />

      {activeTab === "review" && <section className="card resource-card-pad study-review">
        <h2>待复习</h2>
        {isMathSample && <VertexReview />}
        {reviewItems.map(item => <div className="resource-list-row" key={item.id}>
          {item.dueDate && item.dueDate > todayKey()
            ? <><span className="resource-list-text">{item.title}</span><small>{item.dueDate} 开放</small></>
            : <Link className="resource-list-text" to={item.href}>{item.title}{item.dueDate && " · 开始复习"}</Link>}
          {!item.dueDate && <button type="button" className="btn" onClick={() => completeCourseReview(course.id, item.id)}>完成复习</button>}
        </div>)}
        {!reviewCount && !reviewItems.length && <p className="muted">暂无待复习内容。 <Link to={tabHref(isMathSample || gradeSixUnits.length ? "mock" : "practice")}>去做练习</Link></p>}
      </section>}
      {(activeTab === "overview" || activeTab === "path") && <ChapterWorkspace key={course.id} course={course} material={firstMaterial} completeCount={completeCount} />}
      {activeTab === "knowledge" && <ChapterWorkspace key={course.id + "-knowledge"} course={course} material={firstMaterial} knowledge />}
      {activeTab === "mock" && (isMathSample ? <VertexMockTest /> : gradeSixUnits.length ? <GradeSixMockTest key={course.id} course={course} /> : <section className="card resource-card-pad"><h2>模拟测试</h2><p className="muted">这门课暂时没有模拟卷，可以用课程资料或粘贴的学习内容生成测验。</p><div className="resource-actions"><Link className="btn primary" to={"/tools/quiz?courseId=" + encodeURIComponent(course.id) + materialQuery}>生成测验</Link><Link className="btn" to={tabHref("practice")}>查看课程练习</Link></div></section>)}
      {t(activeTab === "progress" && progressCard)}
      </>}
      {(ketCourse || displayedCourseId) && <>
      {t(activeTab === "materials" && materialsCard)}
      {activeTab === "materials" && <CourseMaterialSearch courseId={ketCourse?.id ?? course.id} />}
      {t(activeTab === "tutor" && tutorCard)}
      {t(activeTab === "practice" && practiceCard)}
      {activeTab === "notes" && (
        <section className="card resource-card-pad"><h2>{t("课程笔记")}</h2>
          {notes.length ? notes.map((note) => <NoteRow key={note.id} note={note} />)
            : <p className="muted">{t("还没有笔记。在材料工作台可将摘要整理为课程笔记。")}</p>}
        </section>
      )}
      </>}
      <nav className="studio-tools" aria-label={t("课程工具")}>
        {([
          ["materials", "课程资料", FolderOpen],
          ["tutor", "AI Tutor", Sparkles],
          ["practice", "练习", ClipboardList],
          ["notes", "笔记", NotebookPen],
          ["plan", "学习计划", CalendarDays],
        ] as const).map(([key, label, Icon]) => (
          <Link key={key} to={ketCourse ? "?" + new URLSearchParams({ level: ketLevel, grade, tab: key }) : tabHref(key)} aria-current={activeTab === key ? "page" : undefined}>
            <Icon size={17} aria-hidden="true" />{t(label)}
          </Link>
        ))}
      </nav>
      </div>
      </section>
      {editor === "upload" && <UploadForm courseId={course.id} onClose={() => setEditor(null)} />}
      {editor === "attach" && <Dialog title={t("关联已有资料")} close={() => setEditor(null)}>
        <p className="muted">{t("选择尚未关联课程的资料。关联后仍可在学习空间中打开同一份文件。")}</p>
        {data.materials.filter(item => !item.courseId).length ? data.materials.filter(item => !item.courseId).map(item => <div className="resource-list-row" key={item.id}>
          <span className="resource-list-text"><strong>{item.title}</strong><small>{t("第 ")}{t(item.page)}{t(" 页 · 共 ")}{t(item.pageCount)}{t(" 页")}</small></span>
          <button type="button" className="btn soft" onClick={() => { updateData(previous => ({ ...previous, materials: previous.materials.map(material => material.id === item.id && !material.courseId ? { ...material, courseId: course.id } : material) })); setEditor(null); }}>{t("关联")}</button>
        </div>) : <p className="empty">{t("没有未关联课程的资料。可以先在学习空间上传文件。")}</p>}
      </Dialog>}
    </div>
  );
}

export function UploadForm({ courseId, onClose }: { courseId?: string; onClose: () => void }) {
  const data = useData();
  const navigate = useNavigate();
  const [associated, setAssociated] = useState(courseId ?? "");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File>();
  const [kind, setKind] = useState<"pdf" | "image" | "text">("pdf");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "saving">("idle");
  const [error, setError] = useState("");
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);

  function close() {
    if (status === "saving") return;
    operation.current?.abort();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((kind === "pdf" || kind === "image") && !file || kind === "text" && !text.trim() || operation.current) return;
    setError("");
    if (kind === "pdf" && !file?.name.toLowerCase().endsWith(".pdf")) { setError("请选择 PDF 文件。"); return; }
    if (kind === "image" && !file?.type.startsWith("image/")) { setError("请选择图片文件。"); return; }
    if (file && file.size > 40 * 1024 * 1024) { setError("请选择小于 40 MB 的文件。"); return; }
    const controller = new AbortController();
    operation.current = controller;
    setStatus("checking");
    let savedFileId: string | undefined;
    try {
      const pageCount = kind === "pdf" ? await countPdfPages(file!, controller.signal) : 1;
      controller.signal.throwIfAborted();
      setStatus("saving");
      const id = newId();
      if (file) { await savePdf(id, file); savedFileId = id; }
      controller.signal.throwIfAborted();
      const material: Material = {
        id, title: title.trim() || file?.name || (text.trim().split("\n")[0].slice(0, 60) || "文本资料"), courseId: associated || undefined,
        page: 1, pageCount, size: file?.size ?? new Blob([text]).size, createdAt: new Date().toISOString(), kind,
        content: kind === "text" ? text.trim() : undefined,
      };
      updateData((previous) => ({ ...previous, materials: [material, ...previous.materials], lastMaterialId: id }));
      savedFileId = undefined;
      onClose();
      navigate(materialHref(id, 1));
    } catch {
      if (savedFileId) await deleteMaterialFile(savedFileId).catch(() => {});
      if (!controller.signal.aborted) {
        setError("无法读取或保存资料。请确认文件可用，并检查本机存储空间后重试。");
        setStatus("idle");
      }
    } finally { operation.current = null; }
  }

  return (
    <Dialog title={t("新建材料")} subtitle={t("保存后 AI 将帮你生成学习工具")} close={close}>
      <form className="resource-form" onSubmit={(event) => { void submit(event); }}>
        <input aria-label={t("材料名称")} placeholder={t("例如：第五章笔记")} value={title} onChange={(event) => setTitle(event.target.value)} />
        <label>{t("资料类型")}<select value={kind} disabled={status !== "idle"} onChange={(event) => { setKind(event.target.value as typeof kind); setFile(undefined); setError(""); }}><option value="pdf">PDF</option><option value="image">{t("图片")}</option><option value="text">{t("文本")}</option></select></label>
        {kind === "text" ? <div className="material-content-box"><textarea aria-label={t("材料内容")} placeholder={t("粘贴你的笔记、文章或任何文字内容…")} required rows={5} maxLength={50000} value={text} onChange={(event) => { setText(event.target.value); setError(""); }} /><div className="material-content-tools"><button type="button" onClick={() => document.getElementById("material-upload-file")?.click()}><Camera size={14} />{t("拍照/图片")}</button><button type="button" onClick={() => document.getElementById("material-upload-file")?.click()}><Upload size={14} />{t("上传文档")}</button><button type="button" onClick={() => navigator.clipboard?.readText().then(setText)}><ClipboardPaste size={14} />{t("粘贴文字")}</button><button type="button"><Link2 size={14} />{t("粘贴链接")}</button><button type="button"><Mic size={14} />{t("录音")}</button><input id="material-upload-file" type="file" accept="image/*,.pdf" onChange={(event) => { const picked = event.target.files?.[0]; if (picked) { setFile(picked); setKind(picked.type === "application/pdf" ? "pdf" : "image"); } }} /></div></div> : <label>{t(kind === "pdf" ? "PDF 文件" : "图片文件")}<input type="file" accept={kind === "pdf" ? ".pdf,application/pdf" : "image/*"} required disabled={status !== "idle"}
          onChange={(event) => { setFile(event.target.files?.[0]); setError(""); }} /></label>}
        <label>{t("关联课程")}<select value={associated} onChange={(event) => setAssociated(event.target.value)}
          disabled={status !== "idle"}>
          <option value="">{t("暂不关联")}</option>{data.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select></label>
        <div className="material-ai-hint"><span>{t("✦ 保存后可一键生成：")}</span><div><span>{t("✨ 摘要")}</span><span>{t("🗺 思维导图")}</span><span>{t("❓ 测验")}</span><span>{t("📚 闪卡")}</span><span>{t("🎙 播客")}</span><span>{t("🎬 视频讲解")}</span></div></div>
        <p className="muted">{t("资料保存在当前浏览器，可从课程和 Space 打开。")}</p>
        {status !== "idle" && <p role="status">{t(status === "checking" ? "正在读取资料…" : "正在保存资料…")}</p>}
        {error && <p className="resource-error" role="alert">{t(error)}</p>}
        <div className="resource-actions"><button type="submit" className="btn primary" disabled={status !== "idle"}>{t("保存并阅读")}</button>
          <button type="button" className="btn" onClick={close} disabled={status === "saving"}>{t("取消")}</button></div>
      </form>
    </Dialog>
  );
}

const spaceTabs = [
  ["files", "我的文件", FileText, "PDF、图片与文本", "peach"],
  ["notes", "我的笔记", NotebookPen, "学习笔记与课堂记录", "sky"],
  ["projects", "我的项目", FolderOpen, "持续推进的学习项目", "sage"],
  ["mistakes", "错题集", CircleAlert, "整理错题与复习重点", "peach"],
] as const;

export function Space() {
  const data = useData();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const requestedTab = search.get("tab");
  const tab = spaceTabs.find(([id]) => id === requestedTab)?.[0] ?? "files";
  const [modal, setModal] = useState<"upload" | "project" | null>(null);
  const [query, setQuery] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectCourse, setProjectCourse] = useState("");
  const [error, setError] = useState("");
  const displayed = (title: string) => title.toLowerCase().includes(query.trim().toLowerCase());
  function closeUploader() {
    setModal(null);
    if (search.has("upload")) {
      const next = new URLSearchParams(search);
      next.delete("upload");
      setSearch(next, { replace: true });
    }
  }

  return (
    <div className="resource-page">
      <section className="card resource-card-pad space-welcome-card">
          <div className="space-material-welcome">
            <div className="space-welcome-emoji" aria-hidden="true">📚</div>
            <h2>{t("开始你的学习空间")}</h2>
            <p className="space-welcome-description">{t("把课本、文章或任何材料保存在这里，AI 帮你生成摘要、思维导图、测验等学习工具")}</p>
            <button type="button" className="btn primary" onClick={() => setModal("upload")}><Plus size={16} />{t("添加第一份材料")}</button>
            <div className="space-generation-preview"><p>{t("保存材料后，AI 可一键生成")}</p>
              <div className="space-generation-grid">{[["✨", "摘要"], ["🗺", "思维导图"], ["❓", "测验"], ["📚", "闪卡"], ["🎙", "播客"], ["🎬", "视频讲解"], ["📑", "章节划分"], ["📅", "时间轴"], ["📖", "词汇"]].map(([emoji, label]) => <div className="space-generation-tile" key={label}><span aria-hidden="true">{t(emoji)}</span><span>{t(label)}</span></div>)}</div>
              <small className="muted">{t("当前 AI 生成使用模拟服务，部分能力尚待接入。")}</small>
            </div>
          </div>
      </section>
      {data.materials.length > 0 && <section className="card resource-card-pad space-recent" aria-label={t("最近学习")}>
        <div className="section-heading"><div><h2>{t("最近学习")}</h2><p className="muted">{t("从上次打开的资料继续")}</p></div><span className="badge sky">{t("继续学习")}</span></div>
        {(() => { const last = data.materials.find(item => item.id === data.lastMaterialId); return last ? <FileRow material={last} /> : <p className="muted">{t("打开一份资料后，可以从这里继续阅读。")}</p>; })()}
      </section>}
      <div className="resource-grid space-entry-grid" aria-label={t("Space 分类")}>
        {spaceTabs.map(([id, label, Icon, description, tone]) => (
          <button key={id} type="button" className={"card resource-tile space-tile " + (tab === id ? "space-selected" : "")}
            aria-pressed={tab === id} onClick={() => { setQuery(""); setSearch({ tab: id }); }}>
            <span className={"icon-box resource-ico " + tone}><Icon size={19} /></span>
            <strong>{t(label)}</strong><span className="muted">{t(description)}</span>
          </button>
        ))}
      </div>
      <section className="card resource-card-pad">
        <div className="title-row resource-section-title">
          <h2>{t(spaceTabs.find(([id]) => id === tab)?.[1])}</h2>
          <div className="resource-actions">
            <label className="resource-search"><Search size={15} /><input aria-label={t("搜索空间")} placeholder={t("搜索当前分类")}
              value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            {tab === "notes" && <Link className="btn" to="/space/notes/new"><Plus size={15} />{t(" 新建笔记")}</Link>}
            {tab === "projects" && <button type="button" className="btn" onClick={() => {
              setProjectTitle(""); setProjectDescription(""); setProjectCourse(""); setError(""); setModal("project");
            }}><Plus size={15} />{t(" 新建项目")}</button>}
          </div>
        </div>
        {tab === "files" && (data.materials.filter((item) => displayed(item.title)).map((material) =>
          <FileRow key={material.id} material={material} />))}
        {tab === "files" && !data.materials.some((item) => displayed(item.title)) &&
          <div className="empty">{t(query ? "找不到匹配的文件。" : "还没有资料，添加 PDF、图片或文本开始学习。")}</div>}
        {tab === "notes" && (data.notes.some((item) => displayed(item.title))
          ? data.notes.filter((item) => displayed(item.title)).map((note) => <NoteRow key={note.id} note={note} />)
          : <div className="empty">{t(query ? "找不到匹配的笔记。" : "还没有笔记。新建笔记，或从 PDF 生成摘要。")}</div>)}
        {tab === "projects" && (data.projects.some((item) => displayed(item.title))
          ? data.projects.filter((item) => displayed(item.title)).map((item) => (
            <article className="resource-list-row" key={item.id}>
              <span className="icon-box resource-ico sage"><FolderOpen size={17} /></span>
              <span className="resource-list-text"><strong>{item.title}</strong><small>{item.description || t("学习项目")}</small></span>
              {item.courseId && <Link className="btn soft" to={"/courses/" + item.courseId}>{t("查看关联课程")}</Link>}
            </article>
          )) : <div className="empty">{t(query ? "找不到匹配的项目。" : "还没有项目，你可以为一个长期学习目标新建项目。")}</div>)}
        {tab === "mistakes" && <div className="space-placeholder" aria-label={t("错题集功能预留")}>
          <span className="icon-box resource-ico peach"><CircleAlert size={22} /></span>
          <h3>{t("错题集功能即将开放")}</h3>
          <p className="muted">{t("这里将用于集中整理错题、查看解析和安排复习。目前先保留功能位置。")}</p>
          <span className="badge">{t("功能预留")}</span>
        </div>}
      </section>
      {(modal === "upload" || search.get("upload") === "1") && <UploadForm onClose={closeUploader} />}
      {modal === "project" && <Dialog title={t("新建项目")} close={() => setModal(null)}>
        <form className="resource-form" onSubmit={(event) => {
          event.preventDefault();
          if (!projectTitle.trim()) { setError("请输入项目名称。"); return; }
          try {
            updateData((previous) => ({
              ...previous, projects: [{
                id: newId(), title: projectTitle.trim(), description: projectDescription.trim(),
                createdAt: new Date().toISOString(), courseId: projectCourse || undefined,
              }, ...previous.projects],
            }));
            setModal(null); setQuery(""); navigate("/space?tab=projects");
          } catch { setError("无法保存项目，请重试。"); }
        }}>
          <label>{t("项目名称")}<input value={projectTitle} maxLength={80} required onChange={(event) => setProjectTitle(event.target.value)} /></label>
          <label>{t("项目说明")}<textarea rows={4} value={projectDescription} maxLength={2000} onChange={(event) => setProjectDescription(event.target.value)} /></label>
          <label>{t("关联课程")}<select value={projectCourse} onChange={(event) => setProjectCourse(event.target.value)}>
            <option value="">{t("暂不关联")}</option>{data.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select></label>
          {error && <p className="resource-error" role="alert">{t(error)}</p>}
          <button className="btn primary" type="submit">{t("保存项目")}</button>
        </form>
      </Dialog>}
    </div>
  );
}

export function MaterialPage() {
  const { materialId } = useParams();
  const data = useData();
  const material = data.materials.find((item) => item.id === materialId);
  if (!material) return <div className="empty">{t("找不到这份文件。 ")}<Link to="/space">{t("返回学习空间")}</Link></div>;
  return <MaterialWorkspace key={material.id} material={material} />;
}

function MaterialWorkspace({ material }: { material: Material }) {
  const navigate = useNavigate();
  const [action, setAction] = useState<"rename" | "delete" | null>(null);
  const [title, setTitle] = useState(material.title);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true); setError("");
    try {
      // Remove the index first so a storage failure never leaves a broken visible entry.
      updateData(previous => ({ ...previous, materials: previous.materials.filter(item => item.id !== material.id), lastMaterialId: previous.lastMaterialId === material.id ? undefined : previous.lastMaterialId }));
      if (!material.demoUrl && material.kind !== "text") await deleteMaterialFile(material.id).catch(() => {});
      navigate("/space", { replace: true });
    } catch { setError("无法删除资料，请检查本机存储后重试。"); setBusy(false); }
  }
  return <>
    <div className="resource-page material-management"><Link className="btn" to="/space">{t("返回学习空间")}</Link><button className="btn" type="button" onClick={() => { setTitle(material.title); setError(""); setAction("rename"); }}>{t("重命名")}</button><button className="btn" type="button" onClick={() => { setError(""); setAction("delete"); }}>{t("删除资料")}</button><small className="muted">{t("添加于 ")}{t(new Date(material.createdAt).toLocaleDateString(getLocale()))}</small></div>
    {material.kind === "image" || material.kind === "text" ? <SimpleMaterialReader material={material} /> : <MaterialReader material={material} />}
    {action === "rename" && <Dialog title={t("重命名资料")} close={() => setAction(null)}><form className="resource-form" onSubmit={event => { event.preventDefault(); if (!title.trim()) { setError("请输入资料名称。"); return; } try { updateData(previous => ({ ...previous, materials: previous.materials.map(item => item.id === material.id ? { ...item, title: title.trim() } : item) })); setAction(null); } catch { setError("无法保存名称，请重试。"); } }}><label>{t("资料名称")}<input value={title} required maxLength={120} onChange={event => setTitle(event.target.value)} /></label>{error && <p className="resource-error" role="alert">{t(error)}</p>}<button className="btn primary" type="submit">{t("保存名称")}</button></form></Dialog>}
    {action === "delete" && <Dialog title={t("删除资料？")} close={() => { if (!busy) setAction(null); }}><p>{t("将从本机删除「")}{material.title}{t("」。已有笔记和学习记录会保留，但不能再打开这份资料。")}</p>{error && <p className="resource-error" role="alert">{t(error)}</p>}<div className="resource-actions"><button className="btn primary" type="button" disabled={busy} onClick={() => void remove()}>{t("确认删除")}</button><button className="btn" type="button" disabled={busy} onClick={() => setAction(null)}>{t("取消")}</button></div></Dialog>}
  </>;
}

function SimpleMaterialReader({ material }: { material: Material }) {
  const data = useData();
  const navigate = useNavigate();
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const course = data.courses.find(item => item.id === material.courseId);
  useEffect(() => {
    try { updateData(previous => previous.lastMaterialId === material.id ? previous : { ...previous, lastMaterialId: material.id }); } catch { setError("无法保存最近阅读位置。"); }
    if (material.kind !== "image") return;
    let active = true; let url = "";
    void loadPdf(material.id).then(blob => { if (!blob) throw new Error("missing"); if (active) { url = URL.createObjectURL(blob); setImage(url); } }).catch(() => { if (active) setError("无法打开图片，请重新添加资料。"); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [material.id, material.kind]);
  function createNote() {
    try { const id = newId(); updateData(previous => ({ ...previous, notes: [{ id, title: material.title + " · 笔记", body: "", courseId: material.courseId, source: { courseId: material.courseId, materialId: material.id }, createdAt: new Date().toISOString() }, ...previous.notes] })); navigate(noteHref(id)); } catch { setError("无法创建笔记，请重试。"); }
  }
  return <div className="resource-page simple-material"><Header tag={t("SPACE · 学习资料")} title={material.title} subtitle={course?.title} actions={<><button className="btn" type="button" onClick={createNote}><NotebookPen size={15} />{t(" 新建笔记")}</button><Link className="btn soft" to={"/tools/flashcards?materialId=" + encodeURIComponent(material.id)}><Layers3 size={15} />{t(" 生成闪卡")}</Link>{course && <Link className="btn" to={"/courses/" + course.id + "?tab=materials"}>{t("返回课程")}</Link>}</>} />
    <p className="muted">{t("生成内容为模拟结果，当前不会读取图片或文本内容。")}</p>{error && <p className="resource-error" role="alert">{t(error)}</p>}
    <section className="card resource-card-pad simple-material-content" aria-label={t("资料内容")}>{material.kind === "text" ? <div className="material-text">{material.content}</div> : image ? <img src={image} alt={material.title} /> : !error && <p role="status">{t("正在加载图片…")}</p>}</section>
  </div>;
}

function MaterialReader({ material }: { material: Material }) {
  const data = useData();
  const mia = useMia();
  const [search, setSearch] = useSearchParams();
  const [retry, setRetry] = useState(0);
  const [cancelled, setCancelled] = useState(false);
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [zoom, setZoom] = useState(100);
  const course = data.courses.find((item) => item.id === material.courseId);
  const count = document?.numPages ?? material.pageCount;
  const requested = Number(search.get("page") || material.page);
  const page = Number.isFinite(requested) ? Math.min(count, Math.max(1, Math.trunc(requested))) : 1;
  const toolsQuery = "?materialId=" + encodeURIComponent(material.id) + "&page=" + page;

  useEffect(() => {
    if (cancelled) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const input = material.demoUrl ?? await (await loadPdf(material.id))?.arrayBuffer();
        if (!input) throw new Error("找不到本机文件");
        const pdf = await openPdf(input, controller.signal);
        if (!controller.signal.aborted) setDocument(pdf);
      } catch {
        if (!controller.signal.aborted) setError("暂时无法打开 PDF。请重试，或重新上传该文件。");
      }
    })();
    return () => controller.abort();
  }, [material.id, material.demoUrl, cancelled, retry]);

  useEffect(() => {
    if (search.get("page") !== String(page)) {
      setSearch((current) => {
        const next = new URLSearchParams(current);
        next.set("page", String(page));
        return next;
      }, { replace: true });
    }
    try {
      updateData((previous) => {
        const target = previous.materials.find((item) => item.id === material.id);
        if (!target || (target.page === page && previous.lastMaterialId === material.id)) return previous;
        return {
          ...previous, lastMaterialId: material.id,
          materials: previous.materials.map((item) => item.id === material.id ? { ...item, page } : item),
        };
      });
      setSaveError("");
    } catch { setSaveError("阅读位置暂时无法保存。"); }
  }, [material.id, page, search, setSearch]);

  function go(next: number) {
    setSearch((current) => {
      const params = new URLSearchParams(current);
      params.set("page", String(next));
      return params;
    });
  }

  async function download() {
    try {
      setSaveError("");
      const blob = material.demoUrl ? await (await fetch(material.demoUrl)).blob() : await loadPdf(material.id);
      if (!blob) throw new Error("Missing PDF");
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = material.title;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { setSaveError("无法下载该文件，请重试。"); }
  }

  return (
    <div className="resource-page reader-page">
      <Header tag={t("SPACE · 材料工作台")} title={material.title} subtitle={course?.title}
        actions={<>
          <Link className="btn" to={"/tools/summary" + toolsQuery}><NotebookPen size={15} />{t(" 转为笔记")}</Link>
          <Link className="btn soft" to={"/tools/flashcards" + toolsQuery}><Layers3 size={15} />{t(" 生成闪卡")}</Link>
          <button type="button" className="btn" onClick={() => { void download(); }}><ArrowDownToLine size={15} />{t(" 下载")}</button>
        </>} />
      {saveError && <p role="alert" className="resource-error">{t(saveError)}</p>}
      <div className="reader-switch resource-actions" aria-label={t("材料工作台视图")}>
        <button type="button" className={"btn " + (!mia.isOpen ? "soft" : "")} aria-pressed={!mia.isOpen} onClick={mia.close}>
          <BookOpen size={15} />{t(" 阅读 ")}</button>
        <button type="button" className={"btn " + (mia.isOpen ? "soft" : "")} aria-pressed={mia.isOpen} onClick={() => mia.open()}>
          <MessageCircle size={15} />{t(" Mia 对话 ")}</button>
      </div>
      <div className={"reader-grid card" + (mia.isOpen ? " reader-chat-active" : "")}>
        <aside className="reader-outline">
          <div className="title-row"><h2>{t("文档目录")}</h2><BookOpen size={16} /></div>
          <nav aria-label={t("文档目录")}>
            {Array.from({ length: count }, (_, index) => (
              <button key={index} type="button" aria-label={t("第 ") + (index + 1) + t(" 页")}
                aria-current={page === index + 1 ? "page" : undefined} onClick={() => go(index + 1)}>
                <FileText size={14} />
                <span>{t(material.demoUrl ? (index + 1) + "　" + t(samplePages[index]) : "第 " + (index + 1) + " 页")}</span>
              </button>
            ))}
          </nav>
          {course && <Link className="reader-course-link" to={"/courses/" + course.id + "?tab=materials"}><ArrowLeft size={15} /> {course.title}</Link>}
        </aside>
        <section className="reader-document" aria-label={t("PDF 阅读区")}>
          <div className="reader-toolbar">
            <div className="resource-actions">
              <button className="btn reader-icon-btn" type="button" aria-label={t("上一页")} onClick={() => go(page - 1)} disabled={page <= 1}><ChevronLeft size={17} /></button>
              <span className="badge" data-testid="pdf-page-count">{t(page)} / {t(count)}</span>
              <button className="btn reader-icon-btn" type="button" aria-label={t("下一页")} onClick={() => go(page + 1)} disabled={page >= count}><ChevronRight size={17} /></button>
              <select aria-label={t("跳转页码")} value={page} onChange={(event) => go(Number(event.target.value))}>
                {Array.from({ length: count }, (_, index) => <option key={index} value={index + 1}>{t("第 ")}{t(index + 1)}{t(" 页")}</option>)}
              </select>
            </div>
            <div className="resource-actions">
              <button className="btn reader-icon-btn" type="button" aria-label={t("缩小")} disabled={zoom <= 75} onClick={() => setZoom(zoom - 25)}>−</button>
              <span>{t(zoom)}%</span>
              <button className="btn reader-icon-btn" type="button" aria-label={t("放大")} disabled={zoom >= 175} onClick={() => setZoom(zoom + 25)}>+</button>
            </div>
          </div>
          <div className="reader-stage">
            {document ? <PdfCanvas key={page + ":" + zoom} document={document} page={page} zoom={zoom} />
              : error || cancelled ? <div className="empty">
                <p role={error ? "alert" : "status"}>{t(error || "已取消加载。")}</p>
                <button className="btn" type="button" onClick={() => { setError(""); setCancelled(false); setRetry((value) => value + 1); }}>{t("重试")}</button>
              </div> : <div className="empty"><p role="status">{t("正在加载 PDF…")}</p>
                <button className="btn" type="button" onClick={() => setCancelled(true)}>{t("取消加载")}</button></div>}
          </div>
        </section>
        <div className="reader-mia"><MiaPane variant="reader" /></div>
      </div>
    </div>
  );
}

function PdfCanvas({ document, page, zoom }: { document: PDFDocumentProxy; page: number; zoom: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    void (async () => {
      try {
        const pdfPage = await document.getPage(page);
        const canvas = canvasRef.current;
        if (!active || !canvas) return;
        const viewport = pdfPage.getViewport({ scale: zoom * Math.min(window.devicePixelRatio, 2) / 100 });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const rendering = pdfPage.render({ canvas, viewport });
        stop = () => rendering.cancel();
        await rendering.promise;
        if (active) setRendered(true);
      } catch { if (active) setError(true); }
    })();
    return () => { active = false; stop?.(); };
  }, [document, page, zoom, retry]);

  return (
    <div className="reader-paper" style={{ width: zoom + "%" }}>
      <canvas ref={canvasRef} aria-label={t("讲义第 ") + page + t(" 页")} data-testid="pdf-canvas" hidden={!rendered} />
      {!rendered && !error && <p role="status">{t("正在绘制第 ")}{t(page)}{t(" 页…")}</p>}
      {error && <div className="empty"><p role="alert">{t("无法显示第 ")}{t(page)}{t(" 页。")}</p>
        <button className="btn" type="button" onClick={() => { setError(false); setRetry((value) => value + 1); }}>{t("重试")}</button>
      </div>}
    </div>
  );
}

export function NotePage() {
  const { noteId } = useParams();
  const data = useData();
  const note = data.notes.find((item) => item.id === noteId);
  if (!note && noteId !== "new") return <div className="empty">{t("找不到这份笔记。 ")}<Link to="/space?tab=notes">{t("返回我的笔记")}</Link></div>;
  return <NoteEditor key={note?.id ?? "new"} note={note} />;
}

function NoteEditor({ note }: { note?: Note }) {
  const data = useData();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(!note);
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [courseId, setCourseId] = useState(note?.courseId ?? "");
  const [result, setResult] = useState<"saved" | "error" | null>(null);
  const origin = note?.source?.materialId ? materialHref(note.source.materialId, note.source.page) : undefined;
  const hasChanges = title.trim() !== (note?.title ?? "") || body.trim() !== (note?.body ?? "") || courseId !== (note?.courseId ?? "");
  const visibleTitle = note?.title || "新建笔记";

  return (
    <div className="resource-page">
      <Header tag={t("SPACE · 我的笔记")} title={visibleTitle} actions={<>
        {origin && <Link className="btn" to={origin}><FileText size={15} />{t(" 返回原讲义")}</Link>}
        {!editing && note && <button className="btn primary" type="button" onClick={() => {
          setTitle(note.title); setBody(note.body); setCourseId(note.courseId ?? ""); setResult(null); setEditing(true);
        }}><NotebookPen size={15} />{t(" 编辑笔记")}</button>}
        {note && <Link className="btn soft" to={"/tools/flashcards?noteId=" + note.id}><Layers3 size={15} />{t(" 从笔记生成闪卡")}</Link>}
      </>} />
      {!editing && note && <section className="card resource-card-pad resource-form note-editor" aria-label={t("笔记内容")}>
        {result === "saved" && <p role="status">{t("已保存笔记。")}</p>}
        <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", minHeight: "6rem" }}>{note.body || t("这份笔记还没有正文。")}</div>
        <div className="resource-actions"><Link className="btn" to="/space?tab=notes">{t("返回我的笔记")}</Link>
          {note.courseId && <Link className="btn" to={"/courses/" + note.courseId + "?tab=notes"}>{t("查看课程笔记")}</Link>}
        </div>
      </section>}
      {editing && <form className="card resource-card-pad resource-form note-editor" onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) { setResult("error"); return; }
        const item: Note = {
          id: note?.id ?? newId(), title: title.trim(), body: body.trim(),
          courseId: courseId || undefined, source: note?.source,
          createdAt: note?.createdAt ?? new Date().toISOString(),
        };
        try {
          updateData((previous) => ({
            ...previous,
            notes: note ? previous.notes.map((entry) => entry.id === item.id ? item : entry) : [item, ...previous.notes],
          }));
          if (!note) navigate(noteHref(item.id), { replace: true });
          setResult("saved");
          setEditing(false);
        } catch { setResult("error"); }
      }}>
        <label>{t("笔记标题")}<input required maxLength={120} value={title} onChange={(event) => { setTitle(event.target.value); setResult(null); }} /></label>
        <label>{t("关联课程")}<select value={courseId} onChange={(event) => { setCourseId(event.target.value); setResult(null); }}>
          <option value="">{t("暂不关联")}</option>{data.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select></label>
        <label>{t("笔记内容")}<textarea aria-label={t("笔记内容")} rows={11} maxLength={16000} value={body} onChange={(event) => { setBody(event.target.value); setResult(null); }} /></label>
        {result === "saved" && <p role="status">{t("已保存笔记。")}</p>}
        {result === "error" && <p role="alert" className="resource-error">{t("无法保存笔记，请检查标题和可用空间后重试。")}</p>}
        <div className="resource-actions"><button className="btn primary" type="submit" disabled={!hasChanges}>{t("保存笔记")}</button>
          {note && <button type="button" className="btn" onClick={() => {
            setTitle(note.title); setBody(note.body); setCourseId(note.courseId ?? ""); setResult(null); setEditing(false);
          }}>{t("取消修改")}</button>}
          <Link className="btn" to="/space?tab=notes">{t("返回我的笔记")}</Link>
          {note?.courseId && <Link className="btn" to={"/courses/" + note.courseId + "?tab=notes"}>{t("查看课程笔记")}</Link>}
        </div>
      </form>}
    </div>
  );
}
