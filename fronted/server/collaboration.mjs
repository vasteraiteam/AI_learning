import { createServer } from 'node:http'
import { setupTextbooks } from './textbooks.mjs'
import { setupFamilyWorkspace } from './family-workspace.mjs'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto'

// Development service: bind to localhost. Production needs HTTPS, managed secrets,
// rate limiting, account recovery, backups and an external security review.
export function createCollaborationServer(databasePath = ':memory:') {
  const db = new DatabaseSync(databasePath)
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS classrooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, teacher_id TEXT NOT NULL REFERENCES accounts(id));
    CREATE TABLE IF NOT EXISTS invitations (token_hash TEXT PRIMARY KEY, classroom_id TEXT NOT NULL REFERENCES classrooms(id), expires_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS memberships (classroom_id TEXT NOT NULL REFERENCES classrooms(id), student_id TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(classroom_id, student_id));
    CREATE TABLE IF NOT EXISTS assignments (id TEXT PRIMARY KEY, classroom_id TEXT NOT NULL REFERENCES classrooms(id), title TEXT NOT NULL, instructions TEXT NOT NULL, due_at TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS submissions (id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL REFERENCES assignments(id), student_id TEXT NOT NULL REFERENCES accounts(id), text TEXT NOT NULL, submitted_at TEXT NOT NULL, feedback TEXT, feedback_at TEXT, UNIQUE(assignment_id, student_id));
    CREATE TABLE IF NOT EXISTS guardian_relationships (id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES accounts(id), student_id TEXT NOT NULL REFERENCES accounts(id), status TEXT NOT NULL, share_feedback INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, UNIQUE(parent_id, student_id));
    CREATE TABLE IF NOT EXISTS guardian_events (id TEXT PRIMARY KEY, relationship_id TEXT NOT NULL REFERENCES guardian_relationships(id), actor_id TEXT NOT NULL REFERENCES accounts(id), action TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS guardian_goals (id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES accounts(id), student_id TEXT NOT NULL REFERENCES accounts(id), title TEXT NOT NULL, description TEXT NOT NULL, target_date TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, assignment_id TEXT REFERENCES assignments(id), submission_id TEXT REFERENCES submissions(id), owner_id TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, content BLOB NOT NULL);`)
  const hash = value => createHash('sha256').update(value).digest('hex')
  const text = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(body)) }
  const read = async req => {
    let body = ''
    for await (const chunk of req) { body += chunk; if (body.length > 16384) throw new Error('large') }
    return JSON.parse(body || '{}')
  }
  const account = req => {
    const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    return token && db.prepare('SELECT a.id, a.name, a.role FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?').get(hash(token), Date.now())
  }
  const owns = (id, user) => user.role === 'teacher' && db.prepare('SELECT id FROM classrooms WHERE id=? AND teacher_id=?').get(id, user.id)
  const member = (id, user) => user.role === 'student' && db.prepare('SELECT student_id FROM memberships WHERE classroom_id=? AND student_id=?').get(id, user.id)
  const textbookRoute = setupTextbooks(db, { send, read, owns, member })
  const familyRoute = setupFamilyWorkspace(db, { send, read, text })
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname
      if (!path.startsWith('/api/v1/')) return send(res, 404, { error: 'not_found' })
      if (req.method === 'POST' && path === '/api/v1/register') {
        const b = await read(req), name = text(b.name, 80), email = text(b.email, 254)?.toLowerCase(), password = b.password
        if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 10 || password.length > 256 || !['student', 'teacher', 'parent'].includes(b.role)) return send(res, 400, { error: 'invalid_input' })
        if (db.prepare('SELECT id FROM accounts WHERE email=?').get(email)) return send(res, 409, { error: 'account_exists' })
        const salt = randomBytes(16).toString('hex'), id = randomUUID()
        db.prepare('INSERT INTO accounts VALUES (?,?,?,?,?)').run(id, name, email, salt + ':' + scryptSync(password, salt, 64).toString('hex'), b.role)
        return send(res, 201, { id, name, role: b.role })
      }
      if (req.method === 'POST' && path === '/api/v1/login') {
        const b = await read(req), email = text(b.email, 254)?.toLowerCase(), row = email && db.prepare('SELECT * FROM accounts WHERE email=?').get(email)
        if (!row || typeof b.password !== 'string' || b.password.length > 256) return send(res, 401, { error: 'invalid_credentials' })
        const [salt, expected] = row.password.split(':'), actual = scryptSync(b.password, salt, 64), stored = Buffer.from(expected, 'hex')
        if (!timingSafeEqual(actual, stored)) return send(res, 401, { error: 'invalid_credentials' })
        const token = randomBytes(32).toString('hex')
        db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(token), row.id, Date.now() + 86400000)
        return send(res, 200, { token, account: { id: row.id, name: row.name, role: row.role } })
      }
      const user = account(req)
      if (!user) return send(res, 401, { error: 'unauthorized' })
      if (req.method === 'GET' && path === '/api/v1/me') return send(res, 200, user)
      if (req.method === 'POST' && path === '/api/v1/logout') { db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(req.headers.authorization.slice(7))); return send(res, 200, { ok: true }) }
      if (await textbookRoute(req, res, path, user)) return
      if (await familyRoute(req, res, path, user)) return
      const fileMatch = path.match(/^\/api\/v1\/(assignments|submissions)\/([^/]+)\/attachments(?:\/([^/]+))?$/)
      if (fileMatch) {
        const [, kind, resourceId, fileId] = fileMatch
        const row = kind === 'assignments'
          ? db.prepare('SELECT classroom_id FROM assignments WHERE id=?').get(resourceId)
          : db.prepare('SELECT a.classroom_id,s.student_id FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=?').get(resourceId)
        const teacher = row && owns(row.classroom_id, user)
        const student = row && (kind === 'assignments' ? member(row.classroom_id, user) : user.role === 'student' && user.id === row.student_id && member(row.classroom_id, user))
        if (!row || (!teacher && !student)) return send(res, 404, { error: 'not_found' })
        const column = kind === 'assignments' ? 'assignment_id' : 'submission_id'
        if (req.method === 'POST' && !fileId) {
          if (!(kind === 'assignments' ? teacher : student)) return send(res, 403, { error: 'forbidden' })
          let name
          try { name = decodeURIComponent(req.headers['x-file-name'] || '') } catch { return send(res, 400, { error: 'invalid_input' }) }
          if (!text(name, 180) || [...name].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 || char === '/' || char === '\\') || !/\.(pdf|png|jpg|jpeg|txt)$/i.test(name)) return send(res, 400, { error: 'invalid_input' })
          const chunks = []; let size = 0
          for await (const chunk of req) { size += chunk.length; if (size > 5 * 1024 * 1024) { req.resume(); return send(res, 413, { error: 'file_too_large' }) }; chunks.push(chunk) }
          if (!size) return send(res, 400, { error: 'invalid_input' })
          const content = Buffer.concat(chunks)
          const ext = name.split('.').pop().toLowerCase()
          const valid = ext === 'pdf' ? content.subarray(0, 5).toString() === '%PDF-' : ext === 'png' ? content.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : ['jpg','jpeg'].includes(ext) ? content[0] === 255 && content[1] === 216 && content[2] === 255 : !content.includes(0)
          if (!valid) return send(res, 400, { error: 'invalid_input' })
          if (db.prepare(`SELECT COUNT(*) AS count FROM attachments WHERE ${column}=?`).get(resourceId).count >= 5) return send(res, 409, { error: 'attachment_limit' })
          const id = randomUUID()
          db.prepare(`INSERT INTO attachments (id,${column},owner_id,name,content) VALUES (?,?,?,?,?)`).run(id, resourceId, user.id, name, content)
          return send(res, 201, { id, name, size })
        }
        if (req.method === 'GET' && !fileId) return send(res, 200, db.prepare(`SELECT id,name,length(content) AS size FROM attachments WHERE ${column}=?`).all(resourceId))
        if (req.method === 'DELETE' && fileId) {
          const file = db.prepare(`SELECT owner_id FROM attachments WHERE id=? AND ${column}=?`).get(fileId, resourceId)
          if (!file || file.owner_id !== user.id) return send(res, 404, { error: 'not_found' })
          db.prepare(`DELETE FROM attachments WHERE id=? AND ${column}=? AND owner_id=?`).run(fileId, resourceId, user.id)
          return send(res, 200, { ok: true })
        }
        if (req.method === 'GET' && fileId) {
          const file = db.prepare(`SELECT name,content FROM attachments WHERE id=? AND ${column}=?`).get(fileId, resourceId)
          if (!file) return send(res, 404, { error: 'not_found' })
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(Buffer.from(file.content)); return
        }
        return send(res, 404, { error: 'not_found' })
      }
      if (req.method === 'GET' && path === '/api/v1/my-assignments') {
        if (user.role !== 'student') return send(res, 403, { error: 'forbidden' })
        return send(res, 200, db.prepare(`SELECT a.id,a.classroom_id AS classroomId,c.name AS classroomName,a.title,a.due_at AS dueAt,
          CASE WHEN s.id IS NULL THEN 'not_submitted' WHEN s.feedback_at IS NOT NULL THEN 'feedback_published' ELSE 'submitted' END AS status
          FROM memberships m JOIN classrooms c ON c.id=m.classroom_id JOIN assignments a ON a.classroom_id=c.id
          LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=m.student_id WHERE m.student_id=? ORDER BY a.created_at DESC`).all(user.id))
      }
      if (path === '/api/v1/guardian-relationships' && req.method === 'POST') {
        if (user.role !== 'parent') return send(res, 403, { error: 'forbidden' })
        const email = text((await read(req)).studentEmail, 254)?.toLowerCase()
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'invalid_input' })
        const student = db.prepare("SELECT id FROM accounts WHERE email=? AND role='student'").get(email)
        if (student) {
          const existing = db.prepare('SELECT * FROM guardian_relationships WHERE parent_id=? AND student_id=?').get(user.id, student.id)
          if (!existing || existing.status === 'revoked') {
            const id = existing?.id || randomUUID(), now = new Date().toISOString()
            db.exec('BEGIN IMMEDIATE')
            try {
              if (existing) db.prepare("UPDATE guardian_relationships SET status='pending',share_feedback=0,updated_at=? WHERE id=?").run(now, id)
              else db.prepare("INSERT INTO guardian_relationships VALUES (?,?,?,'pending',0,?)").run(id, user.id, student.id, now)
              db.prepare('INSERT INTO guardian_events VALUES (?,?,?,?,?)').run(randomUUID(), id, user.id, 'requested', now)
              db.exec('COMMIT')
            } catch (error) { db.exec('ROLLBACK'); throw error }
          }
        }
        return send(res, 202, { ok: true })
      }
      if (path === '/api/v1/guardian-relationships' && req.method === 'GET') {
        if (user.role === 'teacher') return send(res, 403, { error: 'forbidden' })
        const rows = user.role === 'parent'
          ? db.prepare("SELECT r.id,r.student_id AS studentId,a.name AS studentName,r.status,r.share_feedback AS shareFeedback,r.updated_at AS updatedAt FROM guardian_relationships r JOIN accounts a ON a.id=r.student_id WHERE r.parent_id=? AND r.status='active'").all(user.id)
          : db.prepare('SELECT r.id,a.name AS parentName,r.status,r.share_feedback AS shareFeedback,r.updated_at AS updatedAt FROM guardian_relationships r JOIN accounts a ON a.id=r.parent_id WHERE r.student_id=? AND r.status != ?').all(user.id, 'revoked')
        return send(res, 200, rows)
      }
      let relationshipMatch = path.match(/^\/api\/v1\/guardian-relationships\/([^/]+)\/(confirm|revoke)$/)
      if (relationshipMatch && req.method === 'POST') {
        const row = db.prepare('SELECT * FROM guardian_relationships WHERE id=?').get(relationshipMatch[1])
        if (!row || (user.id !== row.student_id && user.id !== row.parent_id)) return send(res, 404, { error: 'not_found' })
        const action = relationshipMatch[2], body = await read(req)
        if (action === 'confirm' && (user.id !== row.student_id || row.status !== 'pending' || typeof body.shareFeedback !== 'boolean')) return send(res, 404, { error: 'not_found' })
        if (action === 'revoke' && row.status === 'revoked') return send(res, 404, { error: 'not_found' })
        const now = new Date().toISOString()
        db.exec('BEGIN IMMEDIATE')
        try {
          db.prepare('UPDATE guardian_relationships SET status=?,share_feedback=?,updated_at=? WHERE id=?').run(action === 'confirm' ? 'active' : 'revoked', action === 'confirm' && body.shareFeedback ? 1 : 0, now, row.id)
          if (action === 'revoke') db.prepare('DELETE FROM family_preferences WHERE relationship_id=?').run(row.id)
          db.prepare('INSERT INTO guardian_events VALUES (?,?,?,?,?)').run(randomUUID(), row.id, user.id, action === 'confirm' ? 'confirmed' : 'revoked', now)
          db.exec('COMMIT')
        } catch (error) { db.exec('ROLLBACK'); throw error }
        return send(res, 200, { ok: true })
      }
      relationshipMatch = path.match(/^\/api\/v1\/students\/([^/]+)\/assignment-progress$/)
      if (relationshipMatch && req.method === 'GET') {
        const relation = user.role === 'parent' && db.prepare("SELECT share_feedback FROM guardian_relationships WHERE parent_id=? AND student_id=? AND status='active'").get(user.id, relationshipMatch[1])
        if (!relation) return send(res, 404, { error: 'not_found' })
        const rows = db.prepare(`SELECT a.id,a.title,a.due_at AS dueAt,a.created_at AS createdAt,c.name AS classroomName,s.feedback_at AS feedbackAt,
          CASE WHEN s.id IS NULL THEN 'not_submitted' WHEN s.feedback_at IS NOT NULL THEN 'feedback_published' ELSE 'submitted' END AS status,
          CASE WHEN ?=1 AND s.feedback_at IS NOT NULL THEN s.feedback ELSE NULL END AS feedback
          FROM memberships m JOIN classrooms c ON c.id=m.classroom_id JOIN assignments a ON a.classroom_id=c.id
          LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=m.student_id WHERE m.student_id=? ORDER BY a.created_at DESC`).all(relation.share_feedback, relationshipMatch[1])
        return send(res, 200, rows)
      }
      if (path === '/api/v1/guardian-goals' && req.method === 'GET') {
        if (!['parent','student'].includes(user.role)) return send(res, 403, { error: 'forbidden' })
        const rows = user.role === 'parent'
          ? db.prepare(`SELECT g.id,g.student_id AS studentId,a.name AS studentName,g.title,g.description,g.target_date AS targetDate,g.status,g.created_at AS createdAt,g.updated_at AS updatedAt
            FROM guardian_goals g JOIN guardian_relationships r ON r.parent_id=g.parent_id AND r.student_id=g.student_id AND r.status='active'
            JOIN accounts a ON a.id=g.student_id WHERE g.parent_id=? ORDER BY g.created_at DESC`).all(user.id)
          : db.prepare(`SELECT g.id,g.parent_id AS parentId,a.name AS parentName,g.title,g.description,g.target_date AS targetDate,g.status,g.created_at AS createdAt,g.updated_at AS updatedAt
            FROM guardian_goals g JOIN guardian_relationships r ON r.parent_id=g.parent_id AND r.student_id=g.student_id AND r.status='active'
            JOIN accounts a ON a.id=g.parent_id WHERE g.student_id=? ORDER BY g.created_at DESC`).all(user.id)
        return send(res, 200, rows)
      }
      if (path === '/api/v1/guardian-goals' && req.method === 'POST') {
        if (user.role !== 'parent') return send(res, 403, { error: 'forbidden' })
        const body = await read(req), studentId = text(body.studentId, 80), title = text(body.title, 120), description = typeof body.description === 'string' && body.description.trim().length <= 1000 ? body.description.trim() : null
        const targetDate = body.targetDate == null || body.targetDate === '' ? null : typeof body.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.targetDate) && new Date(`${body.targetDate}T00:00:00.000Z`).toISOString().slice(0,10) === body.targetDate ? body.targetDate : undefined
        if (!studentId || !title || description === null || targetDate === undefined || !db.prepare("SELECT id FROM guardian_relationships WHERE parent_id=? AND student_id=? AND status='active'").get(user.id,studentId)) return send(res, 400, { error: 'invalid_input' })
        const id = randomUUID(), now = new Date().toISOString()
        db.prepare("INSERT INTO guardian_goals VALUES (?,?,?,?,?,?,'proposed',?,?)").run(id,user.id,studentId,title,description,targetDate,now,now)
        return send(res, 201, { id,studentId,title,description,targetDate,status:'proposed',createdAt:now,updatedAt:now })
      }
      const goalMatch = path.match(/^\/api\/v1\/guardian-goals\/([^/]+)\/decision$/)
      if (goalMatch && req.method === 'POST') {
        if (user.role !== 'student') return send(res, 403, { error: 'forbidden' })
        const body = await read(req), goal = db.prepare('SELECT * FROM guardian_goals WHERE id=? AND student_id=?').get(goalMatch[1],user.id)
        const next = body.decision === 'accept' && goal?.status === 'proposed' ? 'active'
          : body.decision === 'decline' && goal?.status === 'proposed' ? 'declined'
          : body.decision === 'complete' && goal?.status === 'active' ? 'completed' : null
        if (!goal || !next || !db.prepare("SELECT id FROM guardian_relationships WHERE parent_id=? AND student_id=? AND status='active'").get(goal.parent_id,user.id)) return send(res, 404, { error: 'not_found' })
        const now = new Date().toISOString()
        db.prepare('UPDATE guardian_goals SET status=?,updated_at=? WHERE id=?').run(next,now,goal.id)
        return send(res, 200, { id:goal.id,status:next,updatedAt:now })
      }
      if (path === '/api/v1/classrooms' && req.method === 'POST') {
        const name = text((await read(req)).name, 100)
        if (user.role !== 'teacher') return send(res, 403, { error: 'forbidden' })
        if (!name) return send(res, 400, { error: 'invalid_input' })
        const id = randomUUID(); db.prepare('INSERT INTO classrooms VALUES (?,?,?)').run(id, name, user.id)
        return send(res, 201, { id, name, teacherId: user.id })
      }
      if (path === '/api/v1/classrooms' && req.method === 'GET') {
        const rows = user.role === 'teacher' ? db.prepare('SELECT id,name,teacher_id AS teacherId FROM classrooms WHERE teacher_id=?').all(user.id) : user.role === 'student' ? db.prepare('SELECT c.id,c.name,c.teacher_id AS teacherId FROM classrooms c JOIN memberships m ON m.classroom_id=c.id WHERE m.student_id=?').all(user.id) : []
        return send(res, 200, rows)
      }
      const classroomMatch = path.match(/^\/api\/v1\/classrooms\/([^/]+)$/)
      if (classroomMatch && req.method === 'DELETE') {
        const [, id] = classroomMatch
        db.exec('BEGIN IMMEDIATE')
        try {
          if (!owns(id, user)) {
            db.exec('ROLLBACK')
            return send(res, 404, { error: 'not_found' })
          }
          const inUse = db.prepare(`SELECT 1 FROM memberships WHERE classroom_id=?
            UNION ALL SELECT 1 FROM assignments WHERE classroom_id=?
            UNION ALL SELECT 1 FROM class_textbooks WHERE class_id=?
            UNION ALL SELECT 1 FROM family_messages WHERE classroom_id=? LIMIT 1`).get(id, id, id, id)
          if (inUse) {
            db.exec('ROLLBACK')
            return send(res, 409, { error: 'classroom_in_use' })
          }
          db.prepare('DELETE FROM invitations WHERE classroom_id=?').run(id)
          db.prepare('DELETE FROM classrooms WHERE id=?').run(id)
          db.exec('COMMIT')
        } catch (error) { db.exec('ROLLBACK'); throw error }
        return send(res, 200, { ok: true })
      }
      const overviewMatch = path.match(/^\/api\/v1\/classrooms\/([^/]+)\/overview$/)
      if (overviewMatch && req.method === 'GET') {
        const id = overviewMatch[1]
        if (!owns(id, user)) return send(res, 404, { error: 'not_found' })
        const students = db.prepare('SELECT a.id,a.name FROM memberships m JOIN accounts a ON a.id=m.student_id WHERE m.classroom_id=? ORDER BY a.name,a.id').all(id)
        const assignments = db.prepare(`SELECT a.id,a.title,COUNT(s.id) AS submitted,
          SUM(CASE WHEN s.id IS NOT NULL AND s.feedback_at IS NULL THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN s.feedback_at IS NOT NULL THEN 1 ELSE 0 END) AS reviewed
          FROM assignments a LEFT JOIN submissions s ON s.assignment_id=a.id JOIN memberships m ON m.classroom_id=a.classroom_id AND m.student_id=s.student_id
          WHERE a.classroom_id=? GROUP BY a.id ORDER BY a.created_at DESC`).all(id)
        const counts = new Map(assignments.map(item => [item.id, item]))
        const all = db.prepare('SELECT id,title FROM assignments WHERE classroom_id=? ORDER BY created_at DESC').all(id).map(item => ({ ...item, submitted: 0, pending: 0, reviewed: 0, ...counts.get(item.id), total: students.length }))
        return send(res, 200, { students, assignments: all })
      }
      let match = path.match(/^\/api\/v1\/classrooms\/([^/]+)\/invitations$/)
      if (match && req.method === 'POST') {
        if (!owns(match[1], user)) return send(res, 404, { error: 'not_found' })
        const token = randomBytes(32).toString('hex'), expiresAt = Date.now() + 86400000
        db.prepare('INSERT INTO invitations VALUES (?,?,?,0)').run(hash(token), match[1], expiresAt)
        return send(res, 201, { token, expiresAt: new Date(expiresAt).toISOString() })
      }
      if (path === '/api/v1/class-invitations/accept' && req.method === 'POST') {
        const token = (await read(req)).token
        if (user.role !== 'student' || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return send(res, 400, { error: 'invalid_input' })
        const invitation = db.prepare('SELECT * FROM invitations WHERE token_hash=? AND used=0 AND expires_at>?').get(hash(token), Date.now())
        if (!invitation) return send(res, 404, { error: 'not_found' })
        db.exec('BEGIN IMMEDIATE')
        try { db.prepare('INSERT OR IGNORE INTO memberships VALUES (?,?)').run(invitation.classroom_id, user.id); db.prepare('UPDATE invitations SET used=1 WHERE token_hash=?').run(hash(token)); db.exec('COMMIT') } catch (error) { db.exec('ROLLBACK'); throw error }
        return send(res, 200, { classroomId: invitation.classroom_id })
      }
      match = path.match(/^\/api\/v1\/classrooms\/([^/]+)\/assignments$/)
      if (match && req.method === 'POST') {
        if (!owns(match[1], user)) return send(res, 404, { error: 'not_found' })
        const b = await read(req), title = text(b.title, 200), instructions = text(b.instructions, 10000)
        if (!title || !instructions || (b.dueAt != null && (typeof b.dueAt !== 'string' || !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(b.dueAt) || Number.isNaN(Date.parse(b.dueAt))))) return send(res, 400, { error: 'invalid_input' })
        const id = randomUUID(), createdAt = new Date().toISOString(); db.prepare('INSERT INTO assignments VALUES (?,?,?,?,?,?)').run(id, match[1], title, instructions, b.dueAt ?? null, createdAt)
        return send(res, 201, { id, classroomId: match[1], title, instructions, dueAt: b.dueAt ?? null, createdAt })
      }
      if (match && req.method === 'GET') {
        if (!owns(match[1], user) && !member(match[1], user)) return send(res, 404, { error: 'not_found' })
        return send(res, 200, db.prepare('SELECT id,classroom_id AS classroomId,title,instructions,due_at AS dueAt,created_at AS createdAt FROM assignments WHERE classroom_id=? ORDER BY created_at DESC').all(match[1]))
      }
      match = path.match(/^\/api\/v1\/assignments\/([^/]+)\/submissions$/)
      if (match) {
        const assignment = db.prepare('SELECT * FROM assignments WHERE id=?').get(match[1])
        if (!assignment) return send(res, 404, { error: 'not_found' })
        if (req.method === 'POST') {
          if (!member(assignment.classroom_id, user)) return send(res, 404, { error: 'not_found' })
          const value = text((await read(req)).text, 10000)
          if (!value) return send(res, 400, { error: 'invalid_input' })
          if (db.prepare('SELECT id FROM submissions WHERE assignment_id=? AND student_id=?').get(match[1], user.id)) return send(res, 409, { error: 'already_submitted' })
          const id = randomUUID(), submittedAt = new Date().toISOString(); db.prepare('INSERT INTO submissions VALUES (?,?,?,?,?,NULL,NULL)').run(id, match[1], user.id, value, submittedAt)
          return send(res, 201, { id, assignmentId: match[1], studentId: user.id, text: value, submittedAt })
        }
        if (req.method === 'GET') {
          if (owns(assignment.classroom_id, user)) return send(res, 200, db.prepare('SELECT s.id,s.assignment_id AS assignmentId,s.student_id AS studentId,a.name AS studentName,s.text,s.submitted_at AS submittedAt,s.feedback,s.feedback_at AS feedbackAt FROM submissions s JOIN accounts a ON a.id=s.student_id WHERE s.assignment_id=?').all(match[1]))
          if (member(assignment.classroom_id, user)) return send(res, 200, db.prepare('SELECT id,assignment_id AS assignmentId,student_id AS studentId,text,submitted_at AS submittedAt,feedback,feedback_at AS feedbackAt FROM submissions WHERE assignment_id=? AND student_id=?').all(match[1], user.id))
          return send(res, 404, { error: 'not_found' })
        }
      }
      match = path.match(/^\/api\/v1\/submissions\/([^/]+)\/feedback$/)
      if (match && req.method === 'POST') {
        const row = db.prepare('SELECT s.id,a.classroom_id FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=?').get(match[1])
        if (!row || !owns(row.classroom_id, user)) return send(res, 404, { error: 'not_found' })
        const value = text((await read(req)).text, 10000)
        if (!value) return send(res, 400, { error: 'invalid_input' })
        const publishedAt = new Date().toISOString(); db.prepare('UPDATE submissions SET feedback=?, feedback_at=? WHERE id=?').run(value, publishedAt, row.id)
        return send(res, 200, { submissionId: row.id, text: value, publishedAt })
      }
      return send(res, 404, { error: 'not_found' })
    } catch (error) {
      if (error instanceof SyntaxError || error.message === 'large') return send(res, 400, { error: 'invalid_input' })
      console.error('Collaboration service error:', error); return send(res, 500, { error: 'internal_error' })
    }
  })
  return { server, close: () => new Promise((resolve, reject) => server.close(error => { db.close(); if (error) reject(error); else resolve() })) }
}
