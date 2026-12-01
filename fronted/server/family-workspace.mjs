import { randomUUID } from 'node:crypto'

const DAY = 86400000

export function setupFamilyWorkspace(db, { send, read, text }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS family_preferences (relationship_id TEXT PRIMARY KEY REFERENCES guardian_relationships(id), reminder INTEGER, growth_summary TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS family_messages (id TEXT PRIMARY KEY, relationship_id TEXT NOT NULL REFERENCES guardian_relationships(id), classroom_id TEXT NOT NULL REFERENCES classrooms(id), author_id TEXT NOT NULL REFERENCES accounts(id), authorization_epoch TEXT NOT NULL, body TEXT NOT NULL, report TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS family_trials (parent_id TEXT PRIMARY KEY REFERENCES accounts(id), started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, cancelled_at INTEGER);
  `)
  const report = (student, classroom = null) => {
    const now = Date.now(), to = new Date(now).toISOString(), from = new Date(now - 7 * DAY).toISOString()
    const rows = db.prepare(`SELECT a.id,a.title,a.due_at AS dueAt,a.created_at AS createdAt,s.submitted_at AS submittedAt,c.name AS classroomName
      FROM memberships m JOIN classrooms c ON c.id=m.classroom_id JOIN assignments a ON a.classroom_id=c.id
      LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=m.student_id
      WHERE m.student_id=? AND (? IS NULL OR c.id=?) ORDER BY a.due_at,a.id`).all(student, classroom, classroom)
    return { from, to, assigned: rows.filter(r => r.createdAt >= from).length, submitted: rows.filter(r => r.submittedAt >= from).length,
      overdue: rows.filter(r => !r.submittedAt && r.dueAt && r.dueAt < to), hasAssignments: rows.length > 0 }
  }
  const relationship = (id, user) => db.prepare(`SELECT r.*,p.reminder,p.growth_summary AS growthSummary FROM guardian_relationships r
    LEFT JOIN family_preferences p ON p.relationship_id=r.id WHERE r.id=? AND r.status='active' AND r.${user.role === 'parent' ? 'parent_id' : 'student_id'}=?`).get(id, user.id)
  const listings = `SELECT r.id AS relationshipId,c.id AS classroomId,c.name AS classroomName,
    s.name AS studentName,p.name AS parentName,t.name AS teacherName,r.student_id,r.parent_id,c.teacher_id,
    (SELECT MAX(e.created_at) FROM guardian_events e WHERE e.relationship_id=r.id AND e.action='confirmed') AS epoch
    FROM guardian_relationships r JOIN memberships m ON m.student_id=r.student_id JOIN classrooms c ON c.id=m.classroom_id
    JOIN accounts s ON s.id=r.student_id JOIN accounts p ON p.id=r.parent_id JOIN accounts t ON t.id=c.teacher_id WHERE r.status='active'`
  const actorColumn = { parent: 'r.parent_id', student: 'r.student_id', teacher: 'c.teacher_id' }
  return async (req, res, path, user) => {
    if (!path.startsWith('/api/v1/family/')) return false
    const method = req.method, route = path.slice('/api/v1/family/'.length)
    const respond = (status, data) => { send(res, status, data); return true }
    const missing = () => respond(404, { error: 'not_found' })
    const invalid = () => respond(400, { error: 'invalid_input' })
    if (route === 'reminder' && method === 'GET' && user.role === 'student') {
      return respond(200, db.prepare(`SELECT MIN(p.reminder) AS minutes FROM family_preferences p
        JOIN guardian_relationships r ON r.id=p.relationship_id WHERE r.student_id=? AND r.status='active'`).get(user.id))
    }
    if (route === 'subscription' && user.role === 'parent') {
      const now = Date.now()
      if (method === 'POST') {
        const { action } = await read(req)
        if (action === 'start') db.prepare('INSERT OR IGNORE INTO family_trials VALUES (?,?,?,NULL)').run(user.id, now, now + 14 * DAY)
        else if (action === 'cancel') db.prepare('UPDATE family_trials SET cancelled_at=? WHERE parent_id=? AND cancelled_at IS NULL AND ends_at>?').run(now, user.id, now)
        else return invalid()
      } else if (method !== 'GET') return missing()
      const row = db.prepare('SELECT * FROM family_trials WHERE parent_id=?').get(user.id)
      return respond(200, { status: !row ? 'available' : row.cancelled_at ? 'cancelled' : now >= row.ends_at ? 'expired' : 'trial', endsAt: row ? new Date(row.ends_at).toISOString() : null })
    }
    if (route === 'contacts' && method === 'GET') {
      const entries = db.prepare(listings + ' AND ' + actorColumn[user.role] + '=? ORDER BY s.name,c.name,p.name').all(user.id)
      return respond(200, entries.map(({relationshipId,classroomId,classroomName,studentName,parentName,teacherName}) => ({relationshipId,classroomId,classroomName,studentName,parentName,teacherName})))
    }
    const thread = route.match(/^messages\/([^/]+)\/([^/]+)$/)
    if (thread) {
      const body = method === 'POST' ? await read(req) : null
      const contact = db.prepare(listings + ' AND ' + actorColumn[user.role] + '=? AND r.id=? AND c.id=?').get(user.id,thread[1],thread[2])
      if (!contact?.epoch) return missing()
      if (method === 'POST') {
        const message = text(body.message, 2000)
        if (user.role === 'student') return respond(403, { error: 'forbidden' })
        if (!message) return invalid()
        const attached = user.role === 'parent' && body.includeReport === true ? report(contact.student_id, contact.classroomId) : null
        const snapshot = attached && { from: attached.from, to: attached.to, assigned: attached.assigned, submitted: attached.submitted, overdueCount: attached.overdue.length }
        db.prepare('INSERT INTO family_messages VALUES (?,?,?,?,?,?,?,?)').run(randomUUID(),thread[1],thread[2],user.id,contact.epoch,message,snapshot ? JSON.stringify(snapshot) : null,new Date().toISOString())
      } else if (method !== 'GET') return missing()
      const rows = db.prepare(`SELECT m.id,a.name AS author,m.body AS message,m.report,m.created_at AS createdAt FROM family_messages m
        JOIN accounts a ON a.id=m.author_id WHERE m.relationship_id=? AND m.classroom_id=? AND m.authorization_epoch=? ORDER BY m.created_at,m.rowid`).all(thread[1],thread[2],contact.epoch)
      return respond(200, rows.map(row => ({ ...row, report: row.report && JSON.parse(row.report) })))
    }
    const scope = route.match(/^relationships\/([^/]+)\/(preferences|report)$/)
    if (!scope || !['parent','student'].includes(user.role)) return missing()
    const body = method === 'POST' ? await read(req) : null
    const row = relationship(scope[1], user)
    if (!row) return missing()
    if (scope[2] === 'report') {
      if (method !== 'GET' || user.role !== 'parent') return missing()
      return respond(200, report(row.student_id))
    }
    if (method === 'POST') {
      if (user.role === 'parent' && !(body.reminder === null || Number.isInteger(body.reminder) && body.reminder >= 5 && body.reminder <= 180)) return invalid()
      if (user.role === 'student' && (typeof body.shareFeedback !== 'boolean' || typeof body.growthSummary !== 'string' || body.growthSummary.length > 1000)) return invalid()
      const reminder = user.role === 'parent' ? body.reminder : row.reminder
      const summary = user.role === 'student' ? body.growthSummary.trim() : row.growthSummary ?? ''
      const feedback = user.role === 'student' ? Number(body.shareFeedback) : row.share_feedback
      const now = new Date().toISOString()
      db.exec('BEGIN IMMEDIATE')
      try {
        db.prepare('INSERT INTO family_preferences VALUES (?,?,?) ON CONFLICT(relationship_id) DO UPDATE SET reminder=excluded.reminder,growth_summary=excluded.growth_summary').run(row.id,reminder,summary)
        db.prepare('UPDATE guardian_relationships SET share_feedback=?,updated_at=? WHERE id=?').run(feedback,now,row.id)
        db.prepare('INSERT INTO guardian_events VALUES (?,?,?,?,?)').run(randomUUID(),row.id,user.id,'preferences_updated',now)
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
      return respond(200, { reminder, growthSummary: summary, shareFeedback: Boolean(feedback) })
    }
    if (method !== 'GET') return missing()
    return respond(200, { reminder: row.reminder, growthSummary: row.growthSummary ?? '', shareFeedback: Boolean(row.share_feedback) })
  }
}
