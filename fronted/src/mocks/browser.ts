import { setupWorker } from 'msw/browser'
import { delay, http, HttpResponse } from 'msw'

interface Generation {
  toolId: string; title?: string; input?: string; courseName?: string; materialTitle?: string; page?: number; fileName?: string
}

const biology = /生物|光合|叶绿|碳固定/i

function generate(data: Generation) {
  const { toolId, courseName, materialTitle, page, fileName } = data
  const subject = courseName || '本课程'
  const title = data.title || materialTitle?.replace(/\.pdf$/i, '') || fileName || subject
  const source = materialTitle ? materialTitle + (page ? ' · 第 ' + page + ' 页' : '') : subject
  const content = data.input?.trim().slice(0, 360)
  if (toolId === 'summary') {
    return { title: title + ' · 学习摘要', content: biology.test(title + ' ' + subject)
      ? '光合作用把光能转成储存在有机物中的化学能。\n\n1. 光反应利用光能产生 ATP 和 NADPH，并释放氧气。\n2. 碳固定利用前一阶段产物，把二氧化碳转化为有机物。\n3. 复习时试着画出两个阶段的输入和输出。'
      : '资料来源：' + source + '\n\n' + (content ? '已提供的要点：' + content + '\n\n' : '') + '阅读提示：找出本页的定义、例子和结论。用自己的话写出核心概念，再把一个例子改成练习题。\n\n将需要复核的问题记录在原文旁。' }
  }
  if (toolId === 'flashcards' || toolId === 'quiz') {
    const label = toolId === 'flashcards' ? '复习闪卡' : '巩固测验'
    return { title: title + ' · ' + label, content: biology.test(title + ' ' + subject)
      ? '问题：光反应产生了什么？\n答案：ATP、NADPH 和氧气。\n\n问题：碳固定利用哪些物质？\n答案：利用 ATP 和 NADPH 将二氧化碳转化成有机物。\n\n问题：光反应和碳固定如何衔接？\n答案：光反应提供后续碳固定所需的能量和还原力。'
      : '问题：请用一句话概括「' + title + '」的中心概念。\n答案：参照 ' + source + (content ? '。要点：' + content : '，检查是否写出了概念、条件和例子。') + '\n\n问题：怎样检验自己能应用本页的概念？\n答案：回到材料，改写一个例子并解释适用条件。' }
  }
  if (toolId === 'photo') {
    if (!fileName && content) return { title: '题目 · 答疑', content: '模拟讲解示例：请先核对题目「' + content + '」。\n\n第一步：找出已知条件和需要解决的问题。\n第二步：选择适合的公式或方法，逐步推导。\n第三步：把结果代回题目检查。\n\n以上为模拟示例，请根据实际题目核对和编辑。' }
    return { title: title + ' · 答疑', content: '模拟识别示例：已收到图片 ' + (fileName || '课堂题目') + '。\n\n示例题：若 2x + 3 = 11，求 x。\n1. 等式两边同时减 3，得到 2x = 8。\n2. 等式两边同时除以 2，得到 x = 4。\n3. 把 x = 4 代回原方程，核对两边是否相等。\n\n请核对识别内容并根据你的题目编辑。' }
  }
  if (toolId === 'growth-ocr' || toolId === 'ocr') {
    return { title: '阶段测验成绩单', content: '92', score: '92', term: '秋季学期', body: '模拟提取自上传的成绩材料，请核对成绩和来源。' }
  }
  if (toolId === 'profile-ocr') {
    return { profile: { school: '海棠示例学校', grade: '八年级', curriculum: '校内课程', city: '杭州' } }
  }
  return { title: title + ' · 学习草稿', content: content || '阅读 ' + source + '，标出主要概念，再记录需要进一步了解的地方。' }
}

