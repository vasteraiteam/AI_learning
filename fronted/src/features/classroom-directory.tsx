import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

type DirectoryGroup = {
  title: string
  items: { id: string; label: string; href?: string; onSelect?: () => void }[]
}

export function ClassroomDirectory({ groups, current }: { groups: DirectoryGroup[]; current?: string }) {
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 701px)').matches)
  const nav = useRef<HTMLElement>(null)
  const label = groups.flatMap(group => group.items).find(item => item.id === current)?.label
  useEffect(() => {
    const list = nav.current
    const active = list?.querySelector('[aria-current="page"]')
    if (!open || !list || !active) return
    const bounds = list.getBoundingClientRect()
    const row = active.getBoundingClientRect()
    if (row.top < bounds.top || row.bottom > bounds.bottom) list.scrollTop += row.top - bounds.top
  }, [current, open])

  return <aside className="vertex-directory">
    <details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>知识点目录 <span>{label}</span></summary>
      <nav aria-label="课堂知识点" ref={nav}>
        {groups.map(group => <div className="vertex-directory-group" key={group.title}>
          <h2>{group.title}</h2>
          {group.items.map(item => item.href
            ? <Link key={item.id} to={item.href} aria-current={item.id === current ? 'page' : undefined}
              onClick={item.onSelect}>{item.label}</Link>
            : <div key={item.id} className="vertex-directory-unavailable">{item.label}<small>准备中</small></div>)}
        </div>)}
      </nav>
    </details>
  </aside>
}
