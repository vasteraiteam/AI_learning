import { expect, test } from '@playwright/test'

test('学生发起 KET 挑战，同学作答后邀请人看到双方得分', async ({ page, browser }) => {
  const unique = Date.now() + '-' + Math.random().toString(36).slice(2)
  async function register(name: string) {
    const account = { name, role: 'student', email: name + unique + '@example.test', password: 'a-secure-password' }
    const registered = await page.request.post('/api/v1/register', { data: account })
    expect(registered.status()).toBe(201)
    return (await (await page.request.post('/api/v1/login', { data: account })).json()).token as string
  }
  const owner = await register('owner')
  const friend = await register('friend')
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(token => {
    sessionStorage.setItem('ailo.collaboration.token', token)
    const key = 'ailo.student.v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.courses.push({ id: 'ket-challenge-test', title: '剑桥英语 KET', category: '考试准备', description: '', goal: '', units: [] })
    localStorage.setItem(key, JSON.stringify(data))
  }, owner)
  await page.goto('/courses/ket-challenge-test?level=A2&grade=六年级&tab=mock')
  for (let i = 0; i < 3; i++) {
    await page.locator('fieldset').getByRole('radio').first().check()
    await page.getByRole('button', { name: i === 2 ? '交卷' : '下一题', exact: true }).click()
  }
  await page.getByRole('button', { name: '挑战同学' }).click()
  const invite = await page.getByRole('textbox', { name: '挑战链接' }).inputValue()
  expect(invite).toMatch(/\/ket-challenge\/[a-f0-9]{48}$/)
  const other = await browser.newContext()
  try {
    const friendPage = await other.newPage()
    await friendPage.goto('/login')
    await friendPage.evaluate(token => sessionStorage.setItem('ailo.collaboration.token', token), friend)
    await friendPage.goto(invite)
    await expect(friendPage.getByText(/owner 邀请你/)).toBeVisible()
    for (let i = 0; i < 3; i++) {
      await friendPage.locator('fieldset').getByRole('radio').nth(i === 1 ? 1 : 0).check()
      await friendPage.getByRole('button', { name: i === 2 ? '交卷并分享得分' : '下一题', exact: true }).click()
    }
    await expect(friendPage.getByRole('status')).toContainText('你答对 3/3 题')
    await page.reload()
    await page.getByRole('region', { name: '我的挑战' }).getByText('查看挑战').click()
    await expect(page.getByRole('region', { name: '我的挑战' })).toContainText('friend 已完成 · 3/3')
    await expect(page.getByRole('region', { name: '我的挑战' })).toContainText('你 2/3')
  } finally { await other.close() }
})

test('未登录时挑战同学，登录后保留成绩并生成邀请', async ({ page }) => {
  const account = { name: '登录挑战', role: 'student', email: 'challenge-login-' + Date.now() + '@example.test', password: 'a-secure-password' }
  expect((await page.request.post('/api/v1/register', { data: account })).status()).toBe(201)
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1', data = JSON.parse(localStorage.getItem(key)!)
    data.courses.push({ id: 'ket-login-test', title: '剑桥英语 KET', category: '考试准备', description: '', goal: '', units: [] })
    localStorage.setItem(key, JSON.stringify(data))
    sessionStorage.removeItem('ailo.collaboration.token')
  })
  await page.goto('/courses/ket-login-test?level=A2&grade=六年级&tab=mock')
  for (let i = 0; i < 3; i++) {
    await page.locator('fieldset').getByRole('radio').first().check()
    await page.getByRole('button', { name: i === 2 ? '交卷' : '下一题', exact: true }).click()
  }
  await page.getByRole('button', { name: '挑战同学' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.getByLabel('邮箱').fill(account.email)
  await page.getByLabel('密码').fill(account.password)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByRole('region', { name: '继续发起挑战' })).toContainText('挑战已创建')
  await expect(page.getByRole('textbox', { name: '挑战链接' })).toHaveValue(/\/ket-challenge\/[a-f0-9]{48}$/)
  await expect(page.getByText(/当前是本机预览链接/)).toBeVisible()
})
