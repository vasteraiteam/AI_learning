import { expect, test } from '@playwright/test'

test('从课程页进入 KET 样板课，续做小测并完成次日复习', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00'))
  await page.addInitScript(() => {
    window.speechSynthesis.speak = utterance => {
      utterance.dispatchEvent(new SpeechSynthesisErrorEvent('error', { utterance, error: 'not-allowed' }))
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '课程', exact: true }).click()
  await page.getByRole('button', { name: '进入剑桥英语 KET' }).click()
  await expect(page.getByLabel('KET 学习阶段')).toHaveValue('A2')
  await expect(page.getByRole('heading', { name: 'Unit 2 · Money and How to Spend It' })).toBeVisible()
  await page.getByRole('link', { name: '开始学习', exact: true }).click()

  const board = page.getByRole('region', { name: '课堂板书' })
  for (const [heading, next] of [['知识讲解', '进入对话示范'], ['对话示范', '进入随堂练习']]) {
    await expect(board.getByRole('heading', { name: heading + ' · 1 / 2' })).toBeVisible()
    await board.getByRole('button', { name: '改用文字阅读' }).click()
    await board.getByRole('button', { name: '阅读下一步' }).click()
    await board.getByRole('button', { name: '完成阅读' }).click()
    await board.getByRole('link', { name: next }).click()
  }
  async function answer(text: string) {
    await board.getByLabel('输入英语答案').fill(text)
    await board.getByRole('button', { name: '提交文字答案' }).click()
  }
  await answer("I'm looking for a jacket.")
  await answer("I usually shop online, but I'm trying on a jacket now.")
  await expect(board.getByRole('heading', { name: '练习完成' })).toBeVisible()
  await board.getByRole('link', { name: '进入单元小测' }).click()

  await page.getByRole('radio', { name: 'shop', exact: true }).check()
  await page.getByRole('button', { name: '下一题' }).click()
  await page.reload()
  await expect(page.getByText('第 2 题 / 共 3 题')).toBeVisible()
  await page.getByRole('button', { name: '上一题' }).click()
  await expect(page.getByRole('radio', { name: 'shop', exact: true })).toBeChecked()
  await page.getByRole('button', { name: '下一题' }).click()
  await page.getByRole('radio', { name: 'is trying', exact: true }).check()
  await page.getByRole('button', { name: '下一题' }).click()
  await page.getByRole('radio', { name: '询问时间', exact: true }).check()
  await page.getByRole('button', { name: '交卷' }).click()
  await page.reload()
  await expect(page.getByText('答对 2/3 题')).toBeVisible()
  await page.getByRole('link', { name: '查看待复习' }).click()
  await expect(page.getByText(/2026-12-12 开放/)).toBeVisible()
  await expect(page.getByText('已完成随堂练习 1/12')).toBeVisible()

  await page.clock.setFixedTime(new Date('2026-12-12T12:00:00'))
  await page.reload()
  await page.getByRole('link', { name: '开始复习', exact: true }).click()
  await expect(board).toContainText('You are in a shoe shop.')
  await answer("I'm looking for shoes.")
  await answer("I usually walk, but I'm riding a bike now.")
  await board.getByRole('link', { name: '返回待复习' }).click()
  await expect(page.getByRole('region', { name: '待复习', exact: true })).toContainText('暂无到期复习')
  await expect(page.getByRole('region', { name: '连续学习' })).toContainText('连续学习 2 天')

  await page.getByRole('link', { name: /模拟测试/ }).click()
  await expect(page.getByText('答对 2/3 题')).toBeVisible()
  await page.getByRole('link', { name: '管理课程' }).click()
  await page.getByRole('button', { name: '进入剑桥英语 KET' }).click()
  await expect(page.getByLabel('KET 学习阶段')).toHaveValue('A2')
  await expect(page.getByRole('navigation', { name: '课程切换' }).getByRole('link', { name: '剑桥英语 KET' })).toHaveCount(1)
})