function generateEnglish(data: Generation) {
  const title = data.title || data.materialTitle?.replace(/\.pdf$/i, '') || data.fileName || 'Study material'
  const content = data.input?.trim().slice(0, 360)
  if (data.toolId === 'growth-ocr' || data.toolId === 'ocr') return { title: 'Term assessment report', content: '92', score: '92', term: 'Autumn term', body: 'Demo extraction from the uploaded report. Please check the score and source.' }
  if (data.toolId === 'profile-ocr') return { profile: { school: 'Example School', grade: 'Year 8', curriculum: 'School curriculum', city: 'Singapore' } }
  if (data.toolId === 'flashcards' || data.toolId === 'quiz') return { title: title + (data.toolId === 'quiz' ? ' · Quiz' : ' · Flashcards'), content: 'Question: What is the main idea of this material?\nAnswer: Review the definition, conditions and examples in the source material.\n\nQuestion: How can you check your understanding?\nAnswer: Explain the idea in your own words and apply it to a new example.' }
  if (data.toolId === 'photo') return { title: title + ' · Explanation', content: 'Demo explanation: Check the question and any recognised text first.\n\n1. Identify the given information and what you need to find.\n2. Choose an appropriate method and work step by step.\n3. Check your answer against the original question.\n\nThis is a demo. Review and edit it for your actual question.' }
  return { title: title + (data.toolId === 'summary' ? ' · Summary' : ' · Study draft'), content: (content ? 'Your input:\n' + content + '\n\n' : '') + 'Demo study guide:\n1. Identify the key concepts and definitions.\n2. Find an example that illustrates each idea.\n3. Explain the connections in your own words.\n\nCheck these suggestions against your original material.' }
}

export const worker = setupWorker(
  http.post('/api/login', async ({ request }) => {
    const payload = await request.json() as { name?: string }
    await delay(200)
    if (!payload.name?.trim()) return HttpResponse.json({ message: '请填写学习昵称。' }, { status: 400 })
    return HttpResponse.json({ mode: 'demo', name: payload.name.trim() })
  }),
  http.post('/api/generate', async ({ request }) => {
    const data = await request.json() as Generation
    await delay(460)
    if ([data.input, data.title, data.fileName].some(value => value?.includes('【模拟失败】'))) {
      return HttpResponse.json({ message: '模拟服务暂时无法生成结果，请修改输入或重试。' }, { status: 503 })
    }
    return HttpResponse.json(request.headers.get('Accept-Language')?.startsWith('en') ? generateEnglish(data) : generate(data))
  }),
  http.post('/api/sync', async ({ request }) => {
    const data = await request.json() as { platform: string; action: string }
    await delay(320)
    return HttpResponse.json({ connected: !['disconnect','revoke'].includes(data.action), mode: 'demo' })
  }),
  http.post('/api/mia', async ({ request }) => {
    const { prompt, courseTitle, materialTitle, page, language } = await request.json() as { prompt: string; courseTitle?: string; materialTitle?: string; page?: number; language?: string }
    if (prompt.includes('【模拟失败】')) return new HttpResponse('模拟服务暂时无法回答，可以稍后重试。', { status: 503 })
    const location = [courseTitle, materialTitle, page ? '第 ' + page + ' 页' : ''].filter(Boolean).join(' / ')
    const answer = (location ? '我正在和你一起看「' + location + '」。\n\n' : '我们可以从一个小目标开始。\n\n') +
      (biology.test([prompt, location].join(' '))
        ? '光反应和碳固定可以用「输入和输出」来区分。光反应利用光能和水，产生 ATP、NADPH 并释放氧气。碳固定利用 ATP 与 NADPH，把二氧化碳转化为有机物。\n\n试着用两列写下每个阶段的输入和输出，再做一轮闪卡巩固。'
        : '先用一句话写下你想弄清的概念，然后回到材料找一个能解释它的例子。如果还不确定，可以圈出具体的定义或步骤，我们一起拆开来看。\n\n准备好后，可以用闪卡自测，或创建一条待确认的复习建议。')
    const useEnglish = language === 'English' || (!language && request.headers.get('Accept-Language')?.startsWith('en'))
    const englishAnswer = 'Let’s start with one clear goal. Write down the idea you want to understand, then find an example in your material. Break it into small steps and explain each one in your own words.\n\nWhen you are ready, use flashcards to check your understanding or add a review task to your plan.\n\nThis is a demo response; check it against your course material.'
    const chunks = (useEnglish ? englishAnswer : answer).match(/[\s\S]{1,6}/g) ?? []
    const encoder = new TextEncoder()
    let cancelled = false
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        for (const part of chunks) {
          await new Promise(resolve => setTimeout(resolve, 60))
          if (cancelled) return
          controller.enqueue(encoder.encode(part))
        }
        if (!cancelled) controller.close()
      },
      cancel() { cancelled = true },
    })
    return new HttpResponse(stream, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
  }),
)
