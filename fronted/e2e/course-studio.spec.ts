import { expect, test } from '@playwright/test'

test('从学科切换进入 KET 并浏览 A1 和 A2 大纲', async ({ page }) => {
  await page.addInitScript(() => {
    const voice = { lang: 'en-US', localService: true }
    let clickedPlay = false
    document.addEventListener('click', event => {
      if ((event.target as HTMLElement).closest('button')?.textContent === '开启课堂声音') clickedPlay = true
    }, true)
    window.speechSynthesis.getVoices = () => [voice as SpeechSynthesisVoice]
    Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', { writable: true, value: null })
    window.speechSynthesis.speak = utterance => {
      document.body.dataset.ketSpeech = utterance.lang + ' ' + utterance.text
      if (!clickedPlay) utterance.dispatchEvent(new SpeechSynthesisErrorEvent('error', { utterance, error: 'not-allowed' }))
      else {
        document.body.dataset.ketPlayed = (document.body.dataset.ketPlayed ?? '') + utterance.text + '\n'
        utterance.dispatchEvent(new Event('end'))
      }
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.profile.grade = '一年级'
    data.courses.push({ id: 'ket-test', title: '剑桥英语 KET', category: '考试准备', description: '', goal: '', units: [] })
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.goto('/courses/grade-six-maths')
  await page.getByRole('link', { name: '剑桥英语 KET', exact: true }).click()
  const outline = page.getByRole('region', { name: 'KET 单元学习' })
  await expect(page.locator('.study-shortcuts > section').nth(1)).toHaveAttribute('aria-label', '待复习')
  await expect(page.locator('.study-shortcuts > section').nth(2)).toHaveAttribute('aria-label', '我的挑战')
  await expect(outline.locator('.ket-unit-list').getByRole('link')).toHaveCount(12)
  await outline.getByRole('link', { name: /In the City/ }).click()
  await expect(outline.getByText(/there is \/ there are/)).toBeVisible()
  await outline.getByRole('button', { name: '加入待复习' }).click()
  await page.getByLabel('KET 学习阶段').selectOption('A2')
  const tools = page.getByRole('navigation', { name: '课程工具' })
  for (const [label, heading] of [['课程资料', '课程资料'], ['AI Tutor', '课程辅导'], ['练习', '课程练习'], ['笔记', '课程笔记'], ['学习计划', '学习计划']]) {
    await tools.getByRole('link', { name: label, exact: true }).click()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    if (label === '学习计划') {
      await page.getByLabel('学习目标', { exact: true }).fill('练习 KET 听力')
      await page.getByRole('button', { name: '生成计划草稿' }).click()
      await expect(page.getByLabel('计划名称')).toHaveValue('剑桥英语 KET学习计划')
      const actionTitle = '做一套 KET 听力练习'
      await page.getByLabel('行动名称').first().fill(actionTitle)
      await page.getByLabel('行动日期').first().fill(await page.getByLabel('开始日期').inputValue())
      await page.getByRole('button', { name: '预览任务变更' }).click()
      await page.getByRole('button', { name: '确认学习计划' }).click()
      await page.getByRole('link', { name: '查看今日任务' }).click()
      await page.locator('.welcome-plan > summary').click()
      const task = page.getByTestId('today-task').filter({ hasText: actionTitle })
      await task.getByRole('checkbox').check()
      await task.getByRole('button', { name: new RegExp(actionTitle) }).click()
      await task.getByRole('link', { name: '查看任务来源' }).click()
      await expect(page.getByText(/做一套 KET 听力练习.*已完成/)).toBeVisible()
      await page.getByLabel('KET 学习阶段').selectOption('A2')
    }
    await expect(page.getByLabel('KET 学习阶段')).toHaveValue('A2')
  }
  await page.getByRole('link', { name: /教材章节/ }).click()
  await expect(page.getByRole('region', { name: '待复习', exact: true })).toContainText('暂无待复习内容')
  await expect(outline.locator('.ket-unit-list').getByRole('link')).toHaveCount(12)
  await outline.getByRole('link', { name: /Money and How to Spend It/ }).click()
  await page.reload()
  await expect(outline.getByRole('heading', { name: /Money and How to Spend It/ })).toBeVisible()
  await outline.getByRole('link', { name: '随堂练习', exact: true }).click()
  await expect(page.getByText('What are you looking for today?', { exact: true })).toBeVisible()
  await expect(page.getByText('浏览器拦截了自动播放，点击右下角开启课堂声音。')).toBeVisible()
  await expect(page.getByRole('button', { name: '播放老师语音' })).toHaveCount(0)
  await page.getByRole('button', { name: '课堂麦克风' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-ket-speech', 'en-US What are you looking for today?')
  await expect(page.getByText('等待作答', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '课堂麦克风' })).toBeVisible()
  await page.getByRole('link', { name: /返回 KET 单元目录/ }).click()
  const resume = page.getByRole('region', { name: '继续学习' })
  await expect(resume).toContainText('Money and How to Spend It · 第 1 步')
  await resume.getByRole('link', { name: '继续学习' }).click()
  await expect(page.getByLabel('课堂板书')).toContainText('What are you looking for today?')
  await expect(page).toHaveURL(/activity=practice.*stepIndex=0/)
  await page.getByRole('link', { name: /返回 KET 单元目录/ }).click()
  await outline.getByRole('link', { name: '知识讲解', exact: true }).click()
  await expect(page.getByRole('heading', { name: '知识讲解 · 2 / 2' })).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-ket-played', /Hello! I'm Mia\.[\s\S]*I'm Mia\.[\s\S]*useful phrase[\s\S]*describes a habit/)
  await page.getByRole('button', { name: 'rides', exact: true }).click()
  await expect(page.getByText(/答错了，已安排明天复习/)).toBeVisible()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ailo.student.v1')!).courses
    .find((course: { id: string }) => course.id === 'ket-test').reviewItems?.some((item: { id: string }) => item.id.startsWith('knowledge:A2:')))).toBe(true)
  await expect(page.getByRole('button', { name: '下一步', exact: true })).toHaveCount(0)
  const directory = page.getByRole('navigation', { name: '课堂知识点' })
  async function openClassroomDirectory() {
    if (!await directory.isVisible()) await page.locator('.vertex-directory summary').click()
  }
  await openClassroomDirectory()
  await expect(directory.getByRole('link')).toHaveCount(24)
  await expect(directory.getByRole('link', { name: /Money and How to Spend It/ })).toHaveAttribute('aria-current', 'page')
  await directory.getByRole('link', { name: /Food for Life/ }).click()
  await expect(page.getByRole('heading', { name: /A2 · Food for Life/ })).toBeVisible()
  await page.getByRole('link', { name: /返回 KET 单元目录/ }).click()
  await outline.getByRole('link', { name: '随堂练习', exact: true }).click()
  await expect(page.getByLabel('课堂板书')).toContainText('Say you have an apple and some rice.')
  await openClassroomDirectory()
  await directory.getByRole('link', { name: /In the City/ }).click()
  await expect(page.getByRole('heading', { name: /A1 · In the City/ })).toBeVisible()
  await page.getByRole('link', { name: /返回 KET 单元目录/ }).click()
  await outline.getByRole('link', { name: '知识讲解', exact: true }).click()
  const lessonEnd = page.getByRole('heading', { name: '知识讲解 · 2 / 2' })
  const unlockAudio = page.getByRole('button', { name: '课堂麦克风' }).filter({ hasText: '开启课堂声音' })
  await expect(lessonEnd.or(unlockAudio).first()).toBeVisible()
  if (await unlockAudio.isVisible()) await unlockAudio.click()
  await expect(lessonEnd).toBeVisible()
  await page.getByRole('link', { name: /返回 KET 单元目录/ }).click()
  await page.getByLabel('KET 学习阶段').selectOption('A1')
  await expect(page.getByRole('region', { name: '继续学习' })).toContainText('In the City')
  await page.getByRole('link', { name: '开始复习', exact: true }).click()
  await expect(outline.getByRole('heading', { name: /In the City/ })).toBeVisible()
  await outline.getByRole('button', { name: '完成复习' }).click()
  await expect(page.getByRole('region', { name: '待复习', exact: true })).toContainText('暂无待复习内容')
  await page.getByRole('navigation', { name: '课程切换' }).getByRole('link', { name: '数学', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '年级', exact: true })).toHaveValue('六年级')
})

test('课堂收到语音识别结果后等待学生说完再回答', async ({ page }) => {
  await page.addInitScript(() => {
    class TestRecognition {
      onresult?: (event: { resultIndex: number; results: { transcript: string }[][] }) => void
      onend?: () => void
      start() {
        window.setTimeout(() => this.onresult?.({ resultIndex: 0, results: [[{ transcript: '知道直径怎么求半径？' }]] }), 100)
      }
      stop() { this.onend?.() }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: TestRecognition })
    window.speechSynthesis.speak = utterance => {
      document.body.dataset.spoken = utterance.text
      window.setTimeout(() => utterance.dispatchEvent(new Event('end')), 0)
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.goto('/courses/grade-six-maths?unit=' + encodeURIComponent('圆的面积'))
  await page.getByRole('link', { name: '随堂练习', exact: true }).click()
  const mic = page.getByRole('button', { name: '课堂麦克风' })
  await mic.click()
  await expect(page.getByText(/听到「知道直径怎么求半径/)).toBeVisible()
  await expect(mic).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('body')).not.toHaveAttribute('data-spoken', /先除以二/)
  await mic.click()
  await expect(mic).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('body')).toHaveAttribute('data-spoken', /先除以二/)
})

test('KET 样卷错题进入到期复习，挑战登录返回后可回看成绩', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00'))
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.courses.push({ id: 'ket-mock-test', title: '剑桥英语 KET', category: '考试准备', description: '', goal: '', units: [] })
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.goto('/courses/ket-mock-test?level=A2&grade=六年级&tab=mock')
  await expect(page.getByRole('heading', { name: 'A2 单元模拟测试' })).toBeVisible()
  for (const [i, answer] of [0, 1, 1].entries()) {
    await page.locator('fieldset').getByRole('radio').nth(answer).check()
    await page.getByRole('button', { name: i === 2 ? '交卷' : '下一题', exact: true }).click()
  }
  await expect(page.getByRole('status')).toContainText('答对 2/3')
  await page.getByRole('button', { name: '挑战同学' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.goBack()
  await expect(page.getByText('答对 2/3 题')).toBeVisible()
  await page.getByRole('region', { name: '待复习', exact: true }).getByRole('link', { name: '待复习', exact: true }).click()
  await expect(page.getByText(/2026-12-03 开放/)).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00'))
  await page.reload()
  await page.getByRole('link', { name: '开始复习', exact: true }).click()
  await expect(page.getByRole('heading', { name: '口语复习 · 1 / 2' })).toBeVisible()
  await expect(page.getByText('You are in a shoe shop. What are you looking for?')).toBeVisible()
})

test('圆的面积根据错因给提示，并在次日提供新题', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00'))
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.goto('/courses/grade-six-maths?unit=' + encodeURIComponent('圆的面积'))
  await page.getByRole('link', { name: '随堂练习', exact: true }).click()
  await page.getByRole('radio', { name: '8 厘米', exact: true }).check()
  await page.getByRole('button', { name: '提交答案' }).click()
  await expect(page.getByText(/你用到了直径/)).toBeVisible()
  await page.getByRole('radio', { name: '4 厘米', exact: true }).check()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.getByRole('radio', { name: '25π 平方米', exact: true }).check()
  await page.getByRole('button', { name: '提交答案' }).click()
  await expect(page.getByText(/明天再试一道/)).toBeVisible()
  await page.goto('/courses/grade-six-maths?tab=review')
  await expect(page.getByText('2026-12-03 开放')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00'))
  await page.reload()
  await page.getByRole('link', { name: /由直径求面积.*开始复习/ }).click()
  await page.getByRole('radio', { name: '49π 平方米', exact: true }).check()
  await page.getByRole('button', { name: '提交答案' }).click()
  await expect(page.getByText(/3 天后再复习/)).toBeVisible()
})

test('移除课程需要确认，刷新后仍保持移除', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.goto('/courses/manage')
  const editEnglish = page.getByRole('button', { name: '编辑课程 · 英语', exact: true })
  await editEnglish.click()
  await page.getByRole('button', { name: '移除课程', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('「英语」')
  await page.getByRole('button', { name: '返回编辑', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存课程', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '移除课程', exact: true }).click()
  await page.getByRole('button', { name: '确认移除', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: '所有课程', exact: true })).toBeVisible()
  await expect(editEnglish).toHaveCount(0)
  await expect(page.getByRole('button', { name: '编辑课程 · 六年级数学', exact: true })).toBeVisible()
})

test('课程入口采用档案教材，切换教材只影响课程页', async ({ page }) => {
  const book = { id: 'pepm6', subject: '数学', grade: '六年级', series: '人教版', publisher: '人民教育出版社', volume: '上册', edition: '示例' }
  const chinese = { ...book, id: 'pepc6', subject: '语文' }
  const school = { country: '中国', province: '湖北省', city: '武汉市', district: '江岸区', school: '示例小学' }
  await page.addInitScript((responses: Record<string, unknown>) => {
    const originalFetch = window.fetch.bind(window)
    window.fetch = (input, init) => typeof input === 'string' && Object.hasOwn(responses, input)
      ? Promise.resolve(Response.json(responses[input])) : originalFetch(input, init)
  }, {
    '/api/v1/me': { id: 'student', name: '小林', role: 'student' },
    '/api/v1/textbooks/catalog': [book, chinese, { ...book, id: 'other', series: '其他版本' }, { ...book, id: 'junior', grade: '九年级' }],
    '/api/v1/textbooks/schools': [
      { ...school, verified: true, stages: ['小学'] },
      { ...school, district: '江汉区', verified: true, stages: ['初中'] },
    ],
    '/api/v1/textbooks/profile': { ...school, grade: '六年级', selections: [{ textbookId: book.id }, { textbookId: chinese.id }] },
  })
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.evaluate(() => {
    const key = 'ailo.student.v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.courses.push({ id: 'chinese-test', title: '语文', category: '校内课程', description: '', goal: '', units: [] })
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.evaluate(() => sessionStorage.setItem('ailo.collaboration.token', 'test-session'))
  await page.goto('/courses')
  const version = page.getByLabel('教材版本')
  await expect(version).toHaveValue('book:pepm6')
  const grade = page.getByLabel('年级', { exact: true })
  await expect(grade.locator('option')).toHaveText(['一年级', '二年级', '三年级', '四年级', '五年级', '六年级'])
  await grade.selectOption('一年级')
  await expect(version.locator('option')).toHaveText(['暂无可选教材', '管理教材…'])
  await grade.selectOption('六年级')
  await expect(version).toHaveValue('book:pepm6')
  await version.selectOption('book:other')
  await expect(page.getByText('六年级暂无匹配的数学课程。')).toBeVisible()
  await page.getByRole('link', { name: /知识点学习/ }).click()
  await expect(version).toHaveValue('book:other')
  await page.getByRole('link', { name: '语文', exact: true }).click()
  await expect(version).toHaveValue('book:pepc6')
  await expect(version.locator('option')).toHaveCount(2)
  await expect(grade.locator('option')).toHaveCount(6)
  await expect(page.getByText('六年级暂无匹配的语文课程。')).toBeVisible()
  await page.getByRole('link', { name: '英语', exact: true }).click()
  await expect(grade).toHaveValue('六年级')
  await expect(version).toBeVisible()
  await expect(page.locator('.study-directory')).toBeVisible()
  await grade.selectOption('一年级')
  await expect(version).toBeVisible()
  await expect(page.getByText('一年级暂无匹配的英语课程。')).toBeVisible()
  await grade.selectOption('六年级')
  await page.getByRole('link', { name: '数学', exact: true }).click()
  await expect(version).toHaveValue('book:pepm6')
  await version.selectOption('book:other')
  await page.goto('/today')
  await page.goto('/courses')
  await expect(grade).toHaveValue('六年级')
  await expect(version).toHaveValue('book:other')
  await page.reload()
  await expect(version).toHaveValue('book:other')
  await page.goto('/courses/maths?grade=九年级')
  await expect(grade).toHaveValue('六年级')
  await expect(page).toHaveURL(/\/courses\/grade-six-maths/)
})

test('数学课程切换、课堂入口和模拟测试', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '进入示例空间' }).click()
  await page.goto('/courses/grade-six-maths')
  await expect(page.getByRole('navigation', { name: '课程切换' }).getByRole('link', { name: '数学', exact: true })).toHaveCount(1)
  const grade = page.getByLabel('年级', { exact: true })
  await expect(grade.locator('option')).toHaveText(['一年级', '二年级', '三年级', '四年级', '五年级', '六年级'])
  await grade.selectOption('五年级')
  await expect(page.getByText('五年级暂无匹配的数学课程。')).toBeVisible()
  await page.getByLabel('年级', { exact: true }).selectOption('六年级')
  const tools = page.getByRole('navigation', { name: '课程工具' })
  for (const [label, heading] of [['课程资料', '课程资料'], ['AI Tutor', '课程辅导'], ['练习', '课程练习'], ['笔记', '课程笔记']]) {
    await tools.getByRole('link', { name: label, exact: true }).click()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
  }
  await page.getByRole('link', { name: /知识点学习/ }).click()
  await page.getByRole('link', { name: '知识讲解', exact: true }).click()
  await expect(page.getByRole('region', { name: '课堂板书' })).toBeVisible()
  await page.goBack()
  await page.getByRole('link', { name: /教材章节/ }).click()
  await page.getByRole('link', { name: '随堂练习', exact: true }).click()
  await page.getByRole('radio', { name: '二分之三', exact: true }).check()
  await page.getByRole('button', { name: '提交答案', exact: true }).click()
  await page.goBack()
  await expect(page.locator('.study-directory-progress')).toHaveText('已完成 1/29')
  await page.getByRole('link', { name: /模拟测试/ }).click()
  const quiz = page.locator('form').filter({ has: page.getByRole('heading', { name: '六年级数学模拟测试' }) })
  await expect(quiz.locator('fieldset').first()).toBeVisible()
  await expect(quiz.locator('fieldset')).toHaveCount(1)
  await quiz.getByRole('radio').first().check()
  const nextQuestion = quiz.getByRole('button', { name: '下一题', exact: true })
  await nextQuestion.click()
  await expect(quiz.getByText(/第 2 题/)).toBeVisible()
  await quiz.getByRole('button', { name: '上一题', exact: true }).click()
  await expect(quiz.getByRole('radio').first()).toBeChecked()
  while (await nextQuestion.count()) {
    await quiz.getByRole('radio').first().check()
    await nextQuestion.click()
  }
  await quiz.getByRole('radio').first().check()
  await quiz.getByRole('button', { name: '交卷' }).click()
  await expect(quiz.getByRole('status')).toContainText('答对')
  await expect(page.getByRole('region', { name: '连续学习' })).toContainText('今日目标已达成')
  await quiz.getByRole('button', { name: '挑战同学' }).click()
  await expect(quiz.getByRole('textbox', { name: '挑战链接' })).toHaveValue(/\/courses\/grade-six-maths\?.*tab=mock/)
  await quiz.getByRole('link', { name: /回看.*讲解/ }).first().click()
  await expect(page.getByRole('region', { name: '课堂板书' })).toBeVisible()
  await page.goBack()
  const shortcuts = page.locator('.study-shortcuts')
  await expect(shortcuts.getByRole('region', { name: '继续学习' })).toBeVisible()
  await expect(shortcuts.getByRole('region', { name: '待复习' })).toContainText(/[1-9]\d* 项待复习/)
  await expect(shortcuts.getByRole('link', { name: '开始复习', exact: true })).toBeVisible()
  await shortcuts.getByRole('link', { name: '待复习', exact: true }).click()
  await expect(page.getByRole('button', { name: '完成复习' }).first()).toBeVisible()
  await page.getByRole('navigation', { name: '课程切换' }).getByRole('link', { name: '英语' }).click()
  await expect(shortcuts.getByRole('region', { name: '待复习' })).toContainText('暂无待复习内容')
})
