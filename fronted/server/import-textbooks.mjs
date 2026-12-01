import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { setupTextbooks, validIsbn } from './textbooks.mjs'

// Explicit offline import; does not infer a school's editions from its location.
const filename = process.argv[2]
if (!filename) throw new Error('Usage: pnpm import:textbooks <JSON file>')
const dataset = JSON.parse(readFileSync(filename,'utf8'))
const safe = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 200
const list = key => { const rows=dataset[key] || [];if(!Array.isArray(rows))throw new Error(`Invalid ${key}`);return rows }
const schools=list('schools'),textbooks=list('textbooks'),usage=list('usage')
for (const s of schools) if (!['id','country','province','city','district','school','source','verifiedAt'].every(k=>safe(s[k])) || typeof s.verified !== 'boolean') throw new Error('School requires location, source, verification date and explicit verified flag')
for (const b of textbooks) if (!['id','subject','title','publisher','grade','volume','edition','source','verifiedAt'].every(k=>safe(b[k])) || typeof b.verified !== 'boolean' || typeof b.isbn !== 'string' || (b.isbn && !validIsbn(b.isbn))) throw new Error('Invalid textbook or ISBN')
for (const b of textbooks) if (b.applicableGrades !== undefined && (!Array.isArray(b.applicableGrades) || !b.applicableGrades.length || b.applicableGrades.length>12 || !b.applicableGrades.every(safe) || new Set(b.applicableGrades).size!==b.applicableGrades.length)) throw new Error('Invalid textbook grade scope')
for (const u of usage) if (!['id','country','grade','year','term','textbookId','source','verifiedAt'].every(k=>safe(u[k])) || !['province','city','district','school'].every(k=>typeof u[k]==='string' && u[k].length<=120) || typeof u.verified!=='boolean' || !/^\d{4}-\d{4}$/.test(u.year) || Number(u.year.slice(5))!==Number(u.year.slice(0,4))+1 || !['first','second'].includes(u.term)) throw new Error('Invalid textbook usage mapping')
const db=new DatabaseSync(process.env.COLLAB_DB || 'collaboration.sqlite')
try {
  setupTextbooks(db,{})
  db.exec('BEGIN IMMEDIATE')
  try {
    for(const [table,rows] of [['textbook_school_directory',schools],['textbook_catalog',textbooks],['textbook_usage',usage]]) {
      for(const row of rows) {
        // Published identifiers are immutable: updates receive a new identifier so
        // previously confirmed student selections cannot change behind their backs.
        const existing=db.prepare(`SELECT data FROM ${table} WHERE id=?`).get(row.id)
        const data=JSON.stringify(row)
        if(existing && existing.data!==data) throw new Error(`ID already exists with different data: ${row.id}. Use a new ID.`)
        if(table==='textbook_usage' && !db.prepare('SELECT id FROM textbook_catalog WHERE id=?').get(row.textbookId)) throw new Error('Usage refers to missing textbook')
        if(!existing)db.prepare(`INSERT INTO ${table} VALUES (?,?)`).run(row.id,data)
      }
    }
    db.exec('COMMIT')
    console.log(`Imported ${schools.length} schools, ${textbooks.length} textbooks, ${usage.length} usage mappings.`)
  } catch(error) {db.exec('ROLLBACK');throw error}
} finally {db.close()}
