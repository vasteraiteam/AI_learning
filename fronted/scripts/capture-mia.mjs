import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { env } from 'node:process'
import { fileURLToPath, URL } from 'node:url'

const base = env.AILO_PREVIEW_URL || 'http://127.0.0.1:4173'
const output = new URL('../screenshots/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch(env.AILO_BROWSER_CHANNEL
  ? { channel: env.AILO_BROWSER_CHANNEL }
  : {})

try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 910 }, reducedMotion: 'reduce' })
  await page.goto(base)
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.getByRole('button', { name: '查看复习建议' }).click()
  const dock = page.getByTestId('mia-dock')
  await expect(dock.getByTestId('mia-context')).toContainText('第 3 页')
  await dock.getByRole('textbox', { name: '给 Mia 发消息' }).fill('光反应和碳固定有什么区别？')
  await dock.getByRole('button', { name: '发送消息' }).click()
  await expect(dock.getByTestId('mia-message-text').last()).toContainText('再做一轮闪卡巩固')
  await expect(dock.getByRole('button', { name: '发送消息' })).toBeVisible()
  await page.screenshot({ path: fileURLToPath(new URL('07-mia-side-panel.png', output)) })
  await dock.getByRole('button', { name: '展开工作区' }).click()
  await expect(page.getByRole('heading', { name: 'Mia 工作区' })).toBeVisible()
  await expect(page.getByTestId('mia-workspace').getByTestId('mia-context')).toContainText('第 3 页')
  await page.screenshot({ path: fileURLToPath(new URL('08-mia-workspace.png', output)) })
} finally {
  await browser.close()
}
