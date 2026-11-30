import { expect, test } from '@playwright/test'

test('成长记录可创建、筛选和编辑并保留日期与来源', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.goto('/growth')
  await page.getByRole('button', { name: '添加记录' }).click()
  await page.getByRole('region', { name: '编辑成长记录' }).getByLabel('记录类型').selectOption('activity')
  await page.getByLabel('记录标题').fill('科学社活动')
  await page.getByLabel('记录日期').fill('2026-10-12')
  await page.getByRole('button', { name: '保存记录' }).click()
  await page.getByLabel('按记录类型筛选').selectOption('activity')
  const record = page.getByTestId('growth-record').filter({ hasText: '科学社活动' })
  await expect(record).toContainText('2026年10月12日')
  await expect(record).toContainText('学生填写')
  await record.getByRole('button', { name: '编辑记录' }).click()
  await page.getByLabel('记录标题').fill('科学社实验活动')
  await page.getByRole('button', { name: '保存记录' }).click()
  await page.reload()
  await expect(page.getByTestId('growth-record').filter({ hasText: '科学社实验活动' })).toContainText('2026年10月12日')
})


