import { expect, test } from '@playwright/test'

test('新建课程可继续上次章节并完成卡片复习', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.courses.push({ id: 'custom-test', title: '测试课程', category: '自定义', description: '', goal: '', units: ['第一章', '第二章'], reviewItems: [{ id: 'artifact:custom-card:0', title: '测试问题', href: '/tools/artifacts/custom-card?card=0' }] })
    data.artifacts.push({ id: 'custom-card', title: '测试闪卡', body: '测试问题\n答案：测试答案', toolId: 'flashcards', courseId: 'custom-test', createdAt: new Date().toISOString() })
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.goto('/courses/custom-test')
  const shortcuts = page.locator('.study-shortcuts')
  await expect(shortcuts.locator(':scope > section')).toHaveCount(4)
  await page.getByRole('button', { name: '第二章', exact: true }).click()
  await page.goto('/today')
  await page.goto('/courses/custom-test')
  await expect(shortcuts.getByRole('region', { name: '继续学习' })).toContainText('第二章')
  await shortcuts.getByRole('link', { name: '继续学习', exact: true }).click()
  await expect(page.getByRole('heading', { name: '第二章' })).toBeVisible()
  await shortcuts.getByRole('link', { name: '开始复习' }).click()
  await page.getByRole('button', { name: '完成复习' }).click()
  await page.goto('/courses/custom-test')
  await expect(shortcuts.getByRole('region', { name: '待复习' })).toContainText('暂无待复习内容')
  await expect(shortcuts.getByRole('region', { name: '连续学习' })).toContainText('今日目标已达成')
  await shortcuts.getByRole('button', { name: '查看挑战' }).click()
  await expect(page.getByRole('dialog')).toContainText('测试课程')
})
