import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { env } from 'node:process'
import { fileURLToPath, URL } from 'node:url'

const base = env.AILO_PREVIEW_URL || 'http://127.0.0.1:4173'
const output = new URL('../screenshots/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch(env.AILO_BROWSER_CHANNEL ? { channel: env.AILO_BROWSER_CHANNEL } : {})

try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 910 } })
  await page.goto(base)
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.goto(new URL('/tools', base).href)
  await expect(page.getByRole('heading', { name: '学习工具' })).toBeVisible()
  await page.screenshot({ path: fileURLToPath(new URL('04-tools.png', output)) })
  await page.goto(new URL('/growth', base).href)
  await expect(page.getByRole('heading', { name: '成长时间线' })).toBeVisible()
  await page.screenshot({ path: fileURLToPath(new URL('05-growth.png', output)) })
} finally {
  await browser.close()
}
