import { useState } from 'react'
import { Link } from 'react-router-dom'
import { loadPdf, materialHref, useData } from '../core/store'
import { openPdf } from './pdf'

type Hit = { materialId: string; title: string; page?: number; excerpt: string }
export function CourseMaterialSearch({ courseId }: { courseId: string }) {
  const data = useData()
  const materials = data.materials.filter(item => item.courseId === courseId)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[]>()
  const [busy, setBusy] = useState(false)
  const [skipped, setSkipped] = useState(0)
  async function search() {
    const term = query.trim().toLocaleLowerCase()
    if (!term || busy) return
    setBusy(true)
    const found: Hit[] = []
    let unreadable = 0
    for (const material of materials) {
      if (material.content) {
        const index = material.content.toLocaleLowerCase().indexOf(term)
        if (index >= 0) found.push({ materialId: material.id, title: material.title, excerpt: material.content.slice(Math.max(0, index - 60), index + term.length + 100) })
      } else if (!material.kind || material.kind === 'pdf') {
        try {
          const input = material.demoUrl ?? await (await loadPdf(material.id))?.arrayBuffer()
          if (!input) { unreadable++; continue }
          const pdf = await openPdf(input, new AbortController().signal)
          try {
            let extractedCharacters = 0
            for (let page = 1; page <= pdf.numPages; page++) {
              const content = await (await pdf.getPage(page)).getTextContent()
              const text = content.items.map(item => 'str' in item ? item.str + ' ' : '').join('')
              extractedCharacters += text.trim().length
              const index = text.toLocaleLowerCase().indexOf(term)
              if (index >= 0) found.push({ materialId: material.id, title: material.title, page, excerpt: text.slice(Math.max(0, index - 60), index + term.length + 100) })
              if (found.length >= 30) break
            }
            if (!extractedCharacters) unreadable++
          } finally { await pdf.destroy() }
        } catch { unreadable++ }
      } else unreadable++
      if (found.length >= 30) break
    }
    setHits(found); setSkipped(unreadable); setBusy(false)
  }
  return <details className="card resource-card-pad"><summary>搜索本课程资料</summary><p className="muted">按原文搜索关联的文字资料和可提取文字的 PDF，结果可跳转到来源。</p>
    <label>关键词<input value={query} onChange={event => setQuery(event.target.value)} /></label><button type="button" className="btn" disabled={!query.trim() || busy || !materials.length} onClick={() => void search()}>{busy ? '搜索中…' : '搜索资料'}</button>
    {!materials.length && <p>请先在课程资料中添加或关联资料。</p>}
    {hits && <div aria-live="polite">{!hits.length && <p>未找到匹配内容，可尝试其他关键词。</p>}{hits.map((hit, index) => <div className="resource-list-row" key={hit.materialId + ':' + index}><div><Link to={materialHref(hit.materialId, hit.page)}>{hit.title}{hit.page ? ' · 第 ' + hit.page + ' 页' : ''}</Link><p>{hit.excerpt}</p></div></div>)}{skipped > 0 && <p>有 {skipped} 份资料无法提取文字，图片或扫描件需要先识别文字。</p>}</div>}
  </details>
}
