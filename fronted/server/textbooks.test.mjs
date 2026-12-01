import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCollaborationServer } from './collaboration.mjs'
import { validIsbn } from './textbooks.mjs'

test('ISBN checksum handles valid ISBN-10/13 and rejects invalid numbers', () => {
  assert.equal(validIsbn('978-0-306-40615-7'), true)
  assert.equal(validIsbn('0-306-40615-2'), true)
  assert.equal(validIsbn('9780306406158'), false)
  assert.equal(validIsbn('123'), false)
})

test('textbooks persist by account; class recommendations require confirmation and family access can be revoked', async () => {
  const dir = mkdtempSync(join(tmpdir(),'ailo-textbooks-'))
  const importedBook={id:'verified-book',subject:'英语',publisher:'测试出版社',title:'已核实测试教材',grade:'七年级',volume:'上册',edition:'测试版',isbn:'',source:'测试学校提供的测试清单',verified:true,verifiedAt:'2026-11-27'}
  const school={id:'test-school',country:'中国',province:'测试省',city:'测试市',district:'测试区',school:'学生私有学校',source:'测试目录',verified:true,verifiedAt:'2026-11-27'}
  const dataset={schools:[school],textbooks:[importedBook],usage:[{...school,id:'usage-1',grade:'七年级',year:'2026-2027',term:'first',textbookId:importedBook.id}]}
  const importFile=join(dir,'dataset.json')
  writeFileSync(importFile,JSON.stringify(dataset))
  execFileSync(process.execPath,['server/import-textbooks.mjs',importFile],{env:{...process.env,COLLAB_DB:join(dir,'test.sqlite')}})
  writeFileSync(importFile,JSON.stringify({...dataset,textbooks:[{...importedBook,title:'试图覆盖已确认教材'}]}))
  assert.throws(()=>execFileSync(process.execPath,['server/import-textbooks.mjs',importFile],{env:{...process.env,COLLAB_DB:join(dir,'test.sqlite')},stdio:'pipe'}))
  let app = createCollaborationServer(join(dir,'test.sqlite'))
  let base
  const start = async () => { await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));base=`http://127.0.0.1:${app.server.address().port}/api/v1` }
  const request = async (method,path,token,data) => { const r=await fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});return {status:r.status,body:await r.json()} }
  const register = async role => { const body={role,email:role+Math.random()+'@example.test',name:role,password:'textbook-test-password'};await request('POST','/register','',body);const r=await request('POST','/login','',body);return {...r.body,email:body.email} }
  await start()
  try {
    const student=await register('student'), stranger=await register('student'),teacher=await register('teacher'),otherTeacher=await register('teacher'),parent=await register('parent')
    const t=student.token
    const bookData={subject:'数学',publisher:'测试出版社',title:'测试数学教材',grade:'七年级',volume:'上册',edition:'测试版',isbn:'9780306406157'}
    assert.equal((await request('POST','/textbooks/catalog',parent.token,bookData)).status,403)
    assert.equal((await request('POST','/textbooks/catalog',t,{...bookData,isbn:'9780306406158'})).status,400)
    const book=(await request('POST','/textbooks/catalog',t,bookData)).body
    const second=(await request('POST','/textbooks/catalog',teacher.token,{...bookData,edition:'测试第二版'})).body
    const context={country:'中国',province:'测试省',city:'测试市',district:'测试区',school:'学生私有学校',grade:'七年级',year:'2026-2027',term:'first',selections:[{textbookId:book.id}]}
    assert.equal((await request('POST','/textbooks/profile',t,context)).status,200)
    assert.equal((await request('GET','/textbooks/profile',stranger.token)).body,null)
    assert.equal((await request('GET','/textbooks/schools',stranger.token)).body.length,1)
    assert.equal((await request('GET','/textbooks/recommendations',t)).body[0].textbookId,importedBook.id)
    assert.equal((await request('GET','/textbooks/recommendations?'+new URLSearchParams({...context,school:'其他学校',selections:''}),t)).body.length,0)
    assert.equal((await request('POST','/textbooks/profile',teacher.token,context)).status,403)
    for(const bad of [{...context,grade:'八年级'},{...context,year:'2026-2028'},{...context,selections:[{textbookId:book.id},{textbookId:second.id}]}]) assert.equal((await request('POST','/textbooks/profile',t,bad)).status,400)
    const classroom=(await request('POST','/classrooms',teacher.token,{name:'教材测试班'})).body
    const invitation=(await request('POST',`/classrooms/${classroom.id}/invitations`,teacher.token,{})).body
    await request('POST','/class-invitations/accept',t,{token:invitation.token})
    const path=`/classrooms/${classroom.id}/textbooks`, recommendation={textbookId:second.id,period:'2026-2027:first'}
    assert.equal((await request('POST',path,otherTeacher.token,recommendation)).status,404)
    assert.equal((await request('POST',path,t,recommendation)).status,403)
    assert.equal((await request('POST',path,teacher.token,recommendation)).status,200)
    assert.equal((await request('GET','/textbooks/recommendations',t)).body[0].textbookId,second.id)
    assert.equal((await request('GET','/textbooks/profile',t)).body.selections[0].textbookId,book.id)
    const familyPath=`/students/${student.account.id}/textbooks`
    assert.equal((await request('GET',familyPath,parent.token)).status,404)
    await request('POST','/guardian-relationships',parent.token,{studentEmail:student.email})
    const relationship=(await request('GET','/guardian-relationships',t)).body[0]
    await request('POST',`/guardian-relationships/${relationship.id}/confirm`,t,{shareFeedback:false})
    assert.equal((await request('GET',familyPath,parent.token)).body.books[0].id,book.id)
    assert.equal((await request('POST',familyPath,parent.token,context)).status,404)
    await request('POST',`/guardian-relationships/${relationship.id}/revoke`,t,{})
    assert.equal((await request('GET',familyPath,parent.token)).status,404)
    await app.close();app=createCollaborationServer(join(dir,'test.sqlite'));await start()
    assert.equal((await request('GET','/textbooks/profile',t)).body.selections[0].textbookId,book.id)
  } finally {await app.close();rmSync(dir,{recursive:true,force:true})}
})
