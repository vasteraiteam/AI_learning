import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getLocale, t } from '../core/i18n'
import { useData, updateData } from '../core/store'
import { chinaRegionChoices } from '../core/china-regions'
import { matchesTextbookGrade, textbookVersion } from '../core/textbook-options'
import './textbooks.css'

export type Textbook = { id: string; subject: string; publisher: string; series?: string; title: string; grade: string; applicableGrades?: string[]; country?: string; volume: string; edition: string; isbn: string; source?: string; verified?: boolean; verifiedAt?: string; verifiedScope?: string; hidden?: boolean }
type School = { country: string; province: string; city: string; district: string; school: string }
type DirectorySchool = School & { verified?: boolean; source?: string; sourceYear?: number }
type Education = School & { grade: string; year: string; term: string; selections: { textbookId: string }[] }

function syncStudentProfile(education: Education) {
  updateData(current => ({
    ...current,
    profile: { ...current.profile, school: education.school, grade: education.grade, city: education.city },
  }))
}
type Recommendation = { classId: string; className: string; period: string; textbookId: string; source?: string; verifiedAt?: string; verified?: boolean }
const label = (zh: string, en: string) => getLocale().startsWith('en') ? en : zh
const currentYear = () => { const now = new Date(); const y = now.getFullYear() - (now.getMonth() < 8 ? 1 : 0); return `${y}-${y+1}` }
const uniqueChoices = (values: string[]) => [...new Set(values.filter(Boolean))]
const academicYears = (saved = '') => {
  const year = Number(currentYear().slice(0,4))
  return uniqueChoices([saved,...Array.from({length:7},(_,i) => `${year-3+i}-${year-2+i}`)]).sort().reverse()
}
function ChoiceField({ title, value, options, onChange, placeholder, disabled = false, required = false, optionLabels = {} }: {
  title: string; value: string; options: string[]; onChange: (value: string) => void; placeholder: string; disabled?: boolean; required?: boolean; optionLabels?: Record<string,string>
}) {
  return <label>{title}<select aria-label={title} value={value} required={required} disabled={disabled} onChange={e => onChange(e.target.value)}>
    <option value="">{placeholder}</option>{uniqueChoices([value,...options]).map(v => <option key={v} value={v}>{optionLabels[v] || t(v)}</option>)}
  </select></label>
}
export async function textbookApi<T>(path: string, body?: unknown): Promise<T> {
  const token = sessionStorage.getItem('ailo.collaboration.token')
  if (!token) throw new Error('login')
  const response = await fetch('/api/v1' + path, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  if (!response.ok) throw new Error(String(response.status))
  return response.json() as Promise<T>
}
const bookName = (b: Textbook) => [b.subject,b.series,b.publisher,b.grade,b.volume,b.edition].filter(Boolean).join(' · ')

export function BookEntry({ onAdded }: { onAdded: (book: Textbook) => void }) {
  const [error,setError] = useState(''), [busy,setBusy] = useState(false)
  return <details className="textbook-entry"><summary>{label('找不到教材？手动录入', 'Missing textbook? Add it manually')}</summary><form className="growth-form" onSubmit={e => {
    e.preventDefault(); const form = e.currentTarget; const data = Object.fromEntries(new FormData(form)); setBusy(true); setError('')
    void textbookApi<Textbook>('/textbooks/catalog',data).then(book => { onAdded(book); form.reset() }).catch(() => setError(label('无法录入，请检查字段和 ISBN 校验码后重试。','Could not add textbook. Check the fields and ISBN checksum.'))).finally(() => setBusy(false))
  }}><div className="textbook-fields">{[
    ['subject','学科','Subject'],['title','教材名称','Title'],['publisher','出版社 / 版本','Publisher / series'],['grade','年级','Grade'],['volume','册次（如上册）','Volume'],['edition','版次 / 出版年份','Edition / publication year'],['isbn','ISBN（选填）','ISBN (optional)'],
  ].map(([name,zh,en]) => <label key={name}>{label(zh,en)}<input name={name} required={name !== 'isbn'} maxLength={120} /></label>)}</div><p className="muted">{label('请对照教材版权页填写。录入内容标记为用户提供，尚未核实。','Copy the copyright page. Entries are user supplied and unverified.')}</p>{error && <p role="alert">{error}</p>}<button className="btn" disabled={busy}>{label('保存到教材目录','Add to textbook directory')}</button></form></details>
}

export function SchoolTextbooks() {
  const { profile } = useData()
  const countryPreference = useRef(profile.region)
  const [draft,setDraft] = useState<Education>({ country: profile.region,province:'',city:profile.city,district:'',school:profile.school,grade:profile.grade,year:currentYear(),term:'first',selections:[] })
  const [books,setBooks] = useState<Textbook[]>([]),[schools,setSchools] = useState<DirectorySchool[]>([]),[recommendations,setRecommendations] = useState<Recommendation[]>([])
  const [ready,setReady] = useState(false),[error,setError] = useState(''),[notice,setNotice] = useState(''),[busy,setBusy] = useState(false)
  const token = sessionStorage.getItem('ailo.collaboration.token')
  useEffect(() => {
    if (!token) return
    let active = true
    Promise.all([textbookApi<Education | null>('/textbooks/profile'), textbookApi<Textbook[]>('/textbooks/catalog'), textbookApi<DirectorySchool[]>('/textbooks/schools'), textbookApi<Recommendation[]>('/textbooks/recommendations')]).then(([p,b,s,r]) => { if (active) { if(p) {setDraft(p.country===countryPreference.current ? p : {...p,country:countryPreference.current,province:'',city:'',district:'',school:'',selections:[]});if(p.country===countryPreference.current) syncStudentProfile(p)}setBooks(b);setSchools(s);setRecommendations(r);setReady(true);setError('') } }).catch(() => { if(active) setError(label('无法加载教材配置，请刷新重试。','Could not load textbook settings. Refresh and retry.')) })
    return () => { active = false }
  },[token])
  const contextKey = JSON.stringify(Object.fromEntries(Object.entries(draft).filter(([k]) => k !== 'selections' && k !== 'confirmedAt')))
  useEffect(() => {
    if (!ready) return
    let active = true
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(JSON.parse(contextKey) as Record<string,string>)
      void textbookApi<Recommendation[]>('/textbooks/recommendations?'+params.toString()).then(r => {if(active)setRecommendations(r)}).catch(() => {if(active)setRecommendations([])})
    },300)
    return () => {active=false;clearTimeout(timer)}
  },[contextKey,ready])
  const selectedBooks = draft.selections.map(s => books.find(b => b.id === s.textbookId)).filter((b): b is Textbook => Boolean(b))
  const choose = (book: Textbook) => { setDraft(d => ({...d,selections:[...d.selections.filter(s => books.find(b => b.id === s.textbookId)?.subject !== book.subject),{textbookId:book.id}]}));setNotice('') }
  const change = (key: keyof School | 'grade' | 'year' | 'term', value: string) => {
    if(key==='country') {
      countryPreference.current=value
      updateData(current=>({...current,profile:{...current.profile,region:value,miaLanguage:value==='中国'?'简体中文':'English'}}))
    }
    setNotice('');setDraft(d => ({...d,[key]:value,...(['country','province','city','district'].includes(key) ? Object.fromEntries(['country','province','city','district','school'].slice(['country','province','city','district','school'].indexOf(key)+1).map(k => [k,''])) : {}),...(['country','grade','year','term'].includes(key) ? {selections:[]} : {})}))
  }
  const locationFields = [
    ['province','省份 / 州','Province / state'],['city','城市','City'],['district','区 / 县','District / county'],['school','学校（选填）','School (optional)'],
  ] as const
  const locationOptions = (key: typeof locationFields[number][0]) => {
    const parents = ['country','province','city','district','school'] as const
    const schoolChoices = schools.filter(s => parents.slice(0,parents.indexOf(key)).every(parent => s[parent] === draft[parent])).map(s => s[key])
    const regionChoices = draft.country === '中国' && key !== 'school' ? chinaRegionChoices(key,draft.province,draft.city) : []
    return uniqueChoices([...regionChoices,...schoolChoices])
  }
  const localSchools = schools.filter(s => ['country','province','city','district'].every(k => s[k as keyof School] === draft[k as keyof School]))
  const schoolLabels = Object.fromEntries(uniqueChoices(localSchools.map(s=>s.school)).map(name => [name,localSchools.some(s=>s.school===name && s.verified) ? t(name) : `${t(name)}${label('（待核对）',' (unverified)')}`]))
  const selectedSchool = localSchools.find(s=>s.school===draft.school && s.verified) || localSchools.find(s=>s.school===draft.school)
  const grades = draft.country === '中国'
    ? ['一年级','二年级','三年级','四年级','五年级','六年级','七年级','八年级','九年级','高一','高二','高三']
    : Array.from({length:13},(_,i) => `${draft.country === '美国' ? 'Grade' : 'Year'} ${i+1}`)
  return <section className="card growth-card textbook-settings" id="school-textbooks"><div className="title-row"><h2>{label('学校与教材','School and textbooks')}</h2><Link className="btn" to="/courses">{label('查看课程','View courses')}</Link></div>
    <p className="muted">{label('选择学校和年级，逐科确认教材。学校可跳过，修改年级或学期后需重新确认。','Choose your school and grade, then confirm each subject. School is optional. Reconfirm after changing grade or term.')}</p>
    <div className="textbook-fields"><ChoiceField title={label('国家或地区','Country or region')} value={draft.country} options={['中国','新加坡','英国','美国','其他']} onChange={v => change('country',v)} placeholder={label('请选择国家或地区','Choose country or region')} required /></div>
    <p className="muted">{t('界面语言随国家或地区自动切换')}</p>
    {!token ? <Link className="btn" to="/login">{label('登录后设置教材','Sign in to configure textbooks')}</Link> : <>
    {error && <p role="alert">{error}</p>}{!ready ? <p role="status">{label('正在加载…','Loading…')}</p> : <>
    <form className="growth-form" onSubmit={e => {e.preventDefault();setBusy(true);setError('');setNotice('');void textbookApi<Education>('/textbooks/profile',draft).then(p => {setDraft(p);syncStudentProfile(p);setNotice(label('已保存并确认教材，可到课程页查看匹配结果。','Textbooks confirmed and saved. Check your courses for matches.'))}).catch(() => setError(label('保存失败，请检查学年、年级和教材后重试。','Could not save. Check the academic year, grade and textbooks.'))).finally(() => setBusy(false)) }}>
    <div className="textbook-fields">
    {locationFields.map(([key,zh,en],index) => {
      const options = locationOptions(key)
      const parent = index === 0 ? draft.country : draft[locationFields[index-1][0]]
      const placeholder = key === 'school' ? label('暂不选择学校','Skip school for now') : !parent ? label('请先选择上一级地区','Choose the preceding region first') : !options.length ? label('暂无目录数据','No directory data yet') : label('请选择','Please select')
      return <ChoiceField key={key} title={label(zh,en)} value={draft[key]} options={options} optionLabels={key === 'school' ? schoolLabels : undefined} onChange={v => change(key,v)} placeholder={placeholder} disabled={key !== 'school' && !draft[key] && (!parent || !options.length)} />
    })}
    <ChoiceField title={label('年级','Grade')} value={draft.grade} options={uniqueChoices([...grades,...books.filter(b=>!b.country || b.country===draft.country).flatMap(b => b.applicableGrades || [b.grade])])} onChange={v => change('grade',v)} placeholder={label('请选择年级','Choose grade')} required />
    <ChoiceField title={label('学年','Academic year')} value={draft.year} options={academicYears(draft.year)} onChange={v => change('year',v)} placeholder={label('请选择学年','Choose academic year')} required />
    <label>{label('学期','Term')}<select value={draft.term} onChange={e => change('term',e.target.value)}><option value="first">{label('第一学期','First term')}</option><option value="second">{label('第二学期','Second term')}</option></select></label></div>
    {draft.country === '中国' && draft.province === '湖北省' && <p className="muted">{label('湖北学校目录仍在补全，非全省完整名单。标有“待核对”的学校来自公开目录，请核对校名；学校与教材版本需分别确认。','The Hubei directory is partial. Check names marked unverified. Confirm textbook editions separately.')}</p>}
    {selectedSchool?.source && <p className="muted">{label('学校来源：','School source: ')}{selectedSchool.source}{selectedSchool.sourceYear ? label(`（${selectedSchool.sourceYear}年名录）`,` (${selectedSchool.sourceYear} directory)`) : ''}</p>}
    {!schools.some(s => s.country === draft.country) && <p className="muted">{label('当前国家的学校目录尚未接入，可先选择年级和教材，学校以后补选。已有保存的信息会保留。','The school directory for this country is not available yet. Choose your grade and textbooks first; add your school later. Saved information is preserved.')}</p>}
    <div className="textbook-selected"><h3>{label('各科教材','Textbooks by subject')}</h3>{selectedBooks.map(b => <div className="textbook-row" key={b.id}><span><strong>{b.subject}</strong><small>{bookName(b)}</small></span><button type="button" className="btn" onClick={() => setDraft(d => ({...d,selections:d.selections.filter(s => s.textbookId !== b.id)}))}>{label('移除','Remove')}</button></div>)}{!selectedBooks.length && <p className="muted">{label('尚未确认教材，请从下方目录或班级推荐中选择。','No confirmed textbooks. Choose from the directory or class recommendations below.')}</p>}</div>
    <button className="btn primary" disabled={busy}>{label('确认并保存','Confirm and save')}</button></form>
    {notice && <p role="status">{notice}</p>}
    <h3>{label('教材推荐 · 请核对后选择','Textbook recommendations · confirm before using')}</h3>{recommendations.filter(r => {const b=books.find(b=>b.id===r.textbookId);return r.period === `${draft.year}:${draft.term}` && b && !b.hidden && matchesTextbookGrade(b,draft.grade)}).map(r => { const b = books.find(b => b.id === r.textbookId)!;return <div className="textbook-row" key={r.classId+b.id}><span>{r.className}<small>{bookName(b)}</small>{r.source && <small>{r.source} · {r.verifiedAt} · {r.verified ? label('已核实','Verified') : label('待核对','Please verify')}</small>}</span><button className="btn" disabled={draft.selections.some(s => s.textbookId===b.id)} onClick={() => choose(b)}>{label('选用','Use textbook')}</button></div>})}
    <TextbookDirectory key={draft.country+draft.grade} books={books.filter(b => !b.hidden && matchesTextbookGrade(b,draft.grade) && (!b.country || b.country===draft.country))} choose={choose} selected={draft.selections.map(s => s.textbookId)}/>
    <BookEntry onAdded={b => {setBooks(all => [...all.filter(v => v.id!==b.id),b]);setNotice(label('教材已录入，请选择并确认保存。','Textbook added. Select it and confirm your settings.'))}}/>
    </> }</>}
  </section>
}

