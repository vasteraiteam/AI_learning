import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createCollaborationServer } from './collaboration.mjs'

const dataset=JSON.parse(readFileSync(new URL('./data/smartedu-textbooks.json',import.meta.url),'utf8'))
const coverage=JSON.parse(readFileSync(new URL('./data/smartedu-textbooks-coverage.json',import.meta.url),'utf8'))

test('national directory keeps source versions and explicit revision provenance without inventing ISBNs', () => {
  assert.equal(dataset.textbooks.length,coverage.imported)
  assert.equal(new Set(dataset.textbooks.map(b=>b.id)).size,dataset.textbooks.length)
  assert.equal(dataset.usage,undefined)
  assert.equal(coverage.schoolUsageVerified,false)
  assert.ok(coverage.series.includes('人教鄂教版'))
  assert.ok(coverage.series.includes('人教A版'))
  for(const b of dataset.textbooks){
    assert.ok(b.sourceUrl.startsWith('https://s-file-'))
    assert.ok(b.sourceResourceIds.length)
    assert.equal(b.verifiedScope,'catalog_metadata')
    assert.equal(b.isbn,'')
    assert.ok(b.applicableGrades.length)
    if(b.curriculumStandard)assert.ok(b.title.includes('年版课程标准修订'))
    else assert.equal(b.edition,'版次待核对')
    assert.ok(!b.title.includes('五•四学制'))
  }
})

test('imported shared-grade books save and persist, wrong grades and countries fail, import is idempotent', async () => {
  const dir=mkdtempSync(join(tmpdir(),'ailo-national-books-')),path=join(dir,'test.sqlite')
  let app
  try {
    for(let i=0;i<2;i++)execFileSync(process.execPath,['server/import-textbooks.mjs','server/data/smartedu-textbooks.json'],{env:{...process.env,COLLAB_DB:path}})
    app=createCollaborationServer(path)
    await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve))
    const base=`http://127.0.0.1:${app.server.address().port}/api/v1`
    const credentials={role:'student',email:'national-test@example.test',password:'NationalTest2026!',name:'目录验证'}
    const send=(path,data,token='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(data)})
    await send('/register',credentials)
    const {token}=await (await send('/login',credentials)).json()
    const book=dataset.textbooks.find(b=>b.grade==='高中年级' && b.subject==='数学')
    assert.ok(book)
    const context={country:'中国',province:'湖北省',city:'武汉市',district:'江岸区',school:'',grade:'高二',year:'2026-2027',term:'first',selections:[{textbookId:book.id}]}
    assert.equal((await send('/textbooks/profile',context,token)).status,200)
    assert.equal((await send('/textbooks/profile',{...context,grade:'九年级'},token)).status,400)
    assert.equal((await send('/textbooks/profile',{...context,country:'英国'},token)).status,400)
    const profile=await (await fetch(base+'/textbooks/profile',{headers:{Authorization:`Bearer ${token}`}})).json()
    assert.equal(profile.selections[0].textbookId,book.id)
    const catalogue=await (await fetch(base+'/textbooks/catalog',{headers:{Authorization:`Bearer ${token}`}})).json()
    assert.equal(catalogue.length,coverage.imported)
    const recommendations=await (await fetch(base+'/textbooks/recommendations',{headers:{Authorization:`Bearer ${token}`}})).json()
    assert.deepEqual(recommendations,[])
  } finally {if(app)await app.close();rmSync(dir,{recursive:true,force:true})}
})
