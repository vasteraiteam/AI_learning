import { getLocale } from './i18n'
/** Current demo API contract. These payloads do not upload file contents. */
export interface GenerationRequest {
  toolId: string
  title?: string
  input?: string
  courseName?: string
  materialTitle?: string
  page?: number
  fileName?: string
}
export interface MiaRequest {
  prompt: string
  conversation: { role: 'user' | 'assistant'; text: string }[]
  courseTitle?: string
  materialTitle?: string
  page?: number
  style?: string
  language?: string
}
type DemoRequests = {
  '/api/login': { name: string }
  '/api/generate': GenerationRequest
  '/api/mia': MiaRequest
  '/api/sync': { platform: string; action: 'connect' | 'revoke' }
}

/** Returns the raw response so callers can handle JSON and streamed text separately. */
export function requestDemo<K extends keyof DemoRequests>(endpoint: K, payload: DemoRequests[K], signal?: AbortSignal): Promise<Response> {
  return fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': getLocale() },
    body: JSON.stringify(payload),
    signal,
  })
}
