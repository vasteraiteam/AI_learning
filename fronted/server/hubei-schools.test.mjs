import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'

const dataset = JSON.parse(readFileSync(new URL('./data/hubei-schools.json',import.meta.url),'utf8'))
const coverage = JSON.parse(readFileSync(new URL('./data/hubei-schools-coverage.json',import.meta.url),'utf8'))
const regions = JSON.parse(readFileSync(new URL('../src/data/china-regions.json',import.meta.url),'utf8'))['湖北省']

test('Hubei directory has unique identities, provenance and truthful partial coverage', () => {
  const keys = new Set(), ids = new Set()
  const officialGroups = new Set(['武汉开发区','东湖开发区','化学工业区','东湖风景区'])
  for (const school of dataset.schools) {
    const key = [school.city,school.district,school.school].join('|')
    assert.ok(!keys.has(key),`Duplicate ${key}`); keys.add(key)
    assert.ok(!ids.has(school.id)); ids.add(school.id)
    assert.equal(school.country,'中国'); assert.equal(school.province,'湖北省')
    assert.ok(regions[school.city]?.includes(school.district) || (school.city==='武汉市' && officialGroups.has(school.district)),key)
    assert.ok(school.sourceUrls.length && school.source)
    if (school.verified) {
      assert.equal(school.city,'武汉市')
      assert.ok(school.sourceUrls.every(url => url.startsWith('https://jyj.wuhan.gov.cn/')))
      assert.ok(school.stages.length)
    } else assert.equal(school.verifiedAt,'未核实')
  }
  assert.equal(coverage.complete,false)
  assert.equal(coverage.total,dataset.schools.length)
  assert.equal(coverage.official,dataset.schools.filter(s=>s.verified).length)
  assert.equal(coverage.unverified,dataset.schools.filter(s=>!s.verified).length)
  assert.equal(Object.keys(coverage.cities).length,17)
  // Do not accidentally claim that a few schools in each city cover every county.
  assert.ok(!coverage.cities['随州市'].districts.includes('随县'))
  assert.ok(dataset.schools.some(s=>s.stages.length>1),'Shared school codes should merge stages')
  assert.equal(dataset.textbooks,undefined)
  assert.equal(dataset.usage,undefined)
})

test('Hubei import is repeatable and does not invent textbook mappings', () => {
  const dir=mkdtempSync(join(tmpdir(),'ailo-hubei-')),path=join(dir,'test.sqlite')
  try {
    for(let i=0;i<2;i++)execFileSync(process.execPath,['server/import-textbooks.mjs','server/data/hubei-schools.json'],{env:{...process.env,COLLAB_DB:path}})
    const db=new DatabaseSync(path)
    try {
      assert.equal(db.prepare('SELECT count(*) n FROM textbook_school_directory').get().n,dataset.schools.length)
      assert.equal(db.prepare('SELECT count(*) n FROM textbook_usage').get().n,0)
      assert.equal(db.prepare('SELECT count(*) n FROM textbook_catalog').get().n,0)
    } finally {db.close()}
  } finally {rmSync(dir,{recursive:true,force:true})}
})
