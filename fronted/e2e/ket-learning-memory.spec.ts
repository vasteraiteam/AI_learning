import { expect, test } from '@playwright/test'

test('KET 错题进入复习，知识点记录可查看删除并影响课堂提示', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1', data = JSON.parse(localStorage.getItem(key)!)
    data.profile.school = '测试学校'
    data.courses.push({ id: 'ket-memory-test', title: '剑桥英语 KET', category: '考试准备', description: '', goal: '', units: [] })
    data.materials.push({ id: 'ket-memory-material', title: 'KET 课程资料', courseId: 'ket-memory-test', page: 1, pageCount: 1, size: 10, createdAt: new Date().toISOString(), kind: 'text', content: '课程资料' })
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.goto('/courses/ket-memory-test?level=A2&grade=六年级&tab=mock')
  for (let i = 0; i < 3; i++) {
    await page.locator('fieldset').getByRole('radio').nth(i === 0 ? 1 : i === 1 ? 0 : 0).check()
    await page.getByRole('button', { name: i === 2 ? '交卷' : '下一题', exact: true }).click()
  }
  await page.getByText('学习记忆与课程资料').click()
  await expect(page.getByLabel('学习记忆')).toContainText('测试学校')
  await expect(page.getByLabel('学习记忆')).toContainText('建议巩固')
  await expect(page.getByLabel('学习记忆').getByRole('link', { name: 'KET 课程资料' })).toBeVisible()
  await page.goto('/courses/maths/lessons/vertex?ket=A2&course=ket-memory-test&grade=六年级&activity=explain')
  await expect(page.getByLabel('课堂板书')).toContainText('时态知识点建议巩固')
  await page.evaluate(() => {
    const key = 'ailo.student.v1', data = JSON.parse(localStorage.getItem(key)!)
    const item = data.courses.find((c: { id: string }) => c.id === 'ket-memory-test').reviewItems.find((i: { id: string }) => i.id.startsWith('knowledge:'))
    item.dueDate = '2000-01-01'
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.goto('/courses/ket-memory-test?level=A2&grade=六年级&tab=review')
  await page.getByRole('link', { name: '开始复习' }).click()
  await page.getByLabel('知识点巩固练习').locator('fieldset').nth(0).getByRole('radio').first().check()
  await page.getByLabel('知识点巩固练习').locator('fieldset').nth(1).getByRole('radio').nth(1).check()
  await page.getByRole('button', { name: '提交并安排复习' }).click()
  await expect(page.getByLabel('知识点巩固练习').getByRole('status')).toContainText('答对 2/2')
  await page.getByText('学习记忆与课程资料').click()
  await expect(page.getByLabel('学习记忆')).toContainText('最近表现良好')
  await page.getByLabel('学习记忆').getByRole('button', { name: '删除记录' }).first().click()
  await expect(page.getByLabel('学习记忆')).toContainText('已有 3 条练习记录')
})
