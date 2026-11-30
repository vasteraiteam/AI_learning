import { t } from './i18n'
import { GraduationCap } from 'lucide-react'
import type { ReactNode } from 'react'

export function Brand() {
  return <div className="brand"><span className="brand-mark"><GraduationCap size={22} strokeWidth={1.7} /></span><span><strong>{t("爱学纪")}</strong><small>{t("AI 学习空间")}</small></span></div>
}
export function MiaOrb({ className = '' }: { className?: string }) {
  return <img className={'mia-orb ' + className} src="/mia-dragon.png" alt="" aria-hidden="true" />
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{t(children)}</div>
}
export function Problem({ children }: { children: ReactNode }) {
  return <p className="error-message" role="alert">{t(children)}</p>
}