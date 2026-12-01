import { randomUUID } from 'node:crypto'

export const matchesTextbookGrade = (book, grade) => book.grade === grade || Boolean(book.applicableGrades?.includes(grade))

export function setupTextbooks(db, { send, read, owns, member }) {
  db.exec(`CREATE TABLE IF NOT EXISTS textbook_profiles (student_id TEXT PRIMARY KEY REFERENCES accounts(id), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS textbook_catalog (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS textbook_school_directory (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS textbook_usage (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS class_textbooks (class_id TEXT NOT NULL REFERENCES classrooms(id), period TEXT NOT NULL, subject TEXT NOT NULL, textbook_id TEXT NOT NULL REFERENCES textbook_catalog(id), PRIMARY KEY(class_id,period,subject));`)
  const fields = ['country','province','city','district','school','grade','year','term']
  const bookFields = ['subject','publisher','title','grade','volume','edition','isbn']
  const clean = (v, max = 120) => typeof v === 'string' && v.length <= max ? v.trim() : null
  const books = () => db.prepare('SELECT id,data FROM textbook_catalog').all().map(r => ({ ...JSON.parse(r.data), id: r.id }))
  const profile = id => JSON.parse(db.prepare('SELECT data FROM textbook_profiles WHERE student_id=?').get(id)?.data || 'null')
  const validContext = b => b && fields.every(k => clean(b[k]) !== null) && b.country && b.grade && /^\d{4}-\d{4}$/.test(b.year) && Number(b.year.slice(5)) === Number(b.year.slice(0,4)) + 1 && ['first','second'].includes(b.term)
  return async (req, res, path, user) => {
    const reply = (status, body) => { send(res, status, body); return true }
    if (path === '/api/v1/textbooks/catalog') {
      if (req.method === 'GET') return reply(200, books())
      if (req.method === 'POST') {
        if (!['teacher','student'].includes(user.role)) return reply(403, { error: 'forbidden' })
        const b = await read(req)
        if (!b || !bookFields.every(k => clean(b[k]) !== null) || !['subject','publisher','title','grade','volume','edition'].every(k => b[k].trim()) || (b.isbn && !validIsbn(b.isbn))) return reply(400, { error: 'invalid_input' })
        const value = Object.fromEntries(bookFields.map(k => [k, clean(b[k])]))
        if (value.isbn) value.isbn = value.isbn.replace(/[-\s]/g, '').toUpperCase()
        const existing = books().find(book => bookFields.every(k => book[k] === value[k]))
        if (existing) return reply(200, existing)
        const id = randomUUID(), data = { ...value, source: 'user_entered', verified: false }
        db.prepare('INSERT INTO textbook_catalog VALUES (?,?)').run(id, JSON.stringify(data))
        return reply(201, { id, ...data })
      }
    }
    if (path === '/api/v1/textbooks/profile') {
      if (user.role !== 'student') return reply(403, { error: 'forbidden' })
      if (req.method === 'GET') return reply(200, profile(user.id))
      if (req.method === 'POST') {
        const b = await read(req)
        if (!validContext(b) || !Array.isArray(b.selections) || b.selections.length > 30) return reply(400, { error: 'invalid_input' })
        const all = books(), subjects = new Set()
        for (const item of b.selections) {
          const book = item && all.find(book => book.id === item.textbookId)
          if (!book || !matchesTextbookGrade(book,b.grade) || (book.country && book.country !== b.country) || subjects.has(book.subject)) return reply(400, { error: 'invalid_selection' })
          subjects.add(book.subject)
        }
        const data = { ...Object.fromEntries(fields.map(k => [k, clean(b[k])])), selections: b.selections.map(item => ({ textbookId: item.textbookId })), confirmedAt: new Date().toISOString() }
        db.prepare('INSERT INTO textbook_profiles VALUES (?,?) ON CONFLICT(student_id) DO UPDATE SET data=excluded.data').run(user.id, JSON.stringify(data))
        return reply(200, data)
      }
    }
    if (path === '/api/v1/textbooks/schools' && req.method === 'GET') {
      if (user.role !== 'student') return reply(403, { error: 'forbidden' })
      // Only an explicitly maintained directory is searchable. Private student
      // profiles never become a shared school directory.
      return reply(200, db.prepare('SELECT data FROM textbook_school_directory').all().map(r => JSON.parse(r.data)))
    }
    if (path === '/api/v1/textbooks/recommendations' && req.method === 'GET') {
      if (user.role !== 'student') return reply(403, { error: 'forbidden' })
      const rows = db.prepare(`SELECT c.id AS classId,c.name AS className,t.period,t.textbook_id AS textbookId FROM memberships m JOIN classrooms c ON c.id=m.classroom_id JOIN class_textbooks t ON t.class_id=c.id WHERE m.student_id=?`).all(user.id)
      const params = new URL(req.url, 'http://localhost').searchParams
      const context = params.has('country') ? Object.fromEntries(fields.map(k => [k,params.get(k) || ''])) : profile(user.id)
      const all = books()
      if (context && validContext(context)) {
        const usedSubjects = new Set(rows.filter(r => r.period === `${context.year}:${context.term}`).map(r => all.find(b => b.id === r.textbookId)?.subject))
        const usage = db.prepare('SELECT id,data FROM textbook_usage').all().map(r => ({...JSON.parse(r.data),id:r.id}))
          .filter(r => ['country','year','term','grade'].every(k => r[k] === context[k]) && ['province','city','district','school'].every(k => !r[k] || r[k] === context[k]))
          .sort((a,b) => Number(Boolean(b.school))-Number(Boolean(a.school)))
        for (const item of usage) {
          const book = all.find(b => b.id === item.textbookId)
          if (!book || usedSubjects.has(book.subject)) continue
          rows.push({classId:item.id,className:item.school || '地区推荐 / Regional suggestion',period:`${item.year}:${item.term}`,textbookId:book.id,source:item.source,verifiedAt:item.verifiedAt,verified:item.verified})
          // Keep alternative regional candidates visible, but prefer verified school records.
          if (item.school && item.verified) usedSubjects.add(book.subject)
        }
      }
      return reply(200, rows)
    }
    const classMatch = path.match(/^\/api\/v1\/classrooms\/([^/]+)\/textbooks$/)
    if (classMatch) {
      const id = classMatch[1]
      if (!owns(id,user) && !member(id,user)) return reply(404, { error: 'not_found' })
      if (req.method === 'GET') return reply(200, db.prepare('SELECT period,subject,textbook_id AS textbookId FROM class_textbooks WHERE class_id=?').all(id))
      if (req.method === 'POST') {
        if (!owns(id,user)) return reply(403, { error: 'forbidden' })
        const b = await read(req), book = books().find(v => v.id === b.textbookId)
        if (!book || !/^\d{4}-\d{4}:(first|second)$/.test(b.period || '') || Number(b.period.slice(5,9)) !== Number(b.period.slice(0,4))+1) return reply(400, { error: 'invalid_input' })
        db.prepare('INSERT INTO class_textbooks VALUES (?,?,?,?) ON CONFLICT(class_id,period,subject) DO UPDATE SET textbook_id=excluded.textbook_id').run(id,b.period,book.subject,book.id)
        return reply(200, { ok: true })
      }
    }
    const parentMatch = path.match(/^\/api\/v1\/students\/([^/]+)\/textbooks$/)
    if (parentMatch && req.method === 'GET') {
      const allowed = user.role === 'parent' && db.prepare("SELECT id FROM guardian_relationships WHERE student_id=? AND parent_id=? AND status='active'").get(parentMatch[1],user.id)
      if (!allowed) return reply(404, { error: 'not_found' })
      const value = profile(parentMatch[1]), all = books()
      return reply(200, value ? { grade: value.grade, year: value.year, term: value.term, books: value.selections.map(s => all.find(b => b.id === s.textbookId)) } : null)
    }
    return false
  }
}

export function validIsbn(input) {
  const value = input.replace(/[-\s]/g, '').toUpperCase()
  if (/^97[89]\d{10}$/.test(value)) return [...value].reduce((sum,n,i) => sum + Number(n)*(i%2 ? 3 : 1),0)%10 === 0
  if (/^\d{9}[\dX]$/.test(value)) return [...value].reduce((sum,n,i) => sum + (n === 'X' ? 10 : Number(n))*(10-i),0)%11 === 0
  return false
}
