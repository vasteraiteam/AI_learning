import { expect, test } from '@playwright/test'

test('主导航在各页面可用且不产生横向溢出', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  for (const name of ['今天', '课程', '工具', '空间', '成长']) {
    await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name }).click()
    await expect(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy()
    await expect(page.getByRole('button', { name: '找 Mia', exact: true })).toBeVisible()
  }
})

test('桌面侧栏可以创建新的 Mia 对话', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop')
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.getByRole('button', { name: '新对话', exact: true }).click()
  await expect(page.getByRole('textbox', { name: /消息|输入/ }).first()).toBeVisible()
})
