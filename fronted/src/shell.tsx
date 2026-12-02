import { t } from './core/i18n'
import { useEffect, useRef, useState } from 'react'
import { Bell, BookOpen, Grid2X2, Sparkles, UserRound, Sun, Wrench, Plus, MessageCircle } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import type { SessionAccount } from './features/student-entry'
import { useData } from './core/store'
import { Brand } from './core/ui'
import { MiaAvatar, MiaDock, useMia } from './features/mia'

const navigation = [
  { to: '/today', label: '今天', en: 'Today', Icon: Sun },
  { to: '/courses', label: '课程', en: 'Courses', Icon: BookOpen },
  { to: '/tools', label: '工具', en: 'Tools', Icon: Wrench },
  { to: '/space', label: '空间', en: 'Space', Icon: Grid2X2 },
  { to: '/me', label: '我的', en: 'Me', Icon: UserRound },
]

function clampAvatar(x: number, y: number, button: HTMLButtonElement) {
  const edge = 8
  return {
    x: Math.max(edge, Math.min(x, window.innerWidth - button.offsetWidth - edge)),
    y: Math.max(edge, Math.min(y, window.innerHeight - button.offsetHeight - edge)),
  }
}

function MiaLauncher({ visible, reader, open }: { visible: boolean; reader: boolean; open: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<{ x: number; y: number }>()
  const [dragging, setDragging] = useState(false)
  const gesture = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    if (!visible || reader) return
    const keepInView = () => {
      const element = button.current
      if (element) setPosition(current => current && clampAvatar(current.x, current.y, element))
    }
    keepInView()
    window.addEventListener('resize', keepInView)
    return () => window.removeEventListener('resize', keepInView)
  }, [visible, reader])

  if (!visible) return null
  return <button ref={button} type="button"
    className={'mia-fab' + (reader ? ' mia-fab-reader' : ' mia-fab-movable')}
    data-dragging={dragging || undefined}
    style={!reader && position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined}
    onPointerDown={event => {
      if (reader || !event.isPrimary || event.button !== 0) return
      const rect = event.currentTarget.getBoundingClientRect()
      suppressClick.current = false
      gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      const start = gesture.current
      if (!start || start.id !== event.pointerId) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (!start.moved && Math.hypot(dx, dy) < 5) return
      start.moved = true
      suppressClick.current = true
      setDragging(true)
      setPosition(clampAvatar(start.left + dx, start.top + dy, event.currentTarget))
    }}
    onLostPointerCapture={event => {
      if (gesture.current?.id !== event.pointerId) return
      gesture.current = null
      setDragging(false)
    }}
    onClick={event => {
      if (!reader && event.detail > 0 && suppressClick.current) {
        suppressClick.current = false
        return
      }
      open()
    }}>
    <MiaAvatar size="sm"/>{t('找 Mia')}
  </button>
}

