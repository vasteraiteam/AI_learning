import { useEffect } from 'react'

/** Refresh read-only server views without replacing drafts or reloading the page. */
export function useLiveRefresh(refresh: () => Promise<void>, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    const update = () => { if (document.visibilityState === 'visible') void refresh().catch(() => { /* Existing data remains available; manual retry is provided. */ }) }
    const timer = window.setInterval(update, 10000)
    window.addEventListener('focus', update)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update) }
  }, [refresh, enabled])
}
