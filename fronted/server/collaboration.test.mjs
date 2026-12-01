import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCollaborationServer } from './collaboration.mjs'

test('teacher and student complete a task while other accounts are denied', async () => {
  const app = createCollaborationServer()
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${app.server.address().port}/api/v1`
  async function request(method, path, data, token) {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}) })
    return { status: response.status, body: await response.json() }
  }
  async function register(role, email) {
    const details = { role, email, name: role, password: 'a-secure-password' }
    assert.equal((await request('POST', '/register', details)).status, 201)
    const login = await request('POST', '/login', details)
    assert.equal(login.status, 200)
    return login.body.token
  }
  try {
    const teacher = await register('teacher', 'teacher@example.test')
    const student = await register('student', 'student@example.test')
    const stranger = await register('student', 'other@example.test')
    const otherTeacher = await register('teacher', 'other-teacher@example.test')
    const parent = await register('parent', 'parent@example.test')
    const disposable = (await request('POST', '/classrooms', { name: 'Temporary class' }, teacher)).body
    const unused = (await request('POST', `/classrooms/${disposable.id}/invitations`, {}, teacher)).body
    assert.equal((await request('DELETE', `/classrooms/${disposable.id}`, null, otherTeacher)).status, 404)
    assert.equal((await request('DELETE', `/classrooms/${disposable.id}`, null, teacher)).status, 200)
    assert.equal((await request('POST', '/class-invitations/accept', { token: unused.token }, student)).status, 404)
    assert.equal((await request('GET', '/classrooms', null, teacher)).body.some(row => row.id === disposable.id), false)
    assert.equal((await request('GET', '/me')).status, 401)
    const classroom = (await request('POST', '/classrooms', { name: 'Biology' }, teacher)).body
    assert.equal((await request('POST', `/classrooms/${classroom.id}/invitations`, {}, otherTeacher)).status, 404)
    const invitation = (await request('POST', `/classrooms/${classroom.id}/invitations`, {}, teacher)).body
    assert.equal((await request('POST', '/class-invitations/accept', { token: invitation.token }, student)).status, 200)
    assert.equal((await request('POST', '/class-invitations/accept', { token: invitation.token }, stranger)).status, 404)
    const assignment = (await request('POST', `/classrooms/${classroom.id}/assignments`, { title: 'Photosynthesis', instructions: 'Explain the process.' }, teacher)).body
    const emptyOverview = (await request('GET', `/classrooms/${classroom.id}/overview`, null, teacher)).body
    assert.equal(emptyOverview.assignments[0].total, 1)
    assert.equal(emptyOverview.assignments[0].submitted, 0)
    assert.equal(emptyOverview.assignments[0].pending, 0)
    assert.equal((await request('GET', `/classrooms/${classroom.id}/assignments`, null, stranger)).status, 404)
    assert.equal((await request('GET', `/classrooms/${classroom.id}/assignments`, null, parent)).status, 404)
    assert.equal((await request('GET', `/classrooms/${classroom.id}/assignments`, null, student)).body[0].id, assignment.id)
    assert.equal((await request('POST', `/assignments/${assignment.id}/submissions`, { text: 'No access' }, stranger)).status, 404)
    const submitted = await request('POST', `/assignments/${assignment.id}/submissions`, { text: 'Plants use light.' }, student)
    assert.equal(submitted.status, 201)
    assert.equal((await request('DELETE', `/classrooms/${classroom.id}`, null, teacher)).status, 409)
    let overview = (await request('GET', `/classrooms/${classroom.id}/overview`, null, teacher)).body
    assert.equal(overview.students.length, 1)
    assert.equal(overview.assignments[0].submitted, 1)
    assert.equal(overview.assignments[0].pending, 1)
    assert.equal(overview.assignments[0].reviewed, 0)
    for (const outsider of [student, parent, otherTeacher, stranger]) assert.equal((await request('GET', `/classrooms/${classroom.id}/overview`, null, outsider)).status, 404)
    const filePath = `/assignments/${assignment.id}/attachments`
    const upload = (path, token, name, content) => fetch(base + path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-File-Name': encodeURIComponent(name) }, body: content })
    assert.equal((await upload(filePath, student, 'notes.txt', 'Denied')).status, 403)
    assert.equal((await upload(filePath, teacher, 'fake.pdf', 'Not a PDF')).status, 400)
    assert.equal((await upload(filePath, teacher, '../notes.txt', 'Denied')).status, 400)
    assert.equal((await upload(filePath, teacher, 'large.txt', 'a'.repeat(5 * 1024 * 1024 + 1))).status, 413)
    const uploaded = await upload(filePath, teacher, '讲义.txt', 'Class notes')
    assert.equal(uploaded.status, 201)
    const file = await uploaded.json()
    assert.equal((await request('GET', filePath, null, student)).body[0].name, '讲义.txt')
    const download = await fetch(base + filePath + '/' + file.id, { headers: { Authorization: `Bearer ${student}` } })
    assert.equal(await download.text(), 'Class notes')
    assert.equal((await request('GET', filePath + '/' + file.id, null, stranger)).status, 404)
    assert.equal((await request('GET', filePath + '/' + file.id, null, parent)).status, 404)
    assert.equal((await request('DELETE', filePath + '/' + file.id, null, student)).status, 404)
    assert.equal((await request('DELETE', filePath + '/' + file.id, null, teacher)).status, 200)
    assert.equal((await request('GET', filePath + '/' + file.id, null, student)).status, 404)
    assert.equal((await request('DELETE', filePath + '/' + file.id, null, teacher)).status, 404)
    const submissionFiles = `/submissions/${submitted.body.id}/attachments`
    assert.equal((await upload(submissionFiles, student, 'answer.txt', 'Private answer')).status, 201)
    assert.equal((await request('GET', submissionFiles, null, teacher)).body.length, 1)
    assert.equal((await request('GET', submissionFiles, null, stranger)).status, 404)
    assert.equal((await request('GET', submissionFiles, null, parent)).status, 404)
    assert.equal((await request('POST', `/assignments/${assignment.id}/submissions`, { text: 'Again' }, student)).status, 409)
    assert.equal((await request('POST', `/submissions/${submitted.body.id}/feedback`, { text: 'Good work' }, otherTeacher)).status, 404)
    assert.equal((await request('POST', `/submissions/${submitted.body.id}/feedback`, { text: 'Good work' }, teacher)).status, 200)
    assert.equal((await request('GET', `/assignments/${assignment.id}/submissions`, null, student)).body[0].feedback, 'Good work')
    overview = (await request('GET', `/classrooms/${classroom.id}/overview`, null, teacher)).body
    assert.equal(overview.assignments[0].pending, 0)
    assert.equal(overview.assignments[0].reviewed, 1)
    const studentId = (await request('GET', '/me', null, student)).body.id
    const myAssignments = (await request('GET', '/my-assignments', null, student)).body
    assert.equal(myAssignments[0].id, assignment.id)
    assert.equal(myAssignments[0].status, 'feedback_published')
    assert.deepEqual((await request('GET', '/my-assignments', null, stranger)).body, [])
    assert.equal((await request('GET', '/my-assignments', null, parent)).status, 403)
    assert.equal((await request('GET', `/students/${studentId}/assignment-progress`, null, parent)).status, 404)
    assert.equal((await request('POST', '/guardian-relationships', { studentEmail: 'student@example.test' }, parent)).status, 202)
    assert.deepEqual((await request('GET', '/guardian-relationships', null, parent)).body, [])
    assert.equal((await request('GET', `/students/${studentId}/assignment-progress`, null, parent)).status, 404)
    const relationship = (await request('GET', '/guardian-relationships', null, student)).body[0]
    assert.equal((await request('POST', `/guardian-relationships/${relationship.id}/confirm`, { shareFeedback: true }, stranger)).status, 404)
    assert.equal((await request('POST', `/guardian-relationships/${relationship.id}/confirm`, { shareFeedback: false }, student)).status, 200)
    const family = '/family/relationships/' + relationship.id
    const thread = '/family/messages/' + relationship.id + '/' + classroom.id
    assert.equal((await request('GET', family + '/report', null, parent)).body.submitted, 1)
    assert.equal((await request('GET', family + '/report', null, stranger)).status, 404)
    assert.equal((await request('POST', family + '/preferences', { reminder: 20 }, parent)).body.reminder, 20)
    assert.equal((await request('GET', '/family/reminder', null, student)).body.minutes, 20)
    await request('POST', family + '/preferences', { shareFeedback: false, growthSummary: 'Reading milestone' }, student)
    assert.equal((await request('GET', family + '/preferences', null, parent)).body.growthSummary, 'Reading milestone')
    assert.equal((await request('POST', thread, { message: 'Conference', includeReport: true }, parent)).body[0].report.submitted, 1)
    assert.equal((await request('POST', thread, { message: 'Confirmed' }, teacher)).body.length, 2)
    assert.equal((await request('GET', thread, null, student)).body.length, 2)
    assert.equal((await request('GET', thread, null, stranger)).status, 404)
    assert.equal((await request('POST', '/family/subscription', { action: 'start' }, parent)).body.status, 'trial')
    assert.equal((await request('POST', '/family/subscription', { action: 'cancel' }, parent)).body.status, 'cancelled')
    assert.equal((await request('POST', '/family/subscription', { action: 'start' }, parent)).body.status, 'cancelled')
    let progress = (await request('GET', `/students/${studentId}/assignment-progress`, null, parent)).body
    assert.equal(progress[0].status, 'feedback_published')
    assert.equal(progress[0].feedback, null)
    assert.equal(progress[0].createdAt.length > 0, true)
    assert.equal(Object.hasOwn(progress[0], 'text'), false)
    assert.equal((await request('GET', '/guardian-goals', null, parent)).status, 200)
    assert.equal((await request('POST', '/guardian-goals', { studentId, title: 'Unauthorized', description: '', targetDate: null }, stranger)).status, 403)
    const goal = await request('POST', '/guardian-goals', { studentId, title: 'KET reading', description: 'Practice together', targetDate: '2026-12-31' }, parent)
    assert.equal(goal.status, 201)
    assert.equal(goal.body.status, 'proposed')
    assert.equal((await request('GET', '/guardian-goals', null, student)).body[0].title, 'KET reading')
    assert.equal((await request('POST', `/guardian-goals/${goal.body.id}/decision`, { decision: 'accept' }, parent)).status, 403)
    assert.equal((await request('POST', `/guardian-goals/${goal.body.id}/decision`, { decision: 'accept' }, student)).body.status, 'active')
    assert.equal((await request('GET', '/guardian-goals', null, parent)).body[0].status, 'active')
    assert.equal((await request('POST', `/guardian-goals/${goal.body.id}/decision`, { decision: 'complete' }, student)).body.status, 'completed')
    assert.equal((await request('POST', '/guardian-goals', { studentId, title: 'Bad date', description: '', targetDate: '2026-02-31' }, parent)).status, 400)
    assert.equal((await request('POST', `/guardian-relationships/${relationship.id}/revoke`, {}, student)).status, 200)
    assert.equal((await request('GET', thread, null, teacher)).status, 404)
    assert.equal((await request('GET', family + '/report', null, parent)).status, 404)
    assert.equal((await request('GET', '/family/reminder', null, student)).body.minutes, null)
    assert.equal((await request('GET', `/students/${studentId}/assignment-progress`, null, parent)).status, 404)
    assert.equal((await request('GET', '/guardian-goals', null, parent)).body.length, 0)
    await request('POST', '/guardian-relationships', { studentEmail: 'student@example.test' }, parent)
    await request('POST', `/guardian-relationships/${relationship.id}/confirm`, { shareFeedback: true }, student)
    assert.deepEqual((await request('GET', thread, null, parent)).body, [])
    progress = (await request('GET', `/students/${studentId}/assignment-progress`, null, parent)).body
    assert.equal(progress[0].feedback, 'Good work')
    assert.equal((await request('POST', `/guardian-relationships/${relationship.id}/revoke`, {}, parent)).status, 200)
    assert.equal((await request('GET', `/students/${studentId}/assignment-progress`, null, parent)).status, 404)
    await request('POST', '/logout', {}, student)
    assert.equal((await request('GET', '/me', null, student)).status, 401)
  } finally { await app.close() }
})
