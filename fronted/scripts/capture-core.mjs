/* global document */
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import process from 'node:process'
import { URL } from 'node:url'

const browser = await chromium.launch({ channel: process.env.AILO_BROWSER_CHANNEL || undefined })
const baseURL = process.env.AILO_PREVIEW_URL || 'http://127.0.0.1:4173'
await mkdir(new URL('../screenshots', import.meta.url), { recursive: true })

async function capture(page, path, name, ready) {
  await page.goto(baseURL + path)
  await ready?.()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path: 'screenshots/' + name + '.png' })
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  await desktop.goto(baseURL)
  await desktop.getByRole('button', { name: '进入示例空间' }).click()
  await capture(desktop, '/today', '01-today', () => desktop.getByRole('heading', { name: 'Mia 每日简报' }).waitFor())
  await capture(desktop, '/courses/biology', '02-courses', () => desktop.getByRole('heading', { name: '生物', exact: true }).waitFor())
  await desktop.goto(baseURL + '/space/materials/demo-photosynthesis?page=3')
  await desktop.locator('canvas').waitFor()
  const reader = desktop.getByTestId('mia-reader')
  await reader.getByRole('textbox', { name: '给 Mia 发消息' }).fill('光反应和碳固定有什么区别？')
  await reader.getByRole('button', { name: '发送消息' }).click()
  await reader.getByRole('button', { name: '保存为笔记' }).waitFor()
  await reader.getByRole('button', { name: '建议复习计划' }).click()
  await reader.getByRole('button', { name: '确认加入 Today' }).waitFor()
  await desktop.screenshot({ path: 'screenshots/03-space-mia.png' })
  await desktop.close()

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  await mobile.goto(baseURL)
  await mobile.getByRole('button', { name: '进入示例空间' }).click()
  await capture(mobile, '/today', '06-mobile', () => mobile.getByRole('heading', { name: 'Mia 每日简报' }).waitFor())
  await mobile.goto(baseURL + '/space/materials/demo-photosynthesis?page=3')
  await mobile.getByTestId('pdf-canvas').waitFor()
  await mobile.getByRole('button', { name: 'Mia 对话' }).click()
  await mobile.getByTestId('mia-reader').getByTestId('mia-context').waitFor()
  await mobile.screenshot({ path: 'screenshots/09-mobile-material.png' })
} finally {
  await browser.close()
}