function TextbookDirectory({books,choose,selected}: {books:Textbook[];choose:(b:Textbook)=>void;selected:string[]}) {
  const [subject,setSubject] = useState(''),[version,setVersion] = useState(''),[volume,setVolume] = useState(''),[limit,setLimit] = useState(18)
  const available = books.filter(b => (!subject || b.subject === subject) && (!version || textbookVersion(b) === version) && (!volume || b.volume === volume))
  const visible = [...available].sort((a,b)=>Number(Boolean(a.verified))-Number(Boolean(b.verified))).slice(0,limit)
  return <div className="textbook-directory"><h3>{label('教材目录（当前年级）','Textbook directory (current grade)')}</h3>
    <div className="textbook-fields">
      <ChoiceField title={label('筛选学科','Filter subject')} value={subject} options={books.map(b => b.subject)} onChange={v => {setSubject(v);setVersion('');setVolume('');setLimit(18)}} placeholder={label('全部学科','All subjects')} />
      <ChoiceField title={label('筛选教材版本','Filter publisher / series')} value={version} options={books.filter(b => !subject || b.subject===subject).map(textbookVersion)} onChange={v => {setVersion(v);setVolume('');setLimit(18)}} placeholder={label('全部版本','All publishers / series')} />
      <ChoiceField title={label('筛选册次','Filter volume')} value={volume} options={books.filter(b => (!subject || b.subject===subject) && (!version || textbookVersion(b)===version)).map(b => b.volume)} onChange={v=>{setVolume(v);setLimit(18)}} placeholder={label('全部册次','All volumes')} />
    </div>
    {books.some(b=>b.verifiedScope==='catalog_metadata') && <p className="muted">{label('版本、出版社与册次已对照国家平台目录核对；请按课本确认修订版次。目录不代表所选学校实际采用。','Series, publishers and volumes checked against the national platform. Confirm the revision against your book; listings do not establish school adoption.')}</p>}
    {visible.map(b => <div className="textbook-row" key={b.id}><span><strong>{b.title}</strong><small>{bookName(b)} · {b.verified ? label(b.verifiedScope==='catalog_metadata' ? '目录已核对' : '已核实','Catalogue checked') : label('用户提供，未核实','User supplied, unverified')}{b.verifiedAt ? ' · '+b.verifiedAt : ''}</small>{b.source && <small>{b.source}</small>}</span><button type="button" className="btn" disabled={selected.includes(b.id)} onClick={() => choose(b)}>{selected.includes(b.id) ? label('已选择','Selected') : label('选择','Select')}</button></div>)}
    {available.length>limit && <button type="button" className="btn" onClick={()=>setLimit(n=>n+18)}>{label(`显示更多（还有 ${available.length-limit} 本）`,`Show more (${available.length-limit} remaining)`)}</button>}
    {!available.length && <p className="muted">{label(books.length ? '暂无符合条件的教材，请调整筛选。' : '暂无当前年级的教材，可对照版权页录入。',books.length ? 'No matching textbooks. Adjust your filters.' : 'No textbooks for this grade yet. Add one from its copyright page.')}</p>}</div>
}

