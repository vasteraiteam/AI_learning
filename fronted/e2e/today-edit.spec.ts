import { expect, test } from '@playwright/test'

test('今日任务可以编辑并在刷新后保留', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  const task = page.getByTestId('today-task').filter({ hasText: '阅读生物讲义' })
  await task.getByRole('button', { name: /阅读生物讲义/ }).click()
  await task.getByRole('button', { name: '编辑任务' }).click()
  await page.getByLabel('任务名称').fill('阅读生物讲义第二遍')
  await page.getByLabel('时间', { exact: true }).fill('18:30')
  await page.getByRole('button', { name: '保存任务' }).click()
  await page.reload()
  await expect(page.getByTestId('today-task').filter({ hasText: '阅读生物讲义第二遍' })).toContainText('18:30')
})
