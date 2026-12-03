import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCollaborationServer } from './collaboration.mjs'

test('课程挑战保存题目并向双方反馈成绩，保护答案和限制领取', async () => {
  const app = createCollaborationServer()
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${app.server.address().port}/api/v1`
  async function request(method, path, body, token) {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
    return { status: response.status, body: await response.json() }
  }
  async function student(name) {
    const account = { name, email: name + '@example.test', password: 'a-secure-password', role: 'student' }
    assert.equal((await request('POST', '/register', account)).status, 201)
    return (await request('POST', '/login', account)).body.token
  }
  try {
    const owner = await student('owner'), friend = await student('friend'), stranger = await student('stranger')
    const payload = { subject: '新建课程', questions: [{ question: '1 + 1 = ?', options: ['1', '2', '3'], answer: 1 }], answers: [0] }
    assert.equal((await request('POST', '/course-challenges', { ...payload, questions: [null] }, owner)).status, 400)
    const created = await request('POST', '/course-challenges', payload, owner)
    assert.equal(created.status, 201)
    const path = '/course-challenges/' + created.body.id
    const invitation = await request('GET', path, null, friend)
    assert.equal(invitation.body.subject, '新建课程')
    assert.equal('answer' in invitation.body.questions[0], false)
    assert.equal((await request('POST', path, { answers: [1] }, owner)).status, 403)
    const result = await request('POST', path, { answers: [1] }, friend)
    assert.deepEqual(result.body, { score: 1, ownerScore: 0, correctAnswers: [1] })
    assert.equal((await request('POST', path, { answers: [1] }, friend)).status, 409)
    assert.equal((await request('GET', path, null, stranger)).status, 404)
    const list = (await request('GET', '/course-challenges', null, owner)).body
    assert.equal(list[0].recipientName, 'friend')
    assert.equal(list[0].recipientScore, 1)
    assert.equal('questions' in list[0], false)
  } finally { await app.close() }
})
