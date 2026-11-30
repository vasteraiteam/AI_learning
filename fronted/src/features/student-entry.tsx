import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AppShell } from '../shell'
import { useData } from '../core/store'
import { t } from '../core/i18n'
import { MiaProvider } from './mia'

export type SessionAccount = { id: string; name: string; role: 'student' | 'teacher' | 'parent' }
export function StudentEntry() {
  const { onboarded } = useData()
  const navigate = useNavigate()
  const token = sessionStorage.getItem('ailo.collaboration.token')
  const [account, setAccount] = useState<SessionAccount | null>(null), [error, setError] = useState(false)
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    const check = async () => {
      try {
        const response = await fetch('/api/v1/me', { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
        if (response.status === 401) { sessionStorage.removeItem('ailo.collaboration.token'); navigate('/login', { replace: true }); return }
        if (!response.ok) throw new Error()
        setAccount(await response.json() as SessionAccount); setError(false)
      } catch { if (!controller.signal.aborted) setError(true) }
    }
    void check()
    window.addEventListener('focus', check)
    return () => { controller.abort(); window.removeEventListener('focus', check) }
  }, [token, navigate])
  if (token && !account) return <main className="page"><p role="status">{t(error ? '无法连接协作服务，请稍后重试。' : '正在恢复登录状态…')}</p>{error && <button className="btn" onClick={() => location.reload()}>{t('重试')}</button>}</main>
  if (account && account.role !== 'student') return <Navigate to={'/' + account.role} replace />
  if (!token && !onboarded) return <Navigate to="/onboarding" replace />
  return <MiaProvider><AppShell account={account ?? undefined} /></MiaProvider>
}
