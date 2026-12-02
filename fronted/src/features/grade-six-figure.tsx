import type { ReactNode } from 'react'
import './grade-six-figure.css'

export function GradeSixFigure({ kind, progress, running }: { kind: string; progress: number; running: boolean }) {
  const stage = progress >= 0.75 ? 3 : progress >= 0.35 ? 2 : 1
  let drawing: ReactNode
  let label: string
  switch (kind) {
    case 'fraction':
      label = '等分示意图：整体分成四份，其中一份涂色'
      drawing = <><rect pathLength={1} x="45" y="70" width="240" height="64" fill="#e4f4ed"/><path pathLength={1} d="M45 70h240v64H45z"/>{stage >= 2 && <path pathLength={1} d="M105 70v64 M165 70v64 M225 70v64"/>}{stage >= 3 && <><rect pathLength={1} x="45" y="70" width="60" height="64" fill="#83cdb1"/><path pathLength={1} d="M45 70h60v64H45z"/><text x="45" y="165">整体分成 4 份，涂色部分是 1/4</text></>}</>
      break
    case 'circle':
      label = '圆的示意图：圆心、半径和直径'
      drawing = <><circle pathLength={1} cx="165" cy="100" r="72"/>{stage >= 2 && <><path pathLength={1} d="M165 100l50 -52"/><circle pathLength={1} cx="165" cy="100" r="3" fill="#287961"/><text x="170" y="116">圆心 O</text><text x="191" y="69">半径 r</text></>}{stage >= 3 && <><path pathLength={1} d="M93 100h144"/><text x="120" y="195">直径 d = 2r</text></>}</>
      break
    case 'pie':
      label = '扇形统计图示意图，整体分为四个相等部分'
      drawing = <><circle pathLength={1} cx="165" cy="100" r="72"/>{stage >= 2 && <path pathLength={1} d="M165 28v144 M93 100h144"/>}{stage >= 3 && <><path pathLength={1} d="M165 100V28A72 72 0 0 1 237 100Z" fill="#b5e2d0"/><text x="120" y="195">整圆表示整体</text></>}</>
      break
    case 'cylinder':
      label = '圆柱示意图：两个圆形底面和高'
      drawing = <><ellipse pathLength={1} cx="160" cy="55" rx="74" ry="21"/><path pathLength={1} d="M86 55v105c0 12 33 21 74 21s74-9 74-21V55 M86 160c0 12 33 21 74 21s74-9 74-21"/>{stage >= 2 && <text x="137" y="51">底面</text>}{stage >= 3 && <><path pathLength={1} d="M255 55v105"/><text x="265" y="112">高 h</text></>}</>
      break
    case 'cone':
      label = '圆锥示意图：顶点、底面和高'
      drawing = <><path pathLength={1} d="M160 25 80 157 M160 25l80 132"/><ellipse pathLength={1} cx="160" cy="157" rx="80" ry="22"/>{stage >= 2 && <text x="134" y="197">圆形底面</text>}{stage >= 3 && <><path pathLength={1} strokeDasharray="5 4" d="M160 25v132"/><text x="170" y="99">高 h</text></>}</>
      break
    case 'numberline':
      label = '数轴示意图，负数在零的左边，正数在零的右边'
      drawing = <><path pathLength={1} d="M35 100h270m-8-6 8 6-8 6 M75 94v12 M120 94v12 M165 94v12 M210 94v12 M255 94v12"/>{['−2','−1','0','1','2'].map((value,i)=><text key={value} x={67+i*45} y="130">{value}</text>)}</>
      break
    case 'direction':
      label = '方向示意图：以观测点为中心，标出东南西北'
      drawing = <><path pathLength={1} d="M165 24v145 M80 96h170 M165 24l-6 10 M165 24l6 10"/><circle pathLength={1} cx="165" cy="96" r="3" fill="#287961"/><text x="158" y="20">北</text><text x="255" y="102">东</text><text x="158" y="190">南</text><text x="60" y="102">西</text><text x="176" y="113">观测点</text></>
      break
    case 'squares':
      label = '数形结合示意图：九个小方格组成三乘三正方形'
      drawing = <><path pathLength={1} d="M95 28h144v144H95z M143 28v144 M191 28v144 M95 76h144 M95 124h144"/><text x="120" y="198">3 × 3 = 9</text></>
      break
    case 'pigeon':
      label = '鸽巢原理示意图：四个点放入三个盒子，至少一盒有两个'
      drawing = <><path pathLength={1} d="M40 65h75v80H40z M130 65h75v80h-75z M220 65h75v80h-75z"/><circle pathLength={1} cx="62" cy="105" r="6" fill="#287961"/><circle pathLength={1} cx="92" cy="105" r="6" fill="#287961"/><circle pathLength={1} cx="168" cy="105" r="6" fill="#287961"/><circle pathLength={1} cx="258" cy="105" r="6" fill="#287961"/><text x="55" y="175">4 个物体放进 3 个盒子</text></>
      break
    case 'scale':
      label = '比例尺示意图：一比一百表示图上1厘米对应实际100厘米'
      drawing = <><path pathLength={1} d="M45 80h100 M45 70v20 M145 70v20 M190 80h100 M190 70v20 M290 70v20"/><text x="59" y="62">图上 1 厘米</text><text x="185" y="62">实际 100 厘米</text><text x="95" y="145">比例尺 1 : 100</text></>
      break
    case 'rectangle':
      label = '长方形示意图：面积等于长乘宽'
      drawing = <><rect pathLength={1} x="65" y="45" width="200" height="110"/><text x="150" y="32">长</text><text x="275" y="105">宽</text><text x="105" y="190">面积 = 长 × 宽</text></>
      break
    case 'percent':
      label = '百分数示意图：一半涂色表示百分之五十'
      drawing = <><rect pathLength={1} x="45" y="70" width="240" height="64" fill="#e4f4ed"/><rect pathLength={1} x="45" y="70" width="120" height="64" fill="#83cdb1"/><path pathLength={1} d="M45 70h240v64H45z M165 70v64"/><text x="75" y="165">涂色部分占整体的 50%</text></>
      break
    default: return null
  }
  return <figure className="grade-six-figure" aria-label={label}>
    <svg viewBox="0 0 330 210" role="img" aria-label={label}
      data-paused={!running || undefined}>
      <g fill="none" stroke="#287961" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">{drawing}</g>
    </svg>
    <figcaption>知识示意图</figcaption>
  </figure>
}
