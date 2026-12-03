import { expect, test } from '@playwright/test'

test('新建课程可发起挑战并收到同学成绩', async ({ page, browser }) => {
  const unique = Date.now() + '-' + Math.random().toString(36).slice(2)
  async function register(name: string) {
    const account = { name, role: 'student', email: name + unique + '@example.test', password: 'a-secure-password' }
    expect((await page.request.post('/api/v1/register', { data: account })).status()).toBe(201)
    return (await (await page.request.post('/api/v1/login', { data: account })).json()).token as string
  }
  const owner = await register('owner'), friend = await register('friend')
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(token => {
    sessionStorage.setItem('ailo.collaboration.token', token)
    const data = JSON.parse(localStorage.getItem('ailo.student.v1')!)
    data.courses.push({ id: 'custom-challenge-test', title: '新建测试课程', category: '自定义', description: '', goal: '', units: ['第一章'] })
    localStorage.setItem('ailo.student.v1', JSON.stringify(data))
  }, owner)
  await page.goto('/courses/custom-challenge-test')
  await page.getByRole('button', { name: '查看挑战' }).click()
  await page.getByRole('button', { name: '发起挑战' }).click()
  await page.getByLabel('挑战题目').fill('1 + 1 = ?')
  for (let i = 1; i <= 3; i++) await page.getByLabel('挑战选项 ' + i).fill(String(i))
  await page.getByLabel('正确答案').selectOption('1')
  await page.getByLabel('我的答案').selectOption('0')
  await page.getByRole('button', { name: '生成邀请' }).click()
  const invite = await page.getByRole('textbox', { name: '挑战链接', exact: true }).inputValue()
  const other = await browser.newContext()
  try {
    const friendPage = await other.newPage()
    await friendPage.goto('/login')
    await friendPage.evaluate(token => sessionStorage.setItem('ailo.collaboration.token', token), friend)
    await friendPage.goto(invite)
    await friendPage.getByRole('radio').nth(1).check()
    await friendPage.getByRole('button', { name: '交卷并分享得分' }).click()
    await expect(friendPage.getByRole('status')).toContainText('你答对 1/1 题')
    await page.getByRole('button', { name: '刷新', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('friend 已完成 · 1/1')
    await expect(page.getByRole('dialog')).toContainText('你 0/1')
  } finally { await other.close() }
})
