import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCollaborationServer } from './collaboration.mjs'

test('KET 挑战只分享双方得分，并拒绝重复提交', async () => {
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
    assert.equal((await request('POST', '/ket-challenges', { level: 'A2', answers: [0, 1] }, owner)).status, 400)
    const created = await request('POST', '/ket-challenges', { level: 'A2', answers: [0, 0, 0] }, owner)
    assert.equal(created.status, 201)
    const path = '/ket-challenges/' + created.body.id
    assert.equal((await request('POST', path, { answers: [0, 1, 0] }, owner)).status, 403)
    assert.equal((await request('GET', path, null, friend)).body.ownerScore, 2)
    assert.deepEqual((await request('POST', path, { answers: [0, 1, 0] }, friend)).body, { score: 3, ownerScore: 2 })
    assert.equal((await request('POST', path, { answers: [0, 1, 0] }, friend)).status, 409)
    assert.equal((await request('GET', path, null, stranger)).status, 404)
    const results = (await request('GET', '/ket-challenges', null, owner)).body
    assert.equal(results[0].recipientName, 'friend')
    assert.equal(results[0].recipientScore, 3)
    assert.equal('answers' in results[0], false)
  } finally { await app.close() }
})
