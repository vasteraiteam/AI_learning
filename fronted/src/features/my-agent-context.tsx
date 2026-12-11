import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import type { DirectionKind } from './my-center-store'

export type AgentIntent = 'chat' | 'goal' | 'review' | 'insights' | 'explore'
export type AgentRequest = { intent: AgentIntent; planId?: string; dreamId?: string; prompt?: string; sendImmediately?: boolean; directionKind?: DirectionKind; directionId?: string }
type AgentContext = {
  isOpen: boolean
  request: (AgentRequest & { sequence: number }) | null
  openAgent: (request?: AgentRequest) => void
  closeAgent: () => void
}
const Context = createContext<AgentContext | null>(null)

export function MyAgentProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false)
  const [request, setRequest] = useState<AgentContext['request']>(null)
  function openAgent(next?: AgentRequest) {
    if (next) setRequest(previous => ({ ...next, sequence: (previous?.sequence ?? 0) + 1 }))
    setOpen(true)
  }
  return <Context.Provider value={{ isOpen, request, openAgent, closeAgent: () => setOpen(false) }}>{children}</Context.Provider>
}

export function useMyAgent() {
  const context = useContext(Context)
  if (!context) throw new Error('Personal Agent must be used within MyAgentProvider')
  return context
}
