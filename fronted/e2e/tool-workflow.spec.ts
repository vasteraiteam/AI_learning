import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
})

test('文字题目可预览和保存，保留课程关联', async ({ page }) => {
  await page.goto('/tools/photo?courseId=biology')
  await page.getByLabel('题目内容或补充说明').fill('什么是光合作用？')
  await page.getByRole('button', { name: '生成模拟结果' }).click()
  await expect(page.getByLabel('结果正文')).toHaveValue(/什么是光合作用/)
  await expect(page.getByText('学习空间 · AI 产物 · 同时关联课程：生物')).toBeVisible()
  await page.getByRole('button', { name: '保存产物' }).click()
  await expect(page.getByRole('link', { name: '返回关联课程' })).toHaveAttribute('href', '/courses/biology')
})

test('讲解工具保留资料页码并提供来源入口', async ({ page }) => {
  await page.goto('/tools/explain?courseId=biology&materialId=demo-photosynthesis&page=3')
  await page.getByRole('button', { name: '生成模拟结果' }).click()
  await expect(page.getByRole('link', { name: '查看来源资料 · 第 3 页' })).toHaveAttribute('href', '/space/materials/demo-photosynthesis?page=3')
})