export function ClassTextbooks({classId}:{classId:string}) {
  const [books,setBooks] = useState<Textbook[]>([]),[rows,setRows] = useState<{period:string;textbookId:string}[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  useEffect(() => {let active=true;Promise.all([textbookApi<Textbook[]>('/textbooks/catalog'),textbookApi<{period:string;textbookId:string}[]>(`/classrooms/${classId}/textbooks`)]).then(([b,r])=>{if(active){setBooks(b);setRows(r)}}).catch(()=>{if(active)setError(label('无法加载班级教材','Could not load class textbooks'))});return ()=>{active=false}},[classId])
  return <section className="card collab-panel"><h2>{label('班级教材','Class textbooks')}</h2><p className="muted">{label('配置后由学生在设置中确认，不会覆盖学生已选教材。','Students confirm these in Settings. Existing choices are preserved.')}</p>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<form onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));setBusy(true);setError('');setNotice('');void textbookApi(`/classrooms/${classId}/textbooks`,{textbookId:data.textbookId,period:`${data.year}:${data.term}`}).then(()=>textbookApi<{period:string;textbookId:string}[]>(`/classrooms/${classId}/textbooks`)).then(r=>{setRows(r);setNotice(label('已更新班级推荐','Class recommendation updated'))}).catch(()=>setError(label('保存失败，请检查学年后重试','Could not save. Check the academic year.'))).finally(()=>setBusy(false))}}>
  <label>{label('学年','Academic year')}<input name="year" required defaultValue={currentYear()} pattern="\d{4}-\d{4}"/></label><label>{label('学期','Term')}<select name="term"><option value="first">{label('第一学期','First term')}</option><option value="second">{label('第二学期','Second term')}</option></select></label><label>{label('教材','Textbook')}<select name="textbookId" required><option value="">{label('选择教材','Choose textbook')}</option>{books.filter(b=>!b.hidden).map(b=><option key={b.id} value={b.id}>{bookName(b)}</option>)}</select></label><button className="btn primary" disabled={busy}>{label('发布教材推荐','Publish textbook recommendation')}</button></form>
  {rows.map(r=><p key={r.period+r.textbookId}>{r.period.replace(':first',' · '+label('第一学期','First term')).replace(':second',' · '+label('第二学期','Second term'))} · {books.find(b=>b.id===r.textbookId) ? bookName(books.find(b=>b.id===r.textbookId)!) : ''}</p>)}<BookEntry onAdded={b=>setBooks(all=>[...all.filter(v=>v.id!==b.id),b])}/></section>
}

