import { expect, test } from '@playwright/test'

test('课程可关联已有资料，Space 继续使用同一份文件', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.materials[0].courseId = undefined
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.reload()
  await page.goto('/courses/english?tab=materials')
  await page.getByRole('button', { name: '关联已有资料' }).click()
  await page.getByRole('dialog', { name: '关联已有资料' }).getByRole('button', { name: '关联', exact: true }).click()
  await expect(page.getByRole('link', { name: /02 光合作用\.pdf.*预览/ })).toBeVisible()
  await page.goto('/space')
  await expect(page.getByRole('region', { name: '最近学习' })).toContainText('02 光合作用.pdf')
  await page.reload()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ailo.student.v1')!).materials[0].courseId)).toBe('english')
})