export function AppShell({ account }: { account?: SessionAccount }) {
  const data = useData()
  const mia = useMia()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const displayName = account?.name || data.profile.name
  const [menu, setMenu] = useState<'notifications' | 'profile' | ''>('')
  const pageName = pathname.startsWith('/me/growth') ? '成长' : navigation.find(item => pathname.startsWith(item.to))?.label || (pathname === '/mia' ? 'Mia 工作区' : '设置')
  const materialId = pathname.match(/^\/space\/materials\/([^/]+)/)?.[1]
  const material = data.materials.find(value => value.id === materialId)
  useEffect(() => { window.scrollTo(0,0) }, [pathname])
  useEffect(() => {
    if (menu !== 'profile') return
    const outside = (event: PointerEvent) => { if (!accountMenuRef.current?.contains(event.target as Node)) setMenu('') }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenu(''); accountMenuRef.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [menu])

  return <div className="app-frame">
    <a className="skip-link" href="#main-content">{t("跳到主要内容")}</a>
    <aside className="sidebar">
      <Link to="/today" aria-label={t("爱学纪首页")}><Brand/></Link>
      <div className="nav-caption">{t("学习工作台")}</div>
      <nav aria-label={t("主导航")}>{navigation.map(({ to,label,en,Icon }) => <NavLink key={to} to={to} aria-label={t(label)} onClick={() => mia.close()}><Icon size={18} strokeWidth={1.7}/><span>{t(label)}</span><small>{t(en)}</small></NavLink>)}</nav>
      <div className="sidebar-chats">
        <Link to="/classroom">{t('班级协作')}</Link>
        <button type="button" onClick={() => { mia.newThread(); mia.open() }}><Plus size={16}/>{t(" 新对话")}</button>
        <div className="sidebar-history" aria-label={t("最近对话")}>
          {mia.threads.length ? [...mia.threads].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8).map(thread =>
            <button key={thread.id} type="button" className="sidebar-thread" title={thread.title}
              aria-pressed={mia.thread?.id === thread.id && mia.isOpen}
              onClick={() => { mia.selectThread(thread.id); mia.open(thread.source ?? {}) }}><MessageCircle size={15}/><span>{thread.title}</span></button>
          ) : <p>{t("发送消息后，对话会显示在这里。")}</p>}
        </div>
        <Link to="/mia" onClick={() => mia.close()}>{t("查看全部对话 ")}<span aria-hidden="true">→</span></Link>
      </div>
      <div className="local-mode account-area" ref={accountMenuRef}>
        <button type="button" className="account-trigger" aria-label={t('账号菜单')} aria-expanded={menu === 'profile'} aria-controls="sidebar-account-menu" onClick={() => setMenu(menu === 'profile' ? '' : 'profile')}><span className="icon-box lilac">{account ? <UserRound size={16}/> : <Sparkles size={16}/>}</span><span className="account-copy"><strong>{account ? account.name : t('我的学纪')}</strong><small>{t(account ? '学生账号' : '点击登录账号')}</small></span></button>
        {menu === 'profile' && <div id="sidebar-account-menu" className="card account-menu"><strong>{displayName || t('我的学纪')}</strong><small className="muted">{t(account ? '学生账号' : '本机学生档案')}</small><Link to="/settings" onClick={() => setMenu('')}>{t('设置与隐私')}</Link>{account ? <button type="button" className="btn" disabled={loggingOut} onClick={async () => {
          setLoggingOut(true); setLogoutError(false)
          try { const response = await fetch('/api/v1/logout', { method: 'POST', headers: { Authorization: `Bearer ${sessionStorage.getItem('ailo.collaboration.token')}` } }); if (!response.ok && response.status !== 401) throw new Error(); sessionStorage.removeItem('ailo.collaboration.token'); navigate('/login', { replace: true }) } catch { setLogoutError(true) } finally { setLoggingOut(false) }
        }}>{t('退出登录')}</button> : <Link className="btn primary" to="/login">{t('登录账号')}</Link>}{logoutError && <span role="alert">{t('退出失败，请重试。')}</span>}</div>}
      </div>
    </aside>
    <div className="app-body">
      <header className="topbar">
        <Link className="mobile-brand" to="/today" aria-label={t("爱学纪首页")}><Brand/></Link>
        <div className="crumb">{t("学习空间 / ")}<strong>{t(pageName)}</strong>{material && <span> / {material.title}</span>}</div>
        <div className="top-actions">
          <div className="top-popup-wrap">
            <button className="btn btn-square plain" aria-label={t("通知")} aria-expanded={menu === 'notifications'} onClick={() => setMenu(menu === 'notifications' ? '' : 'notifications')}><Bell size={18}/></button>
            {menu === 'notifications' && <div className="top-popup card"><strong>{t("通知")}</strong><p className="muted">{t(data.privacy.notifications ? '当前没有新的通知。' : '已关闭学习提醒。')}</p><Link to="/settings" onClick={() => setMenu('')}>{t("通知设置")}</Link></div>}
          </div>

        </div>
      </header>
      <main id="main-content"><Outlet/></main>
    </div>
    <MiaDock/>
    <MiaLauncher visible={pathname !== '/mia' && pathname !== '/today' && !mia.isOpen} reader={!!material} open={() => mia.open()} />
  </div>
}
