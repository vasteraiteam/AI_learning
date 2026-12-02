import { useEffect, useRef } from 'react'

type Parabola = { a: number; h: number; k: number; time?: boolean }

const concepts: Record<string, Parabola> = {
  '二次函数的图像': { a: 1, h: 0, k: 0 },
  '顶点与对称轴': { a: 1, h: 0, k: 0 },
  '实际应用': { a: -1, h: 2, k: 4, time: true },
}
const examples: Record<string, Parabola> = {
  '二次函数的图像': { a: -1, h: 0, k: 4 },
  '顶点与对称轴': { a: 2, h: 3, k: 1 },
  '实际应用': { a: -1, h: 2, k: 4, time: true },
}
const exercises: Record<string, Parabola> = {
  '二次函数的图像': { a: 3, h: 0, k: -2 },
  '顶点与对称轴': { a: -1, h: -2, k: 5 },
  '实际应用': { a: -1, h: 3, k: 9, time: true },
}
const sampleSteps = [concepts['顶点与对称轴'], exercises['顶点与对称轴'], examples['顶点与对称轴']]

export function ClassroomPlot({ unit, activity, step, progress, running }: {
  unit: string; activity?: string; step: number; progress: number; running: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawn = useRef(0)
  const previousParabola = useRef<Parabola | undefined>(undefined)
  const parabola = activity === 'practice' ? exercises[unit]
    : activity === 'example' ? examples[unit]
    : activity === 'explain' ? concepts[unit] : sampleSteps[step]
  const started = progress > 0

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context || !parabola) return
    if (previousParabola.current !== parabola || !started) {
      drawn.current = 0
      previousParabola.current = parabola
    }
    const { a, h, k, time } = parabola
    const left = time ? 0 : Math.min(0, h - 3) - 1
    const right = time ? h * 2 : Math.max(0, h + 3) + 1
    const bottom = time ? 0 : Math.min(-2, k + Math.min(0, a * 9))
    const top = Math.max(2, k + Math.max(0, a * 9)) + 1
    const x = (value: number) => 34 + (value - left) * 352 / (right - left)
    const y = (value: number) => 211 - (value - bottom) * 187 / (top - bottom)
    function line(x1: number, y1: number, x2: number, y2: number) {
      if (!context) return
      context.beginPath()
      context.moveTo(x1, y1)
      context.lineTo(x2, y2)
      context.stroke()
    }
    function draw(amount: number) {
    if (!context) return
    context.setTransform(2, 0, 0, 2, 0, 0)
    context.clearRect(0, 0, 420, 240)
    context.lineWidth = 1
    context.strokeStyle = '#dce8e5'
    for (let i = left; i <= right; i++) line(x(i), 24, x(i), 211)
    for (let i = Math.ceil(bottom / 2) * 2; i <= top; i += 2) line(34, y(i), 386, y(i))
    context.strokeStyle = '#657c79'
    line(34, y(0), 393, y(0))
    line(x(0), 18, x(0), 211)
    context.fillStyle = '#435956'
    context.font = '13px sans-serif'
    context.fillText(time ? 't (秒)' : 'x', 386, y(0) + 16)
    context.fillText(time ? '高度 (米)' : 'y', x(0) + 5, 15)
    context.fillText('0', x(0) - 14, y(0) + 16)

    const span = time ? h : 3
    context.strokeStyle = '#287961'
    context.lineWidth = 3
    context.beginPath()
    const segments = Math.max(1, Math.ceil(amount * 160))
    for (let i = 0; i <= segments; i++) {
      const value = h - span + 2 * span * amount * i / segments
      const height = a * (value - h) ** 2 + k
      if (i === 0) context.moveTo(x(value), y(height))
      else context.lineTo(x(value), y(height))
    }
    context.stroke()
    if (amount < 0.6) return
    context.strokeStyle = '#7864ac'
    context.lineWidth = 1
    context.setLineDash([5, 4])
    line(x(h), 24, x(h), 211)
    context.setLineDash([])
    context.fillStyle = '#654a9b'
    context.beginPath()
    context.arc(x(h), y(k), 5, 0, 2 * Math.PI)
    context.fill()
    context.fillText(`(${h}, ${k})`, x(h) + 8, y(k) - 8)
    }

    let frame = 0
    let lastTime = performance.now()
    const target = Math.min(1, Math.max(0, progress))
    function animate(time: number) {
      drawn.current = Math.min(target, drawn.current + Math.max(0, Math.min(time - lastTime, 50)) / 3000)
      lastTime = time
      draw(drawn.current)
      if (drawn.current < target) frame = requestAnimationFrame(animate)
    }
    if (started && running && drawn.current < target) frame = requestAnimationFrame(animate)
    else draw(drawn.current)
    return () => cancelAnimationFrame(frame)
  }, [parabola, started, running, progress])

  if (!parabola || !started) return null
  const { a, h, k, time } = parabola
  return <canvas ref={canvas} className="vertex-plot" width={840} height={480} role="img"
    aria-label={`${a > 0 ? '开口向上' : '开口向下'}的抛物线，顶点 (${h}, ${k})，${time ? '水平轴为时间' : '对称轴 x = ' + h}`} />
}