export function TextbookCourses() {
  const data=useData(),[profile,setProfile]=useState<Education|null>(null),[books,setBooks]=useState<Textbook[]>([]),[error,setError]=useState('')
  useEffect(()=>{if(!sessionStorage.getItem('ailo.collaboration.token'))return;let active=true;Promise.all([textbookApi<Education|null>('/textbooks/profile'),textbookApi<Textbook[]>('/textbooks/catalog')]).then(([p,b])=>{if(active){setProfile(p);setBooks(b)}}).catch(()=>{if(active)setError(label('教材匹配暂不可用，请刷新重试。','Textbook matching unavailable. Refresh and retry.'))});return()=>{active=false}},[])
  return <section className="card resource-card-pad textbook-matches"><div className="title-row"><h2>{label('按教材学习','Learn with your textbooks')}</h2><Link className="btn" to="/settings#school-textbooks">{label('学校与教材','School and textbooks')}</Link></div>{error&&<p role="alert">{error}</p>}{!profile?.selections.length ? <p className="muted">{label('先确认各科教材，再查看精确匹配的课程。','Confirm your textbooks to see exact course matches.')}</p> : profile.selections.map(s=>{const b=books.find(b=>b.id===s.textbookId);if(!b)return null;const matches=data.courses.filter(c=>c.textbookId===b.id);return <div className="textbook-row" key={b.id}><span><strong>{bookName(b)}</strong>{matches.length ? matches.map(c=><Link key={c.id} to={'/courses/'+c.id}>{c.title}</Link>) : <small>{label('暂无匹配课程。可将自己创建的课程关联至此教材。','No matching courses yet. Link your own course to this textbook.')}</small>}</span><select aria-label={label('关联课程：','Link course: ')+b.subject} value="" onChange={e=>{const id=e.target.value;updateData(d=>({...d,courses:d.courses.map(c=>c.id===id?{...c,textbookId:b.id}:c)}))}}><option value="">{label('关联已有课程','Link an existing course')}</option>{data.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></div>})}<p className="muted">{label('仅按明确关联的教材匹配；通用课程保留在下方。','Only explicitly linked textbooks count as matches. General courses remain below.')}</p></section>
}

export function ParentTextbooks({studentId}:{studentId:string}) {
  const [value,setValue]=useState<{grade:string;year:string;term:string;books:Textbook[]}|null>(null),[error,setError]=useState('')
  useEffect(()=>{const controller=new AbortController();const load=()=>{void textbookApi<typeof value>(`/students/${studentId}/textbooks`).then(v=>{if(!controller.signal.aborted){setValue(v);setError('')}}).catch(()=>{if(!controller.signal.aborted){setValue(null);setError(label('无法读取教材或授权已撤销','Textbooks unavailable or permission revoked'))}})};load();const timer=window.setInterval(load,10000);return()=>{controller.abort();clearInterval(timer)}},[studentId])
  return <div><h3>{label('已确认教材','Confirmed textbooks')}</h3>{error?<p role="alert">{error}</p>:value?<><p>{value.grade} · {value.year} · {value.term==='first'?label('第一学期','First term'):label('第二学期','Second term')}</p>{value.books.map(b=><p key={b.id}>{bookName(b)}</p>)}</>:<p className="muted">{label('尚未确认教材','No confirmed textbooks yet')}</p>}</div>
}
